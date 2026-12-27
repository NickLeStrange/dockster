// SPDX-License-Identifier: GPL-2.0-or-later
//
// The radial dock's sums (dock/radial.js draws it): what is on which page, where each thing is on the ring, and how
// they come and go.

const clamp01 = t => Math.min(1, Math.max(0, t));
const part = (p, from, to) => clamp01((p - from) / (to - from));
const smooth = t => t * t * (3 - 2 * t);
/** Quick at first, then settling; backwards: slow at first, then ever faster. */
const out = t => 1 - (1 - t) ** 3;
/** A little too far, and back. */
const over = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const TURN = 2 * Math.PI;

/** What shows, a page at a time. sections: [{title, keys}] in order; most: on a page. Each page is of one section:
 * {title, keys, part, parts} */
export function pagesOf(sections, most) {
    return sections.flatMap(({title, keys}) => {
        const parts = Math.ceil(keys.length / most);
        const each = Math.ceil(keys.length / Math.max(1, parts));
        return Array.from({length: parts},
            (_v, i) => ({title, keys: keys.slice(i * each, (i + 1) * each), part: i + 1, parts}));
    });
}

/** How far from the middle the ring's icons are, px, for `count` things `length` px wide. */
export function ringRadius(count, length) {
    return Math.max(1.75 * length, 1.16 * length * count / TURN);
}

/** Where the nth is: radians clockwise from the right, the first at the top. */
export const angleOf = (n, count) => TURN * n / count - Math.PI / 2;

/**
 * Which one an arrow key goes to from the nth (null: from none yet): the one beside it that is further [dx, dy]-wards,
 * or null if there is nothing further that way.
 */
export function towards(n, count, [dx, dy]) {
    const along = i => dx * Math.cos(angleOf(i, count)) + dy * Math.sin(angleOf(i, count));
    const furthest = list => list.reduce((best, i) => along(i) > along(best) + 0.001 ? i : best);
    if (n === null)
        return count ? furthest(Array.from({length: count}, (_v, i) => i)) : null;
    const next = furthest([(n + 1) % count, (n + count - 1) % count]);
    return along(next) > along(n) + 0.001 ? next : null;
}

/** How much of its zoom an icon has with the pointer at (x, y) from the middle: 0 to 1. */
export function nearness(x, y, angle, radius, length) {
    const away = Math.hypot(x, y);
    if (away < radius * 0.35)
        return 0;
    const turned = Math.atan2(y, x) - angle;
    const beside = Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))) * radius;
    // (outside of the ring it still points at one, but less and less)
    const near = clamp01(1 - Math.max(0, Math.abs(away - radius) - length * 0.6) / (length * 1.2));
    return beside >= length * 1.7 ? 0 : near * (1 + Math.cos(Math.PI * beside / (length * 1.7))) / 2;
}

/**
 * How it comes and goes. at(p, n, count): one thing on the ring when it has come p of the way (0: gone, 1: there), as
 * {r: how far out, of the whole; turn: radians from its place; scale; stretch: along the way to the middle; alpha};
 * disc(p): what is behind them, {scale, alpha}. Going is the same the other way round.
 */
export const RADIAL_ANIMATIONS = {
    // Sucked into the middle, round and round, the ones after each other.
    vacuum: {
        at: (p, n, count) => {
            const from = 0.3 * n / count, q = part(p, from, from + 0.7), e = out(q);
            return {r: e, turn: 1.9 * (1 - e) ** 1.4, scale: 0.12 + 0.88 * e,
                stretch: 1 + 1.5 * Math.sin(Math.PI * e) * (1 - e), alpha: clamp01(q * 7)};
        },
        disc: p => ({scale: out(part(p, 0, 0.8)), alpha: clamp01(p * 6)}),
    },
    grow: {
        at: p => ({r: over(p), turn: 0, scale: Math.max(0, over(p)), stretch: 1, alpha: clamp01(p * 3)}),
        disc: p => ({scale: Math.max(0, over(p)), alpha: clamp01(p * 3)}),
    },
    whirl: {
        at: p => ({r: out(p), turn: -1.5 * Math.PI * (1 - out(p)), scale: 0.3 + 0.7 * out(p), stretch: 1,
            alpha: smooth(clamp01(p * 2))}),
        disc: p => ({scale: 0.4 + 0.6 * out(p), alpha: smooth(clamp01(p * 2))}),
    },
    fan: {
        at: (p, n, count) => {
            const e = out(part(p, 0.12, 1));
            return {r: 1, turn: -TURN * n / count * (1 - e), scale: 0.6 + 0.4 * e, stretch: 1,
                alpha: clamp01(p * 4 - (1 - e) * n / count)};
        },
        disc: p => ({scale: 0.8 + 0.2 * out(part(p, 0, 0.5)), alpha: part(p, 0, 0.4)}),
    },
    pop: {
        at: (p, n, count) => {
            const from = 0.55 * n / count, q = part(p, from, from + 0.45);
            return {r: 0.8 + 0.2 * out(q), turn: 0, scale: Math.max(0, over(q)), stretch: 1, alpha: clamp01(q * 4)};
        },
        disc: p => ({scale: 0.7 + 0.3 * out(part(p, 0, 0.5)), alpha: part(p, 0, 0.35)}),
    },
};
