// SPDX-License-Identifier: GPL-2.0-or-later
//
// The workspace switcher's drawn looks (workspaces.js has the plain ones). Each draws one workspace:
// {index, count, current}; aspect: how wide one is for the dock's height.

import {Looks} from './pen.js';

const WHITE = '#ffffff', DARK = '#2b2320';
const BRIGHT = ['#ff6b81', '#ffb52e', '#4fc97f', '#4a9dff', '#a06bff', '#ff8a3d', '#38c6c6', '#f06bc0'];
const own = index => BRIGHT[index % BRIGHT.length];

/** How the plain ones move, as for Looks.rocking(). */
export const PLAIN_MOVES = {
    dots: {up: 0.09, seconds: 1.5, each: -0.16},
    bars: {up: 0.07, seconds: 1.3, each: -0.18},
    numbers: {up: 0.05, seconds: 2, each: -0.2},
    names: {up: 0.04, seconds: 2.4, each: -0.2},
    screens: {turn: 0.012, seconds: 2.8, each: -0.25},
    single: {size: 0.07, seconds: 1.8},
};

export const WORKSPACES = new Looks({
    paws: {
        aspect: 0.55,
        draw(p, {index, current}, ink) {
            const colour = current ? '#ffb052' : ink, alpha = current ? 1 : 0.45;
            p.at(0.275, 0.5 + (index % 2 ? 0.09 : -0.09), {size: current ? 0.6 : 0.44, turn: 0.03}, () => {
                for (const [x, y] of [[-0.3, -0.08], [-0.11, -0.28], [0.11, -0.28], [0.3, -0.08]])
                    p.oval(x, y, 0.09, 0.12, colour, {alpha});
                p.path('M0 -0.06 C0.18 -0.06 0.34 0.18 0.24 0.3 C0.16 0.4 0.08 0.32 0 0.32 C-0.08 0.32 -0.16 0.4 -0.24 0.3 C-0.34 0.18 -0.18 -0.06 0 ' +
                    '-0.06 Z', colour, {alpha});
            });
        },
    },
    planets: {
        aspect: 0.62,
        draw(p, {index, current}) {
            const r = current ? 0.23 : 0.14, c = own(index);
            if (current)
                p.glow(0.31, 0.5, 0.31, c, 0.6);
            p.disc(0.31, 0.5, r, c, {alpha: current ? 1 : 0.75});
            p.oval(0.31 - r * 0.3, 0.5 - r * 0.35, r * 0.3, r * 0.2, WHITE, {alpha: 0.45});
            if (index % 3 === 1)
                p.oval(0.31, 0.5, r * 1.32, r * (0.38 + 0.12 * p.sway(3)), '#ffe9b8',
                    {turn: -0.05 + 0.03 * p.sway(4), line: 0.03});
            else
                p.disc(0.31 + r * (0.35 - 0.8 * p.goes(5)), 0.5 + r * 0.3, r * 0.22, DARK,
                    {alpha: 0.2 * Math.min(1, 5 - 5 * p.goes(5))});
            if (p.time && current) // its moon
                p.disc(0.31 + 0.28 * Math.sin(p.time * 2), 0.5 + 0.08 * Math.cos(p.time * 2), 0.035, WHITE);
        },
    },
    dice: {
        aspect: 0.66,
        draw(p, {index, current}) {
            const s = current ? 0.58 : 0.44, n = index % 6 + 1;
            const all = {tl: [-1, -1], tr: [1, -1], ml: [-1, 0], mr: [1, 0], bl: [-1, 1], br: [1, 1], c: [0, 0]};
            const spots = [['c'], ['tl', 'br'], ['tl', 'c', 'br'], ['tl', 'tr', 'bl', 'br'],
                ['tl', 'tr', 'c', 'bl', 'br'], ['tl', 'tr', 'ml', 'mr',
                    'bl', 'br']][n - 1];
            const since = p.goes(3.6) * 3.6; // the current one is thrown now and then
            p.at(0.33, 0.5, {turn: (current ? -0.025 : 0) + (current && since < 0.6 ? since / 0.6 : 0)}, () => {
                p.box(-s / 2, -s / 2, s, s, s * 0.2, current ? ['#ff7d92', '#d9435c'] : [WHITE, '#d5dce6'],
                    {alpha: current ? 1 : 0.8});
                spots.forEach(name => p.disc(all[name][0] * s * 0.26, all[name][1] * s * 0.26, s * 0.085,
                    current ? WHITE : '#3a3f4b'));
            });
        },
    },
    /** It eats its way along. */
    muncher: {
        aspect: 0.56,
        draw(p, {current}, ink) {
            if (!current) {
                p.disc(0.28, 0.5, 0.075 + 0.018 * p.sway(1.4), ink, {alpha: 0.7});
                return;
            }
            const bite = 0.09 * Math.abs(p.sway(0.8));
            p.slice(0.28, 0.5, 0.25, 0.35 - bite, 1.15 + bite, ['#ffe25e', '#f7b61c']);
            p.disc(0.29, 0.36, 0.035, DARK);
        },
    },
    caterpillar: {
        aspect: 0.46,
        draw(p, {index, current}) {
            const y = 0.56 + (index % 2 ? 0.045 : -0.045) * (p.time ? 1.5 * p.sway(1.6) : 1);
            p.disc(0.23, y, current ? 0.23 : 0.19, index % 2 ? ['#8fdc6b', '#4fae4c'] : ['#6fcf5e', '#3a9440']);
            for (const x of [0.15, 0.31])
                p.line([[x, y + 0.17], [x, y + 0.24]], 0.035, '#ff9f3d');
            if (!current)
                return;
            for (const side of [-1, 1]) {
                p.line([[0.23 + side * 0.07, y - 0.2], [0.23 + side * 0.13, y - 0.36]], 0.025, '#3a7a35');
                p.disc(0.23 + side * 0.13, y - 0.37, 0.035, '#ff6b81');
            }
            p.face(0.23, y - 0.01, 0.31);
        },
    },
    lilypads: {
        aspect: 0.72,
        draw(p, {index, current}) {
            p.oval(0.36, 0.76, 0.33, 0.12, ['#5cc46f', '#2f8f4a']);
            p.shape([[0.36, 0.76], [0.6, 0.66], [0.68, 0.72]], '#1f6b7a', {alpha: 0.5});
            if (current) {
                p.oval(0.36, 0.55, 0.2, 0.17 + 0.015 * p.sway(1.3), ['#a5e66b', '#63b83a']);
                for (const x of [0.25, 0.47]) {
                    p.disc(x, 0.37, 0.085, '#a5e66b');
                    p.disc(x, 0.37, 0.055, WHITE);
                    p.disc(x + 0.02 * p.sway(2.7), 0.38, p.now(3.3, 0.17) ? 0.008 : 0.03, DARK);
                }
                p.arc(0.36, 0.53, 0.09, 0.32, 0.68, 0.028, '#2f6b1c');
            } else if (index % 2) {
                p.round(5, 0.055).forEach(([dx, dy]) => p.oval(0.32 + dx, 0.7 + dy * 0.7, 0.045, 0.035, '#ff9bbd'));
                p.disc(0.32, 0.7, 0.03, '#ffe08a');
            }
        },
    },
    train: {
        aspect: 0.74,
        draw(p, {index, count, current}) {
            const c = own(index), last = index === count - 1;
            if (!last)
                p.line([[0.66, 0.68], [0.74, 0.68]], 0.04, '#8d99ab');
            if (index)
                p.line([[0, 0.68], [0.08, 0.68]], 0.04, '#8d99ab');
            p.box(0.05, 0.28, 0.64, 0.48, last ? [0.06, 0.2, 0.06, 0.06] : 0.08, c, {alpha: current ? 1 : 0.6});
            p.box(0.15, 0.37, 0.44, 0.23, 0.05, current ? '#fff3b8' : DARK, {alpha: current ? 1 : 0.55});
            if (current)
                p.face(0.37, 0.47, 0.26);
            if (last)
                p.box(0.5, 0.13, 0.1, 0.16, 0.02, '#8d99ab');
            for (const x of [0.2, 0.54]) {
                p.disc(x, 0.8, 0.1, '#3a3f4b');
                p.disc(x, 0.8, 0.04, '#d5dce6');
                p.at(x, 0.8, {turn: p.goes(1.3)}, () => p.time && p.line([[-0.07, 0], [0.07, 0]], 0.018, '#d5dce6'));
            }
            if (last)
                p.stream(3, 1.6,
                    (at, strong) => p.disc(0.55 - at * 0.35, 0.12 - at * 0.05, 0.03 + at * 0.03, WHITE,
                        {alpha: strong * 0.8}));
        },
    },
    bulbs: {
        aspect: 0.5,
        draw(p, {index, current}) {
            const c = own(index), dip = 0.17 + (index % 2 ? 0.05 : 0), lit = current
                ? 1
                : 0.4 + (p.time && 0.4 * (1 + p.sway(1.8, -index / 4)) / 2);
            p.path(`M0 0.15 Q0.25 ${dip + 0.06} 0.5 0.15`, '#4fae64', {line: 0.03});
            if (current)
                p.glow(0.25, 0.55, 0.3, c, 0.85);
            p.box(0.19, dip, 0.12, 0.13, 0.03, '#3f8a50');
            p.path('M0.25 0.28 C0.45 0.38 0.44 0.7 0.25 0.84 C0.06 0.7 0.05 0.38 0.25 0.28 Z', c, {alpha: lit});
            p.oval(0.19, 0.47, 0.025, 0.07, WHITE, {alpha: current ? 0.85 : 0.35, turn: 0.04});
        },
    },
    /** The current one has hatched. */
    chicks: {
        aspect: 0.6,
        draw(p, {index, current}) {
            const shell = [WHITE, ['#ffe6d1', '#dff0ff', '#e6f7d9'][index % 3]];
            if (!current) {
                // something wants out
                p.moving(0.3, 0.79, {turn: 0.02 * (p.goes(3, index / 3) < 0.4), seconds: 0.4}, () => {
                    p.oval(0.3, 0.55, 0.18, 0.24, shell);
                    for (const [x, y] of [[0.23, 0.48], [0.35, 0.58], [0.27, 0.68]])
                        p.disc(x, y, 0.022, own(index), {alpha: 0.8});
                });
                return;
            }
            p.moving(0.3, 0.5, {up: 0.04, turn: 0.015, seconds: 1.3}, () => {
                p.disc(0.3, 0.43, 0.22, ['#ffe25e', '#fcc02b']);
                p.path('M0.28 0.22 Q0.26 0.12 0.34 0.12', '#fcc02b', {line: 0.03});
                p.face(0.3, 0.4, 0.3, {mouth: 'none'});
                p.shape([[0.26, 0.44], [0.34, 0.44], [0.3, 0.51 + 0.02 * p.sway(0.5)]], '#ff8a2b');
            });
            p.path('M0.06 0.55 L0.14 0.64 L0.22 0.55 L0.3 0.64 L0.38 0.55 L0.46 0.64 L0.54 0.55 C0.54 0.98 0.06 0.98 0.06 0.55 Z',
                shell);
        },
    },
    sweets: {
        aspect: 0.74,
        draw(p, {index, current}) {
            const c = own(index), r = current ? 0.2 : 0.14, alpha = current ? 1 : 0.65;
            for (const side of [-1, 1])
                p.shape([[0.37 + side * r * 0.8, 0.5], [0.37 + side * r * 1.75, 0.5 - r * 0.7],
                    [0.37 + side * r * 1.5, 0.5], [0.37 + side * r * 1.75,
                        0.5 + r * 0.7]], c, {alpha});
            p.disc(0.37, 0.5, r, c, {alpha});
            for (let i = 0; i < 3; i++)
                p.arc(0.37 + (i - 1) * r * 0.55, 0.5, r * 0.6, 0.12, 0.38, r * 0.18, WHITE, {alpha: 0.7});
        },
    },
    ghosts: {
        aspect: 0.6,
        draw(p, {index, current}) {
            const c = own(index);
            p.at(0.3, current ? 0.48 : 0.54, {size: current ? 0.62 : 0.46}, () => {
                p.path('M-0.4 0.45 L-0.4 -0.05 C-0.4 -0.6 0.4 -0.6 0.4 -0.05 L0.4 0.45 L0.27 0.32 L0.13 0.45 L0 0.32 L-0.13 0.45 L-0.27 0.32 Z',
                    c,
                    {alpha: current ? 1 : 0.6});
                for (const x of [-0.16, 0.16]) {
                    p.oval(x, -0.1, 0.11, 0.14, WHITE);
                    p.disc(x + (current ? 0 : 0.04) + 0.04 * p.sway(2.3), current ? -0.13 : -0.08, 0.06, '#2438a8');
                }
            });
        },
    },
    /** Someone is at home. */
    houses: {
        aspect: 0.68,
        draw(p, {index, current}) {
            const wall = ['#ffe3c0', '#d9ecff', '#ffd6de', '#e0f5d3'][index % 4];
            const roof = own(index);
            const alpha = current ? 1 : 0.72;
            p.box(0.44, 0.2, 0.08, 0.2, 0, '#a86a4a', {alpha});
            if (current)
                (p.time ? [] : [[0.5, 0.13, 0.045], [0.55, 0.06, 0.035]]).forEach(([x, y, r]) =>
                    p.disc(x, y, r, WHITE, {alpha: 0.85}));
            if (current)
                p.stream(3, 2.4,
                    (at, strong) => p.disc(0.48 + at * 0.1 + 0.02 * p.sway(1.5), 0.18 - at * 0.14, 0.025 + at * 0.03,
                        WHITE,
                        {alpha: strong * 0.85}));
            p.box(0.11, 0.45, 0.46, 0.41, 0.02, wall, {alpha});
            p.shape([[0.03, 0.48], [0.34, 0.17], [0.65, 0.48]], roof, {alpha});
            if (current)
                p.glow(0.24, 0.61, 0.17, '#ffd15c', 0.8);
            p.box(0.17, 0.54, 0.14, 0.14, 0.015, current ? '#ffd84a' : '#5d6a7e');
            p.box(0.38, 0.59, 0.12, 0.27, [0.05, 0.05, 0, 0], '#8a5a34');
        },
    },
    flowers: {
        aspect: 0.56,
        draw(p, {index, current}) {
            const c = own(index);
            p.line([[0.28, 0.9], [0.28, current ? 0.4 : 0.58]], 0.035, '#3f9a56');
            p.oval(0.37, 0.76, 0.085, 0.04, '#5cc46f', {turn: -0.08});
            if (current) {
                p.round(7, 0.14).forEach(([dx, dy]) => p.disc(0.28 + dx, 0.34 + dy, 0.082, c));
                p.disc(0.28, 0.34, 0.115, '#ffe08a');
                p.face(0.28, 0.33, 0.19);
            } else {
                p.path('M0.28 0.62 C0.14 0.56 0.18 0.42 0.28 0.34 C0.38 0.42 0.42 0.56 0.28 0.62 Z', c, {alpha: 0.8});
            }
        },
    },
    neon: {
        aspect: 0.7,
        draw(p, {index, current}) {
            const c = own(index);
            p.box(0.06, 0.21, 0.58, 0.58, 0.14, '#160f26', {alpha: 0.9});
            if (current) {
                p.within(0.06, 0.21, 0.58, 0.58, 0.14, () => p.glow(0.35, 0.5, 0.36, c, 0.7));
                p.box(0.09, 0.24, 0.52, 0.52, 0.11, c, {line: 0.075, alpha: 0.4});
            }
            p.box(0.09, 0.24, 0.52, 0.52, 0.11, current ? WHITE : c, {line: 0.024,
                alpha: current ? p.flicker(index / 3) : 0.55 * p.pulse(2.4, -index / 5, 0.5)});
            p.text(index + 1, 0.2, 0.35, 0.3, 0.3, current ? WHITE : c,
                {weight: 400, alpha: current ? 1 : 0.7, like: '8'});
        },
    },
}).rocking({
    paws: {size: 0.07, seconds: 1.2, each: -0.3}, planets: {up: 0.02, seconds: 3, each: -0.25},
    dice: {turn: 0.01, seconds: 1.6, each: -0.3},
    lilypads: {up: 0.02, turn: 0.008, seconds: 2.4, each: -0.25}, train: {up: 0.008, seconds: 0.5, each: -0.4},
    bulbs: {y: 0.15, turn: 0.012, seconds: 2.2,
        each: -0.3},
    sweets: {turn: 0.03, seconds: 1.6, each: -0.25}, ghosts: {up: 0.05, seconds: 2, each: -0.25},
    flowers: {y: 0.9, turn: 0.018, seconds: 2.4, each: -0.2},
    houses: {y: 0.86, size: 0.015, seconds: 1.8, each: -0.3},
});
