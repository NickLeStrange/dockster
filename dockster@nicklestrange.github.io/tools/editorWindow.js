// SPDX-License-Identifier: GPL-2.0-or-later
//
// The window to draw on a screenshot in (editor.js opens it). Each drawing is a layer (shared/layers.js), to be changed
// at any time. There is room around the picture to draw in too: what is drawn there makes the picture that is kept
// larger, by just as much as that takes, and around.js says in which colour.

import Adw from 'gi://Adw?version=1';
import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';

import {draw} from '../shared/drawings.js';
import {COLOURS, partsOfColour} from '../shared/drawingTools.js';
import {_} from '../shared/language.js';
import {Layers} from '../shared/layers.js';
import {writePng} from '../shared/pngFile.js';
import {Around, beside} from './around.js';
import {EditorTools} from './editorTools.js';
import {LayerList} from './layerList.js';
import {ownSettings} from './ownSettings.js';
import {Sheet} from './sheet.js';

const NEAR = 5; // px of the window: how far off a drawing still counts as on it
const ROOM = 56; // px of the window around the picture, to draw in
const FURTHEST = 4000; // px of the picture that drawings can be away from it
const EMOJI = 72; // px of the window, at first
const BARS = 150; // px, above the picture
const CURSORS = {draw: 'crosshair', erase: 'crosshair', text: 'text', move: 'move', handle: 'grab', none: 'default'};
const NUDGES = {[Gdk.KEY_Left]: [-1, 0], [Gdk.KEY_Right]: [1, 0], [Gdk.KEY_Up]: [0, -1], [Gdk.KEY_Down]: [0, 1]};

