// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the pet is held in each moment of what it does: where its chest, hips, head, legs and tail are (petModel.js).

const {PI, abs, cos, max, min, sin} = Math;
const SIDES = [-3.4, 3.4]; // the far legs and the near ones
const wave = t => sin(t * 2 * PI);

/** From the hips: many short pieces, each turned a bit further than the last. */
function tailFrom([x, y, z], angle, bend, {length = 17, sway = 0, sideways = 0, low = 1.6} = {}) {
    const pieces = 7, points = [[x, y, z]];
    for (let i = 0; i < pieces; i++) {
        const a = angle + bend * i / pieces + sway * sin(i / pieces * PI), [px, py, pz] = points.at(-1);
        points.push([px - cos(a) * length / pieces, max(low, py + sin(a) * length / pieces),
            pz + sideways * i / pieces]);
    }
    return points;
}

/** Four legs under a body, by where the feet are: [far front, far back, near front, near back] */
const legsTo = (chest, hips, feet) => feet.map(([x, y], i) => {
    const isBack = i % 2 === 1, z = SIDES[i >> 1];
    const from = isBack ? [hips[0], hips[1] - 2, z] : [chest[0], chest[1] - 2, z];
    const to = [x, y + 2.2, z], bend = isBack ? 1.8 : -0.9;
    return {from, to, knee: [(from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2, z]};
});

/** A leg that is out of sight, in its body. */
const tucked = at => ({from: at, knee: at, to: at, r: 1.5});

const ease = t => t * t * (3 - 2 * t);

/** Between two poses that are made alike: every number in them. */
function blend(a, b, t) {
    if (typeof a === 'number' && typeof b === 'number')
        return a + (b - a) * t;
    if (Array.isArray(a))
        return a.map((one, i) => blend(one, b[i], t));
    if (a && b && typeof a === 'object')
        return Object.fromEntries(Object.keys({...a, ...b}).map(key => [key, blend(a[key], b[key], t)]));
    return t < 0.5 ? a : b;
}

/** keys: [[when, pose]...]; the pose at t, gently from each to the next */
function through(keys, t) {
    const next = max(1, keys.findIndex(([when]) => when >= t)), [[from, a], [to, b]] = [keys[next - 1], keys[next]];
    return blend(a, b, ease(min(1, max(0, (t - from) / (to - from)))));
}

/** On its four feet, or leaping. feet: as in legsTo(); tail: [angle, bend, more], as in tailFrom() */
function onFeet({chest, hips, feet, head: [x, y, pitch, roll = 0], eyes = 'open', ears = 0, mouth = '', tail}) {
    const [angle, bend, more = {}] = tail;
    return {
        chest: {at: [...chest, 0]}, hips: {at: [...hips, 0]},
        head: {at: [x, y, 1], pitch, roll, eyes, ears, mouth},
        legs: legsTo(chest, hips, feet),
        tail: tailFrom([hips[0] - 4.5, hips[1] + 1.5, 0], angle, bend, more),
    };
}

// ---- Walking and running ----

/** px of the drawing a second. The steps are as long as this asks: a paw on the ground stays where it is. */
export const WALKS = 24;
export const RUNS = 92;
const [WALK_FRAMES, WALK_MS, RUN_FRAMES, RUN_MS] = [12, 60, 10, 36];

/** A foot: [x, y]. It is down for a part of the round, and then swings forward. lands: when, 0 to 1 */
function footOf(t, {home, way, down, lands, high, far = 0}) {
    const u = (t - lands + 1) % 1, half = way * down / 2;
    if (u < down)
        return [home + half - way * u, 0];
    const s = (u - down) / (1 - down);
    return [home - half + 2 * half * ease(s) - far * sin(s * 2 * PI), sin(s * PI) * high];
}

/** t: how far in the round of steps, 0 to 1. One foot after another: far back, far front, near back, near front */
function walking(t) {
    const up = (1 + cos(t * 4 * PI)) * 0.35, chest = [6, 12.4 + up, 0], hips = [-6.5, 12.9 - up, 0];
    const foot = (home, lands) =>
        footOf(t, {home, lands, way: WALKS * WALK_FRAMES * WALK_MS / 1000, down: 0.62, high: 2.8});
    return {
        chest: {at: chest}, hips: {at: hips},
        head: {at: [12, 20.8 + up * 0.6, 1], pitch: 0.03 * wave(t * 2)},
        legs: legsTo(chest, hips, [foot(7, 0.25), foot(-7, 0), foot(7, 0.75), foot(-7, 0.5)]),
        tail: tailFrom([-11, 14.5 - up, 0], 0.9, 0.9, {sway: 0.25 * wave(t)}),
    };
}

/** At a gallop: its back feet push, it flies stretched out, lands on its front feet, and gathers itself again. */
function running(t) {
    const long = cos((t - 0.37) * 2 * PI), up = (1 + cos((t - 0.37) * 4 * PI)) * 0.9, tips = 1.5 * wave(t - 0.08);
    const chest = [7 + long * 1.4, 11 + up + tips, 0], hips = [-6.6 - long * 1.4, 11 + up - tips, 0];
    const foot = (home, lands) =>
        footOf(t, {home, lands, way: RUNS * RUN_FRAMES * RUN_MS / 1000, down: 0.28, high: 5, far: 4});
    return {
        chest: {at: chest}, hips: {at: hips},
        head: {at: [14 + long, 18 + up + tips * 0.6, 1], ears: 0.5, eyes: 'wide', pitch: -0.05 * tips},
        legs: legsTo(chest, hips, [foot(9.5, 0.47), foot(-5, 0), foot(10.5, 0.54), foot(-4, 0.06)]),
        tail: tailFrom([-11.5 - long * 1.4, 13 + up - tips, 0], 0.35, 0.3, {sway: 0.4 * wave(t)}),
    };
}

/** Upright on its hips. breath: 0 to 1 */
function sitting({breath = 0, flick = 0, ...head} = {}) {
    const chest = [2.5, 13.2 + breath * 0.4, 0], hips = [-3.5, 7, 0];
    return {
        chest: {at: chest, r: 5.8}, hips: {at: hips, r: 7.2},
        head: {at: [5, 23 + breath * 0.6, 1.5], yaw: 0.75, ...head},
        legs: [
            {from: [3.5, 11, -2.6], knee: [4.6, 6.5, -2.6], to: [5.4, 2.2, -2.6]},
            {from: [-3, 6, -4.5], knee: [1, 5, -5.5], to: [1.5, 2.2, -5.5]},
            {from: [3.5, 11, 2.6], knee: [4.6, 6.5, 2.6], to: [5.4, 2.2, 2.6]},
            {from: [-3.5, 6, 4.5], knee: [1, 5.4, 5.6], to: [2, 2.2, 5.6]},
        ],
        // Around its feet; it lifts when it is flicked.
        tail: [[-9, 3.5, 0], [-11, 2.4, 4], [-8.5, 2.2, 8], [-4, 2.2 + flick * 2, 10], [1, 2.2 + flick * 5, 10.5],
            [4, 2.4 + flick * 8, 10]],
    };
}

// ---- Asleep ----

/** Curled up, its nose under its tail. */
function curled(t) {
    const breath = (1 + wave(t)) / 2;
    return {
        yaw: 0.1, tilt: -0.5, lift: [0, 5.7, 0],
        chest: {at: [7, 6 + breath * 0.3, -1], r: 6}, middle: [1, 7 + breath * 0.6, -4.5],
        hips: {at: [-6.5, 6.6 + breath * 0.4, 0], r: 7},
        head: {at: [6, 6.8 + breath * 0.2, 7.5], yaw: 2.35, pitch: -0.3, roll: 0.15, r: 8, eyes: 'closed', ears: 0.2},
        legs: [
            tucked([6, 5, -1]), tucked([-6, 5, -1]), {from: [6, 4, 3], knee: [3, 2.6, 7], to: [0, 2.2, 8]},
            {from: [-6, 4, 4], knee: [-7, 2.6, 8], to: [-3, 2.2, 9.5]},
        ],
        tail: [[-11, 4, -1], [-13, 3, 4], [-11.5, 2.8, 9], [-7, 2.8, 12.5], [-2, 3, 14], [2.5, 3.6, 14]],
    };
}

/** As a loaf. Its head sinks and the bubble at its nose grows, until that pops: up with its head, and asleep again. */
function loafing(t) {
    const hasPopped = t > 0.88;
    const breath = (1 + wave(t * 2)) / 2, nod = ease(min(1, t / 0.75)) * (t > 0.88 ? 1 - ease((t - 0.88) / 0.12) : 1);
    return {
        yaw: 0.6,
        chest: {at: [4.5, 6.8 + breath * 0.3, 0], r: 6.8}, hips: {at: [-5, 7 + breath * 0.5, 0], r: 7.4},
        head: {at: [8.5, 14.8 - nod * 2.2, 1.5], yaw: 0.7, pitch: -0.05 - nod * 0.22, ears: 0.1,
            eyes: hasPopped ? 'half' : 'closed'},
        bubble: {r: hasPopped ? 5 : 5.4 * during(t, 0.05, 0.84) * (0.8 + breath * 0.2), hasPopped},
        legs: [tucked([4, 6, -1]), tucked([-5, 6, -1]), {from: [6, 4, 2.5], knee: [7.5, 3, 2.5], to: [6.5, 2.6, 1.5]},
            tucked([-5, 6, 1])],
        tail: [[-10, 3.4, 2], [-12, 2.4, 5], [-9.5, 2.2, 8.5], [-5, 2.2, 10], [0, 2.2, 10.5]],
    };
}

/** Flat on its back, its front paws in the air and its back legs out. t: a paw twitches as it dreams */
function onItsBack(t) {
    const breath = (1 + wave(t * 2)) / 2, twitch = max(0, wave(t * 4)) * (t > 0.5 && t < 0.75 ? 1 : 0);
    // The elbow is towards its belly, the forearm goes back up towards its head, and the paw hangs from the wrist.
    const arm = (side, elbow, wrist, more) => ({from: [6, 9, side * 0.8], knee: [...elbow, side * 1.2], r: 2.2,
        to: [wrist[0], wrist[1] + more, side], paw: [wrist[0] - 3.4, wrist[1] - 1.6 - more, side * 0.8]});
    const leg = (side, up) => ({from: [-7, 7, side * 0.8], knee: [-13, 8.5 + up, side * 1.3], r: 2.6,
        to: [-19, 6 + up, side * 1.5], paw: [-20.5, 9 + up, side * 1.5]});
    return {
        yaw: 0.2, tilt: -0.3, turn: -2.7, lift: [0, 1.4, 0],
        chest: {at: [6, 6.4 + breath * 0.3, 0], r: 6}, hips: {at: [-6, 6.6, 0], r: 6.6},
        middle: [0, 6.6 + breath * 0.7, 0], bubble: {r: 1.6 + breath * 3},
        head: {at: [14.5, 10.2, 1.5], yaw: 0.75, pitch: 0.1, roll: -2.5, eyes: 'closed', ears: 0.7, r: 8},
        legs: [arm(-3.6, [1.5, 13.8], [6, 17.4], twitch), leg(-3.6, 1.5), arm(3.6, [-0.5, 12.5], [4, 16], twitch * 0.4),
            leg(3.6, 0)],
        tail: [[-11, 4, 1], [-14, 2.6, 4], [-17, 2.2, 7], [-19, 2.2, 10.5], [-18, 2.2, 14]],
    };
}

/** Paws tucked in: awake, but in no hurry. */
function resting(t, eyes = 'open') {
    const breath = (1 + wave(t)) / 2;
    return {
        chest: {at: [4, 7.4 + breath * 0.3, 0], r: 6.6}, hips: {at: [-5, 7.2 + breath * 0.4, 0], r: 7.2},
        head: {at: [8, 15.4 + breath * 0.4, 1.5], yaw: 0.75, eyes},
        legs: [
            {from: [6, 4, -3], knee: [9, 2.6, -3], to: [9.4, 2.3, -2]}, tucked([-5, 6, -1]),
            {from: [6, 4, 3], knee: [9, 2.6, 3], to: [9.4, 2.3, 2]}, tucked([-5, 6, 1]),
        ],
        tail: [[-10, 3.4, 2], [-12, 2.4, 5], [-9.5, 2.2, 8.5], [-5, 2.2, 10], [0, 2.2, 10.5]],
    };
}

// ---- Washing ----

/** Up and down in t, so many times. */
const strokes = (t, times) => (1 - cos(t * times * 2 * PI)) / 2;

/** First it licks a paw, and then wipes that from behind its ear down over its face, twice. */
function washingPaw(t) {
    const isLicking = t < 0.42, lick = strokes(t / 0.42, 3), wipe = (t - 0.42) / 0.58 * 2 % 1;
    const pose = sitting({eyes: 'closed', yaw: 0.85, roll: isLicking ? 0.05 : 0.3 - wipe * 0.2,
        pitch: isLicking ? -0.25 - lick * 0.2 : -0.35, ears: !isLicking && wipe < 0.45 ? 0.5 : 0,
        mouth: isLicking && lick > 0.4 ? 'lick' : ''});
    const over = ease(min(1, wipe * 1.5)), back = max(0, wipe - 0.8);
    const paw = isLicking ? [11.5, 19.5 + lick, 9] : [3.5 + over * 8 - back * 25, 31 - over * 12 + back * 45, 10.5];
    pose.legs[2] = {from: [4, 13, 3.5], knee: [9 - (isLicking ? 0 : 1), 13.5, 9.5], to: paw, r: 2.4,
        paw: isLicking ? [9.5, 21 + lick, 10] : [paw[0] - 1.5, paw[1] - 1.5, 11]};
    return pose;
}

/** Round to its side, in long licks along the fur. */
function washingSide(t) {
    const lick = strokes(t, 3), pose = sitting({eyes: 'closed'});
    return {
        ...pose, yaw: 0.25,
        chest: {at: [2, 12.6, 1], r: 5.8}, middle: [-2, 11, -1.5],
        head: {at: [-1.5, 14 + lick * 3, 10], yaw: 2.3, pitch: -0.55 + lick * 0.3, roll: 0.1, eyes: 'closed',
            ears: 0.25, mouth: lick > 0.15 && lick < 0.95 ? 'lick' : ''},
    };
}

/** Over its shoulder, down its back. */
function washingBack(t) {
    const lick = strokes(t, 3), pose = sitting({eyes: 'closed'});
    return {
        ...pose, yaw: 0.15,
        chest: {at: [3, 13, 0], r: 5.8}, middle: [-1, 11, 1],
        head: {at: [-4.5 - lick * 1.8, 20.5 - lick * 2.6, 3], yaw: 2.65, pitch: -0.5 - lick * 0.25, roll: -0.1,
            eyes: 'closed', ears: 0.35, mouth: lick > 0.15 && lick < 0.95 ? 'lick' : ''},
        tail: tailFrom([-9, 4, 0], 0.1, 0.5 + lick * 0.3, {length: 14}),
    };
}

function stretching(t) {
    const far = sin(t * PI), chest = [6 + far * 2, 12 - far * 5.5, 0], hips = [-6, 12.5 + far * 1.2, 0];
    return {
        chest: {at: chest}, hips: {at: hips},
        head: {at: [13 + far, 19 - far * 6, 1], eyes: far > 0.4 ? 'closed' : 'half', mouth: far > 0.6 ? 'open' : ''},
        legs: legsTo(chest, hips, [[7 + far * 7, 0], [-7, 0], [6 + far * 7, 0], [-8, 0]]),
        tail: tailFrom([-11, 15, 0], 1.1, 0.8),
    };
}

// ---- Jumping ----

const STANDS = onFeet({chest: [6, 12.5], hips: [-6.5, 12.2], head: [12, 20.5, 0], tail: [0.9, 0.9],
    feet: [[6.5, 0], [-7.5, 0], [6.5, 0], [-6.5, 0]]});
/** At the edge: what is below? */
const looksDown = (x, y, pitch, roll, sway) => onFeet({chest: [6.8, 10.6], hips: [-6, 12.6], head: [x, y, pitch, roll],
    tail: [0.25, 0.7, {sway}], eyes: 'wide', feet: [[8, 0], [-6, 0], [7, 0], [-8, 0]]});
const [LOW, NEAR] = [looksDown(15.5, 12, -0.75, 0, 0.2), looksDown(13.5, 17, -0.4, 0.14, -0.3)];
/** Its front paws are down the side, and it leans on them. */
const LEANS = onFeet({chest: [9.5, 4.5], hips: [-3, 12.8], head: [17, 6.5, -0.7], tail: [1.1, 0.5], eyes: 'wide',
    ears: 0.15, feet: [[10, -10], [-3.5, 0], [9.5, -8.5], [-5, 0]]});

/** It measures how far it is: its head goes down, back up and a bit to the side, and down again. */
const measuring = t => through([[0, STANDS], [0.2, LOW], [0.38, NEAR], [0.56, LOW],
    [0.74, looksDown(14, 16.5, -0.45, -0.14, 0.4)], [1, looksDown(15, 13, -0.65, 0, 0)]], t);

/** Not quite sure: one paw feels its way down, and comes back. */
function hesitating(t) {
    const far = sin(ease(t) * PI);
    const pose = looksDown(15 - far * 1.5, 13.5 + far * 1.5, -0.6, far * 0.08, 0.5 * wave(t * 2));
    const paw = onFeet({chest: [6.8, 10.6], hips: [-6, 12.6], head: [0, 0, 0], tail: [0, 0],
        feet: [[8, 0], [-6, 0], [7 + far * 3.4, -far * 6 + 0.8 * far * wave(t * 3)], [-8, 0]]}).legs[2];
    return {...pose, chest: {at: [6 - far, 11 - far * 0.5, 0]}, legs: pose.legs.map((leg, i) => i === 2 ? paw : leg)};
}

/** Its front paws slide down the side, slowly at first, and its back feet come to the edge. */
const sliding = t => through([[0, looksDown(15, 13, -0.65, 0, 0)], [0.35, onFeet({chest: [8, 8.6], hips: [-5, 13],
    head: [16, 11, -0.7], tail: [0.7, 0.6], eyes: 'wide', feet: [[9.6, -4], [-5, 0], [9, -2], [-7, 0]]})], [1, LEANS]], t);

/** Off with its front paws, then its back feet. The tail keeps it level, and its front paws reach for the ground. */
const diving = t => {
    const steer = {sway: 0.7 * sin(t * 3 * PI), sideways: 5 * cos(t * 3 * PI), low: -20};
    return through([
        [0, LEANS],
        [0.18, onFeet({chest: [12.5, 5.5], hips: [0.5, 11.5], head: [19.5, 8.5, -0.5], tail: [0.9, 0.3, steer],
            eyes: 'wide', ears: 0.3, feet: [[18, -2], [-4, 0], [16.5, -4], [-5, 0]]})],
        [0.42, onFeet({chest: [9, 11.5], hips: [-3.5, 14.5], head: [16, 16, -0.4], tail: [0.4, 0.5, steer], eyes: 'wide',
            ears: 0.45, feet: [[18.5, 8], [-14.5, 8], [17, 6], [-16, 9.5]]})],
        [0.75, onFeet({chest: [7.5, 12], hips: [-4, 17], head: [14, 16.5, -0.5], tail: [0.8, 0.6, steer], eyes: 'wide',
            ears: 0.4, feet: [[13, 2.5], [-8, 9], [12, 1.5], [-9.5, 10]]})],
        [1, onFeet({chest: [6, 10.5], hips: [-4.5, 17.5], head: [12.5, 15, -0.45], tail: [1.1, 0.5, steer], eyes: 'wide',
            ears: 0.3, feet: [[9.5, 0], [-6, 8], [8.5, 0], [-7.5, 9.5]]})],
    ], t);
};

/** Its front paws first, which give; then its back feet, and up again. */
const landing = t => through([
    [0, diving(1)],
    [0.3, onFeet({chest: [6.5, 6.8], hips: [-4, 14], head: [13.5, 10.5, -0.2], tail: [1.4, 0.3], eyes: 'half', ears: 0.4,
        feet: [[9.5, 0], [-3.5, 2.5], [8.5, 0], [-5, 3.5]]})],
    [0.55, onFeet({chest: [6.5, 7.4], hips: [-4.5, 8.8], head: [13, 13, 0], tail: [0.8, 0.6], ears: 0.2,
        feet: [[8.5, 0], [-3, 0], [7.5, 0], [-4.5, 0]]})],
    [1, STANDS]], t);

/** Before a jump over or up: low, its eyes on the place, and its behind wiggles. */
const aiming = t => onFeet({chest: [6, 8 + 0.3 * wave(t)], hips: [-5.5, 9.6 + 0.7 * wave(t * 3)],
    head: [12, 17 + 1.2 * wave(t), 0.32 + 0.1 * wave(t)], tail: [0.1, 0.3, {sway: 0.5 * wave(t * 3)}], eyes: 'wide',
    feet: [[8, 0], [-5 + 0.7 * wave(t * 3), 0], [7, 0], [-6.5 - 0.7 * wave(t * 3), 0]]});

/** up: rising (1) or coming down (-1) */
function leaping(up) {
    const chest = [6, 13 + up * 2.5, 0], hips = [-6, 12 - up * 2, 0];
    return {
        chest: {at: chest}, hips: {at: hips}, head: {at: [12.5, 20 + up * 3, 1], pitch: up * 0.25, eyes: 'wide'},
        legs: legsTo(chest, hips, [[13, 7 + up * 2], [-13, 4 - up * 3], [11.5, 6 + up * 2], [-11, 3 - up * 3]]),
        tail: tailFrom([-11, 12 - up * 2, 0], 0.5 - up * 0.5, 0.6),
    };
}

/** Hanging from the hand that holds it. */
function held(t) {
    const swing = wave(t) * 0.12;
    return {
        yaw: 0.9, roll: swing,
        chest: {at: [0, 21, 0], r: 5.8}, hips: {at: [-0.5, 9.5, 0], r: 6.6},
        head: {at: [2.5, 29, 1], yaw: 0.35, eyes: 'wide', ears: 0.2},
        legs: [
            {from: [2, 21, -4], knee: [6, 19, -4.6], to: [8, 16, -4.6]},
            {from: [0, 8, -3.6], knee: [4, 5, -4], to: [4, 0.5, -4]},
            {from: [2, 21, 4], knee: [6, 19, 4.6], to: [8, 16, 4.6]},
            {from: [0, 8, 3.6], knee: [4, 5, 4], to: [4, 0.5, 4]},
        ],
        tail: tailFrom([-4, 6, 0], -1.1, 0.5, {sway: 0.3 * wave(t), length: 12}),
    };
}

// ---- Up the side of a window, which is in the middle of the picture ----

const [CLIMB_FRAMES, CLIMB_MS, RISE] = [14, 68, 22]; // RISE: px in a round, half of it with each front paw

/** From 0 to 1 as t goes from one to the other. */
const during = (t, from, to) => {
    const part = min(1, max(0, (t - from) / (to - from)));
    return part * part * (3 - 2 * part);
};
/** It only rises while it pulls itself up, not while a paw reaches. */
const risen = t => RISE / 2 * (during(t, 0.2, 0.5) + during(t, 0.7, 1));

/** px it is higher after so many seconds: each paw stays where its claws are. */
export function climbed(seconds) {
    const frames = Math.floor(seconds * 1000 / CLIMB_MS);
    return Math.floor(frames / CLIMB_FRAMES) * RISE + risen(frames % CLIMB_FRAMES / CLIMB_FRAMES);
}

/** One front paw reaches up and digs in, the back legs push, and it hauls itself up; then the other. */
function climbing(t) {
    /** Where a paw is that lets go at `from` and holds on again at `to`: [x, y], from the lowest it gets */
    const paw = (low, from, to, away) => {
        const moved = during(t, from, to), start = risen(from);
        return [-1.4 - sin(moved * PI) * away, low + start + moved * RISE - risen(t)];
    };
    const reach = sin(during(t, 0, 0.4) * PI) + sin(during(t, 0.5, 0.9) * PI), z = 5.5;
    const chest = [-11, 25 + reach * 2.2, 0], hips = [-13, 13.5 - reach * 1.2, 0];
    const front = [paw(26, 0, 0.2, 5), paw(26, 0.5, 0.7, 5)], back = [paw(0.5, 0.74, 0.96, 4), paw(0.5, 0.24, 0.46, 4)];
    // The elbow is out while the arm is bent, and the knee up while the leg is; straight there is nothing of that.
    const arm = ([x, y], side) => {
        const bent = max(0, 1 - abs(y - chest[1]) / 22);
        return {from: [chest[0] + 3, chest[1] + 2, side * 0.8], to: [x, y, side], r: 2.4,
            knee: [(chest[0] + 3 + x) / 2 - bent, (chest[1] + 2 + y) / 2 - bent * 4, side]};
    };
    const leg = ([x, y], side) => {
        const bent = max(0, min(1, y / 13));
        return {from: [hips[0] + 1, hips[1], side * 0.8], to: [x - 0.6, y, side], r: 2.8,
            knee: [(hips[0] + x) / 2 + 1 + bent, (hips[1] + y) / 2 + bent * 4.5, side]};
    };
    return {
        yaw: 0.16, tilt: -0.12,
        chest: {at: chest, r: 5.6}, hips: {at: hips, r: 6.6},
        head: {at: [-14, 35 + reach * 2, -1], yaw: 0.6, pitch: 0.4 + reach * 0.1, roll: 0.1 * wave(t), r: 8,
            ears: 0.25},
        legs: [arm(front[0], -z), leg(back[0], -z), arm(front[1], z), leg(back[1], z)],
        claws: [...front, ...back].map(([x, y], i) => [x + 2.9, y + 0.5, i % 2 ? z : -z]).filter(([x]) => x > 1),
        tail: tailFrom([-15, 9.5, 0], -1, 0.9, {length: 14, sway: 0.4 * wave(t)}),
    };
}

/** Against a wall in the middle of the picture as it races about: onto it with all four, low, and off again. */
const kicking = t => {
    const pose = ({chest, hips, head: [x, y, yaw], front, back, tail}) => ({
        yaw: 0.2, tilt: -0.12,
        chest: {at: [...chest, 0], r: 5.6}, hips: {at: [...hips, 0], r: 6.6},
        head: {at: [x, y, 0], yaw, pitch: 0.1, r: 8, eyes: 'wide', ears: 0.5},
        legs: [-4.5, 4.5].flatMap((z, i) => [
            {from: [chest[0] + 2, chest[1], z * 0.8], to: [front[0] - i, front[1] - i * 4, z], r: 2.4,
                knee: [(chest[0] + front[0]) / 2, (chest[1] + front[1]) / 2 - 2, z]},
            {from: [hips[0] + 1, hips[1], z * 0.8], to: [back[0], back[1] - i * 4, z], r: 2.7,
                knee: [(hips[0] + back[0]) / 2 + 1, (hips[1] + back[1]) / 2 + 2.5, z]}]),
        tail: tailFrom([hips[0] - 3, hips[1] - 2, 0], tail, 0.6, {length: 15, low: -20}),
    });
    return through([
        [0, pose({chest: [-10, 20], hips: [-18, 10], head: [-9, 30, 0.4], front: [-1.4, 27], back: [-8, 6],
            tail: -0.2})],
        [0.4, pose({chest: [-8.5, 20], hips: [-10, 10.5], head: [-12, 30, 0.9], front: [-1.4, 26], back: [-1.8, 8],
            tail: 0.5})],
        [1, pose({chest: [-19, 21], hips: [-13.5, 12.5], head: [-23, 29, 2.7], front: [-13, 17], back: [-1.8, 8],
            tail: 0.9})],
    ], t);
};

// ---- After its own tail ----

const spin = PI * 2;

/** Bent round towards its tail, as it runs in a circle. */
function chasing(t) {
    const step = (x, z, phase) => [x - 2.4 * cos((t * 3 + phase) * spin), 2.2 + max(0, wave(t * 3 + phase)) * 2.4, z];
    const up = abs(wave(t * 3)) * 0.8;
    const leg = (from, to) => ({from, to, knee: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]});
    return {
        yaw: 0.3 + t * spin, tilt: -0.35, lift: [0, 1, 0],
        chest: {at: [6.5, 11 + up, 1.5]}, middle: [1, 11.6 + up, -3], hips: {at: [-6, 11 + up, 0]},
        head: {at: [7, 14.5 + up, 9], yaw: 2.1, pitch: -0.2, eyes: 'wide', ears: 0.35, mouth: 'open'},
        legs: [leg([7, 9, -2], step(8, -2, 0)), leg([-7, 9, -3], step(-7, -4, 0.3)), leg([6, 9, 4], step(6, 5, 0.5)),
            leg([-6, 9, 3], step(-6, 3, 0.8))],
        tail: [[-10, 12, 1], [-12.5, 12.5, 4], [-13, 12.5, 7.5], [-11.5, 12.5, 11], [-8.5, 12.5, 13.5], [-5, 12.5, 15]],
    };
}

