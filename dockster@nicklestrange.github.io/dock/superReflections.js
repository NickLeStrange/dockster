// SPDX-License-Identifier: GPL-2.0-or-later
//
// What stands on the bar of a super theme is mirrored in it, if its theme says so: <dock reflect="0.4">. It is the
// thing itself, drawn once more and upside down, so it shows all that it does. It moves and grows with it, and fades
// downwards.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {ShaderEffect} from './shaderEffect.js';

const CODE = `
float down = cogl_tex_coord_in[0].y;
cogl_color_out = texture2D(cogl_sampler0, cogl_tex_coord_in[0].xy) * cogl_color_in.a * strength *
    (1.0 - 0.9 * down * down);
`;

const Fading = GObject.registerClass({GTypeName: 'DocksterSuperReflections'},
class Fading extends ShaderEffect {
    get declarations() {
        return 'uniform float strength;';
    }

    get code() {
        return CODE;
    }
});

export const Reflections = GObject.registerClass(
class Reflections extends St.Widget {
    constructor() {
        super({name: 'docksterSuperReflections', layout_manager: new Clutter.FixedLayout(), clip_to_allocation: true});
        this._effect = new Fading();
        this.add_effect(this._effect);
        this._copies = new Map(); // item -> {copy, line: px from its top, where it is mirrored}
    }

    /**
     * items: Map of what is on the bar -> px from its top to where it stands; width: of the bar; top, to: px from the
     * top of the bar, where the items begin and where it ends; side: px that it may get longer at each end;
     * strength: 0 to 1
     */
    show(items, {width, top, to, side, strength}) {
        for (const item of this._copies.keys()) {
            if (!items.has(item))
                this._drop(item);
        }
        for (const [item, line] of items) {
            if (!this._copies.has(item))
                this._add(item);
            this._copies.get(item).line = line;
        }
        const from = Math.floor(top + Math.min(to, ...items.values())); // (they may have no place yet)
        this.visible = items.size > 0 && from < to;
        this._side = side;
        this._from = from;
        this.set({x: -side, y: from, width: width + 2 * side, height: Math.max(1, Math.ceil(to - from))});
        this._effect.set('strength', strength);
        items.forEach((_line, item) => this._place(item));
    }

    _add(item) {
        const copy = new Clutter.Clone({source: item.frame});
        this.add_child(copy);
        this._copies.set(item, {copy, line: 0});
        const place = () => this._place(item);
        item.connectObject('notify::allocation', place, 'notify::scale-x', place, 'notify::translation-x', place,
            'notify::translation-y', place, 'notify::opacity', place, 'notify::mapped', place,
            'destroy', () => this._drop(item), this);
    }

    _drop(item) {
        this._copies.get(item)?.copy.destroy();
        this._copies.delete(item);
        item.disconnectObject(this);
    }

    /** Upside down, right below where the item stands, and as large as that is now. */
    _place(item) {
        const {copy, line} = this._copies.get(item);
        copy.visible = item.mapped; // (one that went under "More apps" isn't on the dock)
        if (!item.mapped)
            return;
        const box = item.get_allocation_box(), {scale_x: scale} = item;
        const inner = item.frame.get_allocation_box(), {x1: inX, y1: inY} = inner;
        const [pivotX, pivotY] = item.get_pivot_point();
        const [width, height] = [box.get_width(), box.get_height()];
        const left = box.x1 + item.translation_x + pivotX * width * (1 - scale);
        const top = box.y1 + item.translation_y + pivotY * height * (1 - scale);
        copy.set({
            width: inner.get_width(),
            height: inner.get_height(),
            opacity: item.opacity,
            scale_x: scale,
            scale_y: -scale,
            translation_x: this._side + left + scale * inX,
            translation_y: top + scale * (2 * line - inY) - this._from,
        });
        // (only what is above the line: what lies in front of it is no part of the thing)
        copy.set_clip(-inX - width / 2, -inY - height, 2 * width, line + height);
    }
});
