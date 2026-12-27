// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a sticky note is made of, from top to bottom (noteEditor.js): lines, with a checkbox, a dot or a number before
// them or nothing, and tables.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {NoteField} from './noteField.js';
import {NoteTick} from './noteTick.js';

export const NoteLine = GObject.registerClass({
    Signals: {'ticked': {}},
}, class NoteLine extends St.BoxLayout {
    constructor(line) {
        super({style_class: 'dockster-note-line', x_expand: true});
        this.field = new NoteField(line);
        this.add_child(this.field);
        this.setKind(line.kind, line);
    }

    get fields() {
        return [this.field];
    }

    get kind() {
        return this._kind;
    }

    get look() {
        return this._sign?.look;
    }

    get content() {
        const {_kind: kind} = this;
        const box = kind === 'check' ? {look: this._sign.look, done: this._sign.checked} : {};
        return {kind, ...this.field.content, ...box};
    }

    setKind(kind, {look = 'tick', done = false} = {}) {
        this._kind = kind;
        this._sign?.destroy();
        this._sign = null;
        this.field.done = kind === 'check' && done;
        if (kind === 'check') {
            this._sign = new NoteTick(look, done);
            this._sign.connect('notify::checked', () => {
                this.field.done = this._sign.checked;
                this.emit('ticked');
            });
        } else if (kind !== 'plain') {
            this._sign = new St.Label({style_class: 'dockster-note-sign', text: '•'});
        }
        if (this._sign)
            this.insert_child_at_index(this._sign, 0);
        if (this._ink)
            this.paint(this._ink, this._font);
    }

    set number(number) {
        this._sign.text = `${number}.`;
    }

    set look(look) {
        this._sign.look = look;
    }

    paint(ink, font) {
        this._ink = ink;
        this._font = font;
        this.field.paint(ink, font);
        if (this._kind === 'check')
            this._sign.paint(ink);
    }
});

const EMPTY = {text: '', marks: []};

const NoteTable = GObject.registerClass(
class NoteTable extends St.BoxLayout {
    constructor({rows}) {
        super({style_class: 'dockster-note-table', orientation: Clutter.Orientation.VERTICAL, x_expand: true});
        rows.forEach(row => this._addRow(row));
    }

    get kind() {
        return 'table';
    }

    get _cells() {
        return this.get_children().map(row => row.get_children());
    }

    get fields() {
        return this._cells.flat().map(cell => cell.child);
    }

    get content() {
        return {kind: 'table', rows: this._cells.map(row => row.map(cell => cell.child.content))};
    }

    get size() {
        return [this._cells.length, this._cells[0].length];
    }

    _makeCell(content) {
        const cell = new St.Bin({
            style_class: 'dockster-note-cell',
            child: new NoteField(content),
            reactive: true,
            x_expand: true,
            x_align: Clutter.ActorAlign.FILL,
            y_align: Clutter.ActorAlign.FILL,
        });
        cell.connect('button-press-event', () => {
            cell.child.grab_key_focus();
            return Clutter.EVENT_STOP;
        });
        if (this._ink)
            cell.child.paint(this._ink, this._font);
        return cell;
    }

    _addRow(contents, at = -1) {
        const row = new St.BoxLayout({x_expand: true});
        row.layout_manager.homogeneous = true;
        contents.forEach(content => row.add_child(this._makeCell(content)));
        this.insert_child_at_index(row, at);
    }

    /** [row, column] of a cell */
    placeOf(field) {
        const row = this._cells.findIndex(cells => cells.some(cell => cell.child === field));
        return [row, this._cells[row].findIndex(cell => cell.child === field)];
    }

    /** The cell there, or the nearest. */
    cellAt(row, column) {
        const cells = this._cells[Math.min(row, this._cells.length - 1)];
        return cells[Math.min(column, cells.length - 1)].child;
    }

    addRow(at) {
        this._addRow(Array(this.size[1]).fill(EMPTY), at);
    }

    addColumn(at) {
        this.get_children().forEach(row => row.insert_child_at_index(this._makeCell(EMPTY), at));
    }

    removeRow(at) {
        this.get_child_at_index(at).destroy();
    }

    removeColumn(at) {
        this.get_children().forEach(row => row.get_child_at_index(at).destroy());
    }

    paint(ink, font) {
        this._ink = ink;
        this._font = font;
        this.fields.forEach(field => field.paint(ink, font));
    }
});

export const makeRow = line => line.kind === 'table' ? new NoteTable(line) : new NoteLine(line);

export const EMPTY_TABLE = {kind: 'table', rows: Array(3).fill(Array(2).fill(EMPTY))};
