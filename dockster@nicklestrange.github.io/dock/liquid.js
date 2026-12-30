// SPDX-License-Identifier: GPL-2.0-or-later
//
// Liquid in a ball of glass, for the meters of super themes. The graphics card draws it: it flows, carries veins of
// light and bubbles, and its surface rocks when the level changes. It moves to the beat of lookClock.js, so it rests
// when nobody can see it.

import GObject from 'gi://GObject';
import St from 'gi://St';

import {ShaderEffect} from './shaderEffect.js';

const HOUR = 3600; // s; from the start again after that: a card can't count finely for ever
const CATCH_UP = 2.2; // how fast the level follows, a second
const CALM = 1.4; // how fast the waves settle, a second
const REST_WAVES = 0.012;
const MOST_WAVES = 0.09;

const DECLARATIONS = `
uniform float width, time, level, waves, tilt, seed, veins, bubbles, alarm;
uniform vec3 deep, colour, bright;

float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

// The same for the four corners round p, with what they share worked out once
float noise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f *= f * (3.0 - 2.0 * f);
    vec2 x = fract(vec2(i.x, i.x + 1.0) * 123.34), y = fract(vec2(i.y, i.y + 1.0) * 456.21);
    vec2 dx = x * (x + 45.32), dy = y * (y + 45.32);
    vec4 d = dx.xyxy + dy.xxyy;
    vec4 n = fract((x.xyxy + d) * (y.xxyy + d));
    vec2 m = mix(n.xz, n.yw, f.x);
    return mix(m.x, m.y, f.y);
}

const mat2 TURN = mat2(1.6, 1.2, -1.2, 1.6);

// Clouds: noise on finer and finer noise
float coarse(vec2 p) {
    float v = 0.5 * noise(p);
    p = TURN * p + 7.3;
    v += 0.25 * noise(p);
    p = TURN * p + 7.3;
    return v + 0.125 * noise(p) + 0.047;
}

float fine(vec2 p) {
    float v = 0.5 * noise(p);
    p = TURN * p + 7.3;
    v += 0.25 * noise(p);
    p = TURN * p + 7.3;
    v += 0.125 * noise(p);
    p = TURN * p + 7.3;
    return v + 0.0625 * noise(p) + 0.016;
}

// p: -1..1 from the middle, up; z: how far the glass comes forward there; front: the height of the surface
vec3 flowing(vec2 p, float z, float front) {
    vec2 q = p / (0.5 + 0.62 * z) + seed; // seen through the glass
    vec2 drift = vec2(sin(time * 0.11) * 0.35, -time * 0.13);
    float a = coarse(q * 1.25 + drift);
    float b = coarse(q * 1.25 + vec2(5.2, 1.3) - drift * 0.8 + a * 1.5);
    float cloud = fine(q * 1.5 + vec2(a, b) * 2.1 + vec2(time * 0.05, -time * 0.07));
    float ridge = 1.0 - abs(2.0 * fine(q * 1.7 + vec2(b, a) * 1.7 + vec2(-time * 0.06, -time * 0.11)) - 1.0);
    vec3 c = mix(deep, colour, smoothstep(0.22, 0.72, cloud + 0.12 * (b - 0.5)));
    c = mix(c, colour * 1.35 + bright * 0.12, smoothstep(0.55, 0.85, cloud));
    c += bright * pow(smoothstep(0.72, 1.0, ridge), 2.6) * (0.55 + 0.75 * smoothstep(0.4, 0.75, b)) * veins;
    c += bright * pow(smoothstep(0.55, 0.95, cloud * b * 2.3), 2.0) * 0.35 * veins;
    float under = front - p.y;
    c *= 0.42 + 0.72 * z; // darker to the sides
    c += colour * exp(-under * 7.0) * 0.55 + bright * exp(-under * 26.0) * 0.5; // light comes in at the top
    c += colour * pow(max(0.0, 1.0 - length(p - vec2(0.28, -0.55)) * 1.25), 2.0) * 0.9; // and gathers low
    for (int i = 0; i < 9; i++) {
        float k = float(i), turn = time / (2.6 + hash(vec2(k, 3.0)) * 3.5) + hash(vec2(k, 9.0)), at = fract(turn);
        if (hash(vec2(k, floor(turn))) > bubbles)
            continue;
        float s = (0.012 + 0.028 * hash(vec2(k, 1.0))) * (0.6 + at * 0.6);
        vec2 o = p - vec2((hash(vec2(k, 5.0)) - 0.5) * 1.25 + sin(time * 1.7 + k) * 0.03, mix(-0.95, front, at));
        float d = length(o);
        float skin = smoothstep(s, s * 0.72, d) * smoothstep(s * 0.35, s * 0.95, d) * 0.75;
        float glint = smoothstep(s * 0.4, 0.0, length(o - s * vec2(-0.35, 0.35))) * 0.8;
        c += bright * (skin + glint) * smoothstep(0.0, 0.12, at) * step(p.y, front);
    }
    return c * (1.0 + alarm * (0.35 + 0.35 * sin(time * 5.5)));
}

// px: how much of that a pixel is
vec4 liquid(vec2 p, float r, float px) {
    float z = sqrt(1.0 - r * r);
    // The surface: an ellipse, as a ball is seen from a little above
    float y0 = clamp(level * 1.72 - 0.84, -0.84, 0.88), reach = sqrt(1.0 - y0 * y0);
    float swell = sin(p.x * 3.1 + time * 2.1) * 0.5 + sin(p.x * 6.3 - time * 3.2) * 0.22 +
        (noise(vec2(p.x * 3.0 + time * 0.8, time * 0.6)) - 0.5) * 1.3;
    float wave = waves * swell + tilt * p.x;
    float bend = 0.105 * reach * sqrt(max(0.0, 1.0 - pow(p.x / reach, 2.0)));
    float front = y0 + wave - bend, back = y0 + wave * 0.6 + bend;
    float body = smoothstep(front + px * 1.5, front - px * 1.5, p.y);
    float top = smoothstep(back + px * 1.5, back - px * 1.5, p.y);
    vec3 c = vec3(0.0);
    if (body < 1.0) {
        if (top < 1.0) { // the empty glass, with a haze
            float haze = coarse(p / (0.5 + 0.62 * z) * 1.6 + seed + vec2(time * 0.05, -time * 0.09));
            c = vec3(0.012, 0.01, 0.014) + colour * 0.10 * haze * (1.0 - z * 0.4) +
                colour * 0.16 * exp(-(p.y - back) * 5.0) * step(back, p.y);
        }
        if (top > 0.0) { // the surface
            vec3 lid = mix(colour * 0.8 + bright * 0.1, deep + colour * 0.45, smoothstep(front, back, p.y));
            lid *= 0.55 + 0.8 * coarse(vec2(p.x * 3.0 + time * 0.3, p.y * 16.0 - time * 0.4));
            lid += bright * smoothstep(px * 4.0, 0.0, abs(p.y - back)) * 0.22;
            c = mix(c, lid * (0.45 + 0.6 * z), top);
        }
    }
    if (body > 0.0)
        c = mix(c, flowing(p, z, front), body);
    c += bright * smoothstep(px * 4.0, 0.0, abs(p.y - front)) * 0.45 * (0.3 + 0.7 * z) * step(abs(p.x), reach);
    // The glass
    c *= 1.0 - 0.72 * smoothstep(0.74, 1.0, r);
    c += mix(vec3(0.55, 0.5, 0.48), bright, 0.45) * pow(1.0 - z, 2.6) * 0.2 *
        (0.35 + 0.65 * smoothstep(-0.4, 0.9, dot(p, vec2(-0.6, 0.75))));
    vec2 w = mat2(0.86, -0.5, 0.5, 0.86) * (p - vec2(-0.3, 0.56));
    float shine = smoothstep(1.0, 0.0, length(w / vec2(0.44, 0.2)));
    c += vec3(1.0, 0.96, 0.9) * shine * shine * 0.42;
    c += vec3(0.65) * smoothstep(1.0, 0.2, length((p - vec2(-0.5, 0.47)) / vec2(0.075, 0.05)));
    c += mix(vec3(0.8), bright, 0.6) * smoothstep(0.055, 0.0, abs(r - 0.9)) *
        smoothstep(0.75, 1.0, dot(p / max(r, 0.001), vec2(0.567, -0.824))) * 0.35;
    float edge = smoothstep(1.0, 1.0 - px * 2.0, r);
    return vec4(c * edge, edge);
}
`;

