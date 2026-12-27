// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a window looks as it closes, for each effect; opening runs it backwards. Only sums, as in effects.js: progress 0
// is the window as it is, 1 is nothing left of it. Some are those for minimising, which here end where the window is.
//
// An effect is {openMs, closeMs, at(p, {rect, turn, scale})}, giving pieces as in effects.js.

import {EFFECTS} from './effects.js';
import {bar, chance, clamp01, middle, mix, part, PLAIN, smooth, speck, whole} from './effectSums.js';

const {PI} = Math;
const WHITE = PLAIN, DARK = [0.08, 0.07, 0.12], GOLD = [1, 0.8, 0.3];
const PARTY = [[1, 0.36, 0.45], [1, 0.75, 0.25], [0.35, 0.8, 0.5], [0.35, 0.65, 1], [0.72, 0.45, 0.95]];

/** The part of the window from u1, v1 to u2, v2 (0..1), where it is but for a shift. */
const cut = ({x, y, width, height}, [u1, v1, u2, v2], look = {}, dx = 0, dy = 0) => ({
    x1: x + u1 * width + dx,
    y1: y + v1 * height + dy,
    x2: x + u2 * width + dx,
    y2: y + v2 * height + dy,
    s1: u1,
    t1: v1,
    s2: u2,
    t2: v2,
    brightness: 1,
    alpha: 1,
    ...look,
});
/** So many rows of the window: make(v1, v2, i) */
const rows = (count, make) => Array.from({length: count}, (_v, i) => make(i / count, (i + 1) / count, i));

/** Iris: a circle closes on the middle, waits a moment, and shuts, as at the end of an old cartoon. */
function irisAt(p, {rect, scale}) {
    const {width, height} = rect;
    const [cx, cy] = middle(rect);
    const full = Math.hypot(width, height) / 2 + 2;
    const wait = Math.min(full / 2, 64 * scale);
    const r = p < 0.75 ? mix(full, wait, smooth(part(p, 0, 0.6))) : wait * (1 - smooth(part(p, 0.75, 1)));
    const count = Math.round(Math.min(300, Math.max(60, height / 4)));
    const out = rows(count, (v1, v2) => {
        const away = Math.abs((v1 + v2) / 2 - 0.5) * height;
        const half = Math.min(0.5, Math.sqrt(Math.max(0, r * r - away * away)) / width);
        return cut(rect, [0.5 - half, v1, 0.5 + half, v2]);
    });
    const parts = 72, long = 2 * PI * r / parts + 1;
    for (let i = 0; i < parts && r > 1; i++) {
        const a = i / parts * 2 * PI, [x, y] = [cx + r * Math.cos(a), cy + r * Math.sin(a)];
        if (Math.abs(x - cx) < width / 2 && Math.abs(y - cy) < height / 2)
            out.push(speck('box', x, y, 5, long, GOLD, Math.min(1, p * 8), a * 180 / PI));
    }
    return out;
}

/** Portal: a glowing ring opens below the window, which drops through it. */
function portalAt(p, {rect, scale}) {
    const {width, height} = rect, [cx] = middle(rect), y = rect.y +
        height, open = smooth(part(p, 0, 0.22)) * (1 - smooth(part(p, 0.84, 1)));
    const fallen = part(p, 0.18, 0.84) ** 1.8;
    const [rx, ry] = [(width * 0.5 + 26) * open, Math.min(46, 18 + width * 0.03) * open * Math.sqrt(scale)];
    const ring = front => Array.from({length: 40}, (_v, i) => {
        const a = (front ? 0 : PI) + (i + 0.5) / 40 * PI, px = 34 + 14 * Math.sin(i * 2 + p * 40);
        return speck('glow', cx + rx * Math.cos(a), y + ry * Math.sin(a), px * 1.7, px,
            i % 3 ? [0.25, 0.62, 1] : [0.6, 0.9, 1], open);
    });
    // Drawn in towards the ring, the more so the nearer to it.
    const window = fallen >= 1 ? [] : rows(80, (v1, v2) => {
        const [a, b] = [v1, v2].map(v => v * (1 - fallen));
        const near = smooth(clamp01(((a + b) / 2 + fallen - 0.72) / 0.28));
        const half = width / 2 * (1 - 0.1 * near * smooth(part(p, 0.1, 0.3)));
        return {
            x1: cx - half,
            x2: cx + half,
            y1: y - (1 - fallen - a) * height,
            y2: y - (1 - fallen - b) * height,
            s1: 0,
            s2: 1,
            t1: a,
            t2: b,
            brightness: 1 - 0.25 * near * open,
            alpha: 1,
        };
    });
    return [speck('disc', cx, y, rx * 2, ry * 2, DARK, 0.9 * open), ...ring(false), ...window, ...ring(true)];
}

