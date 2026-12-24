// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a window looks on its way into its icon on the dock, for each minimise effect. Only sums here:
// nothing is drawn or animated (minimize.js does that), so the tests can check the shapes on their own.
//
// An effect is {minimizeMs, restoreMs, at(p, move)}. at() gives the window at progress p (0 = as it is, 1 = gone into
// the icon; restoring runs it backwards) as pieces, drawn in order. move is the same all the way but for the hole:
//   rect: the window's {x, y, width, height}; hole: [x, y], the middle of the icon; size: the icon's, px;
//   side: the dock's edge ('bottom', 'left', 'right'); turn: which way round it goes, -1 or 1 (turnFor, at the start);
//   scale: how big its movements are, 1 = as designed (the animation scale setting).
// A piece is a rectangle of the stage (x1, y1, x2, y2), the part of the window it shows (s1, t1, s2, t2, 0..1; swapped
// ends mirror it), its brightness and alpha, and optionally an angle: degrees, clockwise, round its middle.

const SPREAD = 0.6; // black hole: how much later the far side of the window starts falling than the near side (0..1)
const SWIRL = 1.5; // black hole: radians the strand turns round the hole on its way in, at scale 1
const STRIPS = 96;

const smooth = t => t * t * (3 - 2 * t);
const clamp01 = t => Math.min(1, Math.max(0, t));
const mix = (a, b, t) => a + (b - a) * t;
/** How far through its own part of the way, from..to, p is (0..1). */
const part = (p, from, to) => clamp01((p - from) / (to - from));

// Stage <-> a frame where the hole is below the window: x across the fall, y along it.
const FRAMES = {
    bottom: {to: (x, y) => [x, y], from: (x, y) => [x, y]},
    top: {to: (x, y) => [x, -y], from: (x, y) => [x, -y]},
    right: {to: (x, y) => [y, x], from: (x, y) => [y, x]},
    left: {to: (x, y) => [y, -x], from: (x, y) => [-y, x]},
};

function framed(rect, hole, side) {
    const f = FRAMES[side] ?? FRAMES.bottom;
    const [ax, ay] = f.to(rect.x, rect.y);
    const [bx, by] = f.to(rect.x + rect.width, rect.y + rect.height);
    const [hx, hy] = f.to(...hole);
    return {f, hx, hy, x0: Math.min(ax, bx), x1: Math.max(ax, bx), y0: Math.min(ay, by), y1: Math.max(ay, by)};
}

/** A strip across the fall, in the frame's coordinates, showing the window from..to along the fall (0 = far side). */
function strip(f, side, [x1, y1, x2, y2], from, to, look) {
    const [ax, ay] = f.from(x1, y1);
    const [bx, by] = f.from(x2, y2);
    // Across the fall the whole window. The far side is the top for a dock at the bottom, the bottom for one at the
    // top, the right for a dock on the left, the left for one on the right.
    const [s1, t1, s2, t2] = {top: [0, 1 - to, 1, 1 - from], left: [1 - to, 0, 1 - from, 1], right: [from, 0, to, 1]}[side] ?? [0, from, 1, to];
    return {
        x1: Math.min(ax, bx), y1: Math.min(ay, by), x2: Math.max(ax, bx), y2: Math.max(ay, by), s1, t1, s2, t2, ...look,
    };
}

/** Which way round it goes: round the side of the hole the window's middle is on (-1 or 1; 1 when centred). Chosen
 * once per effect: with the icon near the window's middle (a maximised window, its icon mid-dock) the icon moves a
 * little either side of it as the dock changes shape, and the strand flipped from side to side with it. */
export function turnFor(rect, hole, side = 'bottom') {
    const {x0, x1, hx} = framed(rect, hole, side);
    return (x0 + x1) / 2 < hx - 0.5 ? -1 : 1;
}

/** Black hole: the side nearest the icon falls first, so the window stretches into a long, thin strand that curls
 * round and darkens as it goes in. */
export function strandAt(p, rect, hole, side = 'bottom', strips = STRIPS, turn = turnFor(rect, hole, side),
    scale = 1) {
    const {f, hx, hy, x0, x1, y0, y1} = framed(rect, hole, side);
    const [w, cx] = [x1 - x0, (x0 + x1) / 2];
    const dist = r => Math.hypot(cx - hx, y0 + r * (y1 - y0) - hy);
    const [dFar, dNear] = [dist(0), dist(1)];
    const edges = [];
    for (let i = 0; i <= strips; i++) {
        const r = i / strips; // 0 = far side, 1 = near side
        const span = dFar - dNear;
        const far = Math.abs(span) > 1e-6 ? clamp01((dist(r) - dNear) / span) : 0;
        const q = clamp01(p * (1 + SPREAD) - SPREAD * far);
        const fall = smooth(q) * (0.3 + 0.7 * q); // slow at first, then faster, as into a hole
        const a = SWIRL * scale * turn * q * q;
        const [vx, vy] = [cx - hx, y0 + r * (y1 - y0) - hy];
        const k = 1 - fall;
        edges.push({
            r, q,
            x: hx + k * (vx * Math.cos(a) - vy * Math.sin(a)),
            y: hy + k * (vx * Math.sin(a) + vy * Math.cos(a)),
            width: w * k * (1 - 0.9 * smooth(Math.min(1, 1.8 * q))), // thins ahead of the fall: a strand
        });
    }
    const out = [];
    for (let i = 0; i < strips; i++) {
        const [e, g] = [edges[i], edges[i + 1]];
        const q = (e.q + g.q) / 2;
        const mid = (e.x + g.x) / 2, half = (e.width + g.width) / 4;
        const top = Math.min(e.y, g.y), bottom = Math.max(e.y, g.y, top + 0.5);
        out.push(strip(f, side, [mid - half, top, mid + half, bottom], e.r, g.r,
            {brightness: 1 - 0.85 * smooth(q), alpha: 1 - smooth(part(q, 0.8, 1))}));
    }
    return out;
}

