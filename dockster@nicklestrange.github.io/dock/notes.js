// SPDX-License-Identifier: GPL-2.0-or-later
//
// Sticky notes. On the dock they are together under one icon, as the apps of an app folder are, with the first four
// showing. A click lays all of them out over most of that display (overlay.js), to read, write, add, colour and remove.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as ShellEntry from 'resource:///org/gnome/shell/ui/shellEntry.js';

import {colourNamed, NOTE_COLOURS, randomColour} from '../shared/noteColours.js';
import {button, symbolic} from './controls.js';
import {Overlay} from './overlay.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {DockWidget} from './widget.js';

const [WIDTH, HEIGHT, GAP] = [270, 250, 16]; // of a note, px
const UNDO_MS = 8000;

/** Copy and paste for a text of more than one line. GNOME's own menu for entries opens with Enter there, on GNOME 51. */
class TextMenu extends PopupMenu.PopupMenu {
    /** source: a parent of the entry that isn't reactive, so that no key opens it */
    constructor(source, entry) {
        super(source, 0, St.Side.TOP);
        const {clutter_text: text} = entry, clipboard = St.Clipboard.get_default(), type = St.ClipboardType.CLIPBOARD;
        const copy = this.addAction('Copy', () => clipboard.set_text(type, text.get_selection()));
        this.addAction('Paste', () => clipboard.get_text(type, (_c, pasted) => {
            if (!pasted)
                return;
            text.delete_selection();
            text.insert_text(pasted, text.cursor_position);
        }));
        this.addAction('Select All', () => text.set_selection(0, -1));
        this.actor.hide();
        Main.uiGroup.add_child(this.actor);
        this._manager = new PopupMenu.PopupMenuManager(entry);
        this._manager.addMenu(this);
        const click = new Clutter.ClickGesture({recognize_on_press: true, required_button: Clutter.BUTTON_SECONDARY});
        click.connect('recognize', () => {
            const [, x] = source.transform_stage_point(click.get_coords_abs().x, 0);
            copy.setSensitive(Boolean(text.get_selection()));
            this.setSourceAlignment(x / source.width);
            this.open();
        });
        entry.add_action_full('dockster-menu', Clutter.EventPhase.CAPTURE, click);
        entry.connect('destroy', () => this.destroy());
    }
}

/** One note, to write on. */
const NoteCard = GObject.registerClass(
class NoteCard extends St.BoxLayout {
    constructor(board, note) {
        super({style_class: 'dockster-note', orientation: Clutter.Orientation.VERTICAL, reactive: true,
            width: WIDTH * scaleFactor(), height: HEIGHT * scaleFactor()});
        this.note = note;
        this._board = board;

        const header = new St.BoxLayout({style_class: 'dockster-note-header'});
        this.title = new St.Entry({text: note.title, hint_text: 'Title', style_class: 'dockster-note-title', x_expand: true, can_focus: true});
        this.title.clutter_text.connect('text-changed', () => this._write('title', this.title.text));
        this.title.clutter_text.connect('activate', () => this.text.grab_key_focus());
        ShellEntry.addContextMenu(this.title);
        this._tick = new St.Button({style_class: 'dockster-note-tool', toggle_mode: true, can_focus: true, accessible_name: 'Select note',
            child: symbolic('checkbox')});
        this._tick.connect('notify::checked', () => {
            this._tick.child.icon_name = this._tick.checked ? 'checkbox-checked-symbolic' : 'checkbox-symbolic';
            toggleStyleClass(this, 'dockster-note-selected', this._tick.checked);
            board.syncSelection();
        });
        const remove = new St.Button({style_class: 'dockster-note-tool', can_focus: true, accessible_name: 'Delete note', child: symbolic('user-trash')});
        remove.connect('clicked', () => board.remove([note]));
        this._remove = remove;
        header.add_child(this.title);
        header.add_child(remove);
        header.add_child(this._tick);

        this.text = new St.Entry({text: note.text, hint_text: 'Write something…', style_class: 'dockster-note-text', x_expand: true, can_focus: true});
        const {clutter_text: text} = this.text;
        text.set({single_line_mode: false, activatable: false, line_wrap: true, line_wrap_mode: Pango.WrapMode.WORD_CHAR,
            y_align: Clutter.ActorAlign.START, y_expand: true});
        this.text.y_align = Clutter.ActorAlign.START;
        text.connect('text-changed', () => this._write('text', this.text.text));
        // GNOME 51 doesn't start a new line with Enter by itself.
        this.text.connect('key-press-event', (_a, event) => {
            if (![Clutter.KEY_Return, Clutter.KEY_KP_Enter].includes(event.get_key_symbol()))
                return Clutter.EVENT_PROPAGATE;
            text.delete_selection();
            text.insert_text('\n', text.cursor_position);
            return Clutter.EVENT_STOP;
        });
        const page = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, y_align: Clutter.ActorAlign.START});
        page.add_child(this.text);
        this._menu = new TextMenu(page, this.text);
        this._scroll = new St.ScrollView({child: page, hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true, x_expand: true, y_expand: true, reactive: true});
        // A click below the text is meant for it too.
        this._scroll.connect('button-press-event', () => {
            this.text.grab_key_focus();
            return Clutter.EVENT_PROPAGATE;
        });

        this._colours = new St.BoxLayout({style_class: 'dockster-note-colours'});
        for (const [name, paper] of NOTE_COLOURS) {
            const swatch = new St.Button({style_class: 'dockster-note-swatch', style: `background-color: ${paper};`, can_focus: true,
                accessible_name: `Make it ${name}`});
            swatch.connect('clicked', () => {
                this._write('colour', name);
                this._paint();
            });
            this._colours.add_child(swatch);
        }
        this.add_child(header);
        this.add_child(this._scroll);
        this.add_child(this._colours);
        this._paint();
        this.selecting = false;
    }

    _write(key, value) {
        if (this.note[key] === value)
            return;
        this.note[key] = value;
        this._board.notes.changed({quietly: true});
    }

    _paint() {
        const [name, paper, ink] = colourNamed(this.note.colour);
        this.set_style(`background-color: ${paper}; color: ${ink};`);
        for (const entry of [this.title, this.text])
            entry.set_style(`color: ${ink}; caret-color: ${ink};`);
        this._colours.get_children().forEach((swatch, i) => toggleStyleClass(swatch, 'dockster-note-swatch-chosen', NOTE_COLOURS[i][0] === name));
    }

    get selected() {
        return this._tick.checked;
    }

    set selecting(on) {
        this._tick.visible = on;
        this._remove.visible = !on;
        if (!on)
            this._tick.checked = false;
    }

    set selected(on) {
        this._tick.checked = on;
    }
});