/** On its side, its tail in its mouth and between its paws. kick: 0 to 1 */
function caught(kick, eyes = 'happy') {
    return {
        yaw: 0.3, tilt: -0.5, turn: -1.3, lift: [0, 6.8, 0],
        chest: {at: [6, 5.8, 0], r: 5.8}, middle: [0, 5.8, -2], hips: {at: [-6, 6.2, 0], r: 6.6},
        head: {at: [12, 7, 5], yaw: 1.35, pitch: -0.15, roll: -0.75, r: 8, eyes, ears: 0.2, mouth: 'open'},
        legs: [
            {from: [6, 7, 3], knee: [8, 7, 9], to: [9.5, 5, 13]},
            {from: [-6, 8, 4], knee: [-7 + kick * 3, 8, 9], to: [-9 + kick * 8, 6.5, 12]},
            {from: [5, 3.5, 4], knee: [5, 3, 10], to: [7, 2.4, 14.5]},
            {from: [-6, 3.5, 4], knee: [-4 - kick * 3, 3, 9.5], to: [-1 - kick * 8, 2.4, 13]},
        ],
        tail: [[-11, 4, 1], [-15, 2.6, 6], [-14, 2.2, 12], [-7, 2.2, 16.5], [2, 2.6, 17.5], [10.5, 3.6, 15]],
    };
}

