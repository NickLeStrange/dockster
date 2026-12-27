// SPDX-License-Identifier: GPL-2.0-or-later
//
// The more playful window effects: fire, water, pixels and so on. As in effects.js, only sums.

import {chance, clamp01, framed, iconScale, middle, mix, part, PLAIN, smooth, speck, strip, swing,
    whole} from './effectSums.js';

const {PI} = Math;
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));

/**
 * About `count` equal parts of the window, as square as they can be: {c, r, i, x, y (its middle), and of the window u,
 * v}
 */
function grid({width, height, x, y}, count) {
    const side = Math.sqrt(width * height / count);
    const columns = Math.max(1, Math.round(width / side));
    const rows = Math.max(1, Math.round(height / side));
    const [w, h] = [width / columns, height / rows];
    return {
        columns,
        rows,
        w,
        h,
        cells: Array.from({length: columns * rows}, (_v, i) => {
            const [c, r] = [i % columns, Math.floor(i / columns)];
            const [u, v] = [(c + 0.5) / columns, (r + 0.5) / rows];
            return {i, c, r, u, v, x: x + u * width, y: y + v * height};
        }),
    };
}

/**
 * One part of a grid, wherever it is now; see: how much of its own part of the window it shows (little: one colour).
 */
function cellAt({columns, rows, w, h}, {c, r}, x, y, k, look, see = 1) {
    const [ds, dt] = [see / columns / 2, see / rows / 2];
    const [s, t] = [(c + 0.5) / columns, (r + 0.5) / rows];
    return {
        x1: x - w * k / 2,
        y1: y - h * k / 2,
        x2: x + w * k / 2,
        y2: y + h * k / 2,
        s1: s - ds,
        t1: t - dt,
        s2: s + ds,
        t2: t + dt,
        brightness: 1,
        alpha: 1,
        ...look,
    };
}

/** How far from the icon something is, 0 = the nearest of the window, 1 = the farthest. */
function awayFrom({rect, hole}) {
    const [cx, cy] = middle(rect);
    const reach = Math.hypot(rect.width, rect.height);
    const mid = Math.hypot(cx - hole[0], cy - hole[1]);
    return (x, y) => clamp01((Math.hypot(x - hole[0], y - hole[1]) - mid) / reach + 0.5);
}

const FLAME = [[1, 0.86, 0.4], [1, 0.48, 0.1], [0.75, 0.12, 0.03]];
const flame = t => t < 0.5 ? blend(FLAME[0], FLAME[1], t * 2) : blend(FLAME[1], FLAME[2], t * 2 - 1);
// up from its burning edge, the last the edge
const CHARRED = [[0.55, 0.42, 0.34], [0.22, 0.14, 0.11], [1, 0.45, 0.12]];

/** Flames: it burns away from below, and its embers are drawn into the icon. */
function flamesAt(p, {rect, hole, scale = 1}) {
    const {x, y, width, height} = rect;
    const columns = Math.round(Math.min(260, Math.max(24, width / 5)));
    const w = width / columns;
    const burning = part(p, 0, 0.72), out = [], fire = [];
    const rough = u => 0.5 + 0.22 * Math.sin(u * 19 + p * 9) + 0.16 * Math.sin(u * 47 - p * 15) +
        0.12 * Math.sin(u * 7 + 2);
    const burnt = u => clamp01(burning * 1.4 - 0.4 * rough(u));
    const tall = Math.min(120, Math.max(46, height * 0.17)) * scale;
    for (let i = 0; i < columns; i++) {
        const u = (i + 0.5) / columns;
        const gone = burnt(u);
        const edge = height * (1 - gone);
        const char = Math.min(1, gone * 10);
        const ends = [0.14, 0.05, 0.015, 0].map(up => edge - Math.min(edge, height * up) * char);
        let top = 0;
        ends.forEach((bottom, k) => {
            out.push({
                x1: x + i * w,
                y1: y + top,
                x2: x + (i + 1) * w,
                y2: y + bottom,
                s1: i / columns,
                t1: top / height,
                s2: (i + 1) / columns,
                t2: bottom / height,
                brightness: 1,
                alpha: gone < 1 ? 1 : 0,
                ...k ? {tint: blend(PLAIN, CHARRED[k - 1], char)} : {},
            });
            top = bottom;
        });
        const alight = Math.min(1, gone * 14, (1 - gone) * 9);
        for (let k = 0; alight > 0 && i % 3 === 0 && k < 3; k++) {
            const life = (p * (4 + 2 * chance(i, 3 + k)) +
                chance(i, k)) % 1, high = tall * (0.55 + 0.6 * chance(i, 9 + k));
            const broad = Math.max(26, w * 7) * (1 - 0.72 * life);
            fire.push(speck('glow', x + u * width + Math.sin(life * 5 + i) * 7 * scale, y + edge + 6 - life * high,
                broad, broad * 1.7,
                flame(life), alight * 0.75 * (1 - life ** 2)));
        }
    }
    for (let i = 0; i < 80; i++) { // the embers
        const u = chance(i, 21);
        const start = 0.1 + 0.5 * chance(i, 22);
        const q = part(p, start, start + 0.38);
        if (q <= 0 || q >= 1)
            continue;
        const from = [x + u * width, y + height * (1 - clamp01((start / 0.72) * 1.4 - 0.2))];
        const pull = q ** 2.4;
        const drift = Math.sin(q * 6 + i) * 24 * scale * (1 - q), px = 4 + 5 * chance(i, 23);
        fire.push(speck('glow', mix(from[0], hole[0], pull) + drift,
            mix(from[1] - 90 * scale * swing(q), hole[1], pull), px * 2, px * 2,
            flame(0.15 + 0.5 * q), Math.min(1, (1 - q) * 5)));
    }
    return [...out, ...fire];
}