const CODE = `
vec2 p = vec2(cogl_tex_coord_in[0].x * 2.0 - 1.0, 1.0 - cogl_tex_coord_in[0].y * 2.0);
float r = length(p);
cogl_color_out = r < 1.0 ? liquid(p, r, 2.0 / width) * cogl_color_in.a : vec4(0.0);
`;

const LiquidEffect = GObject.registerClass(
class LiquidEffect extends ShaderEffect {
    get declarations() {
        return DECLARATIONS;
    }

    get code() {
        return CODE;
    }
});

export const Liquid = GObject.registerClass(
class Liquid extends St.Widget {
    /**
     * size: px of the screen; look: {deep, colour, bright: [r, g, b] of 0..1, speed, veins, bubbles, seed};
     * clock: lookClock.js
     */
    constructor(size, {speed = 1, seed = 0, ...look}, clock) {
        super({width: size, height: size});
        this._speed = speed;
        this._clock = clock;
        this._level = null;
        this._target = 0;
        this._waves = REST_WAVES;
        this._tilt = 0;
        this._effect = new LiquidEffect();
        this.add_effect(this._effect);
        for (const [name, value] of Object.entries({veins: 0.5, bubbles: 0.5, ...look, seed, width: size, alarm: 0}))
            this._effect.set(name, value);
        clock.follow(this, () => this._beat());
    }

    /** 0..1; the first time it is there at once */
    set level(level) {
        this._target = level;
        if (this._level === null || !this._clock.time)
            this._level = level;
        this._beat();
    }

    set alarm(on) {
        this._effect.set('alarm', on ? 1 : 0);
        this._effect.queue_repaint();
    }

    _beat() {
        const {time} = this._clock, passed = time && this._last ? time - this._last : 0;
        this._last = time;
        const step = (this._target - this._level) * Math.min(1, passed * CATCH_UP);
        this._level += step;
        const stirred = Math.min(MOST_WAVES, REST_WAVES + Math.abs(this._target - this._level) * 0.4);
        this._waves = Math.max(stirred, this._waves - (this._waves - REST_WAVES) * Math.min(1, passed * CALM));
        this._tilt = this._waves * 0.8 * Math.sin(time * 1.9);
        this._effect.set('time', time * this._speed % HOUR);
        this._effect.set('level', this._level);
        this._effect.set('waves', this._waves);
        this._effect.set('tilt', this._tilt);
        this._effect.queue_repaint();
    }
});
