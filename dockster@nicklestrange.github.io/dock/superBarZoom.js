// SPDX-License-Identifier: GPL-2.0-or-later
//
// The bar of a super theme while icons zoom: it gets longer at both ends, but what its maker drew keeps its shape. Its
// ends move as they are, its middle stays where it is, and only what is between them is drawn out a little.
//
// The graphics card does that, from one picture of the whole bar. At rest it has nothing to do, and the bar is as ever.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {ShaderEffect} from './shaderEffect.js';

const LEAST_PLAIN = 0.4; // of what is between an end and the middle of the bar: so much can always be drawn out

const DECLARATIONS = `
uniform vec2 size;
uniform vec4 bar;
uniform vec2 more, rigid;

float from(float x) {
    float middle = 0.5 * bar.y, near = middle - rigid.y, far = middle + rigid.y;
    if (x < near)
        return x < rigid.x - more.x ? x + more.x
            : rigid.x + (x - rigid.x + more.x) * (near - rigid.x) / (near - rigid.x + more.x);
    if (x > far) {
        float end = bar.y - rigid.x;
        return x > end + more.y ? x - more.y : far + (x - far) * (end - far) / (end - far + more.y);
    }
    return x;
}
`;

// (between two px of the picture, a part of each: it is moved by less than one at a time)
const CODE = `
vec2 uv = cogl_tex_coord_in[0].xy;
float x = uv.x * size.x - bar.x;
float at = uv.x * size.x + from(x) - x - 0.5, whole = floor(at);
vec4 left = texture2D(cogl_sampler0, vec2((whole + 0.5) / size.x, uv.y));
vec4 right = texture2D(cogl_sampler0, vec2((whole + 1.5) / size.x, uv.y));
cogl_color_out = mix(left, right, at - whole) * cogl_color_in.a;
`;

const Longer = GObject.registerClass({GTypeName: 'DocksterSuperBarZoom'},
class Longer extends ShaderEffect {
    get declarations() {
        return DECLARATIONS;
    }

    get code() {
        return CODE;
    }
});

export const BarZoom = GObject.registerClass(
class BarZoom extends St.Widget {
    /** What is added to `bar` is drawn out. */
    constructor() {
        super({name: 'docksterSuperBar', layout_manager: new Clutter.FixedLayout()});
        this.bar = new St.Widget({layout_manager: new Clutter.FixedLayout(), width: 0, height: 0});
        this.add_child(this.bar);
        this._effect = new Longer({enabled: false});
        this.add_effect(this._effect);
        this._more = [0, 0];
    }

    /**
     * px of the stage. above, below: what is over its edges; ends, middle: what isn't drawn out; most: how much longer
     * it can get at an end
     */
    setPlace({width, height, above, below, ends, middle, most}) {
        const side = Math.ceil(Math.max(above, below) + most);
        const key = [width, height, above, below, ends, middle, most].join();
        if (key === this._key)
            return;
        this._key = key;
        this.set({x: -side, y: -Math.ceil(above), width: width + 2 * side, height: Math.ceil(height + above + below)});
        this.bar.set_position(side, Math.ceil(above));
        const half = width / 2, end = Math.min(ends, half * (1 - LEAST_PLAIN) / 2);
        this._facts = {width, side, rigid: [end, Math.min(middle / 2, (half - end) * (1 - LEAST_PLAIN))]};
        this._show();
    }

    /** So many px longer at its left and right. */
    setMore(left, right) {
        if (left === this._more[0] && right === this._more[1])
            return;
        this._more = [left, right];
        this._show();
    }

    _show() {
        const {_effect: effect, _facts: facts} = this, isLonger = this._more.some(px => px > 0);
        this.clip_to_allocation = isLonger; // (the picture is of just this)
        effect.enabled = isLonger;
        if (!isLonger || !facts)
            return;
        const density = this.get_resource_scale(), px = values => values.map(value => value * density);
        // (GNOME's picture of something has 3 px more than that, 2 of them before it)
        effect.set('size', [this.width * density + 3, this.height * density + 3]);
        effect.set('bar', [facts.side * density + 2, facts.width * density, 0, 0]);
        effect.set('more', px(this._more));
        effect.set('rigid', px(facts.rigid));
        effect.queue_repaint();
    }
});
