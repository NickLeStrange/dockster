// SPDX-License-Identifier: GPL-2.0-or-later
//
// The window to draw on a screenshot in. It is a program of its own (dock/screenshot.js starts it), so that the desktop
// goes on whatever happens here.
//   gjs -m editor.js FILE.png

import Adw from 'gi://Adw?version=1';
import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';

import {draw, KINDS, touches} from './drawings.js';

const APP_ID = 'io.github.nicklestrange.dockster.Screenshot'; // also in dock/appPictures.js
const COLOURS = [['Red', '#e01b24'], ['Orange', '#ff7800'], ['Yellow', '#f6d32d'], ['Green', '#2ec27e'], ['Blue', '#1c71d8'], ['Purple', '#9141ac'],
    ['Black', '#000000'], ['White', '#ffffff']];
const NEAR = 4; // px of the window, for the eraser

const rgb = text => {
    const rgba = new Gdk.RGBA();
    rgba.parse(text);
    return [rgba.red, rgba.green, rgba.blue];
};

const Editor = GObject.registerClass(
class Editor extends Adw.ApplicationWindow {
    constructor(app, file) {
        super({application: app, title: 'Screenshot', icon_name: 'applets-screenshooter'});
        this._file = file;
        this._picture = Cairo.ImageSurface.createFromPNG(file.get_path());
        this._size = [this._picture.getWidth(), this._picture.getHeight()];
        this._drawings = [];
        this._past = []; // what undo goes back to: [drawings, state]
        this._future = []; // and redo
        this._state = this._saved = this._newest = 0; // each change is a state; which one is in the file
        this._kind = 'pen';
        this._colour = rgb(COLOURS[0][1]);
        this._makeWindow();
        this._makeActions();
        this._sync();
        this.connect('close-request', () => this._mayClose());
    }

    // ---- What is in it ----

    _makeWindow() {
        const view = new Adw.ToolbarView(), header = new Adw.HeaderBar({title_widget: new Adw.WindowTitle({title: 'Screenshot'})});
        this._button(header, 'edit-undo-symbolic', 'Undo (Ctrl+Z)', 'win.undo');
        this._button(header, 'edit-redo-symbolic', 'Redo (Ctrl+Shift+Z)', 'win.redo');
        const save = new Gtk.Button({label: 'Save', tooltip_text: 'Keep the drawings, as a picture of their own (Ctrl+S)', action_name: 'win.save'});
        const copy = new Gtk.Button({label: 'Copy', tooltip_text: 'To paste it somewhere else, with the drawings (Ctrl+C)', action_name: 'win.copy',
            css_classes: ['suggested-action']});
        header.pack_end(copy);
        header.pack_end(save);
        view.add_top_bar(header);
        view.add_top_bar(this._makeTools());

        const texture = Gdk.Texture.new_from_file(this._file);
        const picture = new Gtk.Picture({paintable: texture, content_fit: Gtk.ContentFit.CONTAIN, can_shrink: true});
        this._canvas = new Gtk.DrawingArea({hexpand: true, vexpand: true});
        this._canvas.set_cursor_from_name('crosshair');
        this._canvas.set_draw_func((_a, cr) => {
            const {scale, x, y} = this._fit();
            cr.translate(x, y);
            cr.scale(scale, scale);
            cr.rectangle(0, 0, ...this._size);
            cr.clip();
            [...this._drawings, this._now].filter(Boolean).forEach(drawing => draw(cr, drawing));
            cr.$dispose();
        });
        const drag = new Gtk.GestureDrag();
        drag.connect('drag-begin', (_g, x, y) => this._begin(x, y));
        drag.connect('drag-update', (_g, dx, dy) => this._go(dx, dy));
        drag.connect('drag-end', () => this._end());
        this._canvas.add_controller(drag);
        const over = new Gtk.Overlay({child: picture, margin_top: 12, margin_bottom: 12, margin_start: 12, margin_end: 12});
        over.add_overlay(this._canvas);
        this._toasts = new Adw.ToastOverlay({child: over});
        view.content = this._toasts;
        this.content = view;

        const [w, h] = this._size, part = Math.min(1, 1100 / w, 640 / h);
        this.set_default_size(Math.max(860, Math.round(w * part) + 24), Math.max(420, Math.round(h * part) + 130));
    }

    _button(header, icon, tooltip, action) {
        const button = new Gtk.Button({icon_name: icon, tooltip_text: tooltip, action_name: action});
        header.pack_start(button);
    }

    /** A tool, as what it draws. */
    _makeIcon(kind, points) {
        if (!points)
            return new Gtk.Image({icon_name: 'edit-clear-symbolic'});
        const area = new Gtk.DrawingArea({content_width: 20, content_height: 20, valign: Gtk.Align.CENTER, halign: Gtk.Align.CENTER});
        area.set_draw_func((_a, cr) => {
            const {red, green, blue} = area.get_color();
            draw(cr, {kind, points, colour: [red, green, blue], width: kind === 'text' ? 1.5 : 2, text: 'T'});
            cr.$dispose();
        });
        return area;
    }

    _makeTools() {
        const bar = new Gtk.Box({spacing: 6, halign: Gtk.Align.CENTER, margin_bottom: 6, margin_start: 6, margin_end: 6});
        let first = null;
        this.tools = new Map();
        for (const [kind, name, sample] of [...KINDS, ['eraser', 'Eraser: drag over a drawing to remove it']]) {
            const button = new Gtk.ToggleButton({child: this._makeIcon(kind, sample), tooltip_text: name, group: first,
                active: kind === this._kind, css_classes: ['flat']});
            first ??= button;
            button.connect('toggled', () => {
                if (button.active)
                    this._kind = kind;
            });
            this.tools.set(kind, button);
            bar.append(button);
        }
        bar.append(new Gtk.Separator({margin_start: 4, margin_end: 4}));
        this.swatches = new Map();
        let firstColour = null;
        for (const [name, colour] of COLOURS) {
            const dot = new Gtk.DrawingArea({content_width: 18, content_height: 18, valign: Gtk.Align.CENTER, halign: Gtk.Align.CENTER});
            dot.set_draw_func((_a, cr, w, h) => {
                cr.arc(w / 2, h / 2, w / 2 - 1, 0, 2 * Math.PI);
                cr.setSourceRGB(...rgb(colour));
                cr.fillPreserve();
                cr.setSourceRGBA(0.5, 0.5, 0.5, 0.8);
                cr.setLineWidth(1);
                cr.stroke();
                cr.$dispose();
            });
            const button = new Gtk.ToggleButton({child: dot, tooltip_text: name, group: firstColour, active: !firstColour, css_classes: ['flat', 'circular']});
            firstColour ??= button;
            button.connect('toggled', () => {
                if (button.active)
                    this._colour = rgb(colour);
            });
            this.swatches.set(name, button);
            bar.append(button);
        }
        const own = new Gtk.ColorDialogButton({dialog: new Gtk.ColorDialog({title: 'Colour', with_alpha: false}), tooltip_text: 'Another colour',
            valign: Gtk.Align.CENTER});
        own.connect('notify::rgba', () => {
            this.swatches.forEach(button => (button.active = false));
            this._colour = [own.rgba.red, own.rgba.green, own.rgba.blue];
        });
        bar.append(own);
        bar.append(new Gtk.Separator({margin_start: 4, margin_end: 4}));
        this.thickness = new Gtk.Scale({adjustment: new Gtk.Adjustment({lower: 1, upper: 24, step_increment: 1, value: 5}), width_request: 120,
            tooltip_text: 'Thickness', valign: Gtk.Align.CENTER});
        bar.append(this.thickness);
        return bar;
    }

    _makeActions() {
        for (const [name, keys, action] of [
            ['undo', ['<Control>z'], () => this._step(this._past, this._future)],
            ['redo', ['<Control><Shift>z', '<Control>y'], () => this._step(this._future, this._past)],
            ['copy', ['<Control>c'], () => this.copy()],
            ['save', ['<Control>s'], () => this.save()],
        ]) {
            const made = new Gio.SimpleAction({name});
            made.connect('activate', action);
            this.add_action(made);
            this.application.set_accels_for_action(`win.${name}`, keys);
        }
    }

    // ---- Drawing ----

    /** Where the picture is in the window, and how large. */
    _fit() {
        const [w, h] = this._size, {width, height} = {width: this._canvas.get_width(), height: this._canvas.get_height()};
        const scale = Math.min(width / w, height / h);
        return {scale, x: (width - w * scale) / 2, y: (height - h * scale) / 2};
    }

    _at(x, y) {
        const fit = this._fit();
        return [(x - fit.x) / fit.scale, (y - fit.y) / fit.scale];
    }

    /** As thick as it says on the screen, whatever the size of the picture. */
    get _width() {
        return this.thickness.get_value() / Math.min(1, this._fit().scale);
    }

    _begin(x, y) {
        this._start = [x, y];
        const at = this._at(x, y);
        if (this._kind === 'eraser')
            this._erase(at);
        else if (this._kind === 'text')
            this._askText(x, y, at);
        else
            this._now = {kind: this._kind, points: [at], colour: this._colour, width: this._width};
        this._canvas.queue_draw();
    }

    _go(dx, dy) {
        const at = this._at(this._start[0] + dx, this._start[1] + dy);
        if (this._kind === 'eraser')
            this._erase(at);
        else
            this._now?.points.push(at);
        this._canvas.queue_draw();
    }

    _end() {
        const now = this._now;
        this._now = null;
        if (now && (now.points.length > 1 || ['pen', 'highlighter'].includes(now.kind)))
            this._add(now);
        this._canvas.queue_draw();
    }

    _add(drawing) {
        this._change([...this._drawings, drawing]);
    }

    /** drawings: all there are now */
    _change(drawings) {
        this._past.push([this._drawings, this._state]);
        this._future = [];
        this._drawings = drawings;
        this._state = ++this._newest;
        this._sync();
    }

    _step(from, to) {
        to.push([this._drawings, this._state]);
        [this._drawings, this._state] = from.pop();
        this._sync();
    }

    _erase(at) {
        const cr = new Cairo.Context(this._picture), near = NEAR / this._fit().scale;
        const left = this._drawings.filter(drawing => !touches(cr, drawing, ...at, near));
        cr.$dispose();
        if (left.length < this._drawings.length)
            this._change(left);
    }

    _askText(x, y, at) {
        const entry = new Gtk.Entry({placeholder_text: 'Type, then press Enter', width_chars: 24});
        const popover = new Gtk.Popover({child: entry, autohide: true});
        popover.set_parent(this._canvas);
        popover.set_pointing_to(new Gdk.Rectangle({x, y, width: 1, height: 1}));
        const [colour, width] = [this._colour, this._width];
        entry.connect('activate', () => {
            if (entry.text.trim())
                this._add({kind: 'text', points: [at], colour, width, text: entry.text.trim()});
            popover.popdown();
        });
        popover.connect('closed', () => GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            popover.unparent();
            return GLib.SOURCE_REMOVE;
        }));
        popover.popup();
    }

    _sync() {
        this._canvas.queue_draw();
        this.lookup_action('undo').enabled = this._past.length > 0;
        this.lookup_action('redo').enabled = this._future.length > 0;
    }

    // ---- Keeping it ----

    get _unsaved() {
        return this._state !== this._saved;
    }

    /** The picture with the drawings on it, in this file. */
    _write(file) {
        const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, ...this._size), cr = new Cairo.Context(surface);
        cr.setSourceSurface(this._picture, 0, 0);
        cr.paint();
        this._drawings.forEach(drawing => draw(cr, drawing));
        cr.$dispose();
        surface.writeToPNG(file.get_path());
    }

    copy() {
        const [temporary, stream] = Gio.File.new_tmp('dockster-XXXXXX.png');
        stream.close(null);
        this._write(temporary);
        const [, bytes] = temporary.load_contents(null);
        temporary.delete(null);
        this.get_clipboard().set_content(Gdk.ContentProvider.new_for_bytes('image/png', new GLib.Bytes(bytes)));
        this._say('Copied. You can paste it now.');
    }

    /** Beside the screenshot as it was, which stays. */
    save() {
        const path = this._file.get_path().replace(/\.png$/, '');
        for (let i = 0; !this._target; i++) {
            const file = Gio.File.new_for_path(`${path} (drawn on${i ? ` ${i + 1}` : ''}).png`);
            if (!file.query_exists(null))
                this._target = file;
        }
        try {
            this._write(this._target);
        } catch (e) {
            this._say(`Couldn’t save it: ${e.message}`);
            return false;
        }
        this._saved = this._state;
        this._say(`Saved as ${this._target.get_basename()}`);
        return true;
    }

    _say(title) {
        this._toasts.add_toast(new Adw.Toast({title: GLib.markup_escape_text(title, -1), timeout: 3}));
    }

    _mayClose() {
        if (!this._unsaved)
            return Gdk.EVENT_PROPAGATE;
        const dialog = new Adw.AlertDialog({heading: 'Save your drawings?', body: 'The screenshot itself is already saved. What you drew on it isn’t.',
            default_response: 'save', close_response: 'cancel'});
        dialog.add_response('cancel', 'Cancel');
        dialog.add_response('discard', 'Don’t Save');
        dialog.add_response('save', 'Save');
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

GLib.set_prgname(APP_ID);
const app = new Adw.Application({application_id: APP_ID, flags: Gio.ApplicationFlags.NON_UNIQUE | Gio.ApplicationFlags.HANDLES_OPEN});
app.connect('open', (_a, [file]) => new Editor(app, file).present());
app.connect('activate', () => printerr('Which picture? editor.js FILE.png'));
app.run(['editor', ...ARGV]);