/** Over it goes. */
const flopping = t => through([[0, chasing(0)], [0.3, {...chasing(0.02), yaw: 0.3}], [0.75, caught(0.5, 'wide')],
    [0.88, blend(caught(0.5, 'closed'), chasing(0), 0.06)], [1, caught(0)]], t);

const cross = flick => sitting({eyes: 'cross', ears: 0.85, flick});

/** Its ears back, a paw up high, and twice down at whoever does that, claws out. */
function swatting(t) {
    const strike = (paw, elbow, lean) => {
        const pose = cross(1), [x, y] = paw;
        return {
            ...pose, yaw: 0.25, chest: {at: [2.5 + lean, 13.4 - lean * 0.3, 0], r: 5.8},
            head: {...pose.head, at: [4 + lean * 0.6, 23 - lean * 0.4, 0], yaw: 0.6, ears: 0.95, mouth: 'open'},
            legs: pose.legs.map((leg, i) => i === 2 ? {from: [4 + lean, 13, 3.5], knee: [...elbow, 5], to: [x, y, 5.5],
                r: 2.6} : leg),
            claws: [[x + 3.4, y + 1, 5.5], [x + 3.2, y - 2, 5.5]],
        };
    };
    const [up, out, down] = [strike([12, 29], [10, 21], -1), strike([21, 19], [13, 16], 2.5),
        strike([17, 9], [11, 12], 2)];
    return through([[0, strike([8, 14], [8, 11], 0)], [0.2, up], [0.32, out], [0.42, down], [0.58, up], [0.7, out],
        [0.8, down], [1, strike([7, 6], [6.5, 8], 0)]], t);
}