const WATER = [0.5, 0.8, 1];

/** Water: it ripples, runs down into the icon, and splashes there. */
function waterAt(p, {rect, hole, size, side, scale = 1}) {
    const {f, hx, hy, x0, x1, y0, y1} = framed(rect, hole, side), strips = 150;
    const wet = smooth(part(p, 0, 0.3));
    const bend = smooth(part(p, 0.12, 0.5));
    const neck = Math.min(size * 0.55, x1 - x0) / 2;
    const near = mix(y1, hy, smooth(part(p, 0.1, 0.55)));
    const far = mix(y0, hy, part(p, 0.3, 0.92) ** 1.7);
    const out = Array.from({length: strips}, (_v, i) => {
        const [r, r2] = [i / strips, (i + 1) / strips];
        const [a, b] = [mix(far, near, r), mix(far, near, r2)];
        const down = smooth(clamp01(((a + b) / 2 - y0) / Math.max(1, hy - y0))) * bend;
        const wave = r * 17 - p * 34;
        const shift = 17 * scale * wet * Math.sin(wave) * (1 - 0.8 * down), wide =
            9 * scale * wet * Math.sin(wave * 0.63 + 1) * (1 - 0.9 * down);
        return strip(f, side, [mix(x0, hx - neck, down) + shift - wide, a, mix(x1, hx + neck, down) + shift + wide,
            Math.max(a, b)], r, r2,
            {brightness: 1 - 0.2 * wet * (0.5 + 0.5 * Math.cos(wave)), alpha: 1 - part(p, 0.86, 0.94),
                tint: blend(PLAIN, WATER, wet * 0.85)});
    });
    for (let i = 0; i < 46; i++) { // the splash
        const start = 0.44 + 0.34 * chance(i, 1);
        const q = part(p, start, start + 0.21);
        const px = 5 + 8 * chance(i, 2);
        if (q <= 0 || q >= 1)
            continue;
        const [x, y] = f.from(hx + (chance(i, 3) - 0.5) * 210 * scale * q,
            hy - swing(q) * (40 + 95 * chance(i, 4)) * scale);
        out.push(speck('disc', x, y, px, px, blend([0.32, 0.66, 1], [0.85, 0.96, 1], chance(i, 5)),
            0.85 * Math.min(1, (1 - q) * 4)));
    }
    return out;
}

/** Pixels: it turns into big pixels, as in an old game, which drop into the icon step by step. */
function pixelsAt(p, move) {
    const {rect, hole, size, scale = 1} = move, cells = grid(rect, 560), away = awayFrom(move);
    const see = 1 - 0.97 * smooth(part(p, 0, 0.2));
    const step = Math.max(4, cells.w * 0.6 * scale);
    const small = Math.min(1, size / 4 / cells.w);
    return cells.cells.map(cell => {
        const start = 0.16 + 0.42 * (0.8 * away(cell.x, cell.y) + 0.2 * chance(cell.i, 1));
        const q = part(p, start, start + 0.42);
        const pull = q ** 1.9;
        const jump = to => Math.round(to / step) * step; // no smooth moves on such a computer
        const x = cell.x + jump((hole[0] - cell.x) * pull);
        const y = cell.y + jump((hole[1] - cell.y) * pull - 26 * scale * swing(q * 2));
        return cellAt(cells, cell, x, y, mix(1, small, part(q, 0.3, 1)), {alpha: 1 - part(q, 0.9, 1)}, see);
    });
}

