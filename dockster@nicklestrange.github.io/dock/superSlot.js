// SPDX-License-Identifier: GPL-2.0-or-later
//
// The slot of a super theme that one thing stands in, on the dock (superSkin.js) or the radial dock (radialSkin.js).

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {roundedBox} from '../shared/shapes.js';
import {rgb} from '../shared/superText.js';
import {Face} from './face.js';
import {scaleFactor} from './util.js';

const EDGE = 0.45; // of the ring: as wide is its dark edge, on either side

/**
 * The ring round what the keyboard is on, as the theme has it. It takes no room; unit: px of the stage; so are w, h;
 * scale: of what it is on, so that it is as thick on all
 */
export function focusRing({focus}, unit, w, h, round = focus.round * unit, scale = 1) {
    const line = Math.max(2 * scaleFactor(), focus.width * unit) / scale, all = line * (1 + 2 * EDGE);
    const out = focus.inset * unit;
    const holder = new St.Widget({layout_manager: new Clutter.FixedLayout(), width: 0, height: 0});
    const [wide, high] = [w, h].map(size => size - 2 * out);
    const ring = new Face(wide / scaleFactor(), high / scaleFactor(), (cr, width) => {
        cr.scale(width / wide, width / wide);
        const radius = Math.max(0, Math.min(round - out, wide / 2, high / 2) - all / 2);
        for (const [colour, thick] of [[focus.edge, all], [focus.colour, line]]) {
            roundedBox(cr, all / 2, all / 2, wide - all, high - all, radius);
            cr.setSourceRGBA(...rgb(colour), 1);
            cr.setLineWidth(thick);
            cr.stroke();
        }
    });
    ring.set_position(out, out);
    holder.add_child(ring);
    return holder;
}

/** Its layers under the picture in it, and those over that; what is in a state stays whole. */
function split({layers, ...look}) {
    const at = layers.findIndex(({kind}) => kind === 'icon' || kind === 'symbol');
    return at < 0 ? [{...look, layers}, null]
        : [{...look, layers: layers.slice(0, at)}, {...look, layers: layers.slice(at + 1)}];
}

export class Slot {
    /** skin: gives makeLook(look) and stateOf(item) */
    constructor(skin, item) {
        this._skin = skin;
        this._item = item;
        this._looks = [];
        this._large = []; // the same for when it is zoomed (zoom.js), as sharp
        this._big = null; // {zoom: how large it can get, look: for that, or null: it is being made}
        item.slot = this;
        item.connectObject('notify::hover', () => this.sync(), 'key-focus-in', () => this.sync(),
            'key-focus-out', () => this.sync(), 'destroy', () => (this._gone = true), this);
    }

    /** big: {zoom, look} if it can be zoomed, or null */
    show(job, look, big = null) {
        const key = JSON.stringify([job, big?.zoom]), isSame = key === this._key;
        if (isSame && big?.look === this._big?.look)
            return;
        this._dropLarge();
        this._big = big;
        if (isSame)
            return;
        this._looks.forEach(shown => shown.destroy());
        this._looks = this._add(look);
        this._key = key;
        this._dropRing(); // (it may have another size)
        this.sync();
    }

    _add(look) {
        const {frame} = this._item;
        const actors = split(look).map((part, i) => {
            if (!part)
                return null;
            const actor = this._skin.makeLook(part);
            frame.insert_child_at_index(actor, i ? -1 : 0);
            return actor;
        }).filter(Boolean);
        frame.badges?.lift(frame, this._skin); // nothing of the slot covers them
        return actors;
    }

    _dropLarge() {
        this._large.forEach(look => look.destroy());
        this._large = [];
        this._looks.forEach(look => look.show());
        this._isZoomed = false;
    }

    /** Whether it is larger than usual now. */
    set zoomed(value) {
        if (!this._big?.look || value === Boolean(this._isZoomed))
            return;
        this._isZoomed = value;
        if (value && !this._large.length) {
            this._large = this._add(this._big.look);
            this._large.forEach(look => look.set_scale(1 / this._big.zoom, 1 / this._big.zoom));
            this.sync(0);
        }
        this._large.forEach(look => (look.visible = value));
        this._looks.forEach(look => (look.visible = !value));
    }

    /** From the top left of all of the item. */
    allocate(x, y) {
        const box = new Clutter.ActorBox({x1: -x, y1: -y, x2: -x, y2: -y});
        [...this._looks, ...this._large, this._ring].forEach(look => look?.allocate(box));
        this._item.frame.badges?.allocate(box);
    }

    _dropRing() {
        this._ring?.destroy();
        this._ring = null;
    }

    _syncRing() {
        const {_item: item, _skin: skin} = this;
        if (!item.has_key_focus()) {
            this._dropRing();
        } else if (!this._ring) {
            this._ring = focusRing(skin.theme, skin.unit, item.width, item.height);
            item.frame.add_child(this._ring);
        }
    }

    /** duration: of what comes or goes, ms, if not the usual */
    sync(duration) {
        this._syncRing();
        const {states, fields, level} = this._skin.stateOf(this._item);
        for (const look of [...this._looks, ...this._large]) {
            Object.entries(states).forEach(([name, on]) => look.setState(name, on, duration));
            look.setFields(fields);
            if (level !== null)
                look.setLevel(level);
        }
    }

    /** The item is as it was without it. */
    stop() {
        if (this._gone)
            return;
        this._item.disconnectObject(this);
        [...this._looks, ...this._large].forEach(look => look.destroy());
        this._dropRing();
        this._item.frame.badges?.drop();
        this._item.slot = null;
    }
}
