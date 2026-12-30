// SPDX-License-Identifier: GPL-2.0-or-later
//
// The picture of a window that floats over everything (pip.js): what is in it, moving it, making it larger or smaller
// by its edges, filling the screen, and choosing which part of the window shows. It is as wide for its height as what
// shows.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {PipControls} from './pipControls.js';
import {fingerOf} from './pointerDrag.js';
import {notches} from './wheel.js';
import {scaleFactor} from './util.js';

const EDGE = 12; // px: how thick an edge is to the pointer
const SMALLEST = 180; // px wide
const DOUBLE_MS = 400; // apart, two clicks are one
const MOVED = 4; // px, or it was only a click
const FULL_MS = 260, RESHAPE_MS = 220;
const LEAVE_MS = 250;
const STILL_MS = 2500; // until the controls go: the pointer has gone, or on a full screen keeps still
const VOLUME_STEP = 0.05;
const WHOLE = {x: 0, y: 0, width: 1, height: 1};
const {CursorType, EventType} = Clutter;
const CURSORS = {'-1,0': CursorType.EW_RESIZE, '1,0': CursorType.EW_RESIZE, '0,-1': CursorType.NS_RESIZE,
    '0,1': CursorType.NS_RESIZE,
    '-1,-1': CursorType.NWSE_RESIZE, '1,1': CursorType.NWSE_RESIZE, '1,-1': CursorType.NESW_RESIZE,
    '-1,1': CursorType.NESW_RESIZE};

const clamp = (value, least, most) => Math.max(least, Math.min(value, Math.max(least, most)));
const allocated = (actor, x, y, width, height) => actor.allocate(new Clutter.ActorBox({
    x1: x,
    y1: y,
    x2: x + width,
    y2: y + height,
}));

/** Part of a window, as large as it is made. */
const PipPicture = GObject.registerClass(
class PipPicture extends St.Widget {
    constructor(window) {
        super({clip_to_allocation: true});
        this._window = window;
        this.crop = null; // the part that shows, in parts of the window; null: all of it
        this._clone = new Clutter.Clone({source: window.get_compositor_private()});
        this.add_child(this._clone);
    }

    /** What shows, in px of the window with its shadow. */
    get part() {
        const frame = this._window.get_frame_rect();
        const buffer = this._window.get_buffer_rect();
        const crop = this.crop ?? WHOLE;
        return {
            x: frame.x - buffer.x + crop.x * frame.width,
            y: frame.y - buffer.y + crop.y * frame.height,
            width: Math.max(1, crop.width * frame.width),
            height: Math.max(1, crop.height * frame.height),
            buffer,
        };
    }

    vfunc_allocate(box) {
        this.set_allocation(box);
        const {x, y, width, buffer} = this.part, k = box.get_width() / width;
        allocated(this._clone, -x * k, -y * k, buffer.width * k, buffer.height * k);
    }
});

