// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a click on the pet's button opens: how it feels and what it needs, a button to call it, and switches for what
// it has and does.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {_, N_} from '../shared/language.js';
import {HEIGHT, WIDTH} from '../shared/petModel.js';
import {MOVES} from '../shared/petPoses.js';
import {button, column, scrolling, tool} from './controls.js';
import {makePicture, PetPictures} from './petPicture.js';
import {DockBubble} from './popup.js';
import {line, onOff} from './timeControls.js';
import {scaleFactor} from './util.js';

const {CENTER, END, START} = Clutter.ActorAlign;
const BAR = 8; // px of CSS: how high
const PANEL = 350; // px of CSS: how wide
const [PX, SEAT] = [2, 104]; // of the screen for one of its picture; px of CSS: the room for that
const AROUND = 30; // px of CSS: the edge above and below all of it
const SYNC_MS = 1000;
export const MOODS = {
    happy: N_('Happy'), content: N_('Content'), playful: N_('Playful'), bored: N_('Bored'), sad: N_('Sad'),
    sleepy: N_('Sleepy'), angry: N_('Angry'), zoomies: N_('Zoomies!'),
    hungry: N_('Hungry'), hangry: N_('Hangry!'), thirsty: N_('Thirsty'), desperate: N_('Needs a clean litter box'),
};
/** What it does in its picture. */
const POSES = {happy: 'enjoy', playful: 'look', bored: 'rest', sad: 'rest', sleepy: 'loaf', angry: 'cross',
    zoomies: 'run', hungry: 'ask', hangry: 'ask', thirsty: 'ask', desperate: 'ask'};
/** From so much on it is that, the best first; and how that looks. */
const LEVELS = [[0.55, [87, 184, 107]], [0.3, [217, 177, 59]], [0.15, [229, 138, 58]], [0, [221, 85, 85]]];
const TRACK = [128, 128, 128, 0.35];
/** What it needs: [name, level(mind), what each level is called, the thing to see to, what a click does for that] */
const NEEDS = [
    [N_('Happiness'), mind => mind.happiness, [N_('Very happy'), N_('Doing fine'), N_('A little sad'), N_('Sad')]],
    [N_('Energy'), mind => mind.energy, [N_('Wide awake'), N_('A little tired'), N_('Tired'), N_('Very tired')]],
    [N_('Food'), mind => mind.food, [N_('Not hungry'), N_('A little hungry'), N_('Hungry'), N_('Very hungry')],
        'food', N_('Fill the Food Bowl')],
    [N_('Water'), mind => mind.water, [N_('Not thirsty'), N_('A little thirsty'), N_('Thirsty'), N_('Very thirsty')],
        'water', N_('Fill the Water Bowl')],
    [N_('Litter box'), mind => mind.cleanness, [N_('Clean'), N_('Used'), N_('Dirty'), N_('Full')],
        'litter', N_('Clean the Litter Box')],
];
const SWITCHES = [
    ['pet-climbs', N_('Climbs on windows')], ['pet-needs', N_('Needs food, water and a litter box')],
    ['pet-toys', N_('Toys')], ['pet-tree', N_('Cat tree')], ['pet-box', N_('Cardboard box')],
    ['pet-sounds', N_('Meows and purrs')],
];

/** A bar that is so full; setLevel(0 to 1, [r, g, b]) */
function makeBar() {
    const bar = new St.DrawingArea({x_expand: true, height: BAR * scaleFactor()});
    let [level, colour] = [0, TRACK];
    bar.connect('repaint', () => {
        const cr = bar.get_context(), [width, height] = bar.get_surface_size(), r = height / 2;
        const isMirrored = bar.get_text_direction() === Clutter.TextDirection.RTL;
        for (const [far, [red, green, blue, opacity = 1]] of [[1, TRACK], [level, colour]]) {
            const long = Math.max(height, width * far), from = isMirrored ? width - long : 0;
            cr.newSubPath();
            cr.arc(from + long - r, r, r, -Math.PI / 2, Math.PI / 2);
            cr.arc(from + r, r, r, Math.PI / 2, Math.PI * 1.5);
            cr.closePath();
            cr.setSourceRGBA(red / 255, green / 255, blue / 255, opacity);
            cr.fill();
        }
        cr.$dispose();
    });
    bar.setLevel = (value, to) => {
        [level, colour] = [value, to];
        bar.level = value;
        bar.queue_repaint();
    };
    return bar;
}

