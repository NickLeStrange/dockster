// SPDX-License-Identifier: GPL-2.0-or-later
//
// The tools of the mind maps' window: how the map is laid out, how a topic looks, and the sticky notes to put in it.

import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {_, N_} from '../shared/language.js';
import {noteWords} from '../shared/mindDraw.js';
import {BRANCH_COLOURS, LAYOUTS, SHAPES} from '../shared/mindMap.js';
import {colourNamed} from '../shared/noteColours.js';
import {LineIcon} from './icons.js';

Gio._promisify(Gtk.ColorDialog.prototype, 'choose_rgba', 'choose_rgba_finish');

const LAYOUT_NAMES = {both: N_('To both sides'), side: N_('To one side'), down: N_('From the top down'),
    around: N_('All around'), list: N_('As a list')};
const SHAPE_NAMES = {round: N_('Rounded'), pill: N_('Round'), square: N_('Square'), line: N_('Only a line')};
const COLOURS = [...BRANCH_COLOURS, '#5e5c64', '#865e3c'];
const COLOUR_NAMES = [N_('Blue'), N_('Green'), N_('Orange'), N_('Purple'), N_('Red'), N_('Teal'), N_('Pink'),
    N_('Yellow'), N_('Grey'), N_('Brown')];
const SIGNS = ['⭐', '❗', '❓', '💡', '✅', '❌', '🚩', '⏰', '📅', '📞',
    '✉️', '💰', '🏠', '👤', '❤️', '🔥'];
const IN_A_ROW = 8;

export const toolButton = (icon, tooltip, action) =>
    new Gtk.Button({icon_name: icon, tooltip_text: tooltip, action_name: action, css_classes: ['flat']});

/** An icon (GNOME's name, or a widget) with what it does under it. */
export function captioned(icon, text) {
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 3, valign: Gtk.Align.CENTER});
    box.append(typeof icon === 'string' ? new Gtk.Image({icon_name: icon, pixel_size: 18}) : icon);
    box.caption = new Gtk.Label({label: text, css_classes: ['caption']});
    box.append(box.caption);
    return box;
}

const title = text => new Gtk.Label({label: text, xalign: 0, css_classes: ['heading']});

/** Next to each other, of which one is on. chosen(value) */
function choices(all, chosen) {
    const box = new Gtk.Box({css_classes: ['linked'], valign: Gtk.Align.CENTER}), buttons = new Map();
    for (const [value, child, tooltip] of all) {
        const button = new Gtk.ToggleButton({child, tooltip_text: tooltip, group: [...buttons.values()][0] ?? null});
        button.connect('clicked', () => chosen(value));
        buttons.set(value, button);
        box.append(button);
    }
    return {box, set: value => (buttons.get(value).active = true)};
}

/** How the map is laid out. */
export const layoutChoices = chosen =>
    choices(LAYOUTS.map(name => [name, new LineIcon(name), _(LAYOUT_NAMES[name])]), chosen);