export const Editor = GObject.registerClass(
class Editor extends Adw.ApplicationWindow {
    constructor(app, file) {
        super({application: app, title: _('Screenshot'), icon_name: 'applets-screenshooter'});
        this._file = file;
        this._picture = Cairo.ImageSurface.createFromPNG(file.get_path());
        this._size = [this._picture.getWidth(), this._picture.getHeight()];
        // the picture with what is drawn beside it
        this._whole = {x: 0, y: 0, width: this._size[0], height: this._size[1]};
        this.layers = new Layers(() => this._sync());
        this.layers.look.colour = partsOfColour(COLOURS[0][1]);
        this._saved = 0; // which state of them is in the file
        this._around = new Around(ownSettings(), () => this._changeAround());
        this._makeWindow();
        this._makeActions();
        this._sync();
        this.connect('close-request', () => this._mayClose());
        this.connect('destroy', () => this._around.stop());
    }

    // ---- What is in it ----

    _makeWindow() {
        const view = new Adw.ToolbarView();
        const header = new Adw.HeaderBar({title_widget: new Adw.WindowTitle({title: _('Screenshot')})});
        this._button(header, 'edit-undo-symbolic', _('Undo (Ctrl+Z)'), 'win.undo');
        this._button(header, 'edit-redo-symbolic', _('Redo (Ctrl+Shift+Z)'), 'win.redo');
        const save = new Gtk.Button({
            label: _('Save'),
            tooltip_text: _('Keep the drawings, as a picture of their own (Ctrl+S)'),
            action_name: 'win.save',
        });
        const copy = new Gtk.Button({
            label: _('Copy'),
            tooltip_text: _('To paste it somewhere else, with the drawings (Ctrl+C)'),
            action_name: 'win.copy',
            css_classes: ['suggested-action'],
        });
        this._listButton = new Gtk.ToggleButton({icon_name: 'view-list-symbolic', tooltip_text: _('Layers')});
        header.pack_end(copy);
        header.pack_end(save);
        header.pack_end(this._listButton);
        header.pack_end(this._around.makeButton());
        this.tools = new EditorTools(this.layers, text => this._addEmoji(text));
        view.add_top_bar(header);
        view.add_top_bar(this.tools);

        const texture = Gdk.Texture.new_from_file(this._file);
        this._sheet = new Sheet(texture, () => ({...this._fit(), whole: this._whole, colour: this._around.colour}));
        this._canvas = new Gtk.DrawingArea({hexpand: true, vexpand: true, focusable: true});
        this._canvas.set_draw_func((_a, cr) => this._draw(cr));
        this._listen();
        this._canvas.connect('resize', () => {
            this._syncUnit();
            this._sheet.queue_draw();
        });
        const over = new Gtk.Overlay({child: this._sheet});
        over.add_overlay(this._canvas);
        this.list = new LayerList(this.layers);
        this._listButton.bind_property('active', this.list, 'visible', GObject.BindingFlags.DEFAULT);
        const row = new Gtk.Box();
        row.append(over);
        row.append(this.list);
        this._toasts = new Adw.ToastOverlay({child: row});
        view.content = this._toasts;
        this.content = view;

        const [w, h] = this._size, part = Math.min(1, 1100 / w, 640 / h);
        this.set_default_size(Math.max(900, Math.round(w * part) + 2 * ROOM),
            Math.max(500, Math.round(h * part) + BARS + 2 * ROOM));
    }

    _button(header, icon, tooltip, action) {
        const button = new Gtk.Button({icon_name: icon, tooltip_text: tooltip, action_name: action});
        header.pack_start(button);
    }

    /** The mouse and the keys, on the picture. */
    _listen() {
        const drag = new Gtk.GestureDrag();
        drag.connect('drag-begin', (_g, x, y) => this._begin(x, y));
        drag.connect('drag-update', (_g, dx, dy) => this.layers.go(this._at(this._start[0] + dx, this._start[1] + dy),
            Boolean(drag.get_current_event_state() & Gdk.ModifierType.SHIFT_MASK)));
        drag.connect('drag-end', () => this.layers.end());
        const click = new Gtk.GestureClick();
        click.connect('pressed', (_g, count, x, y) => {
            const {selected} = this.layers;
            if (count === 2 && selected?.kind === 'text')
                this._askText(x, y, null, selected);
        });
        const motion = new Gtk.EventControllerMotion();
        motion.connect('motion', (_m, x, y) => {
            if (!this.layers.isBusy)
                this._canvas.set_cursor_from_name(CURSORS[this.layers.holdAt(this._at(x, y), this._near)]);
        });
        const keys = new Gtk.EventControllerKey();
        keys.connect('key-pressed', (_k, key, _code, state) => {
            const by = state & Gdk.ModifierType.SHIFT_MASK ? 10 : 1, [dx, dy] = NUDGES[key] ?? [];
            return NUDGES[key] ? this.layers.nudge(dx * by, dy * by) : false;
        });
        [drag, click, motion, keys].forEach(controller => this._canvas.add_controller(controller));
        const others = new Gtk.EventControllerKey(); // also with a layer in the list, or a tool, focused
        others.connect('key-pressed', (_k, key) => {
            if (![Gdk.KEY_Delete, Gdk.KEY_BackSpace, Gdk.KEY_Escape].includes(key) || !this.layers.selected)
                return false;
            if (key === Gdk.KEY_Escape)
                this.layers.select(null);
            else
                this.layers.remove();
            return true;
        });
        this.add_controller(others);
    }

    _draw(cr) {
        const {scale, x, y} = this._fit(), {x: left, y: top, width, height} = this._whole;
        cr.translate(x, y);
        cr.scale(scale, scale);
        for (const drawing of this.layers.showing) {
            cr.save();
            if (!this.layers.isMoving(drawing)) { // what is kept ends there
                cr.rectangle(left, top, width, height);
                cr.clip();
            }
            draw(cr, drawing);
            cr.restore();
        }
        this.layers.drawHandles(cr);
        cr.$dispose();
    }

    _makeActions() {
        for (const [name, keys, action] of [
            ['undo', ['<Control>z'], () => this.layers.undo()],
            ['redo', ['<Control><Shift>z', '<Control>y'], () => this.layers.redo()],
            ['copy', ['<Control>c'], () => this.copy()],
            ['save', ['<Control>s'], () => this.save()],
            ['duplicate', ['<Control>d'], () => this.layers.duplicate()],
            ['remove', [], () => this.layers.remove()],
        ]) {
            const made = new Gio.SimpleAction({name});
            made.connect('activate', action);
            this.add_action(made);
            this.application.set_accels_for_action(`win.${name}`, keys);
        }
    }

    // ---- Drawing ----

    /**
     * Where the picture is in the window, and how large: with what is beside it in the middle, and room around that.
     */
    _fit() {
        const [width, height] = [this._canvas.get_width(), this._canvas.get_height()];
        const {x, y, width: w, height: h} = this._whole;
        const scale = Math.max(0.01, Math.min((width - 2 * ROOM) / w, (height - 2 * ROOM) / h));
        return {scale, x: (width - w * scale) / 2 - x * scale, y: (height - h * scale) / 2 - y * scale};
    }

    /** A line is as thick on the screen as it says, however large the picture is. */
    _syncUnit() {
        this.layers.unit = 1 / Math.min(1, this._fit().scale);
    }

    /** A place in the window, in px of the picture; past the window's edge counts as at the edge. */
    _at(x, y) {
        const fit = this._fit(), within = (v, least, most) => Math.min(Math.max(v, least), most);
        const [cx, cy] = [within(x, 0, this._canvas.get_width()), within(y, 0, this._canvas.get_height())];
        return [(cx - fit.x) / fit.scale,
            (cy - fit.y) / fit.scale].map((v, i) => within(v, -FURTHEST, this._size[i] + FURTHEST));
    }

    /** What is drawn within the picture leaves it as large as it is, also where a thick line is over its edge. */
    _isInside({kind, points, bend}) {
        return !['text', 'arrow'].includes(kind) && !bend &&
            points.every(at => at.every((v, i) => v >= 0 && v <= this._size[i]));
    }

    /** The picture and the drawings beside it, in whole px. */
    _measure() {
        const boxes = this.layers.showing.filter(drawing => !this._isInside(drawing)).map(drawing =>
            this.layers.extentOf(drawing));
        const [left, top] = [0, 1].map(i => Math.floor(Math.min(0, ...boxes.map(box => box[i]))));
        const [right, bottom] = [0, 1].map(i => Math.ceil(Math.max(this._size[i], ...boxes.map(box => box[i + 2]))));
        this._whole = {x: left, y: top, width: right - left, height: bottom - top};
    }

    get _near() {
        return NEAR / this._fit().scale;
    }

    _begin(x, y) {
        this._start = [x, y];
        this._canvas.grab_focus();
        const at = this._at(x, y);
        if (this.layers.begin(at, this._near) === 'text')
            this._askText(x, y, at);
    }

    /** In the middle of the picture, each a little beside the last. */
    _addEmoji(text) {
        const {x, y, width, height} = this._whole, {unit, items} = this.layers;
        const aside = items.filter(({kind}) => kind === 'emoji').length % 6 * EMOJI / 3 * unit;
        this.layers.addEmoji([x + width / 2 + aside, y + height / 2 + aside], text, EMOJI);
        this._canvas.grab_focus();
    }

    /** drawing: the one that is to say something else, if it isn't a new one */
    _askText(x, y, at, drawing = null) {
        const entry = new Gtk.Entry({text: drawing?.text ?? '', placeholder_text: _('Type, then press Enter'),
            width_chars: 24});
        const popover = new Gtk.Popover({child: entry, autohide: true});
        popover.set_parent(this._canvas);
        popover.set_pointing_to(new Gdk.Rectangle({x, y, width: 1, height: 1}));
        entry.connect('activate', () => {
            const text = entry.text.trim();
            if (text && drawing)
                this.layers.setText(drawing, text);
            else if (text)
                this.layers.addText(at, text);
            popover.popdown();
        });
        popover.connect('closed', () => GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            popover.unparent();
            return GLib.SOURCE_REMOVE;
        }));
        popover.popup();
    }

    _sync() {
        const {layers} = this;
        if (!layers.isBusy) // (or it would move under the pointer)
            this._measure();
        this._syncUnit();
        this._sheet.queue_draw();
        this._canvas.queue_draw();
        this.tools.sync();
        this.list.sync();
        for (const [name, can] of Object.entries({undo: layers.canUndo, redo: layers.canRedo,
            duplicate: Boolean(layers.selected), remove: Boolean(layers.selected)}))
            this.lookup_action(name).enabled = can;
    }

    /** Only what is beside the picture has this colour. */
    _changeAround() {
        if (beside(this._whole, ...this._size).length)
            this.layers.touch();
        this._sheet.queue_draw();
    }

    // ---- Keeping it ----

    get _unsaved() {
        return this.layers.state !== this._saved;
    }

    /** The picture with the drawings on it, in this file. */
    _write(file) {
        const {x, y, width, height} = this._whole;
        const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, width, height);
        const cr = new Cairo.Context(surface);
        cr.translate(-x, -y);
        const {colour} = this._around;
        if (colour) {
            cr.setSourceRGB(colour.red, colour.green, colour.blue);
            beside(this._whole, ...this._size).forEach(part => cr.rectangle(...part));
            cr.fill();
        }
        cr.setSourceSurface(this._picture, 0, 0);
        cr.paint();
        this.layers.draw(cr);
        cr.$dispose();
        writePng(surface, file.get_path());
    }

    copy() {
        const [temporary, stream] = Gio.File.new_tmp('dockster-XXXXXX.png');
        stream.close(null);
        let bytes;
        try {
            this._write(temporary);
            [, bytes] = temporary.load_contents(null);
        } catch (e) {
            this._say(e.message);
            return;
        } finally {
            temporary.delete(null);
        }
        this.get_clipboard().set_content(Gdk.ContentProvider.new_for_bytes('image/png', new GLib.Bytes(bytes)));
        this._say(_('Copied. You can paste it now.'));
    }

    /** Beside the screenshot as it was, which stays. */
    save() {
        const path = this._file.get_path().replace(/\.png$/, '');
        for (let i = 0; !this._target; i++) {
            const file = Gio.File.new_for_path(`${path} (${_('file name|drawn on')}${i ? ` ${i + 1}` : ''}).png`);
            if (!file.query_exists(null))
                this._target = file;
        }
        try {
            this._write(this._target);
        } catch (e) {
            this._say(_('Couldn’t save it: {problem}', {problem: e.message}));
            return false;
        }
        this._saved = this.layers.state;
        this._say(_('Saved as {name}', {name: this._target.get_basename()}));
        return true;
    }

    _say(title) {
        this._toasts.add_toast(new Adw.Toast({title: GLib.markup_escape_text(title, -1), timeout: 3}));
    }

    _mayClose() {
        if (!this._unsaved)
            return Gdk.EVENT_PROPAGATE;
        const dialog = new Adw.AlertDialog({
            heading: _('Save your drawings?'),
            body: _('The screenshot itself is already saved. What you drew on it isn’t.'),
            default_response: 'save',
            close_response: 'cancel',
        });
        dialog.add_response('cancel', _('Cancel'));
        dialog.add_response('discard', _('Don’t Save'));
        dialog.add_response('save', _('Save'));
        dialog.set_response_appearance('discard', Adw.ResponseAppearance.DESTRUCTIVE);
        dialog.set_response_appearance('save', Adw.ResponseAppearance.SUGGESTED);
        dialog.connect('response', (_d, response) => {
            if (response === 'discard' || response === 'save' && this.save())
                this.destroy();
        });
        dialog.present(this);
        return Gdk.EVENT_STOP;
    }
});
