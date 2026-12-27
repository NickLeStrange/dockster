// SPDX-License-Identifier: GPL-2.0-or-later
//
// Sums the window effects share (effects.js, playfulEffects.js, windowEffects.js).

export const smooth = t => t * t * (3 - 2 * t);
export const clamp01 = t => Math.min(1, Math.max(0, t));
export const mix = (a, b, t) => a + (b - a) * t;
/** There and back. */
export const swing = t => Math.sin(Math.PI * clamp01(t));
/** How far through its own part of the way, from..to, p is (0..1). */
export const part = (p, from, to) => clamp01((p - from) / (to - from));

// Stage <-> a frame where the hole is below the window: x across the fall, y along it.
const FRAMES = {
    bottom: {to: (x, y) => [x, y], from: (x, y) => [x, y]},
    top: {to: (x, y) => [x, -y], from: (x, y) => [x, -y]},
    right: {to: (x, y) => [y, x], from: (x, y) => [y, x]},
    left: {to: (x, y) => [y, -x], from: (x, y) => [-y, x]},
};

export function framed(rect, hole, side) {
    const f = FRAMES[side] ?? FRAMES.bottom;
    const [ax, ay] = f.to(rect.x, rect.y);
    const [bx, by] = f.to(rect.x + rect.width, rect.y + rect.height);
    const [hx, hy] = f.to(...hole);
    return {f, hx, hy, x0: Math.min(ax, bx), x1: Math.max(ax, bx), y0: Math.min(ay, by), y1: Math.max(ay, by)};
}

/** A strip across the fall, in the frame's coordinates, showing the window from..to along the fall (0 = far side). */
export function strip(f, side, [x1, y1, x2, y2], from, to, look) {
    const [ax, ay] = f.from(x1, y1);
    const [bx, by] = f.from(x2, y2);
    // Across the fall the whole window. The far side is the top for a dock at the bottom, the bottom for one at the
    // top, the right for a dock on the left, the left for one on the right.
    const [s1, t1, s2, t2] = {top: [0, 1 - to, 1, 1 - from], left: [1 - to, 0, 1 - from, 1],
        right: [from, 0, to, 1]}[side] ?? [0, from, 1, to];
    return {
        x1: Math.min(ax, bx),
        y1: Math.min(ay, by),
        x2: Math.max(ax, bx),
        y2: Math.max(ay, by),
        s1,
        t1,
        s2,
        t2,
        ...look,
    };
}

/** The whole window as one piece, its middle at (x, y), k times its size. */
export const whole = (rect, x, y, k, look) => ({
    x1: x - rect.width * k / 2,
    y1: y - rect.height * k / 2,
    x2: x + rect.width * k / 2,
    y2: y + rect.height * k / 2,
    s1: 0,
    t1: 0,
    s2: 1,
    t2: 1,
    brightness: 1,
    alpha: 1,
    ...look,
});
export const middle = rect => [rect.x + rect.width / 2, rect.y + rect.height / 2];
/** The size at which the window fits in the icon, times its own. */
export const iconScale = (rect, size) => Math.min(1, size / Math.max(rect.width, rect.height));

/** The same "random" number (0..1) for the same shard in every frame. */
export const chance = (i, salt) => {
    const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
    return v - Math.floor(v);
};

export const PLAIN = [1, 1, 1];

/** A speck of a colour, its middle at (x, y). */
export const speck = (shape, x, y, width, height, colour, alpha, angle = 0) => ({
    shape,
    colour,
    alpha,
    angle,
    brightness: 1,
    x1: x - width / 2,
    y1: y - height / 2,
    x2: x + width / 2,
    y2: y + height / 2,
    s1: 0,
    t1: 0,
    s2: 1,
    t2: 1,
});

/** A straight line of a colour, `thick` px. */
export const bar = (x1, y1, x2, y2, thick, colour, alpha) =>
    speck('box', (x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1), thick,
        colour, alpha, Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI);
