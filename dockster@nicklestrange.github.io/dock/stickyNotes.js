// SPDX-License-Identifier: GPL-2.0-or-later
//
// The sticky notes, wherever they are: on the board (noteBoard.js), or each by itself on the desktop, behind the
// windows. Neither keeps anything else from being used. A note on the desktop has its place in `desktop`: {connector,
// x, y, width, height}, in px of CSS from the corner of that display.
//
// Both are among the windows, not above them. The board is in front until a window is used, as a window would be.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_, n_} from '../shared/language.js';
import {widgetInUse} from '../shared/layout.js';
import {randomColour} from '../shared/noteColours.js';
import {PLAIN} from '../shared/noteText.js';
import {button} from './controls.js';
import {Floating} from './floating.js';
import {NOTE_SIZE, NoteBoard} from './noteBoard.js';
import {NoteCard} from './noteCard.js';
import {setReading} from './reading.js';
import {holdsFocus, scaleFactor} from './util.js';

const UNDO_MS = 8000;
const SMALLEST = [200, 170]; // px, of a note on the desktop
const GAP = 16;
const BOARD = [0.6, 0.72]; // of the display, at first

const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inside = ({x, y}, box) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;

export class StickyNotes {
    constructor(docks) {
        this.notes = docks.notes;
        this.docks = docks;
        this._settings = docks.settings;
        this._onDesktop = new Map(); // note: its Floating
        this._board = null;
        this._inFront = false; // the board
        this._toFocus = null;
        this._layer = new St.Widget({layout_manager: new Clutter.FixedLayout()});
        global.window_group.add_child(this._layer);
        setReading(this._layer);
        this._layer.connect('destroy', () => { // at logout there is nothing else
            this._stop();
            this._layer = null;
        });
        this._unlisten = this.notes.listen(() => this._sync());
        this._settings.connectObject('changed::show-notes', () => this._sync(), 'changed::radial-widgets',
            () => this._sync(), 'changed::desktop-items', () => this._sync(), this);
        global.display.connectObject(
            'restacked', () => this._restack(),
            'workareas-changed', () => this.place(),
            'notify::focus-window', () => this._followFocus(), this);
        global.stage.connectObject('notify::key-focus', () => this._followFocus(), this);
        this._sync();
    }

    get inUse() {
        return widgetInUse(this._settings, 'show-notes');
    }

    /** What is on the desktop is in there, also the mind maps (mindDesktop.js). */
    get layer() {
        return this._layer;
    }

    get board() {
        return this._board;
    }

    /** The one on the desktop. */
    onDesktop(note) {
        return this._onDesktop.get(note) ?? null;
    }

    // ---- The notes ----

    /** desktop: on that display's desktop, not on the board. A new one is first, so that it is in view. */
    add({desktop = null, title = ''} = {}) {
        const {items, ready} = this.notes;
        if (!ready) // still being read: it would be gone then
            return null;
        const note = {id: GLib.uuid_string_random(), title, lines: [PLAIN], colour: randomColour(items[0]?.colour)};
        if (desktop !== null)
            note.desktop = this._freePlace(desktop);
        items.unshift(note);
        this.notes.changed();
        this._focusOn(this._board?.showCard(note) ?? this.onDesktop(note).card.title);
        return note;
    }

    remove(notes) {
        if (!notes.length)
            return;
        const places = this.notes.items.map((note, at) => ({note, at})).filter(({note}) => notes.includes(note));
        const box = this.onDesktop(notes[0])?.box;
        this.notes.items = this.notes.items.filter(note => !notes.includes(note));
        this._board?.stopSelecting();
        this.notes.changed();
        this._offerUndo(n_('Note deleted', '{count} notes deleted', notes.length), box, () => {
            places.forEach(({note, at}) => this.notes.items.splice(at, 0, note));
            this.notes.changed();
        });
    }

