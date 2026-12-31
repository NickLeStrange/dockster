// SPDX-License-Identifier: GPL-2.0-or-later
//
// Light on a shape, as if it were made of iron, gold or stone: how far each px is inside the shape gives its height,
// that how it faces the light, noise the grain, and shared/superPattern.js the joints between bricks. It takes a while,
// so tools/superForge.js does it once for each size.

import {chance} from './superPattern.js';

const GRID = 256, FAR = 1e9;
const FLAT = 0.46; // how bright what faces up is

const LATTICE = (() => {
    const all = new Float32Array(GRID * GRID);
    let s = 1337;
    for (let i = 0; i < all.length; i++) {
        s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d);
        s = Math.imul(s ^ s >>> 12, 0x297a2d39) + i | 0;
        all[i] = ((s ^ s >>> 15) >>> 0) / 4294967296;
    }
    return all;
})();

/** 0..1, and always the same at the same place. */
export function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx *= fx * (3 - 2 * fx);
    fy *= fy * (3 - 2 * fy);
    const a = (yi & 255) * GRID, b = (yi + 1 & 255) * GRID, c = xi & 255, d = xi + 1 & 255;
    const top = LATTICE[a + c] + (LATTICE[a + d] - LATTICE[a + c]) * fx;
    const low = LATTICE[b + c] + (LATTICE[b + d] - LATTICE[b + c]) * fx;
    return top + (low - top) * fy;
}

const clouds = (x, y) => noise(x, y) * 0.53 + noise(x * 2.1 + 17, y * 2.1 + 5) * 0.27 +
    noise(x * 4.3 + 3, y * 4.3 + 29) * 0.13 + noise(x * 8.9 + 41, y * 8.9 + 11) * 0.07;
const clamp = v => Math.min(1, Math.max(0, v));

/** How far each px is inside the shape, squared (Felzenszwalb and Huttenlocher). */
function distances(alpha, w, h) {
    const d = new Float32Array(w * h), n = Math.max(w, h);
    for (let i = 0; i < d.length; i++)
        d[i] = alpha[i] > 127 ? FAR : 0;
    const f = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1);
    const pass = (at, step, count) => {
        for (let q = 0; q < count; q++)
            f[q] = d[at + q * step];
        let k = 0;
        v[0] = 0;
        z[0] = -FAR;
        z[1] = FAR;
        for (let q = 1; q < count; q++) {
            let s;
            do {
                const p = v[k];
                s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p);
            } while (s <= z[k] && --k >= 0);
            k++;
            v[k] = q;
            z[k] = s;
            z[k + 1] = FAR;
        }
        k = 0;
        for (let q = 0; q < count; q++) {
            while (z[k + 1] < q)
                k++;
            d[at + q * step] = (q - v[k]) ** 2 + f[v[k]];
        }
    };
    for (let x = 0; x < w; x++)
        pass(x, w, h);
    for (let y = 0; y < h; y++)
        pass(y * w, 1, w);
    return d;
}

function soften(a, w, h) {
    const b = new Float32Array(a.length);
    for (let y = 0, i = 0; y < h; y++) {
        for (let x = 0; x < w; x++, i++)
            b[i] = (a[x ? i - 1 : i] + a[i] * 2 + a[x < w - 1 ? i + 1 : i]) / 4;
    }
    for (let y = 0, i = 0; y < h; y++) {
        for (let x = 0; x < w; x++, i++)
            a[i] = (b[y ? i - w : i] + b[i] * 2 + b[y < h - 1 ? i + w : i]) / 4;
    }
}

/** Blurs by about `sigma` px: three times the average of what is around. */
export function blur(alpha, w, h, sigma) {
    const r = Math.max(1, Math.round(sigma * 0.94)), size = 2 * r + 1;
    let from = Float32Array.from(alpha), to = new Float32Array(w * h);
    const pass = (count, length, step, next) => {
        for (let line = 0; line < count; line++) {
            const at = line * next;
            let sum = 0;
            for (let i = 0; i <= r && i < length; i++)
                sum += from[at + i * step];
            for (let i = 0; i < length; i++) {
                to[at + i * step] = sum / size;
                if (i + r + 1 < length)
                    sum += from[at + (i + r + 1) * step];
                if (i - r >= 0)
                    sum -= from[at + (i - r) * step];
            }
        }
        [from, to] = [to, from];
    };
    for (let i = 0; i < 3; i++) {
        pass(h, w, 1, w);
        pass(w, h, w, 1);
    }
    return from;
}

/**
 * How a pattern lies on each px. up: px it is higher; joint: 0..1, how much of the px is one; tone: lighter or darker,
 * as a whole piece is; shift: units that its grain is elsewhere
 */
function lay(alpha, {at, w: wide, h: high, joint, depth, vary}, scale, placeOf) {
    const [up, gap, tone, shift] = Array.from({length: 4}, () => new Float32Array(alpha.length));
    const least = Math.min(wide, high), slope = Math.max(1.2 / scale, least * 0.14);
    const cover = joint * scale; // (a joint thinner than a px is a faint one)
    for (let i = 0; i < alpha.length; i++) {
        if (!alpha[i])
            continue;
        const [far, column, row, dip = 1] = at(...placeOf(i), wide, high);
        const rise = clamp((far - joint / 2) / slope), luck = chance(column, row);
        up[i] = (rise * (2 - rise) * slope * 0.9 + dip * least * 0.25) * depth * scale;
        gap[i] = joint ? clamp((joint / 2 - far) * scale + 0.5) * Math.min(1, cover) : 0;
        tone[i] = (luck - 0.5) * 2 * vary;
        shift[i] = Math.floor(luck * 200);
    }
    return {up, gap, tone, shift};
}

