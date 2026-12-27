// SPDX-License-Identifier: GPL-2.0-or-later
//
// The window to draw on a screenshot in. It is a program of its own (dock/screenshot.js starts it), so that the desktop
// goes on whatever happens here. There is room around the picture to draw in too: what is drawn there makes the picture
// that is kept larger, by just as much as that takes, and see-through around it.
//   gjs -m editor.js FILE.png [language]

import Adw from 'gi://Adw?version=1';
import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';

import {_, N_, useLanguage} from '../shared/language.js';
import {draw, extent, KINDS, touches} from './drawings.js';
import {Sheet} from './sheet.js';

const APP_ID = 'io.github.nicklestrange.dockster.Screenshot'; // also in dock/appPictures.js
const COLOURS = [[N_('Red'), '#e01b24'], [N_('Orange'), '#ff7800'], [N_('Yellow'), '#f6d32d'], [N_('Green'), '#2ec27e'],
    [N_('Blue'), '#1c71d8'],
    [N_('Purple'), '#9141ac'],
    [N_('Black'), '#000000'], [N_('White'), '#ffffff']];
const NEAR = 4; // px of the window, for the eraser
const ROOM = 56; // px of the window around the picture, to draw in
const FURTHEST = 4000; // px of the picture that drawings can be away from it

const rgb = text => {
    const rgba = new Gdk.RGBA();
    rgba.parse(text);
    return [rgba.red, rgba.green, rgba.blue];
};

