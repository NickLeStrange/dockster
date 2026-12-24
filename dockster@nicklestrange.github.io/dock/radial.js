// SPDX-License-Identifier: GPL-2.0-or-later
//
// The radial dock: a ring in the middle of the screen, there only while it is wanted. A hotkey brings it: for as long as
// that is held, or until it is pressed again, Escape, or something is chosen. A page at a time, it has what is pinned,
// what else is open, and the widgets (shared/radial.js); the arrows on its sides go from one to the next.
//
// All that moves is worked out for each frame of one timeline: coming and going, one page after another, and the zoom.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {cssColour} from '../shared/colours.js';
import {RUNNING, SHOW_APPS} from '../shared/layout.js';
import {angleOf, nearness, pagesOf, RADIAL_ANIMATIONS, ringRadius} from '../shared/radial.js';
import {AppGroupIcon} from './appGroups.js';
import {DockAppIcon} from './appIcon.js';
import {GradientFill} from './backdrop.js';
import {folderUri, widgetSetting} from './contents.js';
import {DockFolderIcon} from './folders.js';
import {RadialHost} from './radialHost.js';
import {notches} from './scrollVolume.js';
import {ShowAppsButton} from './showApps.js';
import {reducedMotion, scaleFactor, toggleStyleClass} from './util.js';
import {WIDGETS} from './widgets.js';

const PAGE_S = 0.26; // from one page to the next
const PAGE_TURN = 0.8; // radians it turns meanwhile
const ZOOM_S = 0.05; // how quickly icons follow the pointer
const LONGEST_FRAME_S = 0.05;
const WHEEL_MS = 180; // apart, at least, for one more page
const FAINTEST = 0.4; // its background, however clear the dock's is
const MARGIN = 24; // px between the ring and the edge of the screen
const ARROW = 44, ARROW_GAP = 14; // px