// ---- Food, water and the litter box ----

/** At a bowl in front of it, on low front legs. far: how deep its head is, 0 to 1 */
const atBowl = (far, chew, mouth, eyes = 'half') => onFeet({chest: [6.5, 11 - far * 0.8], hips: [-6, 12.6],
    head: [14 + far, 16.6 - far * 2.4 + chew, -0.3 - far * 0.12], tail: [-0.1, 0.8, {sway: 0.2}], eyes, mouth,
    feet: [[7.5, 0], [-7, 0], [6, 0], [-8, 0]]});
/** Three bites, and then it chews with its head up. */
function eating(t) {
    const isBiting = t < 0.55, bite = strokes(t / 0.55, 3);
    return isBiting ? atBowl(0.4 + bite * 0.6, 0, bite > 0.5 ? 'open' : '')
        : atBowl(0.1, 0.5 * strokes((t - 0.55) / 0.45, 4), strokes((t - 0.55) / 0.45, 4) > 0.5 ? 'open' : '', 'happy');
}
const drinking = t => atBowl(0.75 + 0.15 * wave(t), 0, wave(t) > 0 ? 'lick' : '', 'closed');

// In its box the front of that hides what is lower than 6 or so (petThings.js).

/** Litter that flies: [x, y, z] of each grain. from: where it is thrown up; way: 1 or -1; t: 0 to 1, or none */
const flying = (from, way, t) => t < 0 || t > 1 ? [] : [[9, 11], [13, 8], [6, 14], [11, 14]].map(([far, high], i) => [
    from[0] + way * far * t, from[1] + high * 4 * t * (1 - t) - 3 * t, 5 - i,
]);

