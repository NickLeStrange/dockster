// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a stack splits into an icon for each window, and goes back (windowIcons.js; the settings window shows the same).
//
// at(p, i, count) is what the i-th icon beside the stack is like, p from 0 (in the stack) to 1 (in its place):
//   back: how much of its way it still is from there, 1 to 0; out: how far from the screen's edge, in icons; turn: in whole
//   turns; size; wide: its width only; alpha. What is left out is as in its place.

const {PI, abs, cos, exp, max, min, sin} = Math;
const within = v => min(1, max(0, v));
const soft = p => p * p * (3 - 2 * p);
const slowing = p => 1 - (1 - p) ** 3;
/** Goes a bit too far, and comes back. */
const over = p => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
/** The i-th of them begins later: its own p. lap: how much of the time each takes */
const inTurn = (p, i, count, lap = 0.55) => count < 2 ? p : within((p - i / (count - 1) * (1 - lap)) / lap);
const appears = (p, by = 0.2) => within(p / by);

const SPREADS = {
    slide: {ms: 280, at: p => ({alpha: p})},
    spring: {ms: 620, at: p => ({back: 1 - over(slowing(p)), size: 0.6 + 0.4 * over(p), alpha: appears(p)})},
    pop: {ms: 620, at(p, i, count) {
        const own = inTurn(p, i, count);
        return {size: own && 1 - exp(-5 * own) * cos(own * 3.2 * PI) * (1 - own), alpha: appears(own, 0.1)};
    }},
    deal: {ms: 640, at(p, i, count) {
        const own = soft(inTurn(p, i, count));
        return {back: 1 - own, out: 0.35 * sin(own * PI), turn: -0.5 * (1 - own), alpha: appears(p, 0.1)};
    }},
    fan: {ms: 600, at(p, i, count) {
        const open = sin(within(p) * PI);
        return {back: 1 - soft(p), out: 0.45 * open * (1 - i / count * 0.6), turn: 0.09 * (i + 1) * open, alpha: appears(p, 0.15)};
    }},
    flip: {ms: 640, at(p, i, count) {
        const own = inTurn(p, i, count);
        return {wide: abs(cos((1 - soft(own)) * 1.5 * PI)), alpha: appears(own)};
    }},
    drop: {ms: 760, at(p, i, count) {
        const own = inTurn(p, i, count, 0.7), falls = own < 0.45;
        return {out: falls ? 1.5 * (1 - (own / 0.45) ** 2) : 0.32 * abs(sin((own - 0.45) / 0.55 * 2 * PI)) * (1 - own) * 1.6, alpha: appears(own)};
    }},
    roll: {ms: 640, at(p, i) {
        const own = soft(p);
        return {back: 1 - own, turn: -(1 - own) * (i + 1) / 2, alpha: appears(p, 0.15)};
    }},
    leap: {ms: 720, at(p, i, count) {
        const own = inTurn(p, i, count, 0.65);
        return {back: 1 - own, out: 0.85 * sin(own * PI), size: 1 - 0.12 * abs(sin(own * 2 * PI)), alpha: appears(own, 0.1)};
    }},
    rise: {ms: 600, at(p, i, count) {
        const own = inTurn(p, i, count);
        return {out: over(own) - 1, alpha: appears(own, 0.4)};
    }},
    swirl: {ms: 700, at(p) {
        const left = 1 - soft(p), round = (1 - left) * 1.6 * PI;
        return {back: left * cos(round), out: 1.1 * left * sin(round), turn: -left, size: 1 - 0.6 * left, alpha: appears(p, 0.3)};
    }},
};

/** The one a setting names; the usual one if there is none of that name. */
export const spreadNamed = name => SPREADS[name] ?? SPREADS.slide;

/** An icon on its way, with all that at() left out. goes: it is on its way out, not back. room: how much of its own there is for it, 0 to 1. */
export function poseAt(spread, p, i, count, goes) {
    const room = goes ? slowing(p) : p ** 3;
    return {back: 0, out: 0, turn: 0, size: 1, wide: 1, ...spread.at(spread === SPREADS.slide ? room : p, i, count), room};
}

/** Where to begin the way back, half way out: with as much room as there is. */
export const turnedBack = p => Math.cbrt(slowing(p));