export const Radial = GObject.registerClass({
    Signals: {'closed': {}},
}, class Radial extends St.Widget {
    /** dock: the one whose things it has; mask, code: the hotkey's modifiers and key; held: it goes when they are let go */
    constructor(dock, {mask = 0, code = 0, held = false} = {}) {
        const m = dock.monitor;
        super({name: 'docksterRadial', style_class: 'dockster-radial', reactive: true, can_focus: true, accessible_name: 'Radial dock',
            layout_manager: new Clutter.FixedLayout(), x: m.x, y: m.y, width: m.width, height: m.height});
        this._dock = dock;
        this._settings = dock.settings;
        this._mask = mask;
        this._code = code;
        this._held = held && Boolean(mask || code);
        this._come = 0; // 0: gone, 1: all there
        this._way = 1; // coming; -1: going
        this._middle = [m.width / 2, m.height / 2];
        this._items = []; // [{item, angle, zoom}]
        this._leaving = []; // those of the page before
        this._sections = this._readSections();
        this._pages = pagesOf(this._sections, this._settings.get_int('radial-items'));
        this._page = 0;
        this._measure();
        this._host = new RadialHost(this, dock, this._iconSize, {
            hovered: item => this._sayName(item),
            used: () => this._used(),
            menuChanged: () => this._menuChanged(),
        });
        this._build();
        this._timeline = new Clutter.Timeline({actor: this, duration: 1000, repeat_count: -1});
        this._timeline.connect('new-frame', () => this._frame());
        this.connect('destroy', () => this._stop());
    }

    // ---- What is on it ----

    /** The dock's things in the dock's own order: pinned with folders, open apps, and what else there is. */
    _readSections() {
        const {_dock: dock} = this, keys = dock.order.filter(key => key !== RUNNING && dock.showsHere(key));
        const pinned = new Set(dock.pinned.map(({key}) => key));
        return [
            {title: 'Pinned', keys: keys.filter(key => folderUri(key) || pinned.has(key) && this._appsOf(key).length)},
            {title: 'Open', keys: dock.runningIcons.map(icon => icon.key)},
            {title: 'Widgets', keys: keys.filter(key => widgetSetting(key) || key === SHOW_APPS && this._settings.get_boolean('show-apps'))},
        ];
    }

    /** An app's, or those of an app folder. */
    _appsOf(key) {
        const group = this._dock.pinned.find(entry => entry.key === key)?.group;
        return (group?.apps ?? [key]).map(id => Shell.AppSystem.get_default().lookup_app(id)).filter(Boolean);
    }

    _make(key) {
        const {_host: host} = this;
        if (key === SHOW_APPS)
            return new ShowAppsButton(host);
        if (folderUri(key))
            return new DockFolderIcon(host, folderUri(key));
        if (widgetSetting(key)) {
            const Widget = WIDGETS.find(([name]) => name === widgetSetting(key))[1];
            return new Widget(host, widgetSetting(key));
        }
        const entry = this._dock.pinned.find(({key: k}) => k === key), apps = this._appsOf(key);
        return entry?.group ? new AppGroupIcon(host, entry, apps)
            : new DockAppIcon(host, apps[0] ?? this._dock.runningIcons.find(icon => icon.key === key).app);
    }

    // ---- What it looks like ----

    /** As large as is set, or as fits on the screen. */
    _measure() {
        const scale = scaleFactor(), {width, height} = this, most = Math.max(4, ...this._pages.map(({keys}) => keys.length));
        const zoom = this._zooms ? (this._dock.iconZoomMax - 1) * 0.5 : 0;
        const sizes = size => {
            const length = (size + 18) * scale, radius = ringRadius(most, length);
            return {size, length, radius, outer: radius + length * (0.72 + zoom)};
        };
        const fits = ({outer}) => outer * 2 + MARGIN * 2 * scale <= height && (outer + (ARROW + ARROW_GAP * 2) * scale) * 2 <= width;
        let found = sizes(this._settings.get_int('radial-icon-size'));
        while (!fits(found) && found.size > 24)
            found = sizes(found.size - 2);
        [this._iconSize, this._length, this._radius, this._outer] = [found.size, found.length, found.radius, found.outer];
    }

    _build() {
        const scale = scaleFactor(), [cx, cy] = this._middle, {_outer: outer} = this;
        this._veil = new St.Widget({style_class: 'dockster-radial-veil', width: this.width, height: this.height, opacity: 0});
        this.add_child(this._veil);
        const {colour, gradient, opacity: set} = this._dock.background, opacity = Math.max(FAINTEST, set);
        this._disc = new St.Widget({style_class: 'dockster-radial-disc', x: cx - outer, y: cy - outer, width: outer * 2, height: outer * 2,
            layout_manager: new Clutter.BinLayout()});
        this._disc.set_pivot_point(0.5, 0.5);
        this._disc.set_style(`background-color: ${cssColour(colour, gradient ? 0 : opacity)}; border-radius: ${Math.ceil(outer / scale)}px;`);
        if (gradient) {
            const fill = new GradientFill({x_expand: true, y_expand: true});
            fill.setLook({gradient, alpha: opacity, radii: Array(4).fill(outer / scale)});
            this._disc.add_child(fill);
        }
        this.add_child(this._disc);

        this._text = new St.BoxLayout({style_class: 'dockster-radial-text', orientation: Clutter.Orientation.VERTICAL});
        this._name = new St.Label({style_class: 'dockster-radial-name', x_align: Clutter.ActorAlign.CENTER});
        this._name.clutter_text.set({line_wrap: true, line_alignment: Pango.Alignment.CENTER, ellipsize: Pango.EllipsizeMode.END});
        this._title = new St.Label({style_class: 'dockster-radial-title', x_align: Clutter.ActorAlign.CENTER});
        this._dots = new St.BoxLayout({style_class: 'dockster-radial-dots', x_align: Clutter.ActorAlign.CENTER});
        [this._name, this._title, this._dots].forEach(child => this._text.add_child(child));
        this.add_child(this._text);

        this._ring = new St.Widget({style_class: 'dockster-radial-ring', layout_manager: new Clutter.FixedLayout(),
            width: this.width, height: this.height});
        toggleStyleClass(this._ring, 'dockster-zooms', this._zooms);
        toggleStyleClass(this, 'dockster-light', this._dock.isLight);
        this.add_child(this._ring);

        const size = ARROW * scale, off = outer + ARROW_GAP * scale;
        this.arrows = [['go-previous-symbolic', 'Back', -1, cx - off - size], ['go-next-symbolic', 'Next', 1, cx + off]].map(([icon_name, name, by, x]) => {
            const button = new St.Button({style_class: 'dockster-radial-arrow', child: new St.Icon({icon_name, icon_size: 22}), can_focus: true,
                accessible_name: name, x, y: cy - size / 2, width: size, height: size, visible: this._pages.length > 1});
            button.connect('clicked', () => this.turn(by));
            this.add_child(button);
            return button;
        });
    }

    /** The page of the moment. */
    _fill() {
        const page = this._pages[this._page], keys = page?.keys ?? [];
        this._items = keys.map((key, i) => {
            const item = this._make(key);
            this._ring.add_child(item);
            item.setIconSize(this._iconSize);
            item.setZoomPivot(0.5, 0.5);
            item.sync();
            return {item, n: i, angle: angleOf(i, keys.length), zoom: 0};
        });
        this._title.text = page ? page.parts > 1 ? `${page.title}, ${page.part} of ${page.parts}` : page.title : 'Nothing to show yet';
        this._dots.destroy_all_children();
        const dot = here => new St.Widget({style_class: `dockster-radial-dot${here ? ' dockster-radial-here' : ''}`});
        if (this._pages.length > 1)
            this._pages.forEach((_p, i) => this._dots.add_child(dot(i === this._page)));
        this._sayName(null);
    }

    /** What the pointer or the keyboard is on, in the middle; else which page it is. */
    _sayName(item) {
        if (item && !item.hover && item === this._named)
            item = this._items.map(({item: other}) => other).find(other => other.hover) ?? null;
        else if (item && !item.hover && item !== global.stage.key_focus)
            return; // (a widget says something new: only if it is the one)
        this._named = item;
        this._name.text = item?.labelText ?? '';
        this._name.visible = Boolean(item);
        this._title.visible = !item;
        this._placeText();
    }

    _placeText() {
        const [cx, cy] = this._middle, width = Math.round((this._radius - this._length * 0.62) * 2);
        this._text.width = width;
        const [, height] = this._text.get_preferred_height(width);
        this._text.set_position(Math.round(cx - width / 2), Math.round(cy - height / 2));
    }

    /** Notifications, sounds, windows and progress may be others now. */
    sync() {
        this._items.forEach(({item}) => item.sync());
    }

    get items() {
        return this._items.map(({item}) => item);
    }

    get page() {
        return this._page;
    }

    get pages() {
        return this._pages;
    }

    get isOpen() {
        return this._way > 0;
    }

    get settled() {
        return this._come === 1 && !this._leaving.length;
    }

    get menuManager() {
        return this._host.menuManager;
    }

    // ---- Coming and going ----

    get _still() {
        return !St.Settings.get().enable_animations || reducedMotion();
    }

    get _zooms() {
        return this._settings.get_boolean('icon-zoom') && !this._still;
    }

    get _animation() {
        return RADIAL_ANIMATIONS[this._settings.get_string('radial-animation')] ?? RADIAL_ANIMATIONS.vacuum;
    }

    /** Says whether it could: something else may have the keyboard. */
    open() {
        Main.layoutManager.addTopChrome(this);
        this._grab = Main.pushModal(this, {actionMode: Shell.ActionMode.SYSTEM_MODAL});
        if (this._grab.is_revoked()) {
            this.destroy();
            return false;
        }
        global.compositor.disable_unredirect(); // over full screens too
        this._shownOver = true;
        this._dock.connectObject('destroy', () => this.close({now: true}), this);
        const before = global.display.focus_window;
        global.display.connectObject('window-created', () => this.close(), 'notify::focus-window', () => {
            const now = global.display.focus_window;
            if (now && now !== before)
                this.close();
        }, this);
        if (this._still)
            this._come = 1;
        this._fill();
        this._draw();
        this._timeline.start();
        return true;
    }

    close({now = false} = {}) {
        if (this._way < 0 && !now)
            return;
        this._way = -1;
        this._release();
        this.reactive = false;
        this._host.menuManager.activeMenu?.close();
        this.emit('closed');
        if (now || this._still)
            this.destroy();
        else
            this._timeline.start();
    }

    _release() {
        if (!this._grab)
            return;
        Main.popModal(this._grab);
        this._grab = null;
    }

    _stop() {
        this._release();
        this._timeline.stop();
        for (const id of [this._closeId, this._refreshId].filter(Boolean))
            global.compositor.get_laters().remove(id);
        this._closeId = this._refreshId = 0;
        global.display.disconnectObject(this);
        if (this._shownOver)
            global.compositor.enable_unredirect();
        this._shownOver = false;
        for (const {item} of [...this._items, ...this._leaving])
            item.destroy();
        this._items = [];
        this._leaving = [];
    }

    /** Something on it was clicked. It goes, unless that opened a menu or a panel that points at it. */
    _used() {
        // The camera must not have it in its picture.
        const camera = this._items.some(({item}) => item.key === 'show-screenshot' && item.hover);
        if (camera && global.get_pointer()[2] & Clutter.ModifierType.BUTTON3_MASK)
            return;
        if (camera)
            this.hide();
        this._closeId ||= global.compositor.get_laters().add(Meta.LaterType.IDLE, () => {
            this._closeId = 0;
            if (!this._host.menuManager.activeMenu)
                this.close({now: camera});
            return false;
        });
    }

    /** A menu of its own opened, or closed: if the hotkey was let go meanwhile, it goes too. */
    _menuChanged() {
        if (this._host.menuManager.activeMenu)
            return;
        this._timeline.start();
        if (this._stale)
            this.queueRefresh();
        if (this._held && this._letGo)
            this.close();
    }

    // ---- Pages ----

    /** A setting changed, so what is on it may have: made anew, once no menu points at it. */
    queueRefresh() {
        this._stale = true;
        this._refreshId ||= global.compositor.get_laters().add(Meta.LaterType.IDLE, () => {
            this._refreshId = 0;
            if (this.isOpen && !this._host.menuManager.activeMenu)
                this._refresh();
            return false;
        });
    }

    _refresh() {
        this._stale = false;
        const old = this._items;
        this._sections = this._readSections();
        this._pages = pagesOf(this._sections, this._settings.get_int('radial-items'));
        this._page = Math.max(0, Math.min(this._page, this._pages.length - 1));
        this.arrows.forEach(arrow => (arrow.visible = this._pages.length > 1));
        this.grab_key_focus(); // before the item that has it goes
        this._fill();
        old.forEach(({item}) => item.destroy());
        this._draw();
        this._timeline.start();
    }

    /** by: 1 or -1; after the last comes the first */
    turn(by) {
        if (this._pages.length < 2 || !this.isOpen)
            return;
        this._leaving.forEach(({item}) => item.destroy());
        this._leaving = this._items;
        this._leaving.forEach(({item}) => (item.reactive = false));
        this._turned = 0;
        this._by = by;
        this._page = (this._page + by + this._pages.length) % this._pages.length;
        this._fill();
        if (this._still)
            this._turned = 1;
        this._draw();
        this._timeline.start();
    }

    // ---- Each frame ----

    _frame() {
        const dt = Math.min(this._timeline.get_delta() / 1000, LONGEST_FRAME_S);
        const time = Math.max(0.05, this._settings.get_int('radial-time') / 1000);
        this._come = Math.max(0, Math.min(1, this._come + this._way * dt / time));
        if (this._leaving.length)
            this._turned = Math.min(1, this._turned + dt / PAGE_S);
        const zooming = this._followPointer(dt);
        this._draw();
        if (this._come === 0 && this._way < 0) {
            this.destroy();
            return;
        }
        if (this.settled && this.isOpen && !zooming)
            this._timeline.stop();
    }

    /** Says whether anything still changes. */
    _followPointer(dt) {
        const [x, y] = global.get_pointer(), [cx, cy] = this._middle, wanted = this._zooms && this.isOpen && !this._host.menuManager.activeMenu;
        const near = Math.exp(-dt / ZOOM_S);
        let moving = false;
        for (const entry of this._items) {
            const to = wanted ? nearness(x - this.x - cx, y - this.y - cy, entry.angle, this._radius, this._length) : 0;
            const next = to + (entry.zoom - to) * near;
            moving ||= Math.abs(to - next) > 0.002;
            entry.zoom = Math.abs(to - next) > 0.002 ? next : to;
        }
        return moving;
    }

    _draw() {
        const {_animation: animation, _come: come} = this, disc = animation.disc(come);
        this._veil.opacity = Math.round(255 * come);
        this._disc.set({opacity: Math.round(255 * disc.alpha), scale_x: disc.scale, scale_y: disc.scale});
        for (const actor of [this._text, ...this.arrows])
            actor.opacity = Math.round(255 * Math.max(0, come * 2 - 1));
        const e = this._leaving.length ? 1 - (1 - this._turned) ** 3 : 1;
        for (const entry of this._items)
            this._place(entry, this._items.length, {turn: this._by * PAGE_TURN * (1 - e) || 0, alpha: e});
        if (this._leaving.length && this._turned === 1) {
            this._leaving.forEach(({item}) => item.destroy());
            this._leaving = [];
        }
        for (const entry of this._leaving)
            this._place(entry, this._leaving.length, {turn: -this._by * PAGE_TURN * e, alpha: 1 - e});
    }

    _place({item, n, angle, zoom}, count, {turn, alpha}) {
        const [cx, cy] = this._middle, state = this._animation.at(this._come, n, count), at = angle + state.turn + turn;
        const more = 1 + (this._dock.iconZoomMax - 1) * zoom; // (outwards too, as there is room)
        const r = this._radius * state.r + (more - 1) * this._length * 0.32;
        const [, , width, height] = item.get_preferred_size();
        item.set_position(Math.round(cx + r * Math.cos(at) - width / 2), Math.round(cy + r * Math.sin(at) - height / 2));
        item.opacity = Math.round(255 * state.alpha * alpha);
        item.setZoom(more);
        if (state.scale !== 1 || state.stretch !== 1) {
            const along = 1 + (state.stretch - 1) * Math.abs(Math.cos(at)), down = 1 + (state.stretch - 1) * Math.abs(Math.sin(at));
            item.set_scale(more * state.scale * along / down, more * state.scale * down / along);
        }
    }

    // ---- The mouse and the keyboard ----

    vfunc_event(event) {
        switch (event.type()) {
        case Clutter.EventType.MOTION:
            this._timeline.start();
            return Clutter.EVENT_PROPAGATE;
        case Clutter.EventType.BUTTON_PRESS:
            return this._pressed(event);
        case Clutter.EventType.SCROLL:
            return this._scrolled(event);
        case Clutter.EventType.KEY_PRESS:
            return this._keyPressed(event);
        case Clutter.EventType.KEY_RELEASE:
            return this._keyReleased(event);
        default:
            return Clutter.EVENT_PROPAGATE;
        }
    }

    /** Beside it: it goes. */
    _pressed(event) {
        const target = global.stage.get_event_actor(event), [x, y] = event.get_coords(), [cx, cy] = this._middle;
        if (target !== this || Math.hypot(x - this.x - cx, y - this.y - cy) < this._outer)
            return Clutter.EVENT_PROPAGATE;
        this.close();
        return Clutter.EVENT_STOP;
    }

    _scrolled(event) {
        const by = notches(event), now = Date.now();
        if (by && now - (this._wheeled ?? 0) > WHEEL_MS) {
            this._wheeled = now;
            this.turn(by > 0 ? -1 : 1);
        }
        return Clutter.EVENT_STOP;
    }

    _keyPressed(event) {
        switch (event.get_key_symbol()) {
        case Clutter.KEY_Escape:
            this.close();
            break;
        case Clutter.KEY_Left:
        case Clutter.KEY_Page_Up:
            this.turn(-1);
            break;
        case Clutter.KEY_Right:
        case Clutter.KEY_Page_Down:
            this.turn(1);
            break;
        case Clutter.KEY_Down:
        case Clutter.KEY_Tab:
            this._choose(1);
            break;
        case Clutter.KEY_Up:
        case Clutter.KEY_ISO_Left_Tab:
            this._choose(-1);
            break;
        default:
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    /** The next one, or the one before, by keyboard: Enter then uses it. */
    _choose(by) {
        const {items} = this;
        if (!items.length)
            return;
        const at = items.indexOf(global.stage.key_focus), next = items[at < 0 ? by > 0 ? 0 : items.length - 1 : (at + by + items.length) % items.length];
        next.grab_key_focus();
        this._sayName(next);
    }

    /** The hotkey was let go: its modifiers, or its key if it has none. An open menu may still be used. */
    _keyReleased(event) {
        if (this._mask ? !(global.get_pointer()[2] & this._mask) : event.get_key_code() === this._code)
            this._letGo = true;
        if (!this._held || !this._letGo || this._host.menuManager.activeMenu)
            return Clutter.EVENT_PROPAGATE;
        this.close();
        return Clutter.EVENT_STOP;
    }
});
