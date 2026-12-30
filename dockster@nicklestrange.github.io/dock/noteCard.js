// SPDX-License-Identifier: GPL-2.0-or-later
//
// One sticky note, to write on: on the board (noteBoard.js) or on the desktop (stickyNotes.js). While it is being
// written in, it has its buttons under it (noteTools.js).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as ShellEntry from 'resource:///org/gnome/shell/ui/shellEntry.js';

import {_} from '../shared/language.js';
import {colourNamed} from '../shared/noteColours.js';
import {linesOf} from '../shared/noteText.js';
import {column, scrolling, symbolic} from './controls.js';
import {NoteEditor} from './noteEditor.js';
import {TextMenu} from './noteMenus.js';
import {NoteTools} from './noteTools.js';
import {onControl, onDrag} from './pointerDrag.js';
import {holdsFocus, toggleStyleClass} from './util.js';

const CARRIED = 210, LEFT_BEHIND = 70; // opacity, while it is dragged
const HINT = 150; // opacity

export const NoteCard = GObject.registerClass({
    Signals: {'selected': {}},
}, class NoteCard extends St.BoxLayout {
    /** stickies: StickyNotes, which has the notes */
    constructor(stickies, note) {
        super({style_class: 'dockster-note', orientation: Clutter.Orientation.VERTICAL, reactive: true});
        this.note = note;
        this._stickies = stickies;

        this.header = new St.BoxLayout({style_class: 'dockster-note-header', reactive: true});
        this.header.set_cursor_type(Clutter.CursorType.GRAB);
        this.header.add_child(new St.Icon({
            style_class: 'dockster-note-grip',
            icon_name: 'list-drag-handle-symbolic',
            icon_size: 16,
        }));
        this.title = new St.Entry({
            text: note.title,
            hint_text: _('Title'),
            style_class: 'dockster-note-title',
            x_expand: true,
            can_focus: true,
        });
        this.title.hint_actor.opacity = HINT;
        this.title.clutter_text.connect('text-changed', () => this._write('title', this.title.text));
        this.title.clutter_text.connect('activate', () => this.editor.focus());
        ShellEntry.addContextMenu(this.title);
        this.header.add_child(this.title);
        const onDesktop = Boolean(note.desktop);
        this.stick = this._button(onDesktop ? 'go-up' : 'view-pin',
            onDesktop ? _('Put back with the others') : _('Stick to the desktop'),
            () => onDesktop ? stickies.bringBack([note]) : stickies.stick(note));
        this.bin = this._button('user-trash', _('Delete note'), () => stickies.remove([note]));
        this._tick = this._button('checkbox', _('Select note'), () => {});
        this._tick.toggle_mode = true;
        this._tick.connect('notify::checked', () => {
            this._tick.child.icon_name = this._tick.checked ? 'checkbox-checked-symbolic' : 'checkbox-symbolic';
            toggleStyleClass(this, 'dockster-note-selected', this._tick.checked);
            this.emit('selected');
        });

        this.editor = new NoteEditor(linesOf(note));
        this.editor.connect('changed', () => {
            delete note.text; // how it was before there was formatting
            this._write('lines', this.editor.lines);
            this._syncHint();
        });
        this.editor.connect('moved', () => this._keepInView());
        this.editor.connect('full', () => Main.notify('Dockster', _('There’s no room for more there')));
        this._hint = new St.Label({
            text: _('Write something…'),
            style_class: 'dockster-note-hint',
            opacity: HINT,
            x_expand: true,
            x_align: Clutter.ActorAlign.START,
        });
        const page = column('', {y_align: Clutter.ActorAlign.START});
        const layers = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true});
        layers.add_child(this._hint);
        layers.add_child(this.editor);
        page.add_child(layers);
        this._menu = new TextMenu(this, page, this.editor);
        this._scroll = scrolling(page, {x_expand: true, reactive: true, overlay_scrollbars: false});
        this._scroll.connect('button-press-event', (_a, event) => {
            if (event.get_button() !== Clutter.BUTTON_PRIMARY || onControl(this._scroll, event))
                return Clutter.EVENT_PROPAGATE;
            this.editor.pressedAt(...event.get_coords());
            return Clutter.EVENT_STOP;
        });
        this.add_child(this.header);
        this.add_child(this._scroll);
        this._paint();
        this._syncHint();
        this.selecting = false;

        global.stage.connectObject('notify::key-focus', () => this._syncActive(), this);
        this.connect('destroy', () => this._letGo());
    }

    _button(icon, name, clicked) {
        const made = new St.Button({
            style_class: 'dockster-note-tool',
            can_focus: true,
            accessible_name: name,
            child: symbolic(icon),
        });
        made.connect('clicked', clicked);
        this.header.add_child(made);
        return made;
    }

    _write(key, value) {
        if (this.note[key] === value)
            return;
        this.note[key] = value;
        this._stickies.notes.changed({quietly: true});
    }

    _syncHint() {
        this._hint.visible = this.editor.isEmpty;
    }

    _paint() {
        const [, paper, ink] = colourNamed(this.note.colour);
        this.set_style(`background-color: ${paper}; color: ${ink};`);
        this.title.set_style(`color: ${ink}; caret-color: ${ink};`);
        this.title.hint_actor.set_style(`color: ${ink};`); // the theme's is for its own background
        this.editor.ink = ink;
    }

    // ---- Being written in ----

    _syncActive() {
        const active = holdsFocus(this) || Boolean(this.tools?.menuOpen) || this._menu.isOpen;
        if (active === Boolean(this._active))
            return;
        this._active = active;
        if (active && !this.tools) {
            this.tools = new NoteTools(this.editor, {get: () => this.note.colour, set: name => {
                this._write('colour', name);
                this._paint();
            }});
            this.add_child(this.tools);
        }
        this.tools.visible = active;
        // A click elsewhere on the desktop ends it; GNOME does that only for a click on a window.
        if (active) {
            this._watch = global.stage.connect('captured-event', (_s, event) => {
                if (event.type() === Clutter.EventType.BUTTON_PRESS &&
                    !this.contains(global.stage.get_event_actor(event)) && !Main.modalCount)
                    this._stickies.leave(this);
                return Clutter.EVENT_PROPAGATE;
            });
        } else {
            this._unwatch();
        }
    }

    _unwatch() {
        if (this._watch)
            global.stage.disconnect(this._watch);
        this._watch = 0;
    }

    /** The line with the cursor. */
    _keepInView() {
        const focus = global.stage.key_focus;
        if (!holdsFocus(this.editor) || !focus.has_allocation())
            return;
        const {vadjustment: bar} = this._scroll;
        const [, , y, height] = focus.position_to_coords?.(focus.at) ?? [];
        if (y === undefined)
            return;
        const [, top] = focus.get_transformed_position();
        const [, start] = this.editor.get_transformed_position();
        const at = top - start + y;
        if (at < bar.value)
            bar.value = at;
        else if (at + height > bar.value + bar.page_size)
            bar.value = at + height - bar.page_size;
    }

    // ---- Being carried from the board to the desktop, or back ----

    /** Its header takes it along; stickies says where it goes. */
    carry() {
        let off;
        onDrag(this.header, {
            begun: (x, y) => {
                const [left, top] = this.get_transformed_position();
                off = [x - left, y - top];
                this._picture = new Clutter.Clone({
                    source: this,
                    width: this.width,
                    height: this.height,
                    opacity: CARRIED,
                    x: left,
                    y: top,
                });
                Main.uiGroup.add_child(this._picture);
                this.opacity = LEFT_BEHIND;
            },
            moved: (_dx, _dy, x, y) => this._picture?.set_position(x - off[0], y - off[1]),
            ended: (x, y) => {
                this._letGo();
                this.opacity = 255;
                this._stickies.dropped(this.note, {x, y, left: x - off[0], top: y - off[1]});
            },
        });
    }

    _letGo() {
        this._picture?.destroy();
        this._picture = null;
        this._unwatch();
    }

    // ---- Being selected, on the board ----

    get selected() {
        return this._tick.checked;
    }

    set selected(on) {
        this._tick.checked = on;
    }

    set selecting(on) {
        this._tick.visible = on;
        this.bin.visible = this.stick.visible = !on;
        if (!on)
            this._tick.checked = false;
    }
});