export const PipWindow = GObject.registerClass(
class PipWindow extends St.Widget {
    /** does, player, sounds: as in pipControls.js; moved(rect): the user has put it there */
    constructor(window, settings, {does, player, sounds, moved}) {
        super({
            style_class: 'dockster-pip',
            reactive: true,
            track_hover: true,
            accessible_name: _('Picture in picture: {name}',
                {name: window.get_title() ?? ''}),
        });
        this._moved = moved;
        this._drag = null;
        this._before = null; // where it was, while it fills the screen
        this._choosing = false; // which part shows
        this.picture = new PipPicture(window);
        this.add_child(this.picture);
        this.controls = new PipControls(settings, {
            player,
            sounds,
            does: {...does, full: () => this.toggleFull(), crop: () => this.choose()},
        });
        this.add_child(this.controls);
        this.connect('notify::hover', () => this._syncControls());
        this.connect('destroy', () => this._stop());
    }

    get aspect() {
        const {width, height} = this.picture.part;
        return width / height;
    }

    vfunc_allocate(box) {
        this.set_allocation(box);
        const [w, h] = [box.get_width(), box.get_height()], {aspect} = this;
        // (as wide as it can be; a screen has another shape)
        const width = Math.min(w, h * aspect), height = width / aspect;
        // Nothing is left over by rounding, unless there is something to be left over.
        const close = Math.abs(width - w) < 2 && Math.abs(height - h) < 2;
        allocated(this.picture, ...close ? [0, 0, w, h] : [(w - width) / 2, (h - height) / 2, width, height]);
        allocated(this.controls, 0, 0, w, h);
        for (const other of this.get_children()) {
            if (other !== this.picture && other !== this.controls)
                other.allocate_preferred_size(other.x, other.y);
        }
    }

    // ---- Where it is ----

    get rect() {
        return this._before ?? {x: this.x, y: this.y, width: this.width, height: this.height};
    }

    get isFull() {
        return Boolean(this._before);
    }

    _monitorAt(x, y) {
        const {monitors, primaryMonitor} = Main.layoutManager;
        return monitors.find(m => x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height) ?? primaryMonitor;
    }

    /** Puts it there, on the screen it is mostly on, as high as goes with its width. ms: it goes there in so long */
    put({x, y, width}, ms = 0) {
        const {aspect} = this, m = this._monitorAt(x + width / 2, y + width / aspect / 2);
        width = Math.round(clamp(width, SMALLEST * scaleFactor(), Math.min(m.width, m.height * aspect)));
        const height = Math.round(width / aspect);
        this._goTo({x: Math.round(clamp(x, m.x, m.x + m.width - width)),
            y: Math.round(clamp(y, m.y, m.y + m.height - height)), width, height}, ms);
    }

    _goTo(rect, ms) {
        this.remove_all_transitions();
        this.controls.fit(rect.width / scaleFactor());
        if (ms)
            this.ease({...rect, duration: ms, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        else
            this.set(rect);
    }

    /**
     * What shows has another shape, or the screen has: its middle stays where it is, and what is at the bottom stays
     * there.
     */
    reshape(ms = RESHAPE_MS) {
        this.queue_relayout();
        this.picture.queue_relayout();
        if (this._before) {
            const {x, y, width, height} = this._before;
            const m = this._monitorAt(x + width / 2, y + height / 2);
            this._goTo({x: m.x, y: m.y, width: m.width, height: m.height}, 0);
            return;
        }
        const {x, y, width, height} = this, m = this._monitorAt(x + width / 2, y + height / 2);
        const higher = width / this.aspect - height, low = y + height / 2 > m.y + m.height / 2;
        this.put({x, y: low ? y - higher : y, width}, ms);
    }

    /** All of the screen it is on, or as it was. */
    toggleFull() {
        if (this._before) {
            const before = this._before;
            this._before = null;
            this.put(before, FULL_MS);
        } else {
            const {x, y, width, height} = this, m = this._monitorAt(x + width / 2, y + height / 2);
            this._before = {x, y, width, height};
            this._goTo({x: m.x, y: m.y, width: m.width, height: m.height}, FULL_MS);
        }
        this.controls.sync({isFull: this.isFull});
        this._syncControls();
    }

    // ---- The controls come and go with the pointer ----

    _syncControls() {
        if (this._goneId)
            GLib.Source.remove(this._goneId);
        this._goneId = 0;
        const isNear = this.hover || this._isTouched;
        if (isNear && !this._choosing)
            this.controls.fade(true);
        if (this.hover && !this.isFull)
            return;
        this._goneId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, isNear ? STILL_MS : LEAVE_MS, () => {
            this._goneId = 0;
            this._isTouched = false;
            if (this.controls.dragging || this._drag)
                return GLib.SOURCE_REMOVE; // (letting go looks again)
            this.controls.fade(false);
            return GLib.SOURCE_REMOVE;
        });
    }

    // ---- The mouse: moving it, and its size ----

    /** Which edges are at this point: [-1, 0 or 1 across, the same down]. */
    _edgesAt(x, y) {
        if (this.isFull)
            return [0, 0];
        const thick = EDGE * scaleFactor();
        const way = (at, start, length) => at < start + thick ? -1 : at >= start + length - thick ? 1 : 0;
        return [way(x, this.x, this.width), way(y, this.y, this.height)];
    }

    vfunc_event(event) {
        if (this._drag && fingerOf(event) !== this._drag.finger) // another one
            return Clutter.EVENT_PROPAGATE;
        switch (event.type()) {
        case EventType.BUTTON_PRESS:
            if (global.stage.get_event_actor(event) !== this)
                return Clutter.EVENT_PROPAGATE; // one of the controls
            return event.get_button() === Clutter.BUTTON_PRIMARY ? this._pressed(event) : Clutter.EVENT_STOP;
        case EventType.TOUCH_BEGIN:
            if (this._drag || global.stage.get_event_actor(event) !== this)
                return Clutter.EVENT_PROPAGATE;
            this._isTouched = true; // no pointer comes to it, which would show the controls
            return this._pressed(event);
        case EventType.MOTION:
        case EventType.TOUCH_UPDATE:
            return this._motion(event);
        case EventType.BUTTON_RELEASE:
        case EventType.TOUCH_END:
        case EventType.TOUCH_CANCEL:
            return this._released();
        case EventType.SCROLL:
            this.controls.turn(notches(event) * VOLUME_STEP);
            return Clutter.EVENT_STOP;
        default:
            return Clutter.EVENT_PROPAGATE;
        }
    }

    _pressed(event) {
        const [x, y] = event.get_coords();
        if (this._choosing) {
            this._drag = {from: [x, y], area: true};
        } else {
            const now = event.get_time(), again = now - (this._pressedAt ?? 0) < DOUBLE_MS;
            this._pressedAt = again ? 0 : now;
            if (again) {
                this.toggleFull();
                return Clutter.EVENT_STOP;
            }
            this.remove_all_transitions();
            this._drag = {from: [x, y], rect: {...this.rect}, edges: this._edgesAt(x, y), moved: false};
        }
        this._drag.finger = fingerOf(event);
        this._drag.grab = global.stage.grab(this);
        return Clutter.EVENT_STOP;
    }

    _motion(event) {
        const [x, y] = event.get_coords(), drag = this._drag;
        if (!drag) {
            this.set_cursor_type(this._choosing
                ? CursorType.CROSSHAIR
                : CURSORS[this._edgesAt(x, y)] ?? CursorType.DEFAULT);
            if (this.isFull)
                this._syncControls();
            return Clutter.EVENT_PROPAGATE;
        }
        const by = [x - drag.from[0], y - drag.from[1]];
        if (drag.area) {
            this._drawArea(drag.from, [x, y]);
        } else if (!this.isFull && (drag.moved || Math.hypot(...by) > MOVED)) {
            drag.moved = true;
            if (drag.edges.some(Boolean))
                this._resize(drag, by);
            else
                this.put({x: drag.rect.x + by[0], y: drag.rect.y + by[1], width: drag.rect.width});
        }
        return Clutter.EVENT_STOP;
    }

    /** What is opposite of the edge or corner that moves stays where it is. */
    _resize({rect, edges: [across, down]}, [dx, dy]) {
        const {aspect} = this;
        const m = this._monitorAt(rect.x + rect.width / 2, rect.y + rect.height / 2);
        const room = [across < 0 ? rect.x + rect.width - m.x : m.x + m.width - rect.x,
            down < 0 ? rect.y + rect.height - m.y : m.y + m.height - rect.y];
        const wanted = Math.max(...[across && rect.width + across * dx,
            down && (rect.height + down * dy) * aspect].filter(Boolean));
        const width = clamp(wanted, SMALLEST * scaleFactor(), Math.min(room[0], room[1] * aspect));
        const height = width / aspect;
        this.put({
            x: across < 0 ? rect.x + rect.width - width : rect.x,
            y: down < 0 ? rect.y + rect.height - height : rect.y,
            width,
        });
    }

    _released() {
        const drag = this._drag;
        if (!drag)
            return Clutter.EVENT_PROPAGATE;
        this._endDrag();
        if (drag.area)
            this._chosen();
        else if (drag.moved)
            this._moved(this.rect);
        this._syncControls();
        return Clutter.EVENT_STOP;
    }

    _endDrag() {
        this._drag?.grab?.dismiss();
        this._drag = null;
    }

    // ---- Which part of the window shows ----

    /** All of the window, to draw a box on it. */
    choose() {
        this._endChoosing();
        this.userChose = true;
        this._choosing = true;
        this.controls.fade(false);
        this.picture.crop = null;
        this.reshape();
        this._area = new St.Widget({style_class: 'dockster-pip-area', visible: false});
        this._tip = new St.Label({
            style_class: 'dockster-pip-hint',
            text: _('Drag over the part you want to see'),
            x: 8 * scaleFactor(),
            y: 8 * scaleFactor(),
        });
        this.add_child(this._area);
        this.add_child(this._tip);
    }

    /** The box between two points, within the picture: [x, y, width, height] in its own px. */
    _boxIn(from, to) {
        const [px, py] = this.picture.get_transformed_position(), {width, height} = this.picture;
        const [xs, ys] = [[from[0], to[0]].map(x => clamp(x - px, 0, width)),
            [from[1], to[1]].map(y => clamp(y - py, 0, height))];
        return [Math.min(...xs), Math.min(...ys), Math.abs(xs[0] - xs[1]), Math.abs(ys[0] - ys[1])];
    }

    _drawArea(from, to) {
        const [x, y, width, height] = this._boxIn(from, to);
        this._box = {x, y, width, height};
        this._area.set({x: this.picture.x + x, y: this.picture.y + y, width, height, visible: true});
        this._tip.hide();
    }

    /** Only a click: all of the window. */
    _chosen() {
        const box = this._box, {width, height} = this.picture;
        this._endChoosing();
        if (box && box.width > MOVED * 3 && box.height > MOVED * 3)
            this.showPart({x: box.x / width, y: box.y / height, width: box.width / width, height: box.height / height});
    }

    _endChoosing() {
        this._choosing = false;
        this._box = null;
        this._area?.destroy();
        this._tip?.destroy();
        this._area = this._tip = null;
    }

    get choosing() {
        return this._choosing;
    }

    /** crop: as in PipPicture */
    showPart(crop) {
        this.picture.crop = crop;
        this.reshape();
    }

    _stop() {
        this._endDrag();
        if (this._goneId)
            GLib.Source.remove(this._goneId);
        this._goneId = 0;
    }
});