const SLATS = 14;

/** Blinds: it is made of slats, which turn away one after the other. */
function blindsAt(p, {rect, scale}) {
    return rows(SLATS, (v1, v2, i) => {
        const q = smooth(part(p, 0.5 * i / SLATS, 0.5 * i / SLATS + 0.5));
        const a = q * PI / 2;
        const slat = cut(rect, [0, v1, 1, v2]);
        const mid = (slat.y1 + slat.y2) / 2;
        const half = (slat.y2 - slat.y1) / 2 * Math.cos(a);
        const nearer = 6 * scale * Math.sin(2 * a);
        return {
            ...slat,
            y1: mid - half,
            y2: mid + half,
            x1: slat.x1 - nearer,
            x2: slat.x2 + nearer,
            brightness: 1 - 0.55 * q,
            alpha: 1 - part(q, 0.85, 1),
        };
    });
}

const STEEL = [0.78, 0.82, 0.88];

/** Zip: undone from top to bottom, and both halves fall open. */
function zipperAt(p, {rect, scale}) {
    const {width, height} = rect;
    const [cx] = middle(rect);
    const down = part(p, 0, 0.72);
    const count = Math.round(Math.min(160, Math.max(48, height / 6)));
    const zip = down * 1.05;
    const away = smooth(part(p, 0.5, 1));
    const alpha = 1 - part(p, 0.72, 1);
    const out = [];
    const teeth = [];
    const tooth = height / count;
    rows(count, (v1, v2, i) => {
        const open = Math.max(0, zip - v1);
        const gap = width * scale * (0.42 * open ** 1.7 + 0.25 * away * open);
        const shut = Math.min(1, p * 12);
        for (const [side, from, to] of [[-1, 0, 0.5], [1, 0.5, 1]]) {
            out.push(cut(rect, [from, v1, to, v2], {alpha, brightness: 1 - 0.3 * clamp01(open * 1.5)}, side * gap,
                14 * away * open));
            if (i % 2 === (side > 0 ? 1 : 0))
                teeth.push(speck('box', cx + side * (gap + (open ? 2 : 0)),
                    rect.y + (v1 + v2) / 2 * height + 14 * away * open, 11, tooth * 1.1,
                    STEEL, alpha * shut));
        }
    });
    const y = rect.y + Math.min(1, zip) * height, there = Math.min(1, p * 12) * (1 - part(p, 0.68, 0.8));
    return [...out, ...teeth, speck('box', cx, y, 24, 28, GOLD, there), speck('box', cx, y + 26, 11, 32, GOLD, there),
        speck('disc', cx, y + 34, 6, 6,
            DARK, there)];
}

/** Balloons: tied to it, they carry it up and away. */
function balloonAt(p, {rect, turn, scale}) {
    const [cx, cy] = middle(rect);
    const blown = smooth(part(p, 0.02, 0.3));
    const up = part(p, 0.24, 1) ** 1.7;
    const k = mix(1, 0.4, smooth(part(p, 0.05, 0.7)));
    const sway = Math.sin(p * 9) * 26 * scale * up, alpha = 1 - smooth(part(p, 0.76, 1));
    const x = cx + sway + turn * 90 * scale * up;
    const y = cy - up * (rect.height * 0.75 + 160 * scale);
    const top = y - rect.height * k / 2;
    const large = Math.min(96, 46 + rect.width * 0.05);
    const out = [whole(rect, x, y, k, {angle: 3 * scale * turn * Math.sin(p * 11) * blown, alpha})];
    [[-1.15, 1.15], [1.15, 1.2], [-0.58, 1.75], [0.6, 1.8], [0, 1.35]].forEach(([dx, dy], i) => {
        const r = large * blown;
        const [bx, by] = [x + dx * large * 0.8 * blown + 5 * Math.sin(p * 14 + i * 2), top - dy * large * blown];
        out.push(bar(x, top, bx, by + r * 0.55, 2, [0.9, 0.92, 0.96], alpha * blown),
            speck('disc', bx, by, r * 0.94, r * 1.14, PARTY[i],
                alpha * Math.min(1, blown * 4)),
            speck('disc', bx - r * 0.2, by - r * 0.28, r * 0.16, r * 0.24, WHITE, 0.75 * alpha * blown));
    });
    return out;
}