/** Over the rim of the box: how far that takes it, how far before it the rim is, how high the litter is. */
export const OVER = {far: 35, rim: 12, floor: 3};
const RIM_HIGH = 13;
/** Where each foot goes: [from, to: when; x, high: where it is then, from where the pet started]; inside: 0 to 1 */
const STEPS = [
    [7, [0, 0.15, 12, 1], [0.3, 0.45, 27, 0], [0.72, 0.85, 42, 0]],
    [-7, [0.28, 0.4, 4, 0], [0.58, 0.74, 19, 0], [0.9, 1, 28, 0]],
    [6, [0.13, 0.28, 12.5, 1], [0.41, 0.55, 30, 0], [0.85, 0.97, 41, 0]],
    [-8, [0.17, 0.28, 4.5, 0], [0.68, 0.84, 18, 0], [0.93, 1, 27, 0]],
];

/** How high over the ground it is on its way over: into the box or out of it. */
export const highOver = (t, isOut) => OVER.floor * (isOut ? 1 - during(t, 0.4, 0.9) : during(t, 0.4, 0.9));

/** Front paws up on the rim and in, and then its back feet, one after the other. */
function clambering(t, isOut) {
    const ground = x => x > OVER.rim === isOut ? 0 : OVER.floor, moved = OVER.far * t, high = highOver(t, isOut);
    const feet = STEPS.map(([home, ...steps]) => {
        let [x, y] = [home, ground(home)];
        for (const [from, to, nextX, onRim] of steps) {
            const s = during(t, from, to), nextY = onRim ? RIM_HIGH : ground(nextX);
            const isOver = x < OVER.rim && nextX > OVER.rim; // then it has to be lifted over that
            [x, y] = [x + (nextX - x) * s, y + (nextY - y) * s + (isOver ? 11 : 3.5) * 4 * s * (1 - s)];
        }
        return [x - moved, y - high];
    });
    const [up, over] = [sin(during(t, 0, 0.55) * PI), sin(during(t, 0.5, 0.95) * PI)];
    const chest = [6.2, 12.4 + up * 3.4], hips = [-6.4, 12.4 + over * 3];
    return onFeet({chest, hips, head: [13 - up * 0.5, 20 + up * 2.4 - over, -0.3 + up * 0.15], feet,
        tail: [0.8 + over * 0.2, 0.6, {sway: 0.25 * wave(t * 1.5)}]});
}