    /** From the board to the desktop. box: where, on the stage; if it doesn't matter, where there is room */
    stick(note, box = null) {
        note.desktop = box ? this._placeFor(box) : this._freePlace(this._monitorOf(this._board.box));
        this.notes.changed();
        const hidden = global.display.focus_window ||
            global.get_window_actors().some(actor => !actor.meta_window.minimized &&
                actor.visible && overlap(actor.meta_window.get_frame_rect(), this.onDesktop(note).box));
        this._offerUndo(hidden ? _('It’s on the desktop, behind your windows') : _('It’s on the desktop now'), null,
            () => this.bringBack([note]));
    }

    bringBack(notes) {
        this._forgetUndo();
        notes.forEach(note => delete note.desktop);
        this.notes.changed();
    }

    /** A card of the board was let go: at {x, y}, with its corner at {left, top}. */
    dropped(note, {x, y, left, top}) {
        if (this._board && inside({x, y}, this._board.box))
            return;
        const [width, height] = NOTE_SIZE.map(size => size * scaleFactor());
        const {index} = this._monitorAt(x, y);
        const room = Main.layoutManager.getWorkAreaForMonitor(index);
        const near = (at, start, length, size) => Math.max(start, Math.min(at, start + length - size));
        this.stick(note, {
            x: near(left, room.x, room.width, width),
            y: near(top, room.y, room.height, height),
            width,
            height,
        });
    }

    /** The user is done writing in it. */
    leave(card) {
        if (this._board && (this._inFront || this._board.contains(card)))
            this._board.grab_key_focus();
        else
            global.stage.set_key_focus(null);
    }

    // ---- Undo ----

