// SPDX-License-Identifier: GPL-2.0-or-later
//
// Lies over what is recorded, to draw on. While the user uses the desktop instead, the pointer goes through it.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {Layers} from '../shared/layers.js';
import {Face} from './face.js';
import {scaleFactor} from './util.js';

const NEAR = 5; // px: how far off a drawing still counts as on it
const DOUBLE_MS = 400; // between the clicks of a double one
const EMOJI = 96; // px, at first
const {CROSSHAIR, DEFAULT, MOVE, POINTER, TEXT} = Clutter.CursorType;
const CURSORS = {draw: CROSSHAIR, erase: CROSSHAIR, text: TEXT, move: MOVE, handle: POINTER, none: DEFAULT};
const NUDGES = {[Clutter.KEY_Left]: [-1, 0], [Clutter.KEY_Right]: [1, 0], [Clutter.KEY_Up]: [0, -1],
    [Clutter.KEY_Down]: [0, 1]};
const RED = [0.88, 0.11, 0.14];

export const RecordingCanvas = GObject.registerClass({
    Signals: {'changed': {}},
}, class DocksterRecordingCanvas extends St.Widget {
    /** rect: what is recorded, in px of the stage */
    constructor(rect) {
        super({...rect, can_focus: true, clip_to_allocation: true, accessible_name: _('Draw on the screen')});
        this._scale = scaleFactor();
        this._pressedAt = 0;
        this.layers = new Layers(() => this._changed());
        this.layers.unit = this._scale;
        this.layers.look.colour = RED;
        this._face = new Face(rect.width / this._scale, rect.height / this._scale, (cr, w) => {
            cr.scale(w / rect.width, w / rect.width);
            this.layers.draw(cr);
            this.layers.drawHandles(cr);
        });
        this.add_child(this._face);
        this.connect('destroy', () => {
            this._isGone = true;
            this._drop();
            this.layers.destroy();
        });
    }

    /** Whether the pointer draws; or else it is for the desktop below. */
    get isDrawing() {
        return this.reactive;
    }

    set isDrawing(isDrawing) {
        this._finishText();
        this.reactive = isDrawing;
        if (isDrawing) {
            this.grab_key_focus();
        } else {
            this.layers.end();
            this.layers.select(null);
            this._drop();
        }
        this.emit('changed');
    }

    /** The keys are for the windows again. */
    _drop() {
        const focus = global.stage.get_key_focus();
        if (focus && this.contains(focus))
            global.stage.set_key_focus(null);
    }

    _changed() {
        if (this._isGone)
            return;
        this._face.queue_repaint();
        this.emit('changed');
    }

    addEmoji(text) {
        this.isDrawing = true;
        this.layers.addEmoji([this.width / 2, this.height / 2], text, EMOJI);
    }

    _at(event) {
        const [x, y] = event.get_coords();
        return [x - this.x, y - this.y];
    }

    vfunc_button_press_event(event) {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY)
            return Clutter.EVENT_STOP;
        const hadText = Boolean(this._entry), at = this._at(event), {layers} = this;
        this._finishText();
        this.grab_key_focus();
        const isSecond = event.get_time() - this._pressedAt < DOUBLE_MS;
        this._pressedAt = isSecond ? 0 : event.get_time();
        if (isSecond && layers.selected?.kind === 'text')
            this._askText(layers.selected.points[0], layers.selected);
        else if (layers.begin(at, NEAR * this._scale) === 'text' && !hadText) // (that click was to finish the last one)
            this._askText(at);
        return Clutter.EVENT_STOP;
    }

    vfunc_motion_event(event) {
        const at = this._at(event), {layers} = this;
        if (layers.isBusy || event.get_state() & Clutter.ModifierType.BUTTON1_MASK && layers.kind === 'eraser')
            layers.go(at, Boolean(event.get_state() & Clutter.ModifierType.SHIFT_MASK));
        else
            this.set_cursor_type(CURSORS[layers.holdAt(at, NEAR * this._scale)]);
        return Clutter.EVENT_STOP;
    }

    vfunc_button_release_event() {
        const {layers} = this;
        layers.end();
        this._leave();
        return Clutter.EVENT_STOP;
    }

    /** The frame and handles would be in the video: only what the user selects has them. */
    _leave() {
        if (this.layers.kind !== 'select')
            this.layers.select(null);
    }

    vfunc_key_press_event(event) {
        const {layers} = this, key = event.get_key_symbol(), state = event.get_state();
        const isShifted = Boolean(state & Clutter.ModifierType.SHIFT_MASK), by = isShifted ? 10 : 1;
        if (key === Clutter.KEY_Escape)
            this.isDrawing = false;
        else if (key === Clutter.KEY_Delete || key === Clutter.KEY_BackSpace)
            layers.remove();
        else if (NUDGES[key])
            layers.nudge(...NUDGES[key].map(n => n * by));
        else if (state & Clutter.ModifierType.CONTROL_MASK && [Clutter.KEY_z, Clutter.KEY_Z].includes(key))
            isShifted ? layers.redo() : layers.undo();
        else
            return super.vfunc_key_press_event(event);
        return Clutter.EVENT_STOP;
    }

    /** Words are typed where they go. drawing: whose words to change, or null */
    _askText(at, drawing = null) {
        this._entry = new St.Entry({
            style_class: 'dockster-record-entry',
            hint_text: _('Type, then press Enter'),
            text: drawing?.text ?? '',
        });
        this.add_child(this._entry);
        const [, width] = this._entry.get_preferred_width(-1), [, height] = this._entry.get_preferred_height(-1);
        this._entry.set_position(Math.max(0, Math.min(at[0], this.width - width)),
            Math.max(0, Math.min(at[1], this.height - height)));
        this._text = {at, drawing};
        this._entry.clutter_text.connect('activate', () => this._finishText());
        this._entry.clutter_text.connect('key-press-event', (_t, event) => {
            if (event.get_key_symbol() !== Clutter.KEY_Escape)
                return Clutter.EVENT_PROPAGATE;
            this._entry.text = '';
            this._finishText();
            return Clutter.EVENT_STOP;
        });
        this._entry.grab_key_focus();
    }

    _finishText() {
        const {_entry: entry, _text: text} = this;
        if (!entry)
            return;
        this._entry = null;
        const words = entry.text.trim();
        this.grab_key_focus();
        entry.destroy();
        if (!words)
            return;
        if (text.drawing)
            this.layers.setText(text.drawing, words);
        else
            this.layers.addText(text.at, words);
        this._leave();
    }
});
