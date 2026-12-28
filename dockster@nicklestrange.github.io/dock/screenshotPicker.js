// SPDX-License-Identifier: GPL-2.0-or-later
//
// Says what to take a screenshot of, or to record. The screen stands still, darker, with a bar at the top: a
// rectangle, a window, the whole screen or a shape drawn by hand. What is chosen is as bright as before.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_, N_} from '../shared/language.js';
import {symbolic} from './controls.js';
import {Face} from './face.js';
import {setPlaced} from './reading.js';
import {scaleFactor, toggleStyleClass} from './util.js';

const MODES = [
    ['rectangle', N_('Rectangle'), 'selection-mode', N_('Drag over what you want')],
    ['window', N_('Window'), 'focus-windows', N_('Click the window you want')],
    ['screen', N_('Full Screen'), 'video-display', ''],
    ['freeform', N_('Freeform'), 'document-edit', N_('Draw around what you want')],
];
const VIDEO_HINTS = {
    rectangle: N_('Drag over what you want to record'),
    window: N_('Click the window to record. The video is of its place on the screen'),
};
const LEAST = 5; // px: less is a click
const POINT_GAP = 3; // px between two points of a line

export const ScreenshotPicker = GObject.registerClass(
class ScreenshotPicker extends St.Widget {
    /**
     * content: the picture of the whole stage; picked(what), as in screenshot.js; record(rect); closed(); isVideo: to
     * begin with; mayRecord: not while it does already
     */
    constructor(content, settings, {picked, record, closed}, {isVideo = false, mayRecord = true} = {}) {
        const {width, height} = global.stage;
        super({reactive: true, can_focus: true, x: 0, y: 0, width, height, accessible_name: _('Screenshot')});
        Object.assign(this, {_settings: settings, _picked: picked, _record: record, _closed: closed,
            _isVideo: isVideo && mayRecord, _mayRecord: mayRecord});
        this.add_child(new Clutter.Actor({content, width, height}));
        // Dark on the four sides of what is chosen
        this._shades = Array.from({length: 4}, () => new St.Widget({style: 'background-color: rgba(0, 0, 0, 0.45);'}));
        this._shades.forEach(shade => this.add_child(shade));
        this._frame = new St.Widget({style_class: 'dockster-shot-frame', visible: false});
        this.add_child(this._frame);
        this._size = new St.Label({style_class: 'dockster-label dockster-shot-size', visible: false});
        this.add_child(this._size);
        this._makeBar();
        this.set_cursor_type(Clutter.CursorType.CROSSHAIR);
        this.connect('destroy', () => this._release());
    }

    get mode() {
        return this._mode;
    }

    get buttons() {
        return this._buttons;
    }

    /** Where the pointer is. */
    get _monitor() {
        const [x, y] = global.get_pointer();
        return Main.layoutManager.monitors.find(m => x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height) ??
            Main.layoutManager.primaryMonitor;
    }

    _makeBar() {
        const bar = new St.BoxLayout({style_class: 'dockster-shot-bar', reactive: true});
        bar.set_cursor_type(Clutter.CursorType.DEFAULT);
        this._buttons = new Map();
        const add = (icon, name, clicked) => {
            const box = new St.BoxLayout({style: 'spacing: 8px;'});
            box.add_child(symbolic(icon));
            if (icon !== 'window-close')
                box.add_child(new St.Label({text: name, y_align: Clutter.ActorAlign.CENTER}));
            const made = new St.Button({
                child: box,
                style_class: 'dockster-shot-button',
                can_focus: true,
                accessible_name: name,
            });
            made.connect('clicked', clicked);
            bar.add_child(made);
            return made;
        };
        for (const [mode, name, icon] of MODES)
            this._buttons.set(mode,
                add(icon, _(name), () => mode === 'screen' ? this._pick({rect: this._home}) : this._setMode(mode)));
        this._buttons.set('video', add('camera-video', _('Record a Video'), () => {
            this._isVideo = !this._isVideo;
            this._setMode(this._mode);
        }));
        this._buttons.get('video').visible = this._mayRecord;
        this._buttons.set('close', add('window-close', _('Close'), () => this.close()));
        this._hint = new St.Label({style_class: 'dockster-label', x_align: Clutter.ActorAlign.CENTER});
        this._top = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            style: 'spacing: 8px;',
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.START,
            margin_top: 24 * scaleFactor(),
        });
        this._top.add_child(bar);
        this._top.add_child(this._hint);
        this._home = this._monitor;
        const {x, y, width, height} = this._home;
        const home = new Clutter.Actor({layout_manager: new Clutter.BinLayout(), x, y, width, height});
        home.add_child(this._top);
        this.add_child(home);
    }

    _setMode(mode) {
        if (this._isVideo && mode === 'freeform') // a video is always a rectangle
            mode = 'rectangle';
        this._mode = mode;
        this._settings.set_string('screenshot-mode', mode);
        this._buttons.get('freeform').visible = !this._isVideo;
        this._buttons.forEach((made, name) => {
            made.checked = name === mode || name === 'video' && this._isVideo;
            toggleStyleClass(made, 'dockster-suggested', made.checked);
        });
        const hint = this._isVideo ? VIDEO_HINTS[mode] : MODES.find(([name]) => name === mode)[3];
        this._hint.text = `${_(hint)}. ${_('Esc: never mind')}`;
        this._reset();
    }

    _reset() {
        this._from = this._path = this._window = null;
        this._drawing?.destroy();
        this._drawing = null;
        this._choose(null);
        this._top.show();
    }

    /** Bright: this rectangle, or nothing. */
    _choose(rect) {
        const [w, h] = [this.width, this.height];
        const {x, y, width, height} = rect ?? {x: 0, y: 0, width: 0, height: 0};
        [[0, 0, w, y], [0, y + height, w, h - y - height], [0, y, x, height],
            [x + width, y, w - x - width, height]].forEach(([left, top, wide, high], i) =>
            this._shades[i].set({x: left, y: top, width: Math.max(0, wide), height: Math.max(0, high)}));
        this._frame.visible = Boolean(rect);
        this._frame.set({x, y, width, height});
        this._size.visible = Boolean(rect) && this._mode === 'rectangle';
        if (this._size.visible) {
            this._size.text = `${width} × ${height}`;
            this._size.set_position(x, Math.max(0, y - this._size.height - 6));
        }
    }

    /** The one on top there. */
    _windowAt(x, y) {
        const windows = global.display.sort_windows_by_stacking(global.workspace_manager.get_active_workspace()
            .list_windows()
            .filter(w => w.showing_on_its_workspace() && !w.minimized && !w.is_hidden() && w.get_compositor_private()));
        return windows.reverse().find(w => {
            const r = w.get_frame_rect();
            return x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height;
        }) ?? null;
    }

    /** Between two corners, as whole px within the stage. */
    _between([ax, ay], [bx, by]) {
        const fit = (n, most) => Math.max(0, Math.min(most, Math.round(n)));
        const [x1, x2] = [ax, bx].map(n => fit(n, this.width)).sort((a, b) => a - b);
        const [y1, y2] = [ay, by].map(n => fit(n, this.height)).sort((a, b) => a - b);
        return {x: x1, y: y1, width: x2 - x1, height: y2 - y1};
    }

    vfunc_button_press_event(event) {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY || this._top.contains(global.stage.get_event_actor(event)))
            return Clutter.EVENT_PROPAGATE;
        this._from = event.get_coords();
        this._top.hide(); // it may be over what is wanted
        if (this._mode === 'freeform') {
            this._path = [this._from];
            const m = this._monitor, scale = scaleFactor();
            this._drawing = new Face(m.width / scale, m.height / scale, (cr, w, h) => this._drawPath(cr, m, w, h));
            this._drawing.set_position(m.x, m.y);
            this.add_child(this._drawing);
        }
        return Clutter.EVENT_STOP;
    }

    _drawPath(cr, m, w, h) {
        if (!this._path)
            return;
        cr.scale(w / m.width, h / m.height);
        this._path.forEach(([x, y]) => cr.lineTo(x - m.x, y - m.y));
        cr.setLineWidth(5);
        cr.setSourceRGBA(0, 0, 0, 0.5);
        cr.strokePreserve();
        cr.setLineWidth(2.5);
        cr.setSourceRGBA(1, 1, 1, 1);
        cr.stroke();
    }

    vfunc_motion_event(event) {
        const at = event.get_coords();
        if (this._mode === 'window') {
            this._window = this._top.contains(global.stage.get_event_actor(event)) ? null : this._windowAt(...at);
            const rect = this._window?.get_frame_rect();
            this._choose(rect ? this._between([rect.x, rect.y], [rect.x + rect.width, rect.y + rect.height]) : null);
        } else if (this._path) {
            const [x, y] = this._path.at(-1);
            if (Math.hypot(at[0] - x, at[1] - y) >= POINT_GAP) {
                this._path.push(at);
                this._drawing.queue_repaint();
            }
        } else if (this._from) {
            this._choose(this._between(this._from, at));
        }
        return Clutter.EVENT_PROPAGATE;
    }

    vfunc_button_release_event(event) {
        if (!this._from)
            return Clutter.EVENT_PROPAGATE;
        const at = event.get_coords(), path = this._path;
        let what = null;
        if (this._mode === 'window') {
            const window = this._windowAt(...at);
            what = window && {window};
        } else {
            const xs = path?.map(p => p[0]) ?? [this._from[0], at[0]];
            const ys = path?.map(p => p[1]) ?? [this._from[1], at[1]];
            const rect = this._between([Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]);
            if (rect.width >= LEAST && rect.height >= LEAST)
                what = path ? {rect, path} : {rect};
        }
        if (what)
            this._pick(what);
        else
            this._reset();
        return Clutter.EVENT_STOP;
    }

    vfunc_key_press_event(event) {
        const key = event.get_key_symbol();
        if (key === Clutter.KEY_Escape) {
            this.close();
        } else if (key === Clutter.KEY_Return || key === Clutter.KEY_KP_Enter) {
            const window = global.display.focus_window;
            this._pick(this._mode === 'window' && window ? {window} : {rect: this._home});
        } else {
            return super.vfunc_key_press_event(event);
        }
        return Clutter.EVENT_STOP;
    }

    _pick(what) {
        const {_isVideo: isVideo, _record: record} = this;
        if (!isVideo)
            this._picked(what); // it has what it needs of the picture by the time this goes
        const {x, y, width, height} = what.rect ?? what.window.get_frame_rect();
        const rect = this._between([x, y], [x + width, y + height]);
        this.close();
        if (isVideo)
            record(rect);
    }

    open() {
        Main.layoutManager.addTopChrome(this);
        setPlaced(this);
        this._setMode(this._settings.get_string('screenshot-mode'));
        this._grab = Main.pushModal(this, {actionMode: Shell.ActionMode.SYSTEM_MODAL});
        // Tab goes through the buttons; the first press of it to the one in use.
        this.grab_key_focus();
        this.connect('captured-event', (_a, event) => {
            if (event.type() !== Clutter.EventType.KEY_PRESS ||
                ![Clutter.KEY_Tab, Clutter.KEY_ISO_Left_Tab].includes(event.get_key_symbol()))
                return Clutter.EVENT_PROPAGATE;
            const back = event.get_key_symbol() === Clutter.KEY_ISO_Left_Tab;
            this.navigate_focus(global.stage.get_key_focus(),
                back ? St.DirectionType.TAB_BACKWARD : St.DirectionType.TAB_FORWARD, true);
            return Clutter.EVENT_STOP;
        });
    }

    _release() {
        if (!this._grab)
            return;
        Main.popModal(this._grab);
        this._grab = null;
        this._closed();
    }

    close() {
        if (this._grab)
            this.destroy();
    }
});
