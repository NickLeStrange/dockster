// SPDX-License-Identifier: GPL-2.0-or-later
//
// What an icon does while its app starts (launchEffect) and while the pointer is on it (hoverEffect). Only sums and
// drawings: the dock (dock/iconMotion.js) and the settings window (prefs/motionPreview.js) both show them.
//
// An effect has:
//   pose(now): how the icon is at that moment, what differs from REST;
//   under(cr, now), over(cr, now): what is drawn behind and in front of it. The icon is 1 wide, its middle at 0, 0
//     and the edge of the screen below it, whichever edge that is;
//   ground(cr, w, h, now): what is drawn on all of its button, in px.
// `now`: t, seconds since it began; p, 0..1 how far it is in this round; round, how many there were; on, 0..1 how much
// of it there is, as it comes and goes; at, where the pointer is on the icon, -0.5..0.5 each way; colour, the icon's;
// ink, what shows up on the dock; colours are [r, g, b]; f, 0..1 how far the finale is. A launch has `period`, the
// seconds of a round; `rests`: each round begins and ends with the icon at rest. `finale`: the seconds of what comes
// when the app is there. A hover has `lasts`, the seconds it moves by itself; `follows`: it goes by the pointer;
// `comes`, the seconds it takes to come and go; `glides`: from icon to icon; `dims`: how much the others fade. `room`:
// how far it draws around the icon, if that is more than half of its size.

import Cairo from 'cairo';

import {roundedBox} from './shapes.js';

const {PI, sin, cos, abs, max, min, floor, hypot} = Math;
const TURN = 2 * PI;

/**
 * along, out: moved along the edge and away from it; x, y: right and down; wide, tall: its size along and out; from:
 * what stays where it is while it turns and grows, 'middle', 'base' (at the edge) or 'top'; turn: degrees; tilt:
 * degrees [back, sideways]; grey, fill: without colour, but for the lower part of it; glint: where a streak of light
 * is, 0..1; spread: how far its four quarters are apart; mirror: how much of its reflection there is under it.
 */
const REST = {along: 0, out: 0, x: 0, y: 0, wide: 1, tall: 1, from: 'middle', turn: 0, tilt: null, alpha: 1, bright: 0,
    grey: 0, fill: 1, glint: null, spread: 0, mirror: 0};

const clamp = (v, low = 0, high = 1) => min(high, max(low, v));
const smooth = v => clamp(v) ** 2 * (3 - 2 * clamp(v));
const part = (v, from, to) => clamp((v - from) / (to - from));
const bump = v => sin(PI * clamp(v)); // 0, 1 and 0 again
const arc = v => 4 * clamp(v) * (1 - clamp(v)); // the same, as something thrown
const chance = n => abs(sin(n * 127.1 + 311.7) * 43758.5453) % 1; // the same each time

const ink = (cr, colour, alpha) => cr.setSourceRGBA(...colour.map(c => c / 255), clamp(alpha));
const pale = (colour, much = 0.5) => colour.map(c => c + (255 - c) * much);

function disc(cr, x, y, r) {
    cr.newSubPath();
    cr.arc(x, y, r, 0, TURN);
    cr.fill();
}

function star(cr, x, y, r, points = 5, inner = 0.45, turn = 0) {
    cr.newSubPath();
    for (let i = 0; i < points * 2; i++) {
        const a = -PI / 2 + turn + i * PI / points, d = i % 2 ? r * inner : r;
        cr.lineTo(x + cos(a) * d, y + sin(a) * d);
    }
    cr.closePath();
    cr.fill();
}

/** Light that gets less from its middle on. */
function glow(cr, x, y, rx, ry, colour, alpha) {
    const light = new Cairo.RadialGradient(0, 0, 0, 0, 0, 1), rgb = colour.map(c => c / 255);
    light.addColorStopRGBA(0, ...rgb, clamp(alpha));
    light.addColorStopRGBA(0.55, ...rgb, clamp(alpha) * 0.45);
    light.addColorStopRGBA(1, ...rgb, 0);
    cr.save();
    cr.translate(x, y);
    cr.scale(rx, ry);
    cr.setSource(light);
    cr.newSubPath();
    cr.arc(0, 0, 1, 0, TURN);
    cr.fill();
    cr.restore();
}

/** As jelly: wide while it is low. much: -1..1 */
const squash = (much, from = 'base') => ({wide: 1 + much, tall: 1 - much * 0.85, from});