/** Hop: small as a toy, it drops to the dock, hops along, and jumps into the icon. */
function hopAt(p, {rect, hole, side, size, scale = 1}) {
    const {f, hx, hy, x0, x1, y0, y1} = framed(rect, hole, side), [w, h] = [x1 - x0, y1 - y0];
    const toy = Math.min(1, size * 2.4 / Math.max(w, h));
    const k = mix(mix(1, toy, smooth(part(p, 0, 0.32))), iconScale(rect, size), smooth(part(p, 0.84, 1)));
    const ground = hy - size * 0.6;
    const high = 125 * scale;
    const hops = [[0.34, 0.58, 1], [0.58, 0.78, 0.6], [0.78, 1, 0.7]];
    const air = hops.reduce((sum, [from, to, much]) =>
        sum + (p > from && p < to ? high * much * 4 * part(p, from, to) * (1 - part(p, from, to)) : 0), 0);
    const landed = [0.34, 0.58, 0.78].reduce((sum, at) => sum + Math.max(0, 1 - Math.abs(p - at) / 0.05), 0);
    const squash = 0.3 * Math.min(1, scale) * smooth(clamp01(landed));
    const [wide, tall] = [w * k * (1 + squash), h * k * (1 - squash)];
    // Its foot: from where it is to the ground, then up and down, at last into the middle of the icon.
    const foot = mix(mix(y1, ground, part(p, 0, 0.34) ** 1.6), hy + tall / 2, smooth(part(p, 0.78, 1))) - air;
    const x = mix((x0 + x1) / 2, hx, smooth(part(p, 0, 0.92)));
    return [strip(f, side, [x - wide / 2, foot - tall, x + wide / 2, foot], 0, 1,
        {brightness: 1, alpha: 1 - smooth(part(p, 0.92, 1))})];
}

/** Jelly: it wobbles, more and more, and slips into the icon with a wriggle. */
function jellyAt(p, {rect, hole, side, size, scale = 1}) {
    const {f, hx, hy, x0, x1, y0, y1} = framed(rect, hole, side);
    const strips = 110;
    const [w, h] = [x1 - x0, y1 - y0];
    const go = smooth(part(p, 0.36, 1));
    const k = mix(1, iconScale(rect, size), smooth(part(p, 0.3, 0.95)));
    const wobble = swing(p / 0.95) * scale;
    const tall = h * k * (1 + 0.16 * wobble * Math.sin(p * 30));
    const cx = mix((x0 + x1) / 2, hx, go);
    const cy = mix((y0 + y1) / 2, hy, go * go);
    return Array.from({length: strips}, (_v, i) => {
        const [r, r2] = [i / strips, (i + 1) / strips];
        const bulge = 1 + 0.15 * wobble * Math.sin(r * 6.5 - p * 32) - 0.1 * wobble * Math.sin(p * 30);
        const x = cx + w * k * 0.09 * wobble * Math.sin(r * 4.4 + p * 26), half = w * k * bulge / 2;
        return strip(f, side, [x - half, cy + (r - 0.5) * tall, x + half, cy + (r2 - 0.5) * tall], r, r2,
            {brightness: 1, alpha: 1 - smooth(part(p, 0.88, 1))});
    });
}

/** Stunt plane: it loops the loop, twice, trailing smoke, and dives into the icon. */
function stuntAt(p, {rect, hole, size, turn, scale = 1}) {
    const [cx, cy] = middle(rect);
    const plane = Math.min(1, size * 2.2 / Math.max(rect.width, rect.height));
    const at = q => {
        const t = part(q, 0.08, 1);
        const round = -turn * 4 * PI * smooth(t);
        const wide = 120 * scale * swing(t);
        return [mix(cx, hole[0], smooth(t)) + wide * Math.sin(round),
            mix(cy, hole[1], t ** 1.8) - wide * (1 - Math.cos(round)), round];
    };
    const [x, y, round] = at(p);
    const k = mix(mix(1, plane, smooth(part(p, 0, 0.3))), iconScale(rect, size), smooth(part(p, 0.7, 1)));
    const smoke = [];
    for (let i = 1; i <= 34; i++) {
        const then = Math.round(p * 110 - i) / 110; // it stays where it was let out
        if (then < 0.2 || then > 0.97 || p >= 1)
            continue;
        const age = (p - then) / 0.31, [sx, sy] = at(then), px = 9 + 22 * age;
        smoke.push(speck('disc', sx, sy, px, px, [0.8, 0.84, 0.92], 0.6 * clamp01(1 - age) * Math.min(1, (1 - p) * 8)));
    }
    return [...smoke, whole(rect, x, y, k, {angle: round * 180 / PI, alpha: 1 - part(p, 0.93, 1)})];
}

