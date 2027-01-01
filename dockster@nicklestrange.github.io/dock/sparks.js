// SPDX-License-Identifier: GPL-2.0-or-later
//
// Sparks of super themes: points of light that rise and fade. The graphics card draws all of them at once, as one thing
// for GNOME to show. Where they are is worked out here, so what is left for the card is simple enough for any.

import GObject from 'gi://GObject';
import St from 'gi://St';

import {ShaderEffect} from './shaderEffect.js';

const STEP = 16; // one program is for up to so many, the next for twice that: to make one holds up the screen

const declarationsFor = count => `
uniform vec2 size;
uniform vec3 colour;
// Of each: where it is, how large, how strong. (GNOME 51 takes no lists.)
${Array.from({length: count}, (_v, i) => `uniform vec4 spark${i};`).join('\n')}

// far: 0 in its middle, 1 at its edge. (Without a card a processor does this: it has to be short, with no branches.)
vec4 shine(float far, float strength) {
    float white = max(0.0, 1.0 - far / 0.18);
    float light = 1.0 - min(far, 0.18) * 0.8333 - clamp(far - 0.18, 0.0, 0.32) * 2.09375 -
        clamp(far - 0.5, 0.0, 0.5) * 0.36;
    return (vec4(colour, 1.0) * (light - white) + vec4(1.0, 0.97, 0.88, 1.0) * white) * strength;
}

vec4 over(vec4 below, vec2 at, vec4 spark) {
    vec4 light = shine(length(at - spark.xy) / max(spark.z, 0.001), spark.w);
    return light + below * (1.0 - light.a);
}
`;

const codeFor = count => `
vec2 at = cogl_tex_coord_in[0].xy * size;
vec4 result = vec4(0.0);
${Array.from({length: count}, (_v, i) => `result = over(result, at, spark${i});`).join('\n')}
cogl_color_out = result * cogl_color_in.a;
`;

const effects = new Map(); // for how many -> class: GNOME keeps one program for each class

function effectFor(sparks) {
    const count = Math.max(1, Math.ceil(sparks / STEP)) * STEP; // (those left over don't shine)
    if (!effects.has(count)) {
        effects.set(count, GObject.registerClass({GTypeName: `DocksterSparks_${count}`}, class extends ShaderEffect {
            get declarations() {
                return declarationsFor(count);
            }

            get code() {
                return codeFor(count);
            }
        }));
    }
    return new (effects.get(count))();
}

export const Sparks = GObject.registerClass(
class Sparks extends St.Widget {
    /** box: {x, y, width, height}; colour: [r, g, b] of 0..1; count: how many */
    constructor(box, colour, count) {
        super(box);
        this._effect = effectFor(count);
        this.add_effect(this._effect);
        this._effect.set('colour', colour);
        this.connect('notify::size', () => this._effect.set('size', [this.width, this.height]));
        this._effect.set('size', [this.width, this.height]);
    }

    /** all: [x, y, how far its light goes, how strong: 0..1] of each */
    show(all) {
        all.forEach((spark, i) => this._effect.set(`spark${i}`, spark));
        this._effect.queue_repaint();
    }
});