const LAUNCH = {
    // ---- Modern ----
    pulse: {period: 1.1, rests: true, pose: ({p}) => ({wide: 1 + 0.16 * bump(p) ** 2, tall: 1 + 0.16 * bump(p) ** 2})},
    breathe: {period: 1.8, rests: true,
        pose: ({p}) => ({alpha: 1 - 0.65 * bump(p) ** 2, wide: 1 - 0.05 * bump(p), tall: 1 - 0.05 * bump(p)})},
    ripple: {period: 1.4, rests: true,
        pose: ({p}) => ({wide: 1 - 0.08 * bump(p * 2.5), tall: 1 - 0.08 * bump(p * 2.5)}),
        under(cr, {p, colour}) {
            for (const late of [0, 0.22]) {
                const q = part(p, late, late + 0.78);
                if (q <= 0 || q >= 1)
                    continue;
                ink(cr, pale(colour, 0.2), 0.75 * (1 - q));
                cr.setLineWidth(0.07 * (1 - q) + 0.015);
                cr.newSubPath();
                cr.arc(0, 0, 0.42 + 0.5 * (1 - (1 - q) ** 2), 0, TURN);
                cr.stroke();
            }
        }},
    ring: {period: 1.2, pose: ({on}) => ({wide: 1 - 0.18 * on, tall: 1 - 0.18 * on}),
        over(cr, {t, on, colour}) {
            const from = t * 4.6, length = 1.2 + 1.6 * (0.5 + 0.5 * sin(t * 3.1));
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.setLineWidth(0.06);
            ink(cr, colour, 0.22 * on);
            cr.newSubPath();
            cr.arc(0, 0, 0.6, 0, TURN);
            cr.stroke();
            ink(cr, pale(colour, 0.25), on);
            cr.newSubPath();
            cr.arc(0, 0, 0.6, from, from + length);
            cr.stroke();
        }},
    shimmer: {period: 1.3, rests: true, pose: ({p}) => ({glint: part(p, 0.05, 0.75) * 1.5 - 0.25})},
    // ---- Classic ----
    bounce: {period: 0.75, rests: true, pose: ({p}) => {
        const low = bump(part(p, 0, 0.12)) + bump(part(p, 0.88, 1));
        return {out: 0.55 * arc(part(p, 0.08, 0.92)), ...squash(0.1 * low)};
    }},
    hop: {period: 1.5, rests: true, pose: ({p}) => {
        const crouch = bump(part(p, 0, 0.2));
        const land = bump(part(p, 0.52, 0.68));
        const settle = bump(part(p, 0.68, 0.84));
        return {out: 0.42 * arc(part(p, 0.16, 0.54)), ...squash(0.14 * crouch + 0.16 * land - 0.05 * settle)};
    }},
    swing: {period: 1.5, rests: true, pose: ({p}) => ({turn: 16 * sin(TURN * p), from: 'top'})},
    flip: {period: 1.3, rests: true, pose: ({p}) => ({wide: max(0.04, abs(cos(TURN * smooth(p))))})},
    spin: {period: 1.2, rests: true, pose: ({p}) => ({turn: 360 * smooth(p) % 360})},
    // ---- Creative ----
    rocket: {room: 1.6, period: 2.4, rests: true, pose: ({p, t}) => {
        const shake = part(p, 0, 0.2) * (1 - part(p, 0.26, 0.32));
        const up = part(p, 0.22, 0.5) ** 2;
        const down = part(p, 0.55, 0.85);
        const land = bump(part(p, 0.85, 1));
        const [out, alpha] = p < 0.55
            ? [1.3 * up, 1 - part(up, 0.6, 1)]
            : [1.3 * (1 - smooth(down)), part(down, 0, 0.35)];
        return {along: 0.025 * sin(t * 70) * shake, out, alpha, ...squash(0.1 * bump(part(p, 0, 0.24)) + 0.1 * land)};
    }, under(cr, {p, t}) {
        const up = part(p, 0.22, 0.5) ** 2;
        const thrust = p < 0.55 ? part(p, 0.05, 0.25) * (1 - part(up, 0.6, 1)) : 0.5 * bump(part(p, 0.58, 0.85));
        if (thrust <= 0)
            return;
        const out = p < 0.55
            ? 1.3 * up
            : 1.3 * (1 - smooth(part(p, 0.55, 0.85))), long = thrust * (0.5 + 0.12 * sin(t * 60));
        for (const [width, length, colour] of [[0.17, 1, [255, 106, 0]], [0.11, 0.72, [255, 190, 40]],
            [0.055, 0.42, [255, 250, 220]]]) {
            ink(cr, colour, 0.9 * thrust);
            cr.moveTo(-width, 0.42 - out);
            cr.curveTo(-width, 0.5 - out + long * length * 0.5, -width * 0.2, 0.5 - out + long * length * 0.8, 0,
                0.5 - out + long * length);
            cr.curveTo(width * 0.2, 0.5 - out + long * length * 0.8, width, 0.5 - out + long * length * 0.5, width,
                0.42 - out);
            cr.closePath();
            cr.fill();
        }
    }},
    fill: {period: 1.7, rests: true,
        pose: ({p}) => ({grey: part(p, 0, 0.1), fill: p < 0.1 ? 0 : smooth(part(p, 0.12, 0.9))})},
    assemble: {period: 1.7, rests: true,
        pose: ({p}) => ({spread: smooth(part(p, 0, 0.3)) * (1 - smooth(part(p, 0.45, 0.9)))})},
    orbit: {period: 1.5, pose: ({on}) => ({wide: 1 - 0.2 * on, tall: 1 - 0.2 * on}),
        over(cr, {t, on, colour}) {
            for (let i = 0; i < 3; i++) {
                for (let tail = 5; tail >= 0; tail--) {
                    const a = t * 4.2 + i * TURN / 3 - tail * 0.13;
                    ink(cr, pale(colour, 0.3), on * (tail ? 0.32 * (1 - tail / 6) : 1));
                    disc(cr, cos(a) * 0.6, sin(a) * 0.6, 0.065 * (1 - tail * 0.1));
                }
            }
        }},
    spotlight: {room: 0.75, period: 2, pose: ({on}) => ({bright: 0.14 * on}),
        under(cr, {t, on}) {
            const sway = 0.28 * sin(t * 2.4), light = new Cairo.LinearGradient(0, -1.15, 0, 0.5);
            light.addColorStopRGBA(0, 1, 0.97, 0.82, 0.62 * on);
            light.addColorStopRGBA(1, 1, 0.97, 0.82, 0.1 * on);
            cr.setSource(light);
            cr.moveTo(sway - 0.05, -1.15);
            cr.lineTo(sway + 0.05, -1.15);
            cr.lineTo(0.56 - sway * 0.2, 0.5);
            cr.lineTo(-0.56 - sway * 0.2, 0.5);
            cr.closePath();
            cr.fill();
            glow(cr, -sway * 0.2, 0.48, 0.62, 0.13, [255, 247, 210], 0.6 * on);
        }},
    // ---- Whacky and whimsical ----
    jelly: {period: 1.2, rests: true, pose: ({p}) => squash(0.24 * sin(3 * TURN * p) * (1 - p) ** 1.3)},
    popcorn: {period: 1.5, rests: true, pose: ({p, round}) => {
        const n = floor(clamp(p, 0, 0.9999) * 4);
        const q = p * 4 - n;
        const luck = [1, 2, 3].map(i => chance(round * 4 + n + i * 17));
        return {out: (0.12 + 0.45 * luck[0]) * arc(q), along: (luck[1] - 0.5) * 0.3 * bump(q),
            turn: (luck[2] - 0.5) * 40 * bump(q)};
    }},
    heartbeat: {period: 1.1, rests: true, pose: ({p}) => {
        const beat = 0.2 * bump(part(p, 0, 0.2)) + 0.13 * bump(part(p, 0.24, 0.46));
        return {wide: 1 + beat, tall: 1 + beat};
    }},
    dizzy: {period: 1.8,
        pose: ({t, on}) => ({turn: 11 * sin(t * 3.5) * on, along: 0.06 * sin(t * 3.5 + 0.6) * on, from: 'base'}),
        over(cr, {t, on}) {
            // (the near ones last)
            const stars = [0, 1, 2, 3].map(i => t * 3.4 + i * TURN / 4).sort((a, b) => sin(a) - sin(b));
            for (const a of stars) {
                const near = 0.5 + 0.5 * sin(a);
                ink(cr, [255, 205, 60], on * (0.45 + 0.55 * near));
                star(cr, cos(a) * 0.5 + 0.06 * sin(t * 3.5), -0.62 + sin(a) * 0.12, 0.07 + 0.05 * near, 5, 0.45, t * 2);
            }
        }},
    confetti: {room: 1.6, period: 0.9, rests: true, finale: 1.5,
        pose: ({p, f}) =>
            f === undefined ? {turn: 5 * sin(3 * TURN * p) * bump(p), wide: 1 + 0.06 * bump(p),
                tall: 1 + 0.06 * bump(p)}
                : {wide: 1 + 0.22 * bump(part(f, 0, 0.22)), tall: 1 + 0.22 * bump(part(f, 0, 0.22))},
        over(cr, {f}) {
            if (f === undefined)
                return;
            const colours = [[255, 89, 94], [255, 202, 58], [138, 201, 38], [25, 130, 196], [180, 110, 230]];
            for (let i = 0; i < 34; i++) {
                const a = -PI / 2 + (chance(i) - 0.5) * 2.6;
                const speed = 0.9 + 1.1 * chance(i + 50);
                const s = f * 1.35;
                const x = cos(a) * speed * s;
                const y = sin(a) * speed * s * 1.25 + 1.25 * s * s;
                const spin = f * 14 * (chance(i + 90) + 0.3) + i;
                cr.save();
                cr.translate(x, y - 0.1);
                cr.rotate(spin);
                cr.scale(1, 0.35 + 0.65 * abs(cos(spin * 1.3))); // it tumbles
                ink(cr, colours[i % 5], 1 - part(f, 0.65, 1));
                cr.rectangle(-0.05, -0.03, 0.1, 0.06);
                cr.fill();
                cr.restore();
            }
        }},
};