/** Old television: the picture falls together to a bright line, then to a dot, which drops into the icon. */
function televisionAt(p, {rect, hole, scale = 1}) {
    const [cx, cy] = middle(rect);
    const flat = smooth(part(p, 0, 0.36)) ** 0.8;
    const short = smooth(part(p, 0.32, 0.6));
    const fall = part(p, 0.6, 1) ** 2;
    const [w, h] = [mix(rect.width, 7, short), mix(rect.height, 4, flat)];
    const [x, y] = [mix(cx, hole[0], fall), mix(cy, hole[1], fall)];
    const box = {x1: x - w / 2, y1: y - h / 2, x2: x + w / 2, y2: y + h / 2};
    const left = 1 - part(p, 0.94, 1);
    const light = flat ** 2 * left;
    const out = [{...box, s1: 0, t1: 0, s2: 1, t2: 1, brightness: 1, alpha: left}];
    if (light > 0) {
        const halo = (26 + 44 * swing(part(p, 0.2, 0.75))) * scale;
        out.push({...speck('box', x, y, w, h, [0.82, 0.92, 1], light), ...box},
            speck('glow', x, y, w * 1.15 + halo, h + halo, [0.3, 0.6, 1], light));
    }
    return out;
}

const SLICES = 16;

/** Slices: cut like a loaf of bread, its slices hop up and drop into the icon one after the other. */
function slicesAt(p, {rect, hole, side, size, turn, scale = 1}) {
    const {f, hx, hy, x0, x1, y0, y1} = framed(rect, hole, side);
    const w = (x1 - x0) / SLICES;
    const h = y1 - y0;
    return Array.from({length: SLICES}, (_v, i) => {
        const start = 0.4 * (turn > 0 ? i : SLICES - 1 - i) / (SLICES - 1);
        const q = part(p, start, start + 0.6);
        const fall = part(q, 0.2, 1) ** 1.8;
        const wide = w * mix(1, Math.min(1, size / 5 / w), smooth(q));
        const tall = h * mix(1, Math.min(1, size / h), smooth(part(q, 0.15, 1)));
        const x = mix(x0 + (i + 0.5) * w, hx, fall);
        const y = mix((y0 + y1) / 2, hy, fall) - 34 * scale * swing(q * 2.2);
        const [ax, ay] = f.from(x - wide / 2, y - tall / 2);
        const [bx, by] = f.from(x + wide / 2, y + tall / 2);
        // The part of the window it is: where it was, there.
        const [ux, uy] = f.from(x0 + i * w, y0), [vx, vy] = f.from(x0 + (i + 1) * w, y1);
        return {
            x1: Math.min(ax, bx),
            y1: Math.min(ay, by),
            x2: Math.max(ax, bx),
            y2: Math.max(ay, by),
            s1: (Math.min(ux, vx) - rect.x) / rect.width,
            t1: (Math.min(uy, vy) - rect.y) / rect.height,
            s2: (Math.max(ux, vx) - rect.x) / rect.width,
            t2: (Math.max(uy, vy) - rect.y) / rect.height,
            brightness: 1,
            alpha: 1 - part(q, 0.88, 1),
        };
    });
}

const PARTY = [[0.96, 0.26, 0.38], [1, 0.74, 0.18], [0.22, 0.78, 0.45], [0.2, 0.6, 0.98],
    [0.7, 0.36, 0.92], [1, 0.5, 0.75]];