/** The colour, shape and sign of the chosen topic. */
export class LookPopover {
    constructor(window, canvas) {
        this._window = window;
        this._canvas = canvas;
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin_top: 6, margin_bottom: 6,
            margin_start: 6, margin_end: 6});
        this.popover = new Gtk.Popover({child: box});
        const plain = (key, label) => {
            const button = new Gtk.Button({label, css_classes: ['flat'], halign: Gtk.Align.START});
            button.connect('clicked', () => this._set(key, undefined));
            return button;
        };
        const other = new Gtk.Button({label: _('Another colour…'), css_classes: ['flat']});
        other.connect('clicked', () => this._otherColour().catch(e => console.error(e)));
        const colours = new Gtk.Box({spacing: 6});
        colours.append(plain('colour', _('As its branch')));
        colours.append(other);
        const emoji = new Gtk.EmojiChooser();
        emoji.connect('emoji-picked', (_e, text) => this._set('sign', text));
        const more = new Gtk.MenuButton({label: _('Another sign…'), popover: emoji, css_classes: ['flat']});
        const signs = new Gtk.Box({spacing: 6});
        signs.append(plain('sign', _('None')));
        signs.append(more);
        this._shapes = choices(SHAPES.map(name => [name, new Gtk.Label({label: _(SHAPE_NAMES[name])}), null]),
            name => this._set('shape', name));
        [title(_('Colour')), this._grid(COLOURS, colour => this._swatch(colour)), colours, title(_('Shape')),
            this._shapes.box, title(_('Sign')), this._grid(SIGNS, sign => this._sign(sign)), signs]
            .forEach(child => box.append(child));
        this.popover.connect('map', () => {
            const {topic, map} = canvas;
            this._shapes.set(topic.shape ?? (topic === map.root ? 'pill' : 'round'));
        });
    }

    _set(key, value) {
        if (this._canvas.topic[key] !== value)
            this._canvas.set(key, value);
    }

    _grid(all, make) {
        const grid = new Gtk.Grid({column_spacing: 6, row_spacing: 6});
        all.forEach((item, i) => grid.attach(make(item), i % IN_A_ROW, Math.floor(i / IN_A_ROW), 1, 1));
        return grid;
    }

    _swatch(colour) {
        const rgba = new Gdk.RGBA();
        rgba.parse(colour);
        const area = new Gtk.DrawingArea({content_width: 26, content_height: 26});
        area.set_draw_func((_a, cr, w, h) => {
            cr.setSourceRGB(rgba.red, rgba.green, rgba.blue);
            cr.arc(w / 2, h / 2, Math.min(w, h) / 2 - 1, 0, 2 * Math.PI);
            cr.fill();
            cr.$dispose();
        });
        const button = new Gtk.Button({child: area, css_classes: ['flat', 'colour'],
            tooltip_text: _(COLOUR_NAMES[COLOURS.indexOf(colour)])});
        button.connect('clicked', () => this._set('colour', colour));
        return button;
    }

    _sign(sign) {
        const button = new Gtk.Button({label: sign, css_classes: ['flat', 'sign']});
        button.connect('clicked', () => this._set('sign', sign));
        return button;
    }

    async _otherColour() {
        const now = new Gdk.RGBA(), {topic} = this._canvas;
        now.parse(topic.colour ?? COLOURS[0]);
        this.popover.popdown();
        let rgba;
        try {
            rgba = await new Gtk.ColorDialog({with_alpha: false}).choose_rgba(this._window, now, null);
        } catch {
            return; // (closed without choosing)
        }
        const hex = [rgba.red, rgba.green, rgba.blue].map(v => Math.round(v * 255).toString(16).padStart(2, '0'));
        this._canvas.set('colour', `#${hex.join('')}`, topic.id);
    }
}

/** All sticky notes, to put one in the map, or on the chosen topic. */
export class NotesPopover {
    /**
     * put(note, isOwn): note null for a new one; isOwn: as a topic of its own; canTakeOff(), takeOff(): the note of the
     * chosen topic
     */
    constructor(notesNow, put, canTakeOff, takeOff) {
        this._notes = notesNow;
        this._canTakeOff = canTakeOff;
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 10, margin_top: 6, margin_bottom: 6,
            margin_start: 6, margin_end: 6});
        this._isOwn = true;
        this._where = choices([[true, new Gtk.Label({label: _('As a new topic')}), null],
            [false, new Gtk.Label({label: _('On the chosen topic')}), null]], isOwn => (this._isOwn = isOwn));
        this._where.box.homogeneous = true;
        this._where.set(true);
        this._list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list']});
        this.popover = new Gtk.Popover({child: box});
        this._list.connect('row-activated', (_l, {note}) => {
            this.popover.popdown();
            put(note, this._isOwn);
        });
        const scrolled = new Gtk.ScrolledWindow({child: this._list, hscrollbar_policy: Gtk.PolicyType.NEVER,
            propagate_natural_height: true, max_content_height: 320, width_request: 300});
        this._off = new Gtk.Button({label: _('Take the note off this topic')});
        this._off.connect('clicked', () => {
            this.popover.popdown();
            takeOff();
        });
        [title(_('Sticky notes')), this._where.box, scrolled, this._off].forEach(child => box.append(child));
        this.popover.connect('map', () => this._fill());
    }

    _fill() {
        this._off.visible = this._canTakeOff();
        this._list.remove_all();
        this._list.append(this._row(null));
        this._notes().forEach(note => this._list.append(this._row(note)));
    }

    _row(note) {
        const line = new Gtk.Box({spacing: 10, margin_top: 8, margin_bottom: 8, margin_start: 10, margin_end: 10});
        if (note) {
            const rgba = new Gdk.RGBA();
            rgba.parse(colourNamed(note.colour)[1]);
            const paper = new Gtk.DrawingArea({content_width: 16, content_height: 16, valign: Gtk.Align.CENTER});
            paper.set_draw_func((_a, cr, w, h) => {
                cr.setSourceRGB(rgba.red, rgba.green, rgba.blue);
                cr.rectangle(0, 0, w, h);
                cr.fill();
                cr.$dispose();
            });
            line.append(paper);
        } else {
            line.append(new Gtk.Image({icon_name: 'list-add-symbolic'}));
        }
        const {title: name, lines} = note ? noteWords(note) : {title: _('New sticky note'), lines: []};
        line.append(new Gtk.Label({label: name || lines[0] || _('Empty note'), ellipsize: 3, xalign: 0,
            max_width_chars: 32}));
        const row = new Gtk.ListBoxRow({child: line});
        row.note = note;
        return row;
    }
}