/** A hole first: one front paw scrapes litter back under it, its nose down. */
function digging(t) {
    const paw = [8.5 + 5 * cos(t * 2 * PI), 3 + max(0, -wave(t)) * 7];
    return {...onFeet({chest: [6, 11.8], hips: [-6.2, 13 + 0.3 * wave(t * 2)], head: [12.5, 17 + 0.5 * wave(t), -0.45],
        tail: [0.8, 0.7, {sway: 0.3 * wave(t)}], feet: [[6, 0], [-7, 0], paw, [-8, 0]]}),
    bits: flying([4, 7], -1, (t - 0.35) / 0.55)};
}

/** Upright, its tail up and its eyes closed: a moment of peace. */
const squatting = t => {
    const push = 0.5 * strokes(t, 2);
    return {...sitting({breath: -push, yaw: 0.8, pitch: 0.08, eyes: 'closed', ears: 0.1}),
        tail: tailFrom([-9, 7, 0], 1.25 + push * 0.1, 0.35, {length: 17, sway: 0.15 * wave(t), low: 6})};
};

/** Its head over the rim of the box. paw: [x, y] of the one that reaches in, or none; down: how low its nose is */
const overRim = (paw, down, {eyes = 'open', sway = 0, bits = []} = {}) => {
    const lean = paw ? 2 + (paw[0] - 18) * 0.16 : 0, chest = [6.5 + lean, 13.2 - down], hips = [-6.5 + lean / 2, 12.8];
    const pose = onFeet({chest, hips, head: [11.5 + lean + down * 3.5, 22 - down * 6, -0.1 - down * 0.45], eyes,
        tail: [0.6, 0.8, {sway}], feet: [[2.5, 0], [-7, 0], [1.5, 0], [-8.5, 0]]});
    if (paw) {
        const [x, y] = paw, from = [chest[0] + 2.5, chest[1] - 1.5, 4];
        pose.legs[2] = {from, to: [x, y, 6], r: 2.4, knee: [(from[0] + x) / 2, (from[1] + y) / 2 + 1, 6]};
    }
    return {...pose, bits};
};

/** One front paw goes in, far out, and rakes litter towards itself, over what is there. */
function covering(t) {
    const rake = ease(min(1, max(0, (t - 0.35) / 0.45)));
    const paw = t < 0.35 ? [18 + 13 * ease(t / 0.35), 9 + 9 * sin(t / 0.35 * PI)]
        : [31 - 13 * rake, 9 + 2 * sin(max(0, t - 0.8) / 0.2 * PI)];
    return overRim(paw, 0.1 + 0.15 * wave(t), {sway: 0.3 * wave(t), bits: flying([24, 10], -0.5, (t - 0.45) / 0.5)});
}

/** Is it gone? */
const sniffing = t => overRim(null, 1 + 0.12 * strokes(t, 4), {eyes: 'half', sway: 0.15 * wave(t)});

/** It looks at you, and says what it wants. */
const asking = t => sitting({breath: strokes(t, 1), yaw: 1.05, pitch: 0.18, eyes: 'wide',
    mouth: t > 0.25 && t < 0.6 ? 'open' : '', flick: t > 0.7 ? 0.5 : 0});

// ---- Toys and scratching ----

/** Low before a toy, with one paw at [x, y]. */
const pawing = (x, y, lean, {eyes = 'wide', sway = 0} = {}) => {
    const pose = onFeet({chest: [6 + lean, 9.4], hips: [-5.5, 12.4], head: [13 + lean, 15.5, -0.35], eyes,
        tail: [0.7, 0.8, {sway}], feet: [[7, 0], [-6.5, 0], [8, 0], [-7.5, 0]]});
    const knee = [(8 + lean + x) / 2, (8 + y) / 2 - 1.5, 4.6];
    pose.legs[2] = {from: [8 + lean, 8.5, 3.6], knee, to: [x, y, 5], r: 2.5};
    return pose;
};
const windingUp = t => through([[0, pawing(9, 2, 0)], [0.45, pawing(19, 13, -1.4, {sway: 0.4})],
    [0.75, pawing(18, 15, -1.6, {sway: -0.4})], [1, pawing(19, 14, -1.4)]], t);
const batting = t => through([[0, pawing(19, 14, -1.4)], [0.3, pawing(20.5, 6, 2)], [0.5, pawing(19, 3, 2)],
    [1, pawing(9, 1.6, 0)]], t);

/** Down at an icon on the dock that it stands on. down: 0, over it, to 1, on it */
const tapping = (down, lean, sway) => {
    const pose = onFeet({chest: [6 + lean, 9.2], hips: [-5.5, 12.8], head: [12.5 + lean, 14.5, -0.55], eyes: 'wide',
        tail: [0.9, 0.8, {sway}], feet: [[6, 0], [-6.5, 0], [8, 0], [-7.5, 0]]});
    const [x, y] = [15.5, 7 - 16 * down], from = [8 + lean, 8.5, 3.6];
    pose.legs[2] = {from, to: [x, y, 6], knee: [(from[0] + x) / 2 + 1, (from[1] + y) / 2 + 1.5, 5.5], r: 2.5};
    return pose;
};
const tapUp = t => tapping(0.35 * (1 - ease(t)) - 0.12 * sin(t * PI), -0.8, 0.5 * wave(t));
const tapDown = t => tapping(t < 0.3 ? ease(t / 0.3) : 1 - 0.65 * ease((t - 0.3) / 0.7), 1 - t, 0.2 * wave(t));

/** On its back, a toy in its arms; both back feet go at it. kick: 0 to 1 */
function hugging(kind, kick, eyes) {
    const toy = [kick * 1.4, 19 + kick * 0.8, 2], foot = [-12 + kick * 7.5, 18.5 - kick * 1.5];
    const arm = side => ({from: [6, 9, side * 0.8], knee: [9.5, 14, side * 1.5],
        to: [toy[0] + 6, toy[1] + 1, side * 1.4]});
    const leg = side => ({from: [-6, 8, side * 0.8], knee: [-10 + kick * 2.5, 12, side * 1.3],
        to: [foot[0], foot[1] - (side > 0 ? 2 : 0), side * 1.3], r: 2.8});
    return {
        yaw: 0.2, tilt: -0.15, turn: PI, lift: [0, -1.6, 0],
        chest: {at: [6, 7, 0], r: 6}, middle: [0, 6.2, 0], hips: {at: [-6, 6.8, 0], r: 6.8},
        head: {at: [14, 13 + kick * 0.4, 2], yaw: 1.95, pitch: 0.05, roll: -0.12, r: 8.2, eyes, ears: 0.3, mouth: 'open'},
        legs: [arm(-3.6), leg(-3.6), arm(3.6), leg(3.6)],
        tail: tailFrom([-11, 4, 0], -0.1 + kick * 0.15, 0.7, {length: 15, sway: 0.3 * kick}),
        toy: {kind, at: toy, angle: kick * 0.6},
    };
}

/** What it has in its mouth is there. */
const inMouth = (kind, [x, y], pitch = 0) =>
    ({kind, at: [x + 8.6 * cos(pitch), max(7, y - 7.8 + 8.6 * sin(pitch)), 9], angle: 0});