/** Brightness in so many steps, with edges as soft as a px; isHard: not even that */
function stepped(bright, i, w, shades, isHard) {
    const step = shades > 2 ? 1 / (shades - 1) : 0.5, at = (bright[i] - FLAT) / step + 0.5, down = Math.floor(at);
    const near = by => bright[i + by] ?? bright[i], within = at - down;
    const change = Math.max(Math.abs(near(1) - near(-1)), Math.abs(near(w) - near(-w))) / 2 / step;
    const soft = isHard ? 0 : Math.min(1, change);
    const over = within < soft / 2 ? within / soft - 0.5 : within > 1 - soft / 2 ? 0.5 - (1 - within) / soft : 0;
    return Math.min(shades > 2 ? 1 : 0.5, Math.max(0, 0.5 + (down + over) * step));
}

/**
 * alpha: the shape, with a px of nothing round it; scale: px of a unit; left, top: where it is, px; isHard: for large
 * squares. Gives its px: red, green, blue, alpha.
 */
export function lit(alpha, w, h, material, light, {bevel, raise, carve, scale, left, top, isHard = false}) {
    let high = new Float32Array(w * h);
    const far = distances(alpha, w, h), edge = new Float32Array(w * h);
    const reach = Math.max(1, bevel * scale), up = raise * scale * (carve ? -1 : 1);
    const {grain, size, streak, dark, base, bright, patina, amount, shine, gloss, wear} = material;
    const {pattern, turn, shades} = material;
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const placeOf = i => {
        const x = (i % w + left) / scale, y = (Math.floor(i / w) + top) / scale;
        return turn ? [x * cos + y * sin, y * cos - x * sin] : [x, y];
    };
    const laid = pattern && lay(alpha, pattern, scale, placeOf);
    const grainAt = i => {
        const [x, y] = placeOf(i);
        return laid ? [x + laid.shift[i], y + laid.shift[i]] : [x, y];
    };
    for (let i = 0; i < high.length; i++) {
        if (!alpha[i])
            continue;
        const t = Math.min(1, Math.max(0, Math.sqrt(far[i]) + alpha[i] / 255 - 1) / reach);
        edge[i] = t;
        high[i] = up * Math.sqrt(1 - (1 - t) * (1 - t));
    }
    soften(high, w, h);
    soften(high, w, h);
    if (shades > 1 && !isHard) // (steps show each unevenness)
        high = blur(high, w, h, Math.max(1, reach * 0.07));
    for (let i = 0; (grain || laid) && i < high.length; i++) {
        if (!alpha[i])
            continue;
        const [x, y] = grainAt(i);
        if (grain)
            high[i] += (clouds(x / size / streak, y / size) - 0.5) * grain * size * 0.55 * scale;
        if (laid)
            high[i] += laid.up[i];
    }
    const px = new Uint8Array(w * h * 4), [lx, ly, lz] = light.way, half = Math.hypot(lx, ly, lz + 1);
    const byte = v => Math.min(255, Math.max(0, Math.round(v)));
    /** How it faces the light, [x, y, z] */
    const faceOf = i => {
        const near = by => alpha[i + by] ? high[i + by] : high[i];
        let gx = (near(-1) - near(1)) / 2, gy = (near(-w) - near(w)) / 2;
        const n = 1 / Math.sqrt(gx * gx + gy * gy + 1);
        gx *= n;
        gy *= n;
        return [gx, gy, n];
    };
    const brightAt = (i, [gx, gy, n], [x, y]) => {
        const rough = grain ? clouds(x / 3 / streak + 9, y / 3 + 77) - 0.5 : 0;
        const worn = wear * (1 - edge[i]) * Math.max(0, noise(x / 7 + 31, y / 7 + 7) - 0.35) * 0.55;
        const bare = FLAT + (gx * lx + gy * ly + n * lz - lz) * 0.95 + rough * 0.3 * Math.min(1, grain * 1.6);
        return clamp(bare + worn - (carve ? 0.16 : 0) + (laid ? laid.tone[i] : 0));
    };
    const shade = shades > 1 ? new Float32Array(high.length) : null;
    for (let i = 0; shade && i < high.length; i++) {
        if (alpha[i])
            shade[i] = brightAt(i, faceOf(i), grainAt(i));
    }
    for (let i = 0, o = 0; i < high.length; i++, o += 4) {
        if (!alpha[i])
            continue;
        const face = faceOf(i), [gx, gy, n] = face, place = grainAt(i), [x, y] = place;
        const lum = shade ? stepped(shade, i, w, shades, isHard) : brightAt(i, face, place);
        let spec = Math.max(0, (gx * lx + gy * ly + n * (lz + 1)) / half) ** gloss * shine;
        let age = patina
            ? clamp((clouds(x / 13 / streak + 50, y / 13 + 50) - 0.42) * 4) * amount * (0.4 + edge[i] * 0.6) : 0;
        if (shade) { // a highlight, or none; a patch, or none
            spec = clamp((spec / (shine || 1) - 0.5) * (isHard ? 1e3 : 5) + 0.5) * 0.7 * shine;
            age = age > 0.4 * amount ? amount : 0;
        }
        for (let c = 0; c < 3; c++) {
            let v = lum < 0.5
                ? dark[c] + (base[c] - dark[c]) * lum * 2 : base[c] + (bright[c] - base[c]) * (lum - 0.5) * 2;
            if (age)
                v += (patina[c] * (0.35 + lum) - v) * age;
            if (laid?.gap[i])
                v += (pattern.colour[c] * (0.55 + lum * 0.9) - v) * laid.gap[i];
            px[o + c] = byte(v * (0.8 + 0.2 * light.colour[c] / 255) + spec * light.colour[c] * 0.62);
        }
        px[o + 3] = alpha[i];
    }
    return px;
}
