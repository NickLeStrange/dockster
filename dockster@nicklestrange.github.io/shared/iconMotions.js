// SPDX-License-Identifier: GPL-2.0-or-later
//
// What moves by itself on an app's icon: the icon, all the time (icon-motion); the marks of a running app
// (indicator-motion), and how those come when the app opens (indicator-arrival). Only sums: the dock
// (dock/indicators.js) and the settings window (prefs/motionPreview.js) both show them.
//
// Each gives what differs from STILL. out: away from the icon, towards where the marks are, and for an icon towards the
// screen's edge; along: beside that; both in the sizes of what moves; wide, tall: its size; turn: in degrees; alpha.
// `phase` is in whole rounds, for things side by side that don't all do the same at once. Each round ends as it began.

const {PI, sin, cos, abs, exp, max, min} = Math;
const TURN = 2 * PI;

export const STILL = {out: 0, along: 0, wide: 1, tall: 1, turn: 0, alpha: 1};
const round = (t, seconds, phase = 0) => {
    const at = t / seconds + phase;
    return at - Math.floor(at);
};
const wave = (t, seconds, phase = 0) => sin((t / seconds + phase) * TURN);
const part = (v, from, to) => max(0, min(1, (v - from) / (to - from)));
const soft = v => v * v * (3 - 2 * v);
const bump = v => sin(PI * v) ** 2; // 0, 1 and 0 again, without a jolt
const sized = size => ({wide: size, tall: size});
/** Two beats close together, then a rest. */
const heartbeat = p => bump(part(p, 0, 0.22)) + 0.7 * bump(part(p, 0.2, 0.42));

/** t: seconds; phase: a little further for each icon along the dock */
const ICONS = {
    breathe: t => sized(1 + 0.045 * wave(t, 3.4)),
    float: (t, phase) => ({out: 0.05 * wave(t, 3.2, phase * 3)}),
    wave: (t, phase) => ({out: -0.1 * bump(part(round(t, 3.6, -phase), 0, 0.3))}),
    swing: (t, phase) => ({turn: 5 * wave(t, 2.6, phase * 2)}),
    wiggle: (t, phase) => {
        const p = part(round(t, 5, -phase * 4), 0, 0.22);
        return {turn: 9 * sin(p * 3 * TURN) * bump(p)};
    },
    jelly: (t, phase) => {
        const now = 0.045 * wave(t, 1.9, phase * 2);
        return {wide: 1 + now, tall: 1 - now};
    },
    heartbeat: t => sized(1 + 0.09 * heartbeat(round(t, 2))),
    flip: (t, phase) => ({wide: abs(cos(PI * soft(part(round(t, 6, -phase * 2), 0, 0.16)))) || 0.02}),
};

/** The same for marks, which are small: they do more. phase: also a little further for each mark of an icon */
const MARKS = {
    breathe: t => ({alpha: 0.7 + 0.3 * wave(t, 3)}),
    blink: (t, phase) => ({alpha: 0.6 + 0.4 * wave(t, 1.3, -phase)}),
    pulse: (t, phase) => sized(1 + 0.22 * wave(t, 1.6, -phase)),
    heartbeat: t => sized(1 + 0.4 * heartbeat(round(t, 1.7))),
    bob: (t, phase) => ({out: 0.22 * wave(t, 1.5, -phase)}),
    hop: (t, phase) => {
        const p = round(t, 1.8, -phase), up = part(p, 0, 0.4), lands = bump(part(p, 0.38, 0.55));
        return {out: -0.8 * 4 * up * (1 - up), wide: 1 + 0.25 * lands, tall: 1 - 0.3 * lands};
    },
    sway: (t, phase) => ({along: 0.3 * wave(t, 2.2, -phase)}),
    stretch: t => ({wide: 1 + 0.28 * wave(t, 2.4)}),
};

/** p: from 0 to 1, how far it has come; i: which of an icon's marks */
const ARRIVALS = {
    grow: p => ({...sized(soft(p)), alpha: part(p, 0, 0.3)}),
    pop: p => ({...sized(1 - exp(-6 * p) * cos(p * 2.5 * PI) * (1 - p)), alpha: part(p, 0, 0.15)}),
    drop: p => {
        const falls = part(p, 0, 0.45), again = part(p, 0.45, 0.8);
        return {out: falls < 1 ? -3 * (1 - falls ** 2) : -0.7 * 4 * again * (1 - again), alpha: part(p, 0, 0.2)};
    },
    rise: p => ({out: 2.2 * (1 - soft(p)), alpha: soft(p)}),
    slide: p => ({along: -5 * (1 - soft(p)), alpha: soft(p)}),
    spin: p => ({turn: 540 * (1 - soft(p)), ...sized(soft(part(p, 0, 0.7))), alpha: part(p, 0, 0.3)}),
    unroll: p => ({wide: soft(p) || 0.02, alpha: part(p, 0, 0.2)}),
    flash: p => ({alpha: p < 1 ? 0.5 - 0.5 * cos(p * 5 * PI) : 1, ...sized(1 + 0.6 * (1 - soft(p)))}),
};
export const ARRIVAL_S = 0.9;

const ask = (all, name, ...now) => all[name] ? {...STILL, ...all[name](...now)} : null;

/** null: that name is 'none', and nothing moves. */
export const iconPose = (name, t, phase) => ask(ICONS, name, t, phase);
export const markPose = (name, t, phase) => ask(MARKS, name, t, phase);
export const arrivalPose = (name, p) => ask(ARRIVALS, name, Math.max(0, Math.min(1, p)));

/** One on top of the other. */
export const both = (a, b) => ({out: a.out + b.out, along: a.along + b.along, wide: a.wide * b.wide,
    tall: a.tall * b.tall, turn: a.turn + b.turn,
    alpha: a.alpha * b.alpha});