/** All the notes, over one display. */
const Board = GObject.registerClass(
class Board extends Overlay {
    constructor(notes, monitor) {
        super(monitor, {name: 'Sticky Notes', styleClass: 'dockster-notes'});
        this.notes = notes;
        this._removed = null;
        this._header = new St.BoxLayout({style_class: 'dockster-notes-header'});
        this._title = new St.Label({style_class: 'dockster-notes-title', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this._add = button('New Note', 'list-add', () => this.add(), 'dockster-suggested');
        this._select = button('Select', 'object-select', () => this._setSelecting(!this._selecting));
        this._all = button('Select All', null, () => this.cards.forEach(card => (card.selected = true)));
        this._delete = button('Delete', 'user-trash', () => this.remove(this.cards.filter(c => c.selected).map(c => c.note)), 'dockster-destructive');
        const close = new St.Button({style_class: 'dockster-round-button', child: symbolic('window-close'), can_focus: true, accessible_name: 'Close'});
        close.connect('clicked', () => this.close());
        for (const child of [this._title, this._all, this._delete, this._select, this._add, close])
            this._header.add_child(child);

        this._grid = new St.Widget({x_expand: true, layout_manager: new Clutter.FlowLayout({orientation: Clutter.Orientation.HORIZONTAL,
            column_spacing: GAP * scaleFactor(), row_spacing: GAP * scaleFactor(), homogeneous: true})});
        this._empty = new St.BoxLayout({style_class: 'dockster-notes-empty', orientation: Clutter.Orientation.VERTICAL,
            x_expand: true, y_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this._empty.add_child(symbolic('document-edit', 64));
        this._empty.add_child(new St.Label({text: 'No notes yet', style_class: 'dockster-notes-title', x_align: Clutter.ActorAlign.CENTER}));
        this._empty.add_child(new St.Label({text: 'Choose “New Note” to write your first one.', x_align: Clutter.ActorAlign.CENTER}));
        this._scroll = new St.ScrollView({child: new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, x_expand: true}),
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, overlay_scrollbars: true,
            x_expand: true, y_expand: true});
        this._scroll.child.add_child(this._grid);
        this._undo = new St.BoxLayout({style_class: 'dockster-notes-undo', x_align: Clutter.ActorAlign.CENTER, visible: false});
        this._undoText = new St.Label({y_align: Clutter.ActorAlign.CENTER});
        this._undo.add_child(this._undoText);
        this._undo.add_child(button('Undo', null, () => this._putBack()));
        for (const child of [this._header, this._scroll, this._empty, this._undo])
            this.panel.add_child(child);

        for (const note of notes.items)
            this._grid.add_child(new NoteCard(this, note));
        this._setSelecting(false);
        this.connect('destroy', () => this._forgetUndo());
    }

    get cards() {
        return this._grid.get_children();
    }

    _sync() {
        const count = this.notes.items.length;
        this._title.text = count ? `Sticky Notes (${count})` : 'Sticky Notes';
        this._empty.visible = !count;
        this._scroll.visible = count > 0;
        this._select.visible = count > 0;
        this.syncSelection();
    }

    syncSelection() {
        const count = this._selecting ? this.cards.filter(card => card.selected).length : 0;
        this._delete.visible = count > 0;
        this._delete.setLabel(count === 1 ? 'Delete 1 Note' : `Delete ${count} Notes`);
        this._all.visible = Boolean(this._selecting) && count < this.cards.length;
    }

    _setSelecting(on) {
        this._selecting = on;
        this._select.setLabel(on ? 'Done' : 'Select');
        this._add.visible = !on;
        this.cards.forEach(card => (card.selecting = on));
        this._sync();
    }

    /** A new one is first, so that it is in view. */
    add() {
        const {items} = this.notes;
        const note = {id: GLib.uuid_string_random(), title: '', text: '', colour: randomColour(items[0]?.colour)};
        items.unshift(note);
        const card = new NoteCard(this, note);
        this._grid.insert_child_at_index(card, 0);
        this._sync();
        this._scroll.vadjustment.value = 0;
        card.title.grab_key_focus();
        this.notes.changed();
        return card;
    }

    remove(notes) {
        if (!notes.length)
            return;
        this._forgetUndo();
        this._removed = this.notes.items.map((note, at) => ({note, at})).filter(({note}) => notes.includes(note));
        this.notes.items = this.notes.items.filter(note => !notes.includes(note));
        this.grab_key_focus(); // a card that goes while it is being typed in confuses GNOME's input method
        this.cards.filter(card => notes.includes(card.note)).forEach(card => card.destroy());
        this._setSelecting(false);
        this.notes.changed();
        this._undoText.text = notes.length === 1 ? 'Note deleted' : `${notes.length} notes deleted`;
        this._undo.show();
        this._undoId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, UNDO_MS, () => {
            this._undoId = 0;
            this._forgetUndo();
            return GLib.SOURCE_REMOVE;
        });
    }

    _putBack() {
        const removed = this._removed;
        this._forgetUndo();
        for (const {note, at} of removed) {
            this.notes.items.splice(at, 0, note);
            this._grid.insert_child_at_index(new NoteCard(this, note), at);
        }
        this._sync();
        this.notes.changed();
    }

    _forgetUndo() {
        this._removed = null;
        if (this._undoId) {
            GLib.Source.remove(this._undoId);
            this._undoId = 0;
        }
        this._undo.hide();
    }
});

export const NotesWidget = GObject.registerClass(
class NotesWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this._unlisten = dock.docks.notes.listen(() => this.refresh());
        this.refresh();
    }

    get labelText() {
        const count = this.dock.docks.notes.items.length;
        return `Sticky Notes${count ? ` (${count})` : ''}`;
    }

    /** A tile with the first four, as an app folder's; one yellow note while there are none. */
    makePicture(size) {
        const scale = scaleFactor(), notes = this.dock.docks.notes.items.slice(0, 4);
        const picture = new St.Widget({width: size * scale, height: size * scale});
        const paper = (colour, x, y, side) => {
            const [, back, ink] = colourNamed(colour);
            const note = new St.Widget({style: `background-color: ${back}; border-radius: ${Math.round(side * 0.14)}px;`,
                x: Math.round(x * scale), y: Math.round(y * scale), width: Math.round(side * scale), height: Math.round(side * scale)});
            [0.28, 0.5, 0.72].forEach((at, i) => note.add_child(new St.Widget({
                style: `background-color: ${ink}; border-radius: 1px;`, opacity: 130,
                x: Math.round(side * 0.2 * scale), y: Math.round(side * at * scale),
                width: Math.round(side * (i === 2 ? 0.35 : 0.6) * scale), height: Math.max(1, Math.round(side * 0.07 * scale))})));
            picture.add_child(note);
        };
        if (notes.length < 2) {
            paper(notes[0]?.colour ?? 'yellow', size * 0.08, size * 0.08, size * 0.84);
            return picture;
        }
        picture.set({style_class: 'dockster-group-tile', style: `border-radius: ${Math.round(size * 0.22)}px;`});
        const small = size * 0.36, gap = (size - 2 * small) / 3;
        notes.forEach(({colour}, i) => paper(colour, gap + i % 2 * (small + gap), gap + Math.floor(i / 2) * (small + gap), small));
        return picture;
    }

    repaint() {
        this.refresh();
    }

    get board() {
        return this._board ?? null;
    }

    /** On the display of the dock that was clicked. */
    activate() {
        if (this._board)
            return this._board;
        const board = new Board(this.dock.docks.notes, this.dock.monitor);
        board.connect('closed', () => {
            this._board = null;
            this.dock.docks.notes.save();
        });
        this._board = board;
        board.open();
        return board;
    }

    addMenuItems(menu) {
        menu.addAction('New Note', () => this.activate().add());
        menu.addAction('Show Notes', () => this.activate());
    }

    stop() {
        this._unlisten?.();
        this._unlisten = null;
        this._board?.destroy();
        this._board = null;
    }
});