/** With its mouth to a toy on the ground, and up again with that. */
function picking(t, kind) {
    const down = sin(min(1, t / 0.9) * PI / 2 * 2), at = [12.8 + down * 2.4, 21.6 - down * 7], pitch = -0.4 * down;
    return {...onFeet({chest: [6.4, 12.6 - down * 2.6], hips: [-6.3, 13], head: [...at, pitch], eyes: 'half',
        tail: [0.9 + 0.3 * t, 0.6], feet: [[7.5, 0], [-6.5, 0], [6, 0], [-7.5, 0]]}),
    toy: t < 0.45 ? {kind, at: [PICKS, 7, 7], angle: 0} : inMouth(kind, at, pitch)};
}
/** px of the drawing: so far before it lies what it picks up, or puts down. */
export const PICKS = 21;

/** Proudly: its head and its tail up. */
function carrying(t, kind) {
    const pose = walking(t), head = [12.6, 22.6 + 0.4 * wave(t * 2)];
    return {...pose, head: {at: [...head, 1], pitch: 0.06, eyes: 'happy'}, toy: inMouth(kind, head),
        tail: tailFrom([-11, 14.5, 0], 1.35, 0.35, {sway: 0.2 * wave(t)})};
}

/** In the air, at something over it: a paw goes up, and past it. */
function swiping(t) {
    const paw = t < 0.42 ? [10 + 5 * t / 0.42, 14 + 16 * ease(t / 0.42)]
        : [15 + 5 * sin(min(1, (t - 0.42) / 0.3) * PI / 2), 30 - 17 * ease((t - 0.42) / 0.58)];
    const long = sin(t * PI), chest = [4.5, 15 + 3 * long], hips = [-5, 9.5 - long];
    const pose = onFeet({chest, hips, head: [6.5, 24 + 2 * long, 0.35 * long], eyes: 'wide', ears: 0.2, tail: [-0.3, 0.8],
        feet: [[11, 11 + 5 * long], [-7 - 2 * long, 0], paw, [-9 - 2 * long, -0.5]]});
    pose.legs[2] = {from: [chest[0] + 2, chest[1], 3.6], to: [...paw, 9], r: 2.6,
        knee: [(chest[0] + 2 + paw[0]) / 2 + 1, (chest[1] + paw[1]) / 2 - 1, 9]};
    return pose;
}

// In a cardboard box the front of that hides what is lower than 17 or so (petThings.js).

const lower = (pose, down) => ({...pose, lift: [0, -down, 0], isCut: true});

/** Peekaboo: down it goes, its eyes come up over the rim, it looks both ways; and there it is. */
function peeping(t) {
    const down = t < 0.12 ? 19 * ease(t / 0.12) : t < 0.4 ? 19 : t < 0.5 ? 19 - 14 * ease((t - 0.4) / 0.1)
        : t < 0.86 ? 5 : 5 * (1 - ease((t - 0.86) / 0.14));
    const yaw = t < 0.5 ? 0.75 : t < 0.86 ? 0.75 + 0.75 * wave((t - 0.5) / 0.36) : 0.75;
    return lower(sitting({eyes: t > 0.88 ? 'happy' : 'wide', yaw, ears: t > 0.12 && t < 0.4 ? -0.15 : 0}), down);
}

/** Busy down there: its back and its ears show now and then. */
const rummaging = t => lower(digging(t), 0.5 - 3.5 * abs(wave(t / 2)));

/** What is this? Its nose close to it, its ears up, and then it looks about. */
const snooping = t => {
    const down = t < 0.75 ? ease(min(1, t / 0.12)) : 1 - ease((t - 0.75) / 0.25), nose = 0.5 * wave(t * 7) * down;
    return onFeet({chest: [6.4, 12.6 - down * 1.8], hips: [-6.4, 13], eyes: 'wide', ears: -0.1,
        head: [12.6 + down * 2.4 + wave(t * 1.4) * down, 21 - down * 6.2 + nose, -0.42 * down],
        tail: [1, 0.7, {sway: 0.35 * wave(t * 2)}], feet: [[7, 0], [-7, 0], [6, 0], [-7.8, 0]]});
};

/** At you. */
const meowing = t => sitting({yaw: 1, pitch: 0.2, eyes: t < 0.6 ? 'happy' : 'wide', mouth: t > 0.08 && t < 0.6 ? 'open' : '',
    breath: sin(min(1, t / 0.6) * PI)});

/** Up against something that is 12 px before it: down with one paw and up with the other. */
function scratching(t) {
    const paw = at => { // slowly up, off the wall; and hard down it
        const [isDown, far] = at < 0.45 ? [true, ease(at / 0.45)] : [false, ease((at - 0.45) / 0.55)];
        return [isDown ? 11 : 11 - 3 * sin(far * PI), isDown ? 35 - 13 * far : 22 + 13 * far];
    };
    const paws = [paw((t + 0.5) % 1), paw(t)], pull = 0.7 * wave(t);
    const arm = ([x, y], side) => ({from: [4.5, 21, side * 0.75], to: [x, y, side], r: 2.4,
        knee: [(4.5 + x) / 2 + 0.5, (21 + y) / 2 - 3.4, side]});
    const leg = (x, side) => ({from: [-4, 8, side * 0.8], knee: [-1 + x / 4, 5.2, side], to: [x, 1.6, side], r: 2.9});
    return {
        yaw: 0.2, tilt: -0.14, chest: {at: [1.8, 20.5 + pull * 0.5, 0], r: 5.7}, hips: {at: [-4, 9.5, 0], r: 6.6},
        head: {at: [3.6, 31 + pull, 0], yaw: 0.35, pitch: 0.25, r: 8, ears: 0.3, eyes: 'happy'},
        legs: [arm(paws[0], -4), leg(-1.5, -3.6), arm(paws[1], 4), leg(-3.5, 3.6)],
        claws: paws.map(([x, y], i) => [x + 2.6, y + 0.8, i ? 4 : -4]),
        tail: tailFrom([-9, 6, 0], -0.1, 0.9, {length: 15, sway: 0.4 * wave(t)}),
    };
}

/** What is under it, as if that were a sofa. */
function clawing(t) {
    const foot = at => at < 0.5 ? [14 - 6 * ease(at * 2), 0] : [8 + 6 * ease(at * 2 - 1), 3 * sin((at * 2 - 1) * PI)];
    const feet = [foot((t + 0.5) % 1), foot(t)], pull = 0.6 * wave(t);
    return {...onFeet({chest: [6 + pull, 7.6], hips: [-6, 14], head: [13.5 + pull, 14.5, -0.1], eyes: 'happy', ears: 0.25,
        tail: [1.1, 0.7, {sway: 0.5 * wave(t)}], feet: [feet[0], [-6.5, 0], feet[1], [-7.5, 0]]}),
    claws: feet.map(([x, y], i) => [x + 3, y + 1.2, i ? SIDES[1] : SIDES[0]])};
}

const frames = (count, pose) => Array.from({length: count}, (_v, i) => pose(i / count));

const HOLDS = ['yarn', 'mouse']; // petThings.js
const OVER_FRAMES = 40;
const HELD_MS = 1e6; // which picture it is doesn't go by time, but by how far it is (pet.js)

/** The ways it sleeps. */
export const SLEEPS = ['curl', 'loaf', 'back'];