/** Magic lamp: the near side is drawn out into the icon, the sides bending into a smooth funnel, and the rest of the
 * window slides down it. The larger the scale, the longer the far side waits, so the further the window stretches. */
function lampAt(p, {rect, hole, size, side, scale = 1}) {
    const {f, hx, hy, x0, x1, y0, y1} = framed(rect, hole, side);
    const bend = smooth(part(p, 0, 0.4));
    const near = mix(y1, hy, smooth(part(p, 0, 0.5)));
    const far = mix(y0, hy, part(p, 0.25 * scale, 1) ** 1.6);
    const neck = Math.min(size, x1 - x0) / 2;
    const at = y => {
        const down = smooth(clamp01((y - y0) / Math.max(1, hy - y0))) * bend;
        return [mix(x0, hx - neck, down), mix(x1, hx + neck, down)];
    };
    const alpha = 1 - part(p, 0.9, 1);
    // Thin enough that its curved sides look smooth.
    const strips = Math.round(Math.min(260, Math.max(STRIPS, Math.abs(near - far) / 3)));
    return Array.from({length: strips}, (_v, i) => {
        const [a, b] = [mix(far, near, i / strips), mix(far, near, (i + 1) / strips)];
        const [l, r] = at((a + b) / 2);
        return strip(f, side, [l, a, r, b], i / strips, (i + 1) / strips, {brightness: 1, alpha});
    });
}

/** The whole window as one piece, its middle at (x, y), k times its size. */
const whole = (rect, x, y, k, look) => ({
    x1: x - rect.width * k / 2, y1: y - rect.height * k / 2, x2: x + rect.width * k / 2, y2: y + rect.height * k / 2,
    s1: 0, t1: 0, s2: 1, t2: 1, brightness: 1, alpha: 1, ...look,
});
const middle = rect => [rect.x + rect.width / 2, rect.y + rect.height / 2];
/** The size at which the window fits in the icon, times its own. */
const iconScale = (rect, size) => Math.min(1, size / Math.max(rect.width, rect.height));

/** Scale: shrinks straight into the icon, fading as it gets there. Above scale 1 it swells a little first. */
function scaleAt(p, {rect, hole, size, scale = 1}) {
    const [cx, cy] = middle(rect);
    const t = smooth(p);
    const swell = 1 + 0.3 * (scale - 1) * Math.sin(Math.PI * p);
    return [whole(rect, mix(cx, hole[0], t), mix(cy, hole[1], t), mix(1, iconScale(rect, size), t) * swell,
        {alpha: 1 - smooth(part(p, 0.7, 1))})];
}

/** Spin: turns once round (at scale 1) as it shrinks into the icon, like water down a drain. */
function spinAt(p, {rect, hole, size, turn, scale = 1}) {
    const [cx, cy] = middle(rect);
    const t = smooth(p), shrink = smooth(part(p, 0, 0.85));
    return [whole(rect, mix(cx, hole[0], t * t), mix(cy, hole[1], t * t), mix(1, iconScale(rect, size), shrink),
        {angle: -turn * 360 * scale * t, alpha: 1 - part(p, 0.85, 1)})];
}

const FOLD_STRIPS = 16;
const BACK = 0.55; // how bright the back of the paper is

/** One half folding over the other, seen from the front: the lifted half's strips from the fold outwards, each
 * {from, to} (how far from the fold, -1..1 half widths; past upright it lies over the other half) and how much larger
 * it looks, being nearer. turned: 0 = flat open, 1 = flat over. */
function flap(turned, scale) {
    const angle = Math.PI * turned;
    return Array.from({length: FOLD_STRIPS}, (_v, i) => {
        const [a, b] = [i / FOLD_STRIPS, (i + 1) / FOLD_STRIPS];
        return {a, b, from: a * Math.cos(angle), to: b * Math.cos(angle),
            larger: 1 + 0.16 * scale * Math.sin(angle) * (a + b) / 2};
    });
}