const Editor = GObject.registerClass(
class Editor extends Adw.ApplicationWindow {
    constructor(app, file) {
        super({application: app, title: _('Screenshot'), icon_name: 'applets-screenshooter'});
        this._file = file;
        this._picture = Cairo.ImageSurface.createFromPNG(file.get_path());
        this._size = [this._picture.getWidth(), this._picture.getHeight()];
        // the picture with what is drawn beside it
        this._whole = {x: 0, y: 0, width: this._size[0], height: this._size[1]};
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
        header.pack_end(copy);
        header.pack_end(save);
        view.add_top_bar(header);
        view.add_top_bar(this._makeTools());

        const texture = Gdk.Texture.new_from_file(this._file);
        this._sheet = new Sheet(texture, () => ({...this._fit(), whole: this._whole}));
        this._canvas = new Gtk.DrawingArea({hexpand: true, vexpand: true});
        this._canvas.set_cursor_from_name('crosshair');
        this._canvas.set_draw_func((_a, cr) => {
            const {scale, x, y} = this._fit();
            cr.translate(x, y);
            cr.scale(scale, scale);
            cr.save();
            cr.rectangle(this._whole.x, this._whole.y, this._whole.width, this._whole.height);
            cr.clip();
            this._drawings.forEach(drawing => draw(cr, drawing));
            cr.restore();
            if (this._now)
                draw(cr, this._now);
            cr.$dispose();
        });
        const drag = new Gtk.GestureDrag();
        drag.connect('drag-begin', (_g, x, y) => this._begin(x, y));
        drag.connect('drag-update', (_g, dx, dy) => this._go(dx, dy));
        drag.connect('drag-end', () => this._end());
        this._canvas.add_controller(drag);
        this._canvas.connect('resize', () => this._sheet.queue_draw());
        const over = new Gtk.Overlay({child: this._sheet});
        over.add_overlay(this._canvas);
        this._toasts = new Adw.ToastOverlay({child: over});
        view.content = this._toasts;
        this.content = view;

        const [w, h] = this._size, part = Math.min(1, 1100 / w, 640 / h);
        this.set_default_size(Math.max(860, Math.round(w * part) + 2 * ROOM),
            Math.max(460, Math.round(h * part) + 106 + 2 * ROOM));
    }

    _button(header, icon, tooltip, action) {
        const button = new Gtk.Button({icon_name: icon, tooltip_text: tooltip, action_name: action});
        header.pack_start(button);
    }

    /** A tool, as what it draws. */
    _makeIcon(kind, points) {
        if (!points)
            return new Gtk.Image({icon_name: 'edit-clear-symbolic'});
        const area = new Gtk.DrawingArea({
            content_width: 20,
            content_height: 20,
            valign: Gtk.Align.CENTER,
            halign: Gtk.Align.CENTER,
        });
        area.set_draw_func((_a, cr) => {
            const {red, green, blue} = area.get_color();
            draw(cr, {kind, points, colour: [red, green, blue], width: kind === 'text' ? 1.5 : 2, text: 'T'});
            cr.$dispose();
        });
        return area;
    }

    _makeTools() {
        const bar = new Gtk.Box({
            spacing: 6,
            halign: Gtk.Align.CENTER,
            margin_bottom: 6,
            margin_start: 6,
            margin_end: 6,
        });
        let first = null;
        this.tools = new Map();
        for (const [kind, name, sample] of [...KINDS, ['eraser', N_('Eraser: drag over a drawing to remove it')]]) {
            const button = new Gtk.ToggleButton({
                child: this._makeIcon(kind, sample),
                tooltip_text: _(name),
                group: first,
                active: kind === this._kind,
                css_classes: ['flat'],
            });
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
            const dot = new Gtk.DrawingArea({
                content_width: 18,
                content_height: 18,
                valign: Gtk.Align.CENTER,
                halign: Gtk.Align.CENTER,
            });
            dot.set_draw_func((_a, cr, w, h) => {
                cr.arc(w / 2, h / 2, w / 2 - 1, 0, 2 * Math.PI);
                cr.setSourceRGB(...rgb(colour));
                cr.fillPreserve();
                cr.setSourceRGBA(0.5, 0.5, 0.5, 0.8);
                cr.setLineWidth(1);
                cr.stroke();
                cr.$dispose();
            });
            const button = new Gtk.ToggleButton({
                child: dot,
                tooltip_text: _(name),
                group: firstColour,
                active: !firstColour,
                css_classes: ['flat',
                    'circular'],
            });
            firstColour ??= button;
            button.connect('toggled', () => {
                if (button.active)
                    this._colour = rgb(colour);
            });
            this.swatches.set(name, button);
            bar.append(button);
        }
        const own = new Gtk.ColorDialogButton({
            dialog: new Gtk.ColorDialog({title: _('Colour'), with_alpha: false}),
            tooltip_text: _('Another colour'),
            valign: Gtk.Align.CENTER,
        });
        own.connect('notify::rgba', () => {
            this.swatches.forEach(button => (button.active = false));
            this._colour = [own.rgba.red, own.rgba.green, own.rgba.blue];
        });
        bar.append(own);
        bar.append(new Gtk.Separator({margin_start: 4, margin_end: 4}));
        this.thickness = new Gtk.Scale({
            adjustment: new Gtk.Adjustment({lower: 1, upper: 24, step_increment: 1, value: 5}),
            width_request: 120,
            tooltip_text: _('Thickness'),
            valign: Gtk.Align.CENTER,
        });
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

    /**
     * Where the picture is in the window, and how large: with what is beside it in the middle, and room around that.
     */
    _fit() {
        const [width, height] = [this._canvas.get_width(), this._canvas.get_height()];
        const {x, y, width: w, height: h} = this._whole;
        const scale = Math.max(0.01, Math.min((width - 2 * ROOM) / w, (height - 2 * ROOM) / h));
        return {scale, x: (width - w * scale) / 2 - x * scale, y: (height - h * scale) / 2 - y * scale};
    }

    /** A place in the window, in px of the picture; past the window's edge counts as at the edge. */
    _at(x, y) {
        const fit = this._fit(), within = (v, least, most) => Math.min(Math.max(v, least), most);
        const [cx, cy] = [within(x, 0, this._canvas.get_width()), within(y, 0, this._canvas.get_height())];
        return [(cx - fit.x) / fit.scale,
            (cy - fit.y) / fit.scale].map((v, i) => within(v, -FURTHEST, this._size[i] + FURTHEST));
    }

    /** What is drawn within the picture leaves it as large as it is, also where a thick line is over its edge. */
    _isInside({kind, points}) {
        return !['text', 'arrow'].includes(kind) &&
            points.every(at => at.every((v, i) => v >= 0 && v <= this._size[i]));
    }

    /** The picture and the drawings beside it, in whole px. */
    _measure() {
        const cr = new Cairo.Context(this._picture);
        const boxes = this._drawings.filter(drawing => !this._isInside(drawing)).map(drawing => extent(cr, drawing));
        cr.$dispose();
        const [left, top] = [0, 1].map(i => Math.floor(Math.min(0, ...boxes.map(box => box[i]))));
        const [right, bottom] = [0, 1].map(i => Math.ceil(Math.max(this._size[i], ...boxes.map(box => box[i + 2]))));
        this._whole = {x: left, y: top, width: right - left, height: bottom - top};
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
        const entry = new Gtk.Entry({placeholder_text: _('Type, then press Enter'), width_chars: 24});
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
        this._measure();
        this._sheet.queue_draw();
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
        const {x, y, width, height} = this._whole;
        const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, width, height);
        const cr = new Cairo.Context(surface);
        cr.translate(-x, -y);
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
        this._saved = this._state;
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

useLanguage(ARGV[1] ?? '');
GLib.set_prgname(APP_ID);
const app = new Adw.Application({application_id: APP_ID,
    flags: Gio.ApplicationFlags.NON_UNIQUE | Gio.ApplicationFlags.HANDLES_OPEN});
app.connect('open', (_a, [file]) => new Editor(app, file).present());
app.connect('activate', () => printerr('Which picture? editor.js FILE.png'));
app.run(['editor', ARGV[0]]);
