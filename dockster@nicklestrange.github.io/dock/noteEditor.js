// SPDX-License-Identifier: GPL-2.0-or-later
//
// Writing in a sticky note: its lines and tables (noteRows.js) as one text, with a selection that can go over several
// of them, copy and paste, and undo. What the buttons under a note do (noteTools.js) is here too.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {PLAIN, plainLines, plainText} from '../shared/noteText.js';
import {NoteField} from './noteField.js';
import {EMPTY_TABLE, makeRow, NoteLine} from './noteRows.js';
import {holdsFocus} from './util.js';

const HISTORY = 100; // steps to undo
const MOST_LINES = 500, MOST_LETTERS = 50000; // in a note: with more, the desktop would stand still
const BURST_US = 1000000; // typing with no longer a pause is one step
const DOUBLE_MS = 400; // between two clicks
const {EVENT_PROPAGATE, EVENT_STOP, ModifierType} = Clutter;
const CLIPBOARD = St.ClipboardType.CLIPBOARD;
const ARROWS = {
    [Clutter.KEY_Left]: 'left', [Clutter.KEY_Right]: 'right', [Clutter.KEY_Up]: 'up', [Clutter.KEY_Down]: 'down',
    [Clutter.KEY_KP_Left]: 'left', [Clutter.KEY_KP_Right]: 'right', [Clutter.KEY_KP_Up]: 'up',
    [Clutter.KEY_KP_Down]: 'down',
};
const MOVES = [Clutter.KEY_Home, Clutter.KEY_End, Clutter.KEY_KP_Home, Clutter.KEY_KP_End, Clutter.KEY_Page_Up,
    Clutter.KEY_Page_Down];
const STYLE_KEYS = {b: 'b', i: 'i', u: 'u'};

let copied = null; // {text, lines}: what was copied last from a note, with its formatting

export const forgetCopied = () => (copied = null);

/** Signals: changed: what is written; moved: where the cursor is, or what is selected; full: not all that was to be
 * pasted fits */
