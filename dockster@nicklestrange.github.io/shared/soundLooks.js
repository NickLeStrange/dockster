// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the sound of the music is drawn (dock/listening.js hears it). Each gets `levels`, how strong the sound is from
// the bass to the treble, 0 to 1 each, and the box [x, y, w, h] it has.

/** So many of the levels, each the strongest of those it stands for. */
function fewer(levels, count) {
    const each = levels.length / count;
    return Array.from({length: count}, (_v, i) =>
        Math.max(...levels.slice(Math.floor(i * each),
            Math.max(Math.floor(i * each) + 1, Math.floor((i + 1) * each)))));
}

const countFor = (levels, [, , w, h], most = levels.length) =>
    Math.max(5, Math.min(levels.length, most, Math.round(w / h * 6)));

/** Bars side by side; place(level, h): [how far down, how high] each is */
function columns(p, levels, box, colour, options, place) {
    const [x, y, w, h] = box, all = fewer(levels, countFor(levels, box)), each = w / all.length;
    all.forEach((level, i) => {
        const [down, high] = place(level, h), wide = each * 0.62;
        p.box(x + i * each + (each - wide) / 2, y + down, wide, high, Math.min(wide, high) / 2, colour, options);
    });
}

/** A smooth line through these places. */
function smooth(points) {
    const middle = ([ax, ay], [bx, by]) => `${(ax + bx) / 2} ${(ay + by) / 2}`;
    const curves = points.slice(1, -1).map((point, i) => `Q${point.join(' ')} ${middle(point, points[i + 2])}`);
    return `M${points[0].join(' ')} ${curves.join(' ')} L${points.at(-1).join(' ')}`;
}

const least = h => h * 0.06;

export const SOUNDS = {
    bars: (p, levels, box, colour, options) => columns(p, levels, box, colour, options,
        (level, h) => [h - Math.max(least(h), level * h), Math.max(least(h), level * h)]),
    mirror: (p, levels, box, colour, options) => columns(p, levels, box, colour, options,
        (level, h) => [(h - Math.max(least(h), level * h)) / 2, Math.max(least(h), level * h)]),
    /** As on an old hi-fi. */
    blocks(p, levels, box, colour, options) {
        const [x, y, w, h] = box, all = fewer(levels, countFor(levels, box, 16)), rows = 6;
        const [wide, high] = [w / all.length, h / rows];
        all.forEach((level, i) => {
            for (let row = 0; row < Math.max(1, Math.round(level * rows)); row++) {
                p.box(x + i * wide + wide * 0.1, y + h - (row + 1) * high + high * 0.15, wide * 0.8, high * 0.7, 0,
                    row === rows - 1 ? '#ff5a5f' : row === rows - 2 ? '#ffc53d' : colour, options);
            }
        });
    },
    dots(p, levels, box, colour, options) {
        const [x, y, w, h] = box;
        const all = fewer(levels, countFor(levels, box, 14));
        const each = w / all.length;
        all.forEach((level, i) => p.disc(x + (i + 0.5) * each, y + h / 2,
            Math.min(each / 2, h / 2) * (0.22 + 0.78 * level), colour, options));
    },
    /** A line that goes up and down, further where the sound is strong. */
    wave(p, levels, [x, y, w, h], colour, options) {
        const points = levels.map((level, i) => [x + i / (levels.length - 1) * w,
            y + h / 2 + (i % 2 ? 1 : -1) * level * h / 2]);
        p.path(smooth(points), colour, {...options, line: h * 0.09});
    },
    hills(p, levels, [x, y, w, h], colour, options) {
        const points = levels.map((level, i) => [x + i / (levels.length - 1) * w,
            y + h - Math.max(0.05, level) * h * 0.94]);
        const [first, last] = [points[0], points.at(-1)];
        p.path(`${smooth(points)} L${last[0]} ${y + h} L${first[0]} ${y + h} Z`, colour,
            {...options, alpha: (options?.alpha ?? 1) * 0.45});
        p.path(smooth(points), colour, {...options, line: h * 0.07});
    },
    /** From above. */
    icicles: (p, levels, box, colour, options) => columns(p, levels, box, colour, options,
        (level, h) => [0, Math.max(least(h), level * h)]),
    /** Coloured, from the bass to the treble. */
    rainbow(p, levels, box, _colour, options) {
        const [x, y, w, h] = box, all = fewer(levels, countFor(levels, box)), each = w / all.length;
        const colours = ['#ff5a5f', '#ff9f43', '#ffd93d', '#3ddc84', '#38b6ff', '#9b6bff'];
        all.forEach((level, i) => {
            const high = Math.max(least(h), level * h);
            p.box(x + i * each + each * 0.16, y + h - high, each * 0.68, high, Math.min(each * 0.3, high / 2),
                colours[Math.floor(i / all.length * colours.length)], options);
        });
    },
};

/** Those a look can ask for by itself (musicLooks.js, and <sound> in a super theme). */
export const ALL_SOUNDS = {
    ...SOUNDS,
    /** All round something: the bass at the bottom, the same on both sides. */
    ring(p, levels, [x, y, w, h], colour, options) {
        const all = fewer(levels, 13), r = Math.min(w, h) / 2, inner = r * 0.68, each = Math.PI / all.length;
        all.forEach((level, i) => [-1, 1].forEach(side => {
            const angle = Math.PI / 2 + side * (i + 0.5) * each, out = inner + (r - inner) * Math.max(0.14, level);
            p.line([inner, out].map(far => [x + w / 2 + far * Math.cos(angle), y + h / 2 + far * Math.sin(angle)]),
                r * 0.095, colour, options);
        }));
    },
};

/** The one behind the cover: a light that grows with the bass. */
export const GLOW = 'glow';

export function drawGlow(p, levels, [x, y, size], isRound, colour) {
    const strong = Math.max(...levels.slice(0, Math.ceil(levels.length / 3)));
    for (const [far, alpha] of [[0.16, 0.25], [0.1, 0.45], [0.05, 0.8]]) {
        const by = size * far * strong, whole = size + 2 * by;
        p.box(x - by, y - by, whole, whole, isRound ? whole / 2 : whole * 0.14, colour, {alpha});
    }
}

/** What it looks like in the settings window, where nothing is heard. */
export const sampleLevels = (time = 0) => Array.from({length: 24}, (_v, i) =>
    Math.max(0.05, (0.85 - i * 0.02) * Math.abs(Math.sin(i * 0.9 + time * 3) * Math.cos(i * 0.37 - time * 1.7))));