/** Fold: folded like a letter, top over bottom, then side over side, and slipped into the icon. */
function foldAt(p, {rect, hole, size, turn, scale = 1}) {
    const down = smooth(part(p, 0, 0.34)), over = smooth(part(p, 0.34, 0.64)), go = smooth(part(p, 0.52, 1));
    const [cx, cy] = middle(rect);
    const [w, h] = [rect.width / 2, rect.height / 2];
    const pieces = []; // round the middle of the window, in half widths and heights
    const lit = turned => turned < 0.5 ? 1 - 0.4 * Math.sin(Math.PI * turned) : BACK + 0.25 * (1 - Math.sin(Math.PI * turned));
    const add = (x1, y1, x2, y2, s1, t1, s2, t2, brightness) => pieces.push({
        x1: Math.min(x1, x2), y1: Math.min(y1, y2), x2: Math.max(x1, x2), y2: Math.max(y1, y2),
        s1: x1 <= x2 ? s1 : s2, t1: y1 <= y2 ? t1 : t2, s2: x1 <= x2 ? s2 : s1, t2: y1 <= y2 ? t2 : t1, brightness,
    });
    if (over === 0) {
        add(-1, 0, 1, 1, 0, 0.5, 1, 1, 1);
        for (const {a, b, from, to, larger} of flap(down, scale))
            add(-larger, -to, larger, -from, 0, 0.5 - b / 2, 1, 0.5 - a / 2, lit(down));
    } else {
        // Folded once, what shows is the back of the top half. One side of it folds over the other (towards the icon).
        add(0, 0, turn < 0 ? 1 : -1, 1, 0.5, 0.5, turn < 0 ? 1 : 0, 0, lit(1));
        for (const {a, b, from, to, larger} of flap(over, scale)) {
            add(turn * from, 0.5 - larger / 2, turn * to, 0.5 + larger / 2, 0.5 + turn * a / 2, 0.5, 0.5 + turn * b / 2, 0,
                lit(over) * lit(1));
        }
    }
    // Slipped into the icon: the middle of what is left of it (a quarter of the window) goes to the hole.
    const k = mix(1, iconScale(rect, size), go);
    const [ox, oy] = [mix(cx, hole[0] + turn * w * k / 2, go), mix(cy, hole[1] - h * k / 2, go)];
    const alpha = 1 - smooth(part(p, 0.85, 1));
    return pieces.map(q => ({...q, alpha,
        x1: ox + q.x1 * w * k, y1: oy + q.y1 * h * k, x2: ox + q.x2 * w * k, y2: oy + q.y2 * h * k}));
}

const SHARDS = 120; // about how many
/** The same "random" number (0..1) for the same shard in every frame. */
const chance = (i, salt) => {
    const v = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
    return v - Math.floor(v);
};

/** Shatter: bursts into tumbling shards, which the icon draws in, the nearest first. */
function shatterAt(p, {rect, hole, size, scale = 1}) {
    const side = Math.sqrt(rect.width * rect.height / SHARDS);
    const [columns, rows] = [Math.max(1, Math.round(rect.width / side)), Math.max(1, Math.round(rect.height / side))];
    const [w, h] = [rect.width / columns, rect.height / rows];
    const [cx, cy] = middle(rect);
    const reach = Math.hypot(rect.width, rect.height);
    const nearest = Math.hypot(Math.max(rect.x - hole[0], 0, hole[0] - rect.x - rect.width),
        Math.max(rect.y - hole[1], 0, hole[1] - rect.y - rect.height));
    const out = [];
    for (let i = 0; i < columns * rows; i++) {
        const [c, r] = [i % columns, Math.floor(i / columns)];
        const [x, y] = [rect.x + (c + 0.5) * w, rect.y + (r + 0.5) * h];
        const away = clamp01((Math.hypot(x - hole[0], y - hole[1]) - nearest) / reach);
        const start = 0.4 * (0.75 * away + 0.25 * chance(i, 1));
        const q = part(p, start, start + 0.6);
        const drawn = q ** 2.2;
        const burst = Math.sin(Math.PI * Math.min(1, q * 1.2)) * 0.22 * scale;
        const k = mix(1, Math.min(1, size / 3 / Math.max(w, h)), smooth(q));
        const px = mix(x + (x - cx) * burst, hole[0], drawn), py = mix(y + (y - cy) * burst, hole[1], drawn);
        out.push({
            x1: px - w * k / 2, y1: py - h * k / 2, x2: px + w * k / 2, y2: py + h * k / 2,
            s1: c / columns, t1: r / rows, s2: (c + 1) / columns, t2: (r + 1) / rows,
            angle: (chance(i, 2) - 0.5) * 540 * scale * smooth(q), brightness: 1, alpha: 1 - part(q, 0.85, 1),
        });
    }
    return out;
}

export const EFFECTS = {
    'black-hole': {
        minimizeMs: 560, restoreMs: 460,
        at: (p, {rect, hole, side, turn, scale}) => strandAt(p, rect, hole, side, STRIPS, turn, scale),
    },
    'magic-lamp': {minimizeMs: 520, restoreMs: 460, at: lampAt},
    scale: {minimizeMs: 300, restoreMs: 260, at: scaleAt},
    spin: {minimizeMs: 480, restoreMs: 420, at: spinAt},
    fold: {minimizeMs: 680, restoreMs: 580, at: foldAt},
    shatter: {minimizeMs: 720, restoreMs: 620, at: shatterAt},
};