/** Confetti: it goes pop, and its coloured scraps flutter about before they are swept into the icon. */
function confettiAt(p, {rect, hole, size, scale = 1}) {
    const cells = grid(rect, 330);
    const [cx, cy] = middle(rect);
    const scrap = Math.min(1, size / 3 / cells.w);
    const coloured = smooth(part(p, 0.05, 0.26));
    return cells.cells.flatMap(cell => {
        const {i} = cell;
        const start = 0.05 * chance(i, 1);
        const q = part(p, start, start + 0.95);
        const pull = part(q, 0.3 + 0.2 * chance(i, 2), 1) ** 2.1;
        const out = 1 - (1 - part(q, 0, 0.45)) ** 3;
        const burst = 0.55 * scale * out * (0.4 + chance(i, 3));
        const flutter = 24 * scale * swing(q);
        const x = mix(cell.x + (cell.x - cx) * burst + flutter * Math.sin(q * 17 + i), hole[0], pull);
        const y = mix(cell.y + (cell.y - cy) * burst + 70 * scale * q * q - 50 * scale * swing(q * 1.6), hole[1], pull);
        const k = mix(1, scrap * (0.7 + 0.6 * chance(i, 4)), smooth(part(q, 0, 0.3)));
        const alpha = 1 - part(q, 0.92, 1);
        const angle = (chance(i, 5) - 0.5) * 900 * scale * smooth(q);
        const piece = cellAt(cells, cell, x, y, k, {angle, alpha: alpha * (1 - coloured)});
        const turned = Math.abs(Math.cos(q * 13 + i)) * 0.85 + 0.15; // over and over, so its face is wide or narrow
        if (!coloured)
            return [piece];
        const [wide, tall] = [cells.w * k * mix(1, turned, coloured), cells.h * k * 0.8];
        return [piece, speck('box', x, y, wide, tall, PARTY[i % PARTY.length], alpha * coloured, angle)];
    });
}

const DUST = [[1, 0.74, 0.2], [1, 0.86, 0.45], [1, 0.45, 0.75], [0.45, 0.7, 1]];

/** Fairy dust: a wand passes over it, and it turns into glitter that swirls into the icon. */
function fairyDustAt(p, {rect, hole, turn, scale = 1}) {
    const cells = grid(rect, 720), out = [], dust = [], pass = 0.5;
    for (const cell of cells.cells) {
        const {i, u, v} = cell;
        const along = pass * (0.86 * (turn > 0 ? u : 1 - u) + 0.14 * v);
        const q = part(p, along, along + 0.13);
        out.push(cellAt(cells, cell, cell.x, cell.y, 1, {alpha: 1 - smooth(q)}));
        const t = part(p, along, along + 0.36 + 0.13 * chance(i, 1));
        if (t <= 0 || t >= 1 || i % 2)
            continue;
        const pull = t ** 2;
        const curl = 70 * scale * swing(t) * (0.4 + chance(i, 2));
        const round = t * 5 + 6 * chance(i, 3);
        const px = (12 + 16 * chance(i, 4)) * (1 - 0.4 * t);
        dust.push(speck('glow', mix(cell.x, hole[0], pull) + curl * Math.cos(round),
            mix(cell.y, hole[1], pull) - curl * Math.sin(round) * 0.8, px, px,
            DUST[(i >> 1) % DUST.length], Math.min(1, t * 9, (1 - t) * 5) * (0.55 + 0.45 * Math.sin(p * 60 + i * 2))));
    }
    const wand = part(p, 0, pass + 0.06); // its tip, dipping as it goes
    if (wand > 0 && wand < 1) {
        const x = rect.x + rect.width * (turn > 0 ? wand : 1 - wand), y = rect.y +
            rect.height * (0.5 - 0.36 * Math.cos(wand * 9));
        const px = 80 + 24 * Math.sin(p * 70), lit = Math.min(1, swing(wand) * 5);
        dust.push(speck('glow', x, y, px, px, DUST[0], 0.9 * lit), speck('glow', x, y, px * 0.4, px * 0.4, PLAIN, lit));
    }
    return [...out, ...dust];
}

export const PLAYFUL = {
    flames: {minimizeMs: 1000, restoreMs: 820, at: flamesAt},
    water: {minimizeMs: 860, restoreMs: 720, at: waterAt},
    pixels: {minimizeMs: 780, restoreMs: 660, at: pixelsAt},
    confetti: {minimizeMs: 1000, restoreMs: 800, at: confettiAt},
    'fairy-dust': {minimizeMs: 960, restoreMs: 780, at: fairyDustAt},
    hop: {minimizeMs: 900, restoreMs: 760, at: hopAt},
    jelly: {minimizeMs: 760, restoreMs: 640, at: jellyAt},
    stunt: {minimizeMs: 1050, restoreMs: 860, at: stuntAt},
    television: {minimizeMs: 560, restoreMs: 460, at: televisionAt},
    slices: {minimizeMs: 700, restoreMs: 600, at: slicesAt},
};