export class PetBubble extends DockBubble {
    constructor(widget, pets) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-bubble'});
        this._widget = widget;
        this._pets = pets;
        this._timerId = 0;
        this._pictures = new PetPictures();
        this.connect('open-state-changed', (_m, isOpen) => !isOpen && this._stop());
    }

    open(animate) {
        if (!this.isOpen) {
            this.prepare();
            this._build();
            this._unlisten = this._pets.listen(() => this._sync());
            this._sync();
            this._beat();
        }
        super.open(animate);
    }

    _stop() {
        this._unlisten?.();
        this._unlisten = null;
        if (this._timerId)
            GLib.Source.remove(this._timerId);
        this._timerId = 0;
    }

    destroy() {
        this._stop();
        super.destroy();
    }

    // ---- What is where ----

    _build() {
        this.empty();
        const {_pets: pets} = this, {settings} = pets;
        const frame = column('dockster-bubble-frame', {width: PANEL * scaleFactor()});
        frame.add_child(this._makeTop());
        this.needs = NEEDS.map(need => this._makeNeed(need));
        this.needs.forEach(({row}) => frame.add_child(row));
        const buttons = new St.BoxLayout({style: 'spacing: 8px;'});
        buttons.layout_manager.homogeneous = true;
        this.callButton = button(_('Call'), null, () => {
            this.close();
            pets.call();
        }, 'dockster-suggested');
        this.bedButton = button(_('Go to Bed'), null, () => (pets.isInBed = true));
        [this.callButton, this.bedButton].forEach(child => {
            child.x_expand = true;
            buttons.add_child(child);
        });
        frame.add_child(buttons);
        this.switches = new Map(SWITCHES.map(([key, name]) => {
            const turn = onOff(_(name), settings.get_boolean(key), isOn => settings.set_boolean(key, isOn));
            const row = line(_(name), turn);
            row.get_first_child().clutter_text.line_wrap = true;
            frame.add_child(row);
            return [key, turn];
        }));
        this.box.add_child(frame);
        const room = this.room[1];
        if (frame.get_preferred_height(frame.width)[1] <= (room - AROUND) * scaleFactor())
            return;
        this.box.remove_child(frame); // too long for the screen
        this.box.add_child(scrolling(frame, {style: `height: ${room - AROUND}px;`, overlay_scrollbars: false}));
    }

    /** Its picture, its name and its mood. */
    _makeTop() {
        const size = SEAT * scaleFactor(), top = new St.BoxLayout({style: 'spacing: 10px;'});
        const seat = new St.Widget({layout_manager: new Clutter.FixedLayout(), width: size, height: size * 0.8});
        this._picture = makePicture();
        seat.add_child(this._picture);
        const words = column('', {x_expand: true, y_align: CENTER});
        this.title = new St.Label({style_class: 'dockster-bubble-title'});
        this.mood = new St.Label();
        [this.title, this.mood].forEach(label => {
            label.clutter_text.line_wrap = true;
            words.add_child(label);
        });
        const more = tool('emblem-system', _('Widget Settings…'), () => {
            this.close();
            this.dock.openSettings(this._widget.placeKey);
        });
        more.y_align = START;
        [seat, words, more].forEach(child => top.add_child(child));
        this._seat = seat;
        return top;
    }

    _makeNeed([name, level, words, kind = null, chore = '']) {
        const row = new St.BoxLayout({style: 'spacing: 10px;'}), text = new St.BoxLayout();
        const label = new St.Label({text: _(name), x_expand: true}), word = new St.Label({opacity: 190, x_align: END});
        [label, word].forEach(child => text.add_child(child));
        const bar = makeBar();
        const both = column('dockster-pet-need', {x_expand: true, y_align: CENTER});
        [text, bar].forEach(child => both.add_child(child));
        row.add_child(both);
        const tend = kind && tool(kind === 'litter' ? 'user-trash' : 'list-add', _(chore), () =>
            this._pets.care?.tend(kind));
        if (tend)
            row.add_child(tend);
        return {row, kind, tend, bar, word, sync: mind => {
            const value = level(mind);
            const at = kind === 'litter' ? mind.supplies.litter : LEVELS.findIndex(([from]) => value >= from);
            bar.setLevel(value, LEVELS[at][1]);
            word.text = _(words[at]);
        }};
    }

    // ---- As it is now ----

    _sync() {
        const {mind, isInBed, name, care, settings} = this._pets;
        this._synced = GLib.get_monotonic_time();
        this.title.text = name;
        this.mood.text = isInBed ? _('In bed') : _(MOODS[mind.mood]);
        for (const {row, kind, tend, sync} of this.needs) {
            row.visible = !kind || mind.hasNeeds;
            sync(mind);
            if (tend) {
                const isWanted = Boolean(care?.has(kind)) && mind.needsTending(kind);
                if (!isWanted && tend.has_key_focus())
                    this.callButton.grab_key_focus();
                tend.set({reactive: isWanted, can_focus: isWanted, opacity: isWanted ? 255 : 80});
            }
        }
        this.callButton.setLabel(isInBed ? _('Get Up') : _('Call'));
        if (isInBed && this.bedButton.has_key_focus())
            this.callButton.grab_key_focus();
        this.bedButton.visible = !isInBed;
        this.switches.forEach((turn, key) => (turn.child.state = settings.get_boolean(key)));
        const move = isInBed ? 'curl' : POSES[mind.mood] ?? 'sit';
        if (move !== this._move)
            [this._move, this._index] = [move, 0];
        this._draw();
    }

    _draw() {
        const px = PX * scaleFactor(), [, pictures] = MOVES[this._move], {width, height} = this._seat;
        const {content, box} = this._pictures.get(this._pets.coat, this._move, this._index % pictures.length, false);
        this._picture.content = content;
        this._picture.set_size(WIDTH * px, HEIGHT * px);
        this._lowest = this._index ? this._lowest : box.y + box.height; // (it doesn't bob as it breathes)
        const middle = this._index ? this._middle : box.x + box.width / 2;
        this._middle = middle;
        this._picture.set_position(Math.round(width / 2 - middle * px), Math.round(height - this._lowest * px));
    }

    /** The next picture; and what it needs, now and then. */
    _beat() {
        const [ms, {length}] = MOVES[this._move];
        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(40, ms), () => {
            if (this._pets.clock.time > 0) {
                this._index = this._index % length + 1; // (0 is only the first time)
                this._draw();
            }
            if ((GLib.get_monotonic_time() - this._synced) / 1000 > SYNC_MS)
                this._sync();
            this._beat();
            return GLib.SOURCE_REMOVE;
        });
    }
}