/** Beamed up: a flying saucer comes, takes the window and is off. */
function beamAt(p, {rect, turn, scale}) {
    const [cx, cy] = middle(rect);
    const come = 1 - (1 - part(p, 0, 0.24)) ** 3;
    const leave = part(p, 0.78, 1) ** 2.2;
    const far = rect.width * 0.5 + 260 * scale, wide = Math.min(260, 130 + rect.width * 0.1);
    const x = cx - turn * far * (1 - come) + turn * far * leave;
    const y = rect.y + 34 - 110 * scale * ((1 - come) + leave) + 5 * Math.sin(p * 30);
    const lit = smooth(part(p, 0.2, 0.32)) * (1 - smooth(part(p, 0.7, 0.8)));
    const taken = part(p, 0.28, 0.76) ** 1.7;
    const there = Math.min(come * 3, 1 - part(p, 0.93, 1)), out = [];
    if (taken < 1) {
        out.push(whole(rect, cx + 7 * scale * Math.sin(p * 46) * taken, mix(cy, y, taken),
            mix(1, 0.05, smooth(taken)), {
                tint: [1 - 0.35 * lit, 1, 1 - 0.3 * lit],
                angle: 9 * scale * turn * Math.sin(p * 20) * taken,
                alpha: 1 - part(taken, 0.9, 1),
            }));
    }
    const reach = rect.y + rect.height - y, parts = 60;
    for (let i = 0; i < parts && lit > 0; i++) {
        const v = (i + 0.5) / parts, broad = mix(wide * 0.45, Math.max(wide, rect.width * 0.95), v);
        out.push(speck('box', x, y + v * reach, broad, reach / parts, [0.6, 1, 0.65], lit * (0.34 - 0.2 * v)));
    }
    out.push(speck('disc', x, y - wide * 0.12, wide * 0.44, wide * 0.4, [0.55, 0.85, 1], 0.85 * there),
        speck('disc', x, y, wide, wide * 0.27, [0.5,
            0.55, 0.65], there),
        speck('disc', x, y - wide * 0.022, wide * 0.94, wide * 0.19, [0.83, 0.87, 0.93], there));
    for (let i = 0; i < 5; i++)
        out.push(speck('disc', x + (i - 2) * wide * 0.19, y + wide * (i % 4 ? 0.055 : 0.03), wide * 0.06, wide * 0.06,
            PARTY[(i + Math.floor(p * 24)) % PARTY.length], there));
    return out;
}

/** Ghost: it turns into one, and floats off. */
function ghostAt(p, {rect, turn, scale}) {
    const turned = smooth(part(p, 0, 0.38));
    const up = part(p, 0.3, 1) ** 1.5;
    const [cx, cy] = middle(rect);
    const alpha = 1 - smooth(part(p, 0.6, 1));
    const ghost = Math.min(rect.width, rect.height * 0.8, 300);
    const w = mix(rect.width, ghost, turned);
    const h = mix(rect.height, ghost * 1.2, turned);
    const x = cx + turn * 60 * scale * Math.sin(up * 6);
    const y = cy - up * (rect.height * 0.4 + 140 * scale);
    const out = [];
    const sheet = [];
    const count = 110;
    rows(count, (v1, v2) => {
        const v = (v1 + v2) / 2;
        const dome = v < 0.4 ? Math.sqrt(1 - (1 - v / 0.4) ** 2) : 1;
        const wave = 12 * scale * turned * Math.sin(v * 9 - p * 34) * v;
        const half = w / 2 * mix(1, dome * (1 + 0.1 * v), turned);
        const box = {
            x1: x - half + wave,
            x2: x + half + wave,
            y1: y + (v1 - 0.5) * h,
            y2: y + (v2 - 0.5) * h,
        };
        out.push({...box, s1: 0, t1: v1, s2: 1, t2: v2, brightness: 1, alpha: alpha * (1 - 0.75 * turned)});
        sheet.push({...speck('box', 0, 0, 0, 0, [0.95, 0.97, 1], alpha * 0.85 * turned), ...box});
    });
    const hem = Array.from({length: 5},
        (_v, i) => speck('disc', x + (i - 2) * w * 0.215 + 12 * scale * turned * Math.sin(9 - p * 34), y + h / 2,
            w * 0.225, h * 0.13, [0.95, 0.97, 1], alpha * 0.85 * part(turned, 0.7, 1)));
    const seen = alpha * part(turned, 0.6, 1);
    const eye = (dx, dy, wide, tall) => speck('disc', x + dx * w, y + dy * h, wide * w, tall * h, DARK, seen);
    return [...out, ...hem, ...sheet, eye(-0.17, -0.14, 0.12, 0.14), eye(0.17, -0.14, 0.12, 0.14),
        eye(0, 0.05, 0.13, 0.12 + 0.05 * Math.sin(p * 25))];
}

