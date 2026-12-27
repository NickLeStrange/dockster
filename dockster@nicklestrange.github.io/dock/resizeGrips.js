// SPDX-License-Identifier: GPL-2.0-or-later
//
// Makes a bubble (popup.js) as large as the user drags it, by the edges and corners that aren't at the dock. Over them
// the pointer changes, and a corner has a few lines to show that it can be. A double click gives it its usual size
// back.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {cssColour} from '../shared/colours.js';
import {keepSide} from './reading.js';
import {scaleFactor} from './util.js';

const {START, END, FILL} = Clutter.ActorAlign, {CursorType} = Clutter;
export const THICK = 12; // px: how thick an edge is to the pointer
export const CORNER = 24;
const OUT = 8; // px: how far that is outside of what is in the bubble
const DOUBLE_MS = 400;

/** name: [which way it goes, across and down: -1, 0 or 1; the pointer] */
export const GRIPS = {
    left: [-1, 0, CursorType.EW_RESIZE], right: [1, 0, CursorType.EW_RESIZE], top: [0, -1, CursorType.NS_RESIZE],
    bottom: [0, 1, CursorType.NS_RESIZE],
    'top-left': [-1, -1, CursorType.NWSE_RESIZE], 'top-right': [1, -1, CursorType.NESW_RESIZE],
    'bottom-left': [-1, 1, CursorType.NESW_RESIZE], 'bottom-right': [1, 1, CursorType.NWSE_RESIZE],
}; // (the corners last: they are over the edges)
const AT_DOCK = {bottom: 1, top: -1, left: -1, right: 1}; // the way to the dock
// which corner has them
const LINES = {bottom: 'top-right', top: 'bottom-right', left: 'bottom-right', right: 'bottom-left'};

export const align = way => ({'-1': START, 0: FILL, 1: END})[way];

export class ResizeGrips {
    /** over: what is in the bubble, in layers; resize(width, height): in px of the screen; done(); reset() */
    constructor(bubble, over, {resize, done, reset}) {
        this._bubble = bubble;
        this._over = over;
        this._do = {resize, done, reset};
        this._grips = new Map();
        this._last = 0;
    }

    get grips() {
        return this._grips;
    }

    get resizing() {
        return Boolean(this._drag);
    }

    /** For the side the dock is on. */
    sync(position) {
        if (this._position === position)
            return;
        this._position = position;
        this._grips.forEach(grip => grip.destroy());
        this._grips.clear();
        const scale = scaleFactor(), across = position === 'left' || position === 'right';
        for (const [name, [dx, dy, cursor]] of Object.entries(GRIPS)) {
            if ((across ? dx : dy) === AT_DOCK[position])
                continue;
            const corner = dx && dy, size = (corner ? CORNER : THICK) * scale;
            const grip = new St.Widget({
                reactive: true,
                x_expand: true,
                y_expand: true,
                y_align: align(dy),
                translation_x: dx * OUT * scale,
                translation_y: dy * OUT * scale,
            });
            keepSide(grip, align(dx));
            if (dx)
                grip.width = size;
            if (dy)
                grip.height = size;
            grip.set_cursor_type(cursor);
            if (name === LINES[position])
                this._addLines(grip, dx, dy, size);
            grip.connect('button-press-event', (_a, event) => this._begin(grip, [dx, dy], event));
            grip.connect('motion-event', (_a, event) => this._move(event));
            grip.connect('button-release-event', () => this._end());
            this._grips.set(name, grip);
            this._over.add_child(grip);
        }
    }

    _addLines(grip, dx, dy, size) {
        const lines = new St.DrawingArea({
            width: size,
            height: size,
            style: `color: ${cssColour([128, 128, 128], 0.9)};`,
        });
        lines.connect('repaint', () => {
            const cr = lines.get_context();
            const {red, green, blue, alpha} = lines.get_theme_node().get_foreground_color();
            cr.setSourceRGBA(red / 255, green / 255, blue / 255, alpha / 255);
            cr.setLineWidth(1.5 * size / CORNER);
            const corner = [dx > 0 ? size : 0, dy > 0 ? size : 0];
            for (const part of [0.4, 0.62]) {
                cr.moveTo(corner[0] - dx * size * part, corner[1] - dy * size * 0.12);
                cr.lineTo(corner[0] - dx * size * 0.12, corner[1] - dy * size * part);
            }
            cr.stroke();
            cr.$dispose();
        });
        grip.add_child(lines);
    }

    /** Where the bubble is, on the screen. */
    get _box() {
        const [x, y] = this._over.get_transformed_position();
        const [width, height] = this._over.get_transformed_size();
        return {start: [x, y], size: [width, height]};
    }

    _begin(grip, ways, event) {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY)
            return Clutter.EVENT_STOP;
        const now = event.get_time();
        if (now - this._last < DOUBLE_MS) {
            this._last = 0;
            this._do.reset();
            return Clutter.EVENT_STOP;
        }
        this._last = now;
        const {start, size} = this._box, at = event.get_coords();
        // How far the pointer is from the edge it took: that stays so.
        const off = ways.map((way, i) => at[i] - (way > 0 ? start[i] + size[i] : start[i]));
        this._drag = {ways, off, moved: false, grab: global.stage.grab(grip)};
        return Clutter.EVENT_STOP;
    }

    _move(event) {
        const drag = this._drag;
        if (!drag)
            return Clutter.EVENT_PROPAGATE;
        const {start, size} = this._box, at = event.get_coords();
        const source = this._bubble.sourceActor;
        const [sx, sy] = source.get_transformed_position();
        const [sw, sh] = source.get_transformed_size();
        const middle = [sx + sw / 2, sy + sh / 2];
        const next = size.map((length, i) => {
            const way = drag.ways[i];
            if (!way)
                return length;
            const more = way * (at[i] - drag.off[i] - (way > 0 ? start[i] + length : start[i]));
            // In the middle over what it points at, it grows on both sides at once; at the screen's edge on one.
            const along = i === (this._position === 'left' || this._position === 'right' ? 1 : 0);
            const centred = Math.abs(start[i] + length / 2 - middle[i]) < 2;
            return length + more * (along && centred ? 2 : 1);
        });
        drag.moved = true;
        this._do.resize(...next.map(Math.round));
        this._bubble.actor.get_allocation_box(); // laid out now, so that a blur behind it is in the same frame
        return Clutter.EVENT_STOP;
    }

    _end() {
        this.stop();
        return Clutter.EVENT_STOP;
    }

    stop() {
        const drag = this._drag;
        if (!drag)
            return;
        this._drag = null;
        drag.grab.dismiss();
        if (drag.moved)
            this._do.done();
    }
}