export const NoteEditor = GObject.registerClass({
    Signals: {'changed': {}, 'moved': {}, 'full': {}},
}, class NoteEditor extends St.BoxLayout {
    constructor(lines) {
        super({
            style_class: 'dockster-note-editor',
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            reactive: true,
        });
        // a selection over several fields: {from, to}, each {field, at}, `to` being where the cursor is
        this._range = null;
        this._fill(lines);
        this._history = [this._state];
        this._step = 0;
        this.connect('style-changed', () => this._paint());
        // Before the text itself has it: Clutter's would keep the pointer to one line, and on GNOME 51 has shortcuts of
        // its own.
        this.connect('captured-event', (_a, event) => this._captured(event));
        this.connect('destroy', () => (this._pressed = null));
    }

    // ---- What is in it ----

    get lines() {
        return this.get_children().map(row => row.content);
    }

    get fields() {
        return this.get_children().flatMap(row => row.fields);
    }

    get isEmpty() {
        const [first, ...more] = this.get_children();
        return !more.length && first.kind === 'plain' && !first.field.length;
    }

    _rowOf(field) {
        return this.get_children().find(row => row.fields.includes(field));
    }

    _fill(lines) {
        this._letGo();
        this.destroy_all_children();
        (lines.length ? lines : [PLAIN]).forEach(line => this._insertRow(line, -1));
        this._field = this.fields[0];
        this._number();
    }

    /** What goes may not have the keyboard: that confuses GNOME's input method. */
    _letGo() {
        if (holdsFocus(this))
            this.grab_key_focus();
        this._range = null;
    }

    _insertRow(line, at) {
        const row = makeRow(line);
        this.insert_child_at_index(row, at);
        this._follow(row);
        if (row instanceof NoteLine)
            row.connect('ticked', () => this._changed());
        return row;
    }

    /** Also for what a table got since. */
    _follow(row) {
        for (const field of row.fields.filter(f => !f.followed)) {
            field.followed = true;
            field.connect('edited', () => this._changed({typing: true}));
            field.connect('moved', () => this.emit('moved'));
            field.connect('key-focus-in', () => {
                this._field = field;
                this.emit('moved');
            });
        }
        if (this._ink)
            row.paint(this._ink, this._font);
    }

    _number() {
        let number = 0;
        for (const row of this.get_children()) {
            number = row.kind === 'number' ? number + 1 : 0;
            if (number)
                row.number = number;
        }
    }

    set ink(ink) {
        this._ink = ink;
        this._paint();
    }

    _paint() {
        if (!this._ink || !this.get_stage())
            return;
        this._font = this.get_theme_node().get_font();
        this.get_children().forEach(row => row.paint(this._ink, this._font));
    }

    // ---- Undo ----

    get _state() {
        const fields = this.fields;
        return {lines: this.lines, field: Math.max(0, fields.indexOf(this._field)), at: this._field.at};
    }

    _changed({typing = false} = {}) {
        this._number();
        const now = GLib.get_monotonic_time();
        const goesOn = typing && now - (this._typedAt ?? 0) < BURST_US;
        this._typedAt = typing ? now : 0;
        this._history.length = this._step + 1;
        if (goesOn)
            this._history.pop();
        this._history.push(this._state);
        if (this._history.length > HISTORY)
            this._history.shift();
        this._step = this._history.length - 1;
        this.emit('changed');
        this.emit('moved');
    }

    get canUndo() {
        return this._step > 0;
    }

    undo(steps = 1) {
        const state = this._history[this._step - steps];
        if (!state)
            return;
        this._step -= steps;
        this._typedAt = 0;
        this._fill(state.lines);
        this._goTo(this.fields[state.field] ?? this.fields[0], state.at);
        this.emit('changed');
    }

    // ---- The cursor and the selection ----

    /** Types on where the cursor was. */
    focus() {
        this._field.grab_key_focus();
    }

    _goTo(field, at, selectTo = at) {
        this._field = field;
        this._select(null);
        field.grab_key_focus();
        field.select(at, selectTo);
    }

    /** The parts selected, first to last: [{field, from, to}]; just the cursor if nothing is. */
    get _parts() {
        const {_range: range} = this;
        if (!range) {
            const [from, to] = this._field.selected;
            return [{field: this._field, from, to}];
        }
        const fields = this.fields;
        const [a, b] = [range.from, range.to].map(({field, at}) => ({index: fields.indexOf(field), at}))
            .sort((one, other) => one.index - other.index || one.at - other.at);
        return fields.slice(a.index, b.index + 1).map((field, i, all) => ({
            field,
            from: i ? 0 : a.at,
            to: i < all.length - 1 ? field.length : b.at,
        }));
    }

    get hasSelection() {
        return this._parts.some(({from, to}) => to > from);
    }

    /** range: as this._range; within one field that is the field's own */
    _select(range) {
        this._range = range;
        if (range?.from.field === range?.to.field && range) {
            const {field, at} = range.from;
            this._range = null;
            this._field = field;
            if (!field.has_key_focus())
                field.grab_key_focus();
            field.set_selection(range.to.at, at);
        }
        const parts = this._range ? this._parts : [];
        for (const field of this.fields) {
            const part = parts.find(p => p.field === field);
            field.lit = part ? [part.from, part.to] : null;
        }
        if (this._range) {
            this._field = this._range.to.field;
            this._field.grab_key_focus();
            this._field.select(this._range.to.at);
        }
        this.emit('moved');
    }

    selectAll() {
        const fields = this.fields, last = fields.at(-1);
        this._field.grab_key_focus();
        this._select({from: {field: fields[0], at: 0}, to: {field: last, at: last.length}});
    }

    /** Where the cursor gets from there, also into the next field; null at the very end or start. */
    _next({field, at}, way) {
        const fields = this.fields;
        const index = fields.indexOf(field);
        const before = fields[index - 1];
        const after = fields[index + 1];
        if (way === 'left')
            return at > 0 ? {field, at: at - 1} : before ? {field: before, at: before.length} : null;
        if (way === 'right')
            return at < field.length ? {field, at: at + 1} : after ? {field: after, at: 0} : null;
        const [, x, y, height] = field.position_to_coords(at), down = way === 'down';
        const there = down ? y + height * 1.5 : y - height / 2;
        if (there > 0 && there < field.height)
            return {field, at: field.coords_to_position(x, there)};
        const next = down ? this._below(field) : this._above(field);
        if (!next)
            return null;
        const [left] = field.get_transformed_position();
        const [nextLeft] = next.get_transformed_position();
        return {field: next, at: next.coords_to_position(Math.max(0, x + left - nextLeft), down ? 2 : next.height - 2)};
    }

    /** In a table, the cell of the next row. */
    _below(field) {
        return this._vertical(field, 1);
    }

    _above(field) {
        return this._vertical(field, -1);
    }

    _vertical(field, step) {
        const rows = this.get_children(), row = this._rowOf(field);
        if (row.kind === 'table') {
            const [line, column] = row.placeOf(field), to = line + step;
            if (to >= 0 && to < row.size[0])
                return row.cellAt(to, column);
        }
        const next = rows[rows.indexOf(row) + step];
        return next ? next.fields.at(step > 0 ? 0 : -1) : null;
    }

    /** The place in the text nearest to one on the screen. */
    _placeAt(x, y) {
        const distance = field => {
            const [left, top] = field.get_transformed_position();
            const [width, height] = field.get_transformed_size();
            return [Math.max(top - y, y - top - height, 0), Math.max(left - x, x - left - width, 0)];
        };
        const [field] = this.fields.map(f => [f, distance(f)]).sort(([, a], [, b]) => a[0] - b[0] || a[1] - b[1])[0];
        const [, fx, fy] = field.transform_stage_point(x, y);
        const at = field.coords_to_position(Math.max(0, fx), Math.min(Math.max(1, fy), field.height - 1));
        return {field, at: at < 0 ? field.length : at};
    }

    /** A click below the text is meant for its end. */
    pressedAt(x, y) {
        const {field, at} = this._placeAt(x, y);
        this._goTo(field, at);
    }

    _captured(event) {
        const {EventType} = Clutter, focus = global.stage.key_focus;
        switch (event.type()) {
        case EventType.KEY_PRESS: // what is being composed with an input method comes first
            return focus instanceof NoteField && !focus.has_preedit() ? this._key(focus, event) : EVENT_PROPAGATE;
        case EventType.BUTTON_PRESS:
            return this._press(event);
        case EventType.MOTION:
            if (!this._pressed)
                return EVENT_PROPAGATE;
            this._select({from: this._pressed, to: this._placeAt(...event.get_coords())});
            return EVENT_STOP;
        case EventType.BUTTON_RELEASE:
            if (!this._pressed)
                return EVENT_PROPAGATE;
            this._pressed = null;
            return EVENT_STOP;
        default:
            return EVENT_PROPAGATE;
        }
    }

    /** Puts the cursor there; twice selects the word, three times the line. With Shift, all from where it was. */
    _press(event) {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY ||
            !(global.stage.get_event_actor(event) instanceof NoteField))
            return EVENT_PROPAGATE;
        const place = this._placeAt(...event.get_coords());
        const {field, at} = place;
        const last = this._click;
        const time = event.get_time();
        const again = last && last.field === field && Math.abs(last.at - at) < 2 && time - last.time < DOUBLE_MS;
        this._click = {field, at, time, count: again ? last.count % 3 + 1 : 1};
        if (this._click.count === 3) {
            this._goTo(field, field.length, 0);
        } else if (this._click.count === 2) {
            const [from, to] = field.wordAt(at);
            this._goTo(field, to, from);
        } else if (event.get_state() & ModifierType.SHIFT_MASK) {
            const bound = this._field.selection_bound < 0 ? this._field.length : this._field.selection_bound;
            this._select({from: this._range?.from ?? {field: this._field, at: bound}, to: place});
        } else {
            this._goTo(field, at);
            this._pressed = place;
        }
        return EVENT_STOP;
    }

    // ---- Keys ----

    _key(field, event) {
        const symbol = event.get_key_symbol();
        const state = event.get_state();
        const shift = Boolean(state & ModifierType.SHIFT_MASK);
        if (state & ModifierType.CONTROL_MASK)
            return this._shortcut(field,
                String.fromCodePoint(Clutter.keysym_to_unicode(symbol) || 32).toLowerCase(), shift);
        switch (symbol) {
        case Clutter.KEY_Return:
        case Clutter.KEY_KP_Enter:
        case Clutter.KEY_ISO_Enter:
            this._enter();
            return EVENT_STOP;
        case Clutter.KEY_BackSpace:
            return this._erase(-1);
        case Clutter.KEY_Delete:
        case Clutter.KEY_KP_Delete:
            return this._erase(1);
        case Clutter.KEY_Tab:
        case Clutter.KEY_ISO_Left_Tab:
            return this._tab(field, symbol === Clutter.KEY_ISO_Left_Tab || shift ? -1 : 1);
        }
        if (ARROWS[symbol])
            return this._arrow(field, ARROWS[symbol], shift);
        if (this._range && Clutter.keysym_to_unicode(symbol) >= 32)
            this._removeSelected(); // and what is typed takes its place
        else if (this._range && MOVES.includes(symbol))
            this._select(null);
        return EVENT_PROPAGATE;
    }

    _shortcut(field, key, shift) {
        if (STYLE_KEYS[key])
            this.toggle(STYLE_KEYS[key]);
        else if (key === 'a')
            this.selectAll();
        else if (key === 'c')
            this.copy();
        else if (key === 'x')
            this.cut();
        else if (key === 'v')
            this.paste();
        else if (key === 'z')
            this.undo(shift ? -1 : 1);
        else if (key === 'y')
            this.undo(-1);
        else
            return EVENT_PROPAGATE;
        return EVENT_STOP;
    }

    _arrow(field, way, shift) {
        const from = {field, at: field.at}, to = this._next(from, way);
        field.forgetNext();
        if (shift) {
            if (!this._range && (!to || to.field === field))
                return EVENT_PROPAGATE;
            if (to) {
                const bound = field.selection_bound < 0 ? field.length : field.selection_bound;
                this._select({from: this._range?.from ?? {field, at: bound}, to});
            }
            return EVENT_STOP;
        }
        if (this._range) {
            const parts = this._parts;
            const first = way === 'left' || way === 'up';
            const end = parts.at(first ? 0 : -1);
            this._goTo(end.field, first ? end.from : end.to);
            return EVENT_STOP;
        }
        const [start, end] = field.selected;
        if (!to || to.field === field || start !== end)
            return EVENT_PROPAGATE;
        this._goTo(to.field, to.at);
        return EVENT_STOP;
    }

    /** From cell to cell; behind the last there is a new row. Elsewhere Tab goes to the next button, as everywhere. */
    _tab(field, step) {
        const row = this._rowOf(field);
        if (row.kind !== 'table')
            return EVENT_PROPAGATE;
        const {fields} = row, to = fields.indexOf(field) + step;
        if (to === fields.length) {
            row.addRow(-1);
            this._follow(row);
            this._changed();
        }
        const next = row.fields[to];
        if (next)
            this._goTo(next, 0, next.length);
        return EVENT_STOP;
    }

    // ---- Changing what is written ----

    _enter() {
        this._removeSelected();
        const field = this._field, row = this._rowOf(field);
        if (row.kind === 'table') {
            const below = this._below(field);
            if (below)
                this._goTo(below, below.length);
            return;
        }
        if (row.kind !== 'plain' && !field.length) { // that ends a list
            row.setKind('plain');
        } else {
            const {at, length, style} = field, rest = field.part(at, length);
            field.replace(at, length);
            const next = this._insertRow({kind: row.kind, look: row.look, ...rest},
                this.get_children().indexOf(row) + 1);
            this._number();
            this._goTo(next.field, 0);
            next.field.styleNext(style);
        }
        this._changed();
    }

    /** way: -1 before the cursor, 1 behind it. Within a line Clutter does it. */
    _erase(way) {
        if (this._range) {
            this._removeSelected();
            this._changed();
            return EVENT_STOP;
        }
        const field = this._field, row = this._rowOf(field), [from, to] = field.selected;
        if (from !== to || from !== (way < 0 ? 0 : field.length))
            return EVENT_PROPAGATE;
        const rows = this.get_children(), other = rows[rows.indexOf(row) + way];
        if (row.kind === 'table')
            return EVENT_STOP;
        if (way < 0 && row.kind !== 'plain') {
            row.setKind('plain');
        } else if (!other) {
            return EVENT_STOP;
        } else if (other.kind === 'table') {
            const cell = other.fields.at(way < 0 ? -1 : 0);
            this._goTo(cell, way < 0 ? cell.length : 0);
            return EVENT_STOP;
        } else {
            this._join(...way < 0 ? [other, row] : [row, other]);
        }
        this._changed();
        return EVENT_STOP;
    }

    /** Two lines into one, with the cursor where they meet. */
    _join(first, second) {
        const at = first.field.length;
        first.field.replace(at, at, second.field.content);
        this._goTo(first.field, at);
        second.destroy();
    }

    _removeSelected() {
        const parts = this._parts;
        const [first] = parts;
        const last = parts.at(-1);
        const whole = this._range && parts.length === this.fields.length &&
            first.from === 0 && last.to === last.field.length;
        if (whole) {
            this._fill([PLAIN]);
            this._goTo(this.fields[0], 0);
            return;
        }
        const rows = this.get_children();
        const [one, other] = [first, last].map(part => this._rowOf(part.field));
        this._goTo(first.field, first.from);
        parts.filter(({from, to}) => to > from).forEach(({field, from, to}) => field.replace(from, to));
        rows.slice(rows.indexOf(one) + 1, Math.max(0, rows.indexOf(other))).forEach(row => row.destroy());
        if (one !== other && one.kind !== 'table' && other.kind !== 'table')
            this._join(one, other);
        this._goTo(first.field, first.from);
    }

    // ---- Copy and paste ----

    copy() {
        if (!this.hasSelection)
            return;
        const lines = this._parts.map(({field, from, to}) => {
            const row = this._rowOf(field);
            const whole = from === 0 && to === field.length && row.kind !== 'table';
            return {...whole && this._range ? row.content : PLAIN, ...field.part(from, to)};
        });
        copied = {text: plainText(lines), lines};
        St.Clipboard.get_default().set_text(CLIPBOARD, copied.text);
    }

    cut() {
        if (!this.hasSelection)
            return;
        this.copy();
        this._removeSelected();
        this._changed();
    }

    paste() {
        St.Clipboard.get_default().get_text(CLIPBOARD, (_c, text) => {
            if (text && this._field && this.get_stage())
                this.insert(text === copied?.text ? copied.lines : plainLines(text.replace(/\n$/, '')));
        });
    }

    /** As many of these lines as there is still room for. */
    _fitting(lines) {
        const rows = MOST_LINES - this.get_children().length + 1;
        let letters = MOST_LETTERS - plainText(this.lines).length;
        const fitting = lines.slice(0, Math.max(1, rows)).filter(line => (letters -= plainText([line]).length) >= 0);
        if (fitting.length < lines.length)
            this.emit('full');
        return fitting;
    }

    /** Lines, where the cursor is: the first goes into the line that is there. */
    insert(all) {
        this._removeSelected();
        const lines = this._fitting(all);
        if (!lines.length) {
            this._changed();
            return;
        }
        const field = this._field, row = this._rowOf(field), {at, length} = field;
        if (lines.length === 1 || row.kind === 'table') {
            const cell = lines.length === 1 ? lines[0] : {text: lines.map(line => line.text).join(' '), marks: []};
            field.replace(at, at, cell);
        } else {
            const rest = field.part(at, length);
            const [first, ...more] = lines;
            const start = this.get_children().indexOf(row) + 1;
            field.replace(at, length, first);
            if (at === 0 && row.kind === 'plain' && first.kind !== 'plain')
                row.setKind(first.kind, first);
            const kind = row.kind === 'plain' ? {} : {kind: row.kind, look: row.look};
            const last = more.map((line, i) =>
                this._insertRow({...line, ...line.kind === 'plain' ? kind : {}}, start + i)).at(-1);
            const end = last.field.length;
            last.field.replace(end, end, rest);
            this._goTo(last.field, end);
        }
        this._changed();
    }

    // ---- For the buttons ----

    /** What the buttons show: {style, kind, look} where the cursor is. */
    get now() {
        const [{field}] = this._parts, row = this._rowOf(field);
        return {style: field.style, kind: row.kind, look: row.look};
    }

    /** change: as a style; what is undefined in it goes. With nothing selected, it is for what is typed next. */
    setStyle(change) {
        const parts = this._parts.filter(({from, to}) => to > from);
        if (!parts.length) {
            this._field.styleNext(change);
            this.emit('moved');
            return;
        }
        parts.forEach(({field, from, to}) => field.restyle(from, to, change));
        this._changed();
    }

    /** One of b, i, u, s: off if all that is selected has it. */
    toggle(key) {
        const parts = this._parts.filter(({from, to}) => to > from);
        const styles = parts.length
            ? parts.flatMap(({field, from, to}) => field.stylesIn(from, to))
            : [this._field.style];
        this.setStyle({[key]: styles.every(style => style[key]) ? undefined : true});
    }

    /** Off again if all the lines selected are that already. */
    setKind(kind, look) {
        const rows = [...new Set(this._parts.map(({field}) => this._rowOf(field)))].filter(row => row.kind !== 'table');
        const all = rows.every(row => row.kind === kind);
        rows.filter(row => all || row.kind !== kind).forEach(row => row.setKind(all ? 'plain' : kind, {look}));
        this._changed();
    }

    /** Another picture in the checkboxes of the lines selected. */
    setLook(look) {
        this._parts.map(({field}) => this._rowOf(field)).filter(row => row.kind === 'check')
            .forEach(row => (row.look = look));
        this._changed();
    }

    /** Under the line with the cursor, or in its place if there is nothing in it. */
    addTable() {
        const parts = this._parts;
        const row = this._rowOf(parts.at(-1).field);
        const at = this.get_children().indexOf(row) + 1;
        const table = this._insertRow(EMPTY_TABLE, at);
        if (this.get_last_child() === table)
            this._insertRow(PLAIN, -1); // to go on writing
        this._goTo(table.fields[0], 0);
        if (row.kind === 'plain' && !row.field.length)
            row.destroy();
        this._changed();
    }

    /** what: 'row' or 'column' */
    addToTable(what) {
        const table = this._rowOf(this._field), [row, column] = table.placeOf(this._field);
        if (what === 'row')
            table.addRow(row + 1);
        else
            table.addColumn(column + 1);
        this._follow(table);
        this._goTo(what === 'row' ? table.cellAt(row + 1, column) : table.cellAt(row, column + 1), 0);
        this._changed();
    }

    /** what: 'row', 'column' or 'table'. A table's last row or column goes with it. */
    removeFromTable(what) {
        const table = this._rowOf(this._field);
        const [row, column] = table.placeOf(this._field);
        const [rows, columns] = table.size;
        this._letGo();
        if (what === 'table' || (what === 'row' ? rows : columns) === 1) {
            const at = this.get_children().indexOf(table);
            table.destroy();
            const next = this.get_child_at_index(at) ?? this._insertRow(PLAIN, -1);
            this._goTo(next.fields[0], 0);
        } else {
            if (what === 'row')
                table.removeRow(row);
            else
                table.removeColumn(column);
            const cell = table.cellAt(row, column);
            this._goTo(cell, cell.length);
        }
        this._changed();
    }
});