/** Glitch: the picture jumps and breaks up, as on a bad line. */
function glitchAt(p, {rect, scale}) {
    const tick = Math.floor(p * 26), much = Math.min(1, p * 2.2) * scale, out = [], bands = 26;
    if (p === 0)
        return [cut(rect, [0, 0, 1, 1])];
    rows(bands, (v1, v2, i) => {
        if (p > 0.42 + 0.56 * chance(i, 3))
            return; // this one is lost
        const jumps = chance(i + tick * 31, 1) < 0.25 + 0.5 * p, shift = jumps
            ? (chance(i + tick * 17, 2) - 0.5) * 150 * much
            : 0,
            apart = 9 * much * (jumps ? 1.8 : 1);
        out.push(cut(rect, [0, v1, 1, v2], {}, shift),
            cut(rect, [0, v1, 1, v2], {tint: [1, 0.15, 0.3], alpha: 0.42 * Math.min(1, much)}, shift - apart),
            cut(rect, [0, v1, 1, v2], {tint: [0.1, 0.95, 1], alpha: 0.42 * Math.min(1, much)}, shift + apart));
    });
    for (let i = 0; i < 9 * Math.min(1, much) * (1 - part(p, 0.9, 1)); i++) {
        const wide = rect.width * (0.05 + 0.2 * chance(i + tick, 4));
        out.push(speck('box', rect.x + rect.width * chance(i + tick * 7, 5),
            rect.y + rect.height * chance(i + tick * 13, 6), wide,
            4 + 12 * chance(i + tick, 7), PARTY[i % PARTY.length], 0.8));
    }
    return out;
}

/**
 * One for minimising, ending at a spot of the window instead of its icon: [part of its width, of its height, and px
 * below that].
 */
function inPlace(id, closeMs, [u, v, below] = [0.5, 0.5, 0], size = 24) {
    return {
        openMs: Math.round(closeMs * 0.9),
        closeMs,
        at: (p, {rect, turn, scale}) => EFFECTS[id].at(p,
            {
                rect,
                hole: [rect.x + u * rect.width, rect.y + v * rect.height + below],
                side: 'bottom',
                size,
                turn,
                scale,
            }),
    };
}

export const WINDOW_EFFECTS = {
    scale: inPlace('scale', 260),
    spin: inPlace('spin', 440),
    fold: inPlace('fold', 620),
    shatter: inPlace('shatter', 680),
    flames: inPlace('flames', 900, [0.5, -0.3, -60]),
    water: inPlace('water', 800, [0.5, 1, 30], 150),
    pixels: inPlace('pixels', 700),
    confetti: inPlace('confetti', 900, [0.5, 1, 120]),
    'fairy-dust': inPlace('fairy-dust', 860, [0.5, 0, -90]),
    jelly: inPlace('jelly', 600),
    television: inPlace('television', 480),
    slices: inPlace('slices', 640, [0.5, 1, 90]),
    iris: {openMs: 640, closeMs: 760, at: irisAt},
    portal: {openMs: 720, closeMs: 820, at: portalAt},
    blinds: {openMs: 460, closeMs: 500, at: blindsAt},
    zipper: {openMs: 680, closeMs: 760, at: zipperAt},
    balloon: {openMs: 900, closeMs: 1050, at: balloonAt},
    beam: {openMs: 1000, closeMs: 1100, at: beamAt},
    ghost: {openMs: 800, closeMs: 950, at: ghostAt},
    glitch: {openMs: 460, closeMs: 520, at: glitchAt},
};
