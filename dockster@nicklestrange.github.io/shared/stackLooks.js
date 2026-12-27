// SPDX-License-Identifier: GPL-2.0-or-later
//
// What an app with several windows looks like: its icon as a stack, in one of these looks. A look gives the layers,
// from back to front, in parts of the icon's size: {x, y: the middle, size, angle, shade: how strong} for a picture of
// the app, or {card: true, x, y, width, height, shade} for a plain card behind it.

const MOST = 3; // layers of it that show; the marks under the icon say how many windows there are

export const STACK_LOOKS = {
    staggered: count => {
        const n = Math.min(count, MOST), size = n > 2 ? 0.76 : 0.82, step = (1 - size) / (n - 1);
        return Array.from({length: n},
            (_v, i) => ({x: 1 - size / 2 - step * i, y: size / 2 + step * i, size, angle: 0, shade: shade(i, n)}));
    },
    fanned: count => {
        const angles = count > 2 ? [-20, 20, 0] : [18, -8], size = 0.78, reach = 0.44;
        return angles.map((angle, i) => {
            const turn = angle * Math.PI / 180;
            return {x: 0.5 + reach * Math.sin(turn), y: 1.02 - reach * Math.cos(turn) - 0.06, size, angle,
                shade: shade(i, angles.length)};
        });
    },
    cards: count => {
        const behind = Math.min(count, MOST) - 1, size = 1 - 0.1 * behind;
        const cards = Array.from({length: behind}, (_v, i) => {
            const width = size * (0.62 + 0.16 * (i + MOST - 1 - behind));
            return {card: true, x: 0.5, y: 0.1 * i + size / 2, width, height: size,
                shade: 0.35 + 0.25 * (i + MOST - 1 - behind)};
        });
        return [...cards, {x: 0.5, y: 1 - size / 2, size, angle: 0, shade: 1}];
    },
    grid: count => {
        const places = {2: [[0.25, 0.5], [0.75, 0.5]], 3: [[0.25, 0.25], [0.75, 0.25], [0.5, 0.75]]}[count] ??
            [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
        return places.map(([x, y]) => ({x, y, size: 0.47, angle: 0, shade: 1}));
    },
    plain: () => [{x: 0.5, y: 0.5, size: 1, angle: 0, shade: 1}],
};

/** Those further back are fainter. */
function shade(i, n) {
    return i === n - 1 ? 1 : 0.55 + 0.2 * (i + MOST - n);
}

/** Counts from here on look the same. */
export const MOST_SHOWN = 4;