/** On all of the button: a tile. */
function tile(cr, w, h, colour, alpha, radius = 0.14) {
    roundedBox(cr, 0, 0, w, h, min(w, h) * radius);
    ink(cr, colour, alpha);
    cr.fill();
}

const fading = (t, lasts) => (1 - part(t, 0, lasts)) ** 1.4;

const HOVER = {
    // ---- Modern ----
    lift: {pose: ({on}) => ({out: 0.08 * on, wide: 1 + 0.03 * on, tall: 1 + 0.03 * on}),
        under: (cr, {on}) => glow(cr, 0, 0.47, 0.46, 0.09, [0, 0, 0], 0.7 * on)},
    tile: {ground(cr, w, h, {on, ink: light}) {
        tile(cr, w, h, light, 0.13 * on, 0.2);
        const shine = new Cairo.LinearGradient(0, 0, 0, h);
        shine.addColorStopRGBA(0, 1, 1, 1, 0.14 * on);
        shine.addColorStopRGBA(0.6, 1, 1, 1, 0);
        roundedBox(cr, 0, 0, w, h, min(w, h) * 0.2);
        cr.setSource(shine);
        cr.fill();
    }},
    light: {follows: true, ground(cr, w, h, {on, at, colour, ink: light}) {
        roundedBox(cr, 0, 0, w, h, min(w, h) * 0.12);
        cr.clip();
        ink(cr, light, 0.06 * on);
        cr.paint();
        const [x, y] = [w / 2 + at[0] * w, h / 2 + at[1] * h], far = max(w, h);
        glow(cr, x, y, far * 0.85, far * 0.85, pale(colour, 0.35), 0.75 * on);
        glow(cr, x, y, far * 0.3, far * 0.3, [255, 255, 255], 0.35 * on);
    }},
    slide: {glides: true, ground(cr, w, h, {on, ink: light}) {
        tile(cr, w, h, light, 0.16 * on, 0.14);
        roundedBox(cr, 0.5, 0.5, w - 1, h - 1, min(w, h) * 0.14);
        ink(cr, light, 0.16 * on);
        cr.setLineWidth(1);
        cr.stroke();
    }},
    trace: {comes: 0.45, ground(cr, w, h, {on, colour}) {
        const line = max(1.5, h * 0.035), r = min(w, h) * 0.14;
        const [wide, high] = [w - line, h - line], around = 2 * (wide + high) - 8 * r + TURN * r;
        tile(cr, w, h, colour, 0.1 * on);
        roundedBox(cr, line / 2, line / 2, wide, high, r);
        cr.setDash([max(0.01, around * on), around * 2], 0);
        cr.setLineWidth(line);
        cr.setLineCap(Cairo.LineCap.ROUND);
        ink(cr, pale(colour, 0.3), min(1, on * 4));
        cr.stroke();
        cr.setDash([], 0);
    }},
    // ---- Subtle ----
    brighten: {pose: ({on}) => ({bright: 0.2 * on})},
    grow: {pose: ({on}) => ({wide: 1 + 0.1 * on, tall: 1 + 0.1 * on})},
    press: {pose: ({on}) => ({wide: 1 - 0.1 * on, tall: 1 - 0.1 * on})},
    underline: {ground(cr, w, h, {on, colour}) {
        const line = max(2, h * 0.045), length = w * 0.8 * on;
        roundedBox(cr, (w - length) / 2, h - line, length, line, min(line, length) / 2);
        ink(cr, pale(colour, 0.25), min(1, on * 3));
        cr.fill();
    }},
    dim: {dims: 0.6},
    // ---- Creative ----
    tilt: {follows: true,
        pose: ({on, at}) => ({tilt: [-26 * at[1] * on, 26 * at[0] * on], wide: 1 + 0.05 * on, tall: 1 + 0.05 * on})},
    shine: {lasts: 0.7, pose: ({t}) => ({glint: t < 0.7 ? t / 0.7 * 1.5 - 0.25 : null})},
    aura: {comes: 0.25, under(cr, {on, colour}) {
        glow(cr, 0, 0, 0.55 + 0.25 * on, 0.55 + 0.25 * on, pale(colour, 0.2), on);
        glow(cr, 0, 0, 0.5 + 0.12 * on, 0.5 + 0.12 * on, pale(colour, 0.5), 0.8 * on);
    }},
    reflection: {pose: ({on}) => ({out: 0.1 * on, wide: 1 - 0.1 * on, tall: 1 - 0.1 * on, mirror: on})},
    magnet: {follows: true, pose: ({on, at}) => ({x: 0.2 * at[0] * on, y: 0.2 * at[1] * on})},
    // ---- Whacky and whimsical ----
    wiggle: {lasts: 0.7, pose: ({t}) => ({turn: 11 * sin(t * 26) * fading(t, 0.7)})},
    jelly: {lasts: 0.9, pose: ({t}) => squash(0.15 * sin(t * 19) * fading(t, 0.9))},
    nod: {lasts: 0.8, pose: ({t}) => {
        const nod = bump(part(t, 0, 0.32)) + 0.7 * bump(part(t, 0.36, 0.7));
        return {tall: 1 - 0.17 * nod, wide: 1 + 0.04 * nod, from: 'base'};
    }},
    peek: {lasts: 0.65, pose: ({t}) => {
        const down = smooth(part(t, 0, 0.16)) * (1 - smooth(part(t, 0.24, 0.42)));
        const up = bump(part(t, 0.38, 0.65));
        return {tall: 1 - 0.8 * down + 0.08 * up, wide: 1 + 0.06 * down - 0.05 * up, from: 'base'};
    }},
    sparkles: {lasts: Infinity, over(cr, {t, on}) {
        for (let i = 0; i < 6; i++) {
            const round = floor(t * 1.1 + i / 6);
            const q = t * 1.1 + i / 6 - round;
            const a = TURN * chance(round * 7 + i);
            const d = 0.3 + 0.22 * chance(round * 3 + i + 40);
            ink(cr, i % 2 ? [255, 255, 255] : [255, 222, 120], on * bump(q));
            star(cr, cos(a) * d, sin(a) * d, 0.13 * bump(q), 4, 0.22, q);
        }
    }},
};