    /** For a while. box: of the note on the desktop it is about; otherwise it shows on the board */
    _offerUndo(text, box, undo) {
        this._forgetUndo();
        if (!box && !this._board)
            return;
        const bar = new St.BoxLayout({
            style_class: 'dockster-notes-undo',
            x_align: Clutter.ActorAlign.CENTER,
            reactive: true,
        });
        bar.add_child(new St.Label({text, y_align: Clutter.ActorAlign.CENTER}));
        bar.add_child(button(_('Undo'), null, () => {
            this._forgetUndo();
            undo();
        }));
        if (box) {
            bar.add_style_class_name('dockster-notes-undo-desktop');
            bar.set_position(box.x, box.y);
            this._layer.add_child(bar);
        } else {
            this._board.panel.add_child(bar);
        }
        bar.connect('destroy', () => {
            GLib.Source.remove(this._undoId);
            this._undoId = 0;
            this._undoBar = null;
        });
        this._undoBar = bar;
        this._undoId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, UNDO_MS, () => {
            this._forgetUndo();
            return GLib.SOURCE_CONTINUE; // (gone already)
        });
    }

    get undoBar() {
        return this._undoBar ?? null;
    }

    _forgetUndo() {
        this._undoBar?.destroy();
    }

    // ---- The board ----

    /** On this display (its index), in front. */
    openBoard(monitorIndex) {
        Main.overview.hide();
        this._layerInFront = false;
        const area = Main.layoutManager.getWorkAreaForMonitor(monitorIndex);
        if (this._board) {
            if (this._monitorOf(this._board.box).index !== monitorIndex)
                this._board.put(this._usualBox(area), area);
            this._setFront(true);
            this._focusOn(this._board);
            return this._board;
        }
        const board = new NoteBoard(this, (x, y) => this._roomAt(x, y));
        this._board = board;
        global.window_group.add_child(board);
        setReading(board);
        const [x, y, width, height] = this._settings.get_value('notes-window').deepUnpack().map(v => v * scaleFactor());
        board.put(width ? {x: area.x + x, y: area.y + y, width, height} : this._usualBox(area), area);
        board.connect('placed', () => {
            const {box} = board, room = this._roomAt(box.x + box.width / 2, box.y + box.height / 2);
            const numbers = [box.x - room.x, box.y - room.y, box.width,
                box.height].map(v => Math.round(v / scaleFactor()));
            this._settings.set_value('notes-window', new GLib.Variant('(iiii)', numbers));
        });
        board.connect('captured-event', (_a, event) => {
            if (event.type() === Clutter.EventType.BUTTON_PRESS) {
                this._setFront(true);
                // The window that was in use isn't now: it comes in front again when it is clicked.
                if (!holdsFocus(board))
                    board.grab_key_focus();
            }
            return Clutter.EVENT_PROPAGATE;
        });
        board.connect('closed', () => {
            this._board = null;
            this.notes.save();
        });
        board.connect('destroy', () => {
            if (this._board === board)
                this._board = null;
        });
        this._setFront(true);
        board.open();
        this._focusOn(board);
        return board;
    }

    /** Brings the note with this id in front, wherever it is; false if it can't. */
    show(id) {
        const note = this.notes.items.find(item => item.id === id), floating = note && this.onDesktop(note);
        if (!note || !this.inUse)
            return false;
        Main.overview.hide();
        if (floating) {
            this._layer.set_child_above_sibling(floating, null);
            this._layerInFront = true;
            this._setFront(false);
            this._focusOn(floating.card.title);
        } else {
            const board = this.openBoard(this._board ? this._monitorOf(this._board.box).index
                : Main.layoutManager.primaryIndex);
            this._focusOn(board.cardOf(note).title);
        }
        return true;
    }

    /** What a click on the widget does. */
    toggleBoard(monitorIndex) {
        if (this._board && this._inFront && this._monitorOf(this._board.box).index === monitorIndex &&
            !Main.overview.visible) {
            this._board.close();
            return null;
        }
        return this.openBoard(monitorIndex);
    }

    _usualBox(area) {
        const [width, height] = [area.width * BOARD[0], area.height * BOARD[1]];
        return {x: area.x + (area.width - width) / 2, y: area.y + (area.height - height) / 2, width, height};
    }

    /** Gives it the keyboard; not at once, as a menu this was chosen from has yet to let go of it. */
    _focusOn(actor) {
        this._toFocus = actor;
        this._followFocus();
    }

    /**
     * A window has the keyboard: it is in use. Not at once: between a menu and what it was opened from, nothing has it.
     */
    _followFocus() {
        this._focusId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._focusId = 0;
            const {_toFocus: actor} = this;
            this._toFocus = null;
            if (actor?.get_stage())
                actor.grab_key_focus();
            else if ((this._inFront || this._layerInFront) && global.display.focus_window && !global.stage.key_focus) {
                this._layerInFront = false;
                this._setFront(false);
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _setFront(on) {
        this._inFront = on;
        this._restack();
    }

    /** The notes on the desktop above what else is there; the board above them, or above all windows. */
    _restack() {
        const group = global.window_group;
        const below = this.docks.desktop.layer;
        const {_layer: layer, _board: board} = this;
        if (!layer || !below)
            return;
        if (this._layerInFront) { // until a window is used
            if (group.get_last_child() !== layer)
                group.set_child_above_sibling(layer, null);
            return;
        }
        if (below.get_next_sibling() !== layer)
            group.set_child_above_sibling(layer, below);
        if (!board)
            return;
        if (this._inFront && group.get_last_child() !== board)
            group.set_child_above_sibling(board, null);
        else if (!this._inFront && layer.get_next_sibling() !== board)
            group.set_child_above_sibling(board, layer);
    }

    // ---- On the desktop ----

    _sync() {
        const on = this.inUse;
        if (!on)
            this._board?.close();
        const wanted = on ? this.notes.items.filter(note => note.desktop) : [];
        for (const [note, floating] of this._onDesktop) {
            if (wanted.includes(note))
                continue;
            if (holdsFocus(floating))
                global.stage.set_key_focus(null);
            this._onDesktop.delete(note);
            floating.destroy();
        }
        for (const note of wanted.filter(n => !this._onDesktop.has(n)))
            this._onDesktop.set(note, this._makeFloating(note));
        this.place();
        this._board?.sync();
    }

    _makeFloating(note) {
        const card = new NoteCard(this, note);
        const floating = new Floating(card, {
            room: (x, y) => this._roomAt(x, y),
            smallest: SMALLEST,
            allowed: () => !this._settings.get_boolean('locked'),
        });
        floating.card = card;
        floating.moveBy(card.header);
        floating.connect('placed', (_f, moved) => {
            const [x, y] = global.get_pointer();
            if (moved && this._board && this._inFront && inside({x, y}, this._board.box)) {
                this.bringBack([note]);
                return;
            }
            note.desktop = this._placeFor(floating.box) ?? note.desktop;
            this.notes.changed({quietly: true});
        });
        // The one in use is on top of the others.
        floating.connect('captured-event', (_a, event) => {
            if (event.type() === Clutter.EventType.BUTTON_PRESS && this._layer.get_last_child() !== floating)
                this._layer.set_child_above_sibling(floating, null);
            return Clutter.EVENT_PROPAGATE;
        });
        floating.connect('key-press-event', (_a, event) => {
            if (event.get_key_symbol() !== Clutter.KEY_Escape)
                return Clutter.EVENT_PROPAGATE;
            this.leave(card);
            return Clutter.EVENT_STOP;
        });
        this._layer.add_child(floating);
        return floating;
    }

    /**
     * Each where it belongs, but always where it can be reached. Those of a display that isn't there are on the main
     * one.
     */
    place() {
        const {primaryMonitor} = Main.layoutManager, scale = scaleFactor();
        if (!primaryMonitor)
            return;
        for (const [{desktop: {connector, x, y, width, height}}, floating] of this._onDesktop) {
            const index = this.docks.connected.find(display => display.connector === connector)?.index ??
                primaryMonitor.index;
            const m = Main.layoutManager.monitors[index];
            floating.put({x: m.x + x * scale, y: m.y + y * scale, width: width * scale, height: height * scale},
                Main.layoutManager.getWorkAreaForMonitor(index));
        }
        this._board?.put(this._board.box);
        this._restack();
    }

    _monitorAt(x, y) {
        const {monitors, primaryMonitor} = Main.layoutManager;
        return monitors.find(m => inside({x, y}, m)) ?? primaryMonitor;
    }

    _monitorOf(box) {
        return this._monitorAt(box.x + box.width / 2, box.y + box.height / 2);
    }

    _roomAt(x, y) {
        return Main.layoutManager.getWorkAreaForMonitor(this._monitorAt(x, y).index);
    }

    /** As a note keeps it; null while no display is connected. */
    _placeFor(box) {
        const m = this._monitorOf(box);
        const connector = this.docks.connected.find(display => display.index === m?.index)?.connector;
        if (!connector)
            return null;
        const [x, y, width, height] = [box.x - m.x, box.y - m.y, box.width,
            box.height].map(v => Math.round(v / scaleFactor()));
        return {connector, x, y, width, height};
    }

    /** From the top right, the first place that isn't on another note, nor under the board if there is one. */
    _freePlace({index}) {
        const room = Main.layoutManager.getWorkAreaForMonitor(index);
        const scale = scaleFactor();
        const gap = GAP * scale;
        const [width, height] = NOTE_SIZE.map(size => size * scale), places = [];
        for (let x = room.x + room.width - width - gap; x >= room.x; x -= width + gap) {
            for (let y = room.y + gap; y + height <= room.y + room.height; y += height + gap)
                places.push({x, y, width, height});
        }
        const others = [...this._onDesktop.values()].map(floating => floating.box);
        const free = places.filter(place => !others.some(box => overlap(place, box)));
        const box = free.find(place => !this._board || !overlap(place, this._board.box)) ?? free[0] ?? places[0] ??
            {x: room.x, y: room.y, width, height};
        return this._placeFor(box);
    }

    // ----

    /** Everything listened to or waiting. */
    _stop() {
        this._forgetUndo();
        if (this._focusId)
            GLib.Source.remove(this._focusId);
        this._focusId = 0;
        this._unlisten();
        this._settings.disconnectObject(this);
        global.display.disconnectObject(this);
        global.stage.disconnectObject(this);
    }

    destroy() {
        this._board?.destroy();
        this._layer?.destroy();
    }
}