/** Whether it is asleep then; in its box only its head is over the rim. */
export const isSleep = move => move === 'doze' || SLEEPS.includes(move);

/** What it can do: [ms that each picture stays, the pictures]. The last one stays if it isn't repeated. */
export const MOVES = {
    walk: [WALK_MS, frames(WALK_FRAMES, walking)],
    run: [RUN_MS, frames(RUN_FRAMES, running)],
    sit: [420, [0, 0.5, 1, 0.5].map(breath => sitting({breath}))],
    blink: [110, [sitting({eyes: 'half'}), sitting({eyes: 'closed'}), sitting({eyes: 'half'}), sitting()]],
    look: [700, [sitting({yaw: 0.1}), sitting({yaw: 1.5}), sitting()]],
    rest: [600, [resting(0), resting(0.25, 'half'), resting(0.5, 'half'), resting(0.75)]],
    curl: [650, frames(4, curled)],
    loaf: [420, frames(12, loafing)],
    back: [260, frames(16, onItsBack)],
    washpaw: [105, frames(26, washingPaw)],
    washside: [95, frames(18, washingSide)],
    washback: [95, frames(18, washingBack)],
    measure: [95, frames(18, measuring)],
    hesitate: [100, frames(12, hesitating)],
    slide: [75, [...frames(9, sliding), LEANS]],
    dive: [HELD_MS, [...frames(11, diving), diving(1)]],
    land: [50, [...frames(9, landing), STANDS]],
    aim: [75, frames(14, aiming)],
    chase: [45, frames(14, chasing)],
    flop: [70, [...frames(11, flopping), caught(0)]],
    chew: [90, frames(8, t => caught((1 - cos(t * spin)) / 2))],
    stretch: [150, [...frames(8, stretching), walking(0)]],
    enjoy: [200, [0, 0.5, 1, 0.5].map((breath, i) => sitting({breath, eyes: 'happy', roll: [-0.1, 0, 0.1, 0][i]}))],
    warn: [130, [0, 1, 0.3, 1].map(flick => sitting({flick, eyes: 'half', ears: 0.45}))],
    cross: [220, [0, 1].map(cross)],
    swat: [45, frames(20, swatting)],
    crouch: [160, [resting(0, 'wide')]],
    up: [100, [leaping(1)]],
    down: [100, [leaping(-1)]],
    climb: [CLIMB_MS, frames(CLIMB_FRAMES, climbing)],
    eat: [90, frames(24, eating)],
    drink: [70, frames(6, drinking)],
    dig: [50, frames(10, digging)],
    batup: [45, frames(12, windingUp)],
    bat: [36, frames(12, batting)],
    ...Object.fromEntries(HOLDS.flatMap(kind => [
        [`hug ${kind}`, [140, [0.15, 0.3, 0.2, 0.05].map(kick => hugging(kind, kick, 'happy'))]],
        [`kick ${kind}`, [38, frames(6, t => hugging(kind, (1 - cos(t * 2 * PI)) / 2, 'wide'))]],
        [`pick ${kind}`, [55, frames(12, t => picking(t, kind))]],
        [`put ${kind}`, [55, frames(12, t => picking(1 - t, kind))]],
        [`carry ${kind}`, [WALK_MS, frames(WALK_FRAMES, t => carrying(t, kind))]],
    ])),
    tapup: [45, frames(10, tapUp)],
    tap: [32, frames(10, tapDown)],
    swipe: [36, frames(12, swiping)],
    peep: [75, frames(44, peeping)],
    rummage: [50, frames(20, t => rummaging(t * 2))],
    doze: [420, frames(12, t => lower(loafing(t), -7))],
    snoop: [70, frames(26, snooping)],
    meow: [70, frames(16, meowing)],
    scratch: [45, frames(14, scratching)],
    claw: [45, frames(14, clawing)],
    squat: [170, frames(16, squatting)],
    cover: [45, frames(18, covering)],
    sniff: [80, frames(14, sniffing)],
    ask: [130, frames(14, asking)],
    stepin: [HELD_MS, frames(OVER_FRAMES, t => clambering(t, false))],
    stepout: [HELD_MS, frames(OVER_FRAMES, t => clambering(t, true))],
    kick: [HELD_MS, [...frames(9, kicking), kicking(1)]],
    held: [220, frames(6, held)],
};

// ---- From one move into the next ----

/** How long it takes to get into a move, in seconds. (Some go on just where the one before ends.) */
const INTO = {
    rest: 0.45, curl: 0.7, loaf: 0.5, back: 0.8, stretch: 0.35, washpaw: 0.35, washside: 0.4, washback: 0.4, run: 0.16,
    up: 0.12, down: 0.2, kick: 0.07, climb: 0.18, held: 0.15, swat: 0.1, slide: 0, dive: 0, land: 0.06, flop: 0.06,
    chew: 0,
};
export const into = move => INTO[move] ?? 0.28;

const TAIL_POINTS = 8;

/** The tail with that many points, whatever it had. */
const evenly = points => Array.from({length: TAIL_POINTS}, (_v, i) => {
    const at = i / (TAIL_POINTS - 1) * (points.length - 1), from = min(points.length - 2, Math.floor(at));
    return blend(points[from], points[from + 1], at - from);
});

/** With all that may be left out, so that any two can be blended. */
function whole({yaw = 0.5, tilt = -0.2, roll = 0, turn = 0, lift = [0, 0, 0], chest, hips, middle, head, legs, tail,
    toy = null, isCut = false}) {
    return {
        yaw, tilt, roll, turn, lift, toy, isCut, middle: middle ?? blend(hips.at, chest.at, 0.5),
        chest: {r: 6, ...chest}, hips: {r: 6.6, ...hips},
        head: {yaw: 0.45, pitch: 0, roll: 0, r: 8.4, eyes: 'open', ears: 0, mouth: '', ...head},
        legs: legs.map(leg => ({r: 2.5, paw: [leg.to[0] + 0.7, ...leg.to.slice(1)], ...leg})),
        tail: evenly(tail),
    };
}

/** On its way from one pose to another; t: 0 to 1 */
export function between(from, to, t) {
    const [a, b] = [whole(from), whole(to)], round = 2 * PI;
    a.isCut = b.isCut = a.isCut || b.isCut;
    a.toy = b.toy && (a.toy ?? b.toy); // it has it at once
    b.yaw += Math.round((a.yaw - b.yaw) / round) * round;
    return blend(a, b, ease(t));
}

/**
 * The same while it turns round, by way of facing the viewer. {pose, isBefore, x}: isBefore: still drawn as it faced
 * before; x: how far its body is from its place, in px of the drawing the way it faced before
 */
export function turning(from, to, t) {
    const pose = between(from, to, t), isBefore = t < 0.5, {yaw} = whole(isBefore ? from : to);
    const far = 1 - abs(1 - 2 * ease(t)), centre = ({chest, hips}) => (chest.at[0] + hips.at[0]) / 2;
    const away = one => centre(one) * cos(one.yaw ?? 0.5);
    pose.yaw = yaw + (PI / 2 - yaw) * far;
    pose.head.yaw *= 1 - far;
    pose.lift = [pose.lift[0] - centre(pose), pose.lift[1], pose.lift[2]];
    return {pose, isBefore, x: blend(away(from), -away(to), ease(t))};
}
