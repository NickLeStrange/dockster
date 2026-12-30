// SPDX-License-Identifier: GPL-2.0-or-later
//
// Shows a <shader> of a super theme: its lines (gone through by shared/superShader.js) are drawn by the graphics card,
// to the beat of lookClock.js, so they rest when nobody can see them.

import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import {ShaderEffect} from './shaderEffect.js';

const HOUR = 3600; // s; from the start again after that: a card can't count finely for ever

const DECLARATIONS = `
uniform float time, level, round_;
uniform vec2 size;
uniform vec3 colour, colour2, colour3;

float random(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float noise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    return mix(mix(random(i), random(i + vec2(1.0, 0.0)), f.x),
        mix(random(i + vec2(0.0, 1.0)), random(i + vec2(1.0, 1.0)), f.x), f.y);
}

float clouds(vec2 p) {
    mat2 finer = mat2(1.6, 1.2, -1.2, 1.6);
    float v = 0.5 * noise(p);
    p = finer * p + 7.3;
    v += 0.25 * noise(p);
    p = finer * p + 7.3;
    v += 0.125 * noise(p);
    p = finer * p + 7.3;
    return v + 0.0625 * noise(p) + 0.03;
}

vec2 turned(vec2 p, float angle) {
    float a = radians(angle), s = sin(a), c = cos(a);
    return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}

vec4 plain_(vec4 c) {
    return c.a > 0.0 ? vec4(c.rgb / c.a, c.a) : vec4(0.0);
}
`;

const codeWith = lines => `
#define picture(at) plain_(texture2D(cogl_sampler0, clamp(at, 0.0, 1.0)))
vec2 uv = cogl_tex_coord_in[0].xy;
vec2 p = (uv - 0.5) * size;
vec4 result = vec4(0.0);
{
${lines}
}
vec2 out_ = abs((cogl_tex_coord_in[0].xy - 0.5) * size) - 0.5 * size + round_;
float edge_ = length(max(out_, 0.0)) + min(max(out_.x, out_.y), 0.0) - round_;
result = clamp(result, 0.0, 1.0);
result.a *= round_ > 0.0 ? clamp(0.5 - edge_, 0.0, 1.0) : 1.0;
cogl_color_out = vec4(result.rgb * result.a, result.a) * cogl_color_in.a;
#undef picture
`;

const effects = new Map(); // lines -> class: GNOME keeps one program for each class

function effectFor(lines) {
    if (!effects.has(lines)) {
        const name = `DocksterSuperShader_${GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, lines, -1)}`;
        effects.set(lines, GObject.registerClass({GTypeName: name}, class extends ShaderEffect {
            get declarations() {
                return DECLARATIONS;
            }

            get code() {
                return codeWith(lines);
            }
        }));
    }
    return new (effects.get(lines))();
}

/** Draws them over an actor, instead of what is on it: that is their picture(). Gives what sets one of its values. */
export function addShader(actor, {code, colours, size, round, speed}, clock) {
    const effect = effectFor(code);
    actor.add_effect(effect);
    const set = (name, value) => {
        effect.set(name, value);
        effect.queue_repaint();
    };
    const [colour, colour2 = colour, colour3 = colour2] = colours;
    Object.entries({colour, colour2, colour3, size, round_: round, level: 1, time: 0}).forEach(([name, value]) =>
        set(name, value));
    clock.follow(actor, () => set('time', clock.time * speed % HOUR));
    return set;
}