/** For a window that asks for attention (dock/attention.js). */
export const ATTENTION = {
    period: 1,
    rests: true,
    pose: ({p}) => ({turn: 16 * sin(4 * TURN * p) * (1 - p), wide: 1 + 0.12 * bump(p), tall: 1 + 0.12 * bump(p)}),
};

/** For an icon that the pet plays with (dock/petPlans.js). */
export const JIGGLE = {
    period: 0.7,
    rests: true,
    pose: ({p}) => ({turn: 10 * sin(3 * TURN * p) * (1 - p), ...squash(-0.14 * sin(2 * TURN * p) * (1 - p))}),
};

export const launchEffect = name => LAUNCH[name] ?? null;
export const hoverEffect = name => HOVER[name] ?? null;

/** How the icon is, with all there is to know. */
export const poseOf = (effect, now) => ({...REST, ...effect.pose?.(now)});

/** Whether it is as it always is. */
export function isAtRest({grey, fill, glint, tilt, from: _from, ...pose}) {
    return Object.entries(pose).every(([key, value]) => abs(value - REST[key]) < 1e-6) && grey * (1 - fill) < 1e-6 &&
        (glint === null || glint <= -0.2 || glint >= 1.2) && (tilt === null || hypot(...tilt) < 1e-6);
}
