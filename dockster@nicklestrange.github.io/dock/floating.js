// SPDX-License-Identifier: GPL-2.0-or-later
//
// A panel that the user moves and makes larger, as a window: the board of sticky notes, and each of them on the
// desktop.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {onDrag} from './pointerDrag.js';
import {keepSide} from './reading.js';
import {align, CORNER, GRIPS, THICK} from './resizeGrips.js';
import {scaleFactor} from './util.js';

const within = (value, low, high) => Math.round(Math.max(low, Math.min(value, Math.max(low, high))));

/** In front is what it shows, `face`; its edges and corners can be dragged. Signal: placed(moved), once the user
 * has let go; moved: not made larger */
export const Floating = GObject.registerClass({
    Signals: {'placed': {param_types: [GObject.TYPE_BOOLEAN]}},
}, class Floating extends St.Widget {
    /** room(x, y): where there is room for it, {x, y, width, height}, on the display with that place; smallest: [width,
     * height] in px of CSS; allowed(): whether it can be moved now */
    constructor(face, {room, smallest, allowed = () => true}) {
        super({layout_manager: new Clutter.BinLayout(), reactive: true, can_focus: true});
        this._room = room;
        this._smallest = smallest;
        this._allowed = allowed;
        face.set({x_expand: true, y_expand: true});
        this.add_child(face);
        const scale = scaleFactor();
        this.grips = Object.entries(GRIPS).map(([, [dx, dy, cursor]]) => {
            const size = (dx && dy ? CORNER : THICK) * scale / 2;
            const grip = new St.Widget({reactive: true, x_expand: true, y_expand: true, y_align: align(dy)});
            keepSide(grip, align(dx));
            if (dx)
                grip.width = size;
            if (dy)
                grip.height = size;
            grip.set_cursor_type(cursor);
            this._resizeBy(grip, dx, dy);
            this.add_child(grip);
            return grip;
        });
    }

    /** The display it is on. */
    get _here() {
        return this._room(this.x + this.width / 2, this.y + this.height / 2);
    }

    /** Where it is wanted, or as near as there is room for it. */
    put({x, y, width, height}, room = this._here) {
        const least = this._smallest.map(size => size * scaleFactor());
        this.width = within(width, least[0], room.width);
        this.height = within(height, least[1], room.height);
        this.set_position(within(x, room.x, room.x + room.width - this.width),
            within(y, room.y, room.y + room.height - this.height));
    }

    get box() {
        const {x, y, width, height} = this;
        return {x, y, width, height};
    }

    /** `handle` moves all of it. */
    moveBy(handle) {
        let start;
        onDrag(handle, {
            begun: () => (start = this.box),
            moved: (dx, dy, x, y) => this._allowed() &&
                this.put({...start, x: start.x + dx, y: start.y + dy}, this._room(x, y)),
            ended: () => this.emit('placed', true),
        });
    }

    /** The edges across from the grip stay where they are. */
    _resizeBy(grip, wayX, wayY) {
        let start;
        const side = (way, by, from, length, least, low, high) => {
            if (way < 0) {
                const to = within(from + by, low, from + length - least);
                return [to, from + length - to];
            }
            return [from, way ? within(length + by, least, high - from) : length];
        };
        onDrag(grip, {
            begun: () => (start = this.box),
            moved: (dx, dy) => {
                if (!this._allowed())
                    return;
                const room = this._here, least = this._smallest.map(size => size * scaleFactor());
                const [x, width] = side(wayX, dx, start.x, start.width, least[0], room.x, room.x + room.width);
                const [y, height] = side(wayY, dy, start.y, start.height, least[1], room.y, room.y + room.height);
                this.put({x, y, width, height}, room);
            },
            ended: () => this.emit('placed', false),
        });
    }
});
