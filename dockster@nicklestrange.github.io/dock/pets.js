// SPDX-License-Identifier: GPL-2.0-or-later
//
// Has the pet on the screen while its widget is somewhere and it isn't in bed. It is over the windows and under the
// dock, and out of sight in the overview. While something fills a screen, such as a game, it is asleep, and nothing
// runs.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {JIGGLE} from '../shared/iconEffects.js';
import {widgetInUse} from '../shared/layout.js';
import {surfacesOf} from '../shared/petGround.js';
import {PetMind} from '../shared/petMind.js';
import {Pet} from './pet.js';
import {NEEDS, PetCare} from './petCare.js';
import {PetToys} from './petToys.js';
import {PetVoice} from './petVoice.js';
import {setPlaced} from './reading.js';
import {scaleFactor} from './util.js';
import {WindowWatch} from './windowWatch.js';

const LOOK_MS = 200; // what it can stand on is looked up so often
const MOOD_S = 10; // and so often whether its mood changed
const PAWS = 4; // px of the drawing: the near ones are so much lower than its place
const SAVE_S = 300; // how often what it has in mind is saved
const SHOWN = 'show-pet', STATE = 'pet-state', OWN = [STATE, 'pet-places']; // OWN: written here

export class Pets {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this.mind = new PetMind();
        this.mind.state = this._settings.get_value(STATE).recursiveUnpack();
        this.pet = this.care = this.toys = null;
        this.voice = new PetVoice(this._settings);
        this._isInFront = false; // of the dock
        this.isPaused = false; // something fills a screen
        this._moodId = 0;
        this._kinds = '';
        this._listeners = new Set();
        this._seen = new Map(); // display -> what there is to stand on, and since when
        this._settings.connectObject('changed', (_settings, key) => {
            if (key === SHOWN || key.startsWith('pet-') && !OWN.includes(key) || ['desktop-items', 'radial-widgets'].includes(key))
                this._sync();
        }, this);
        this._sync();
    }

    get settings() {
        return this._settings;
    }

    /** The widgets on the desktop, behind the windows; or null. */
    get desktopLayer() {
        return this._docks.desktop?.layer ?? null;
    }

    get clock() {
        return this._docks.lookClock;
    }

    get coat() {
        return this._settings.get_string('pet-coat');
    }

    get name() {
        return this._settings.get_string('pet-name').trim() || _('Your cat');
    }

    /** Pixels of the screen for one of the drawing. */
    get px() {
        return this._settings.get_int('pet-size') * scaleFactor();
    }

    /** px that its near paws are lower than its place. */
    get paws() {
        return PAWS * this.px;
    }

    get isInBed() {
        return this._settings.get_boolean('pet-in-bed');
    }

    set isInBed(value) {
        this._settings.set_boolean('pet-in-bed', value);
    }

    /** Up, and over to the pointer. */
    call() {
        const {pet} = this;
        this.isInBed = false; // (it drops in from above)
        if (pet && !pet.isHeld && !this.isPaused)
            pet.follow('come');
    }

    /** changed(): its mood, or whether it is in bed; returns what ends that */
    listen(changed) {
        this._listeners.add(changed);
        return () => this._listeners.delete(changed);
    }

    tell() {
        this._mood = this.mind.mood;
        this._listeners.forEach(changed => changed());
    }

    _sync() {
        const wanted = widgetInUse(this._settings, SHOWN) && !this.isInBed;
        this.mind.nature = this._settings.get_string('pet-nature');
        if (wanted && !this.pet)
            this._start();
        else if (!wanted && this.pet)
            this._end();
        this._seen.clear();
        this._syncCare();
        this.pet?.look();
        this.tell();
    }

    _syncCare() {
        const isOn = key => this._settings.get_boolean(key);
        this.mind.hasNeeds = isOn('pet-needs');
        if (!this.pet)
            return;
        const kinds = [...isOn('pet-needs') ? NEEDS : [], ...isOn('pet-tree') ? ['tree'] : [],
            ...isOn('pet-box') ? ['box'] : []];
        if (this._kinds !== kinds.join()) {
            this.care?.destroy();
            this.care = kinds.length ? new PetCare(this, this._layer, kinds) : null;
            this._kinds = kinds.join();
            this._seen.clear();
        }
        this.care?.sync();
        if (isOn('pet-toys') === Boolean(this.toys)) {
            this.toys?.look();
        } else {
            this.toys?.destroy();
            this.toys = isOn('pet-toys') ? new PetToys(this, this._layer) : null;
        }
    }

    _save() {
        this._settings.set_value(STATE, new GLib.Variant('a{sd}', this.mind.state));
    }

    _start() {
        const {primaryMonitor: at} = Main.layoutManager;
        this._layer = new St.Widget({layout_manager: new Clutter.FixedLayout()});
        Main.layoutManager.uiGroup.insert_child_above(this._layer, global.window_group);
        setPlaced(this._layer);
        this._layer.connect('destroy', () => (this._layer = null)); // (also at logout)
        const lookAgain = () => {
            this._seen.clear();
            this.syncShown();
            if (this.isPaused)
                return;
            this.pet?.look();
            this.toys?.look();
        };
        this._watch = new WindowWatch(lookAgain);
        global.display.connectObject('in-fullscreen-changed', () => {
            this._syncPaused();
            lookAgain();
        }, 'workareas-changed', () => {
            this._comeBack();
            lookAgain();
        }, this);
        Main.overview.connectObject('showing', () => this.syncShown(true), 'hidden', () => this.syncShown(false), this);
        this.pet = new Pet(this, this._layer, at
            ? {x: at.x + at.width * (0.3 + Math.random() * 0.4), y: at.y + at.height * 0.4} : {x: 0, y: 0});
        this._watchMood();
        this.syncShown();
        this._syncPaused();
    }

    _watchMood() {
        let passed = 0;
        this._moodId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, MOOD_S, () => {
            if (this.mind.mood !== this._mood)
                this.tell();
            if ((passed += MOOD_S) % SAVE_S === 0)
                this._save();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopMood() {
        if (this._moodId)
            GLib.Source.remove(this._moodId);
        this._moodId = 0;
    }

    /** A game or a film gets all of the computer. */
    _syncPaused() {
        const isPaused = Main.layoutManager.monitors.some(monitor => monitor.inFullscreen);
        if (isPaused === this.isPaused)
            return;
        this.isPaused = isPaused;
        this._seen.clear();
        if (isPaused) {
            this._stopMood();
            this.voice.hush();
            this._save();
            this.pet.pause();
            this.toys?.look();
        } else {
            this._watchMood();
            this.pet.resume();
        }
        this.care?.sync();
        this.tell();
    }

    _end() {
        this._stopMood();
        this.isPaused = false;
        this._watch.stop();
        global.display.disconnectObject(this);
        Main.overview.disconnectObject(this);
        this._save();
        this.care?.destroy();
        this.toys?.destroy();
        this._kinds = '';
        this.pet.destroy();
        this.voice.hush();
        this._isInFront = false;
        this._layer?.destroy();
        this.pet = this.care = this.toys = this._watch = null;
    }

    syncShown(isOverview = Main.overview.visible) {
        if (this.pet && this._layer)
            this._layer.visible = !isOverview && !this.displayAt(this.pet.x, this.pet.y)?.inFullscreen;
        this.care?.syncShown();
    }

    /** Its display is gone. */
    _comeBack() {
        const {monitors, primaryMonitor: at} = Main.layoutManager, {pet} = this;
        const isThere = m => pet.x >= m.x && pet.x <= m.x + m.width && pet.y >= m.y && pet.y <= m.y + m.height;
        if (!at || monitors.some(isThere))
            return;
        [pet.x, pet.y] = [at.x + at.width / 2, at.y + at.height * 0.4];
        pet.follow('drop');
    }

    // ---- Where it is ----

    /** Whether the layer with the pet can be seen. */
    get isShown() {
        return Boolean(this._layer?.visible);
    }

    /** Whether a window there is as high as can be, so that it would cover what stands at the bottom. */
    isCoveredOn({index}) {
        return this._watch.on(index).some(window => window.maximized_vertically);
    }

    /** What there is to stand on has changed. */
    forget() {
        this._seen.clear();
    }

    /** The display that place is on, or the main one. */
    displayAt(x, y) {
        const {monitors, primaryMonitor} = Main.layoutManager;
        return monitors.find(m => x >= m.x && x <= m.x + m.width && y >= m.y && y <= m.y + m.height) ?? primaryMonitor;
    }

    surfacesAt(x, y) {
        const display = this.displayAt(x, y);
        return display ? this.surfacesOn(display) : [{y, left: x, right: x, rect: null}]; // no display is connected
    }

    surfacesOn(display) {
        const now = GLib.get_monotonic_time() / 1000;
        const known = this._seen.get(display.index);
        if (known && now - known.at < LOOK_MS)
            return known.surfaces;
        const surfaces = this._lookAt(display);
        if (this.pet && display === this.displayAt(this.pet.x, this.pet.y)) {
            this.care?.place(surfaces);
            surfaces.push(...this.care?.perches ?? []);
        }
        this._seen.set(display.index, {at: now, surfaces});
        return surfaces;
    }

    /** The dock that it can walk on there, if there is one. */
    _dockOn(index) {
        return this._docks.all.find(one => one.monitorIndex === index && one.side === St.Side.BOTTOM && one.isSeen);
    }

    /** The apps on the dock it is on or could go to: [{icon, x}], x: its middle; none while the pointer is there. */
    get icons() {
        const dock = this._dockOn(this.displayAt(this.pet.x, this.pet.y)?.index);
        if (!dock || dock.hover)
            return [];
        return dock.icons.filter(icon => icon.mapped && !icon.motion.launching)
            .map(icon => ({icon, x: icon.get_transformed_position()[0] + icon.get_transformed_size()[0] / 2}));
    }

    /** That icon was tapped. */
    jiggle({icon}) {
        if (icon.mapped)
            icon.motion.once(JIGGLE);
    }

    /** Before the dock, so that a paw can reach over that; or under it, as usual. */
    set isInFront(value) {
        const dock = value && this._dockOn(this.displayAt(this.pet.x, this.pet.y)?.index);
        if (Boolean(dock) === this._isInFront)
            return;
        this._isInFront = Boolean(dock);
        Main.layoutManager.uiGroup.set_child_above_sibling(this._layer, dock || global.window_group);
    }

    _lookAt(display) {
        const {x, y, width, height, index} = display, area = Main.layoutManager.getWorkAreaForMonitor(index);
        const dock = this._dockOn(index);
        const windows = this._settings.get_boolean('pet-climbs')
            ? global.display.sort_windows_by_stacking(this._watch.on(index)) : [];
        const lift = this.paws, shown = dock?.placement.shownRect();
        return surfacesOf({
            display: {x, y, width, height},
            floor: (dock ? y + height : area.y + area.height) - lift,
            dock: shown ? {x: shown.x, y: shown.y - lift, width: shown.width} : null,
            windows: windows.map(w => [w.get_frame_rect(), w.get_id()])
                .map(([r, id]) => ({x: r.x, y: r.y, width: r.width, height: r.height, id})),
            px: this.px,
        });
    }

    stop() {
        if (this.pet)
            this._end();
        this._settings.disconnectObject(this);
        this._listeners.clear();
    }
}
