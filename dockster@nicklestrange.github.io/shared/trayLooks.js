// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the system tray looks: what is behind its three icons (network, volume, battery), and where they are on it.
// places: [x, y, size] of each; colour: of the icons, if it isn't the dock's. Or `only` one icon.

import {Looks} from './pen.js';

const WHITE = '#ffffff', DARK = '#2b2f3a';
const row = (y, size, ...middles) => middles.map(x => [x - size / 2, y - size / 2, size]);
/** Things that bob, one after the other. */
const bobbing = (up, seconds = 2.2) => (p, i) => [0, up * p.sway(seconds, -i / 3)];

const column = (x, size, ...middles) => middles.map(y => [x - size / 2, y - size / 2, size]);

export const TRAYS = new Looks({
    tile: {
        places: [[0.17, 0.17, 0.3], [0.53, 0.17, 0.3], [0.35, 0.54, 0.3]], floats: bobbing(0.03),
        draw: (p, _d, ink) => p.box(0.04, 0.06, 0.92, 0.88, 0.24, ink, {alpha: 0.16}),
    },
    row: {aspect: 1.75, places: [[0.08, 0.27, 0.46], [0.645, 0.27, 0.46], [1.21, 0.27, 0.46]],
        floats: bobbing(0.07), draw() {}},
    pill: {
        aspect: 1.75, places: [[0.2, 0.31, 0.38], [0.685, 0.31, 0.38], [1.17, 0.31, 0.38]], floats: bobbing(0.05),
        draw: (p, _d, ink) => p.box(0.04, 0.15, 1.67, 0.7, 0.35, ink, {alpha: 0.16 * (1 + 0.5 * p.sway(3))}),
    },
    volume: {only: 'volume', moves: {size: 0.09, seconds: 1.5}, draw() {}},
    gear: {only: 'gear', moves: {spin: 9}, draw() {}},
    trafficlight: {
        places: column(0.5, 0.22, 0.215, 0.5, 0.785), colour: DARK,
        draw(p) {
            for (const y of [0.22, 0.5, 0.78]) {
                for (const side of [-1, 1])
                    p.shape([[0.5 + side * 0.2, y - 0.09], [0.5 + side * 0.36, y - 0.07], [0.5 + side * 0.2, y + 0.07]],
                        '#23262e');
            }
            p.box(0.27, 0.03, 0.46, 0.94, 0.13, ['#4d5563', '#2b303a']);
            ['#ff6b61', '#ffd15c', '#4fe08a'].forEach((c, i) => p.disc(0.5, 0.215 + i * 0.285, 0.13, c,
                {alpha: p.time ? 0.35 + 0.65 * p.turnOf(2 - i, 3, 4.5) : 1}));
        },
    },
    robot: {
        moves: {turn: 0.008, seconds: 1.8}, aspect: 1.45, places: row(0.52, 0.27, 0.41, 0.725, 1.04), colour: '#54e6ff',
        draw(p) {
            p.line([[0.725, 0.2], [0.725, 0.08]], 0.03, '#8d99ab');
            p.disc(0.725, 0.07, 0.05, '#ff5470', {alpha: p.pulse(1, 0, 0.3)});
            for (const x of [0.02, 1.32])
                p.box(x, 0.4, 0.11, 0.26, 0.04, '#7a879a');
            p.box(0.1, 0.18, 1.25, 0.76, 0.2, ['#dfe6f0', '#a9b5c8']);
            p.box(0.19, 0.31, 1.07, 0.42, 0.14, '#101a2c');
            p.box(0.55, 0.8, 0.35, 0.05, 0.025, '#5d6a7e');
        },
    },
    balloons: {
        aspect: 1.5, places: [[0.17, 0.27, 0.26], [0.62, 0.13, 0.26], [1.07, 0.27, 0.26]], colour: WHITE,
        floats: (p, i) => [0.025 * p.sway(3.4, i / 3), 0.04 * p.sway(2.6, i * 0.4)],
        draw(p) {
            [[0.3, 0.4, '#ff6b81'], [0.75, 0.26, '#ffb52e'], [1.2, 0.4, '#4a9dff']].forEach(([ownX, ownY, c], i) => {
                const [dx, dy] = this.floats(p, i), [x, y] = [ownX + dx, ownY + dy];
                p.path(`M${x} ${y + 0.27} Q${(x + 0.75) / 2} 0.8 0.75 0.99`, '#c9d4e2', {line: 0.016});
                p.oval(x, y, 0.21, 0.25, c);
                p.shape([[x - 0.045, y + 0.29], [x, y + 0.23], [x + 0.045, y + 0.29]], c);
                p.oval(x - 0.1, y - 0.14, 0.035, 0.055, WHITE, {alpha: 0.7, turn: 0.08});
            });
        },
    },
    clover: {
        moves: {y: 0.97, turn: 0.018, seconds: 2.8},
        places: [[0.38, 0.12, 0.24], [0.12, 0.44, 0.24], [0.64, 0.44, 0.24]], colour: WHITE,
        draw(p) {
            p.path('M0.5 0.55 Q0.52 0.8 0.64 0.97', '#2c8a49', {line: 0.055});
            for (const [x, y] of [[0.5, 0.25], [0.25, 0.56], [0.75, 0.56]])
                p.disc(x, y, 0.23, ['#6fd07f', '#38a355']);
            p.disc(0.5, 0.47, 0.1, '#38a355');
        },
    },
    paw: {
        moves: {y: 0.95, turn: 0.025, seconds: 1.5},
        places: [[0.1, 0.26, 0.2], [0.4, 0.09, 0.2], [0.7, 0.26, 0.2]], colour: WHITE,
        draw(p) {
            for (const [x, y] of [[0.2, 0.36], [0.5, 0.19], [0.8, 0.36]])
                p.oval(x, y, 0.155, 0.17, ['#c48a5a', '#9a6236']);
            p.path('M0.5 0.46 C0.72 0.46 0.86 0.7 0.78 0.86 C0.7 0.98 0.6 0.88 0.5 0.88 C0.4 0.88 0.3 0.98 0.22 0.86 C0.14 0.7 0.28 0.46 0.5 0.46 Z',
                ['#c48a5a', '#9a6236']);
            p.face(0.5, 0.68, 0.34);
        },
    },
    dice: {
        aspect: 1.6, places: row(0.5, 0.26, 0.29, 0.8, 1.31), colour: DARK, floats: bobbing(0.05, 1.7),
        draw(p) {
            [[0.29, '#ffd6de', -0.02], [0.8, '#fff0bf', 0.015],
                [1.31, '#cfeaff', -0.012]].forEach(([x, c, turn], i) => p.at(x, 0.5 + this.floats(p, i)[1],
                {turn: turn + 0.02 * p.sway(1.1, i / 3)}, () => {
                p.box(-0.225, -0.2, 0.45, 0.45, 0.09, '#000000', {alpha: 0.18});
                p.box(-0.225, -0.225, 0.45, 0.45, 0.09, [WHITE, c]);
                for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
                    p.disc(dx * 0.165, dy * 0.165, 0.026, '#5d6a7e');
            }));
        },
    },
    cassette: {
        aspect: 1.55, places: row(0.47, 0.22, 0.42, 0.775, 1.13), colour: WHITE,
        draw(p) {
            p.box(0.04, 0.08, 1.47, 0.84, 0.09, ['#ff9a5c', '#e8574c']);
            p.box(0.14, 0.16, 1.27, 0.52, 0.05, '#fff0d6');
            p.box(0.14, 0.2, 1.27, 0.07, 0, '#4fc3b5');
            p.box(0.23, 0.31, 1.09, 0.32, 0.16, '#3a3140');
            for (const [x, y] of [[0.42, 0.47], [1.13, 0.47]])
            {
                p.disc(x, y, 0.145, '#6b5a78');
                p.at(x, y, {turn: p.goes(3)},
                    () => p.time && p.round(6, 0.118).forEach(([dx, dy]) => p.disc(dx, dy, 0.022, '#fff0d6')));
            }
            p.shape([[0.38, 0.92], [0.44, 0.74], [1.11, 0.74], [1.17, 0.92]], '#b8403a');
            for (const x of [0.55, 1])
                p.disc(x, 0.84, 0.03, '#5a1c1a');
        },
    },
    gamepad: {
        moves: {turn: 0.012, seconds: 1.5}, aspect: 1.6, places: row(0.41, 0.22, 0.36, 0.8, 1.24), colour: WHITE,
        draw(p) {
            p.path('M0.36 0.12 L1.24 0.12 C1.5 0.12 1.62 0.6 1.54 0.84 C1.46 1.02 1.28 0.9 1.14 0.68 L0.46 0.68 C0.32 0.9 0.14 1.02 0.06 0.84 C-0.02 ' +
                '0.6 0.1 0.12 0.36 0.12 Z', ['#8f7cf0', '#5d49c9']);
            for (const x of [0.36, 0.8, 1.24])
                p.disc(x, 0.41, 0.17, '#3a2d8f');
            p.disc(0.24, 0.73, 0.045 + 0.018 * p.sway(0.8), '#ffd15c');
            p.disc(1.36, 0.73, 0.045 - 0.018 * p.sway(0.8), '#ff6b9a');
        },
    },
    ladybird: {
        moves: {turn: 0.02, up: 0.012, seconds: 2},
        places: [[0.18, 0.4, 0.22], [0.6, 0.4, 0.22], [0.39, 0.67, 0.22]], colour: WHITE,
        draw(p) {
            for (const side of [-1, 1])
                p.path(`M${0.5 + side * 0.08} 0.15 Q${0.5 + side * 0.13} 0.03 ${0.5 + side * 0.24} 0.04`, '#23232b',
                    {line: 0.028});
            p.disc(0.5, 0.23, 0.17, '#23232b');
            for (const x of [0.42, 0.58])
                p.disc(x, 0.15, 0.033, WHITE);
            p.disc(0.5, 0.57, 0.41, ['#ff5a50', '#cf231d']);
            p.line([[0.5, 0.17], [0.5, 0.6]], 0.02, '#23232b');
            for (const [x, y] of [[0.29, 0.51], [0.71, 0.51], [0.5, 0.78]])
                p.disc(x, y, 0.155, '#23232b');
        },
    },
    /** Each in a carriage. */
    train: {
        moves: {up: 0.008, seconds: 0.4}, aspect: 1.85, places: row(0.5, 0.25, 0.32, 0.92, 1.51), colour: WHITE,
        draw(p) {
            p.line([[0.03, 0.93], [1.82, 0.93]], 0.03, '#8d99ab');
            for (const x of [0.6, 1.2])
                p.box(x, 0.66, 0.06, 0.05, 0, '#5d6a7e');
            [[0.06, '#ff6b61'], [0.66, '#ffb52e'], [1.25, '#4a9dff']].forEach(([x, c], i) => {
                p.box(x, 0.24, 0.53, 0.52, i === 2 ? [0.06, 0.2, 0.06, 0.06] : 0.08, c);
                p.box(x + 0.09, 0.33, 0.35, 0.33, 0.06, DARK, {alpha: 0.55});
                for (const dx of [0.13, 0.4]) {
                    p.disc(x + dx, 0.81, 0.095, '#3a3f4b');
                    p.disc(x + dx, 0.81, 0.035, '#d5dce6');
                    p.at(x + dx, 0.81, {turn: p.goes(1.2)},
                        () => p.time && p.line([[-0.07, 0], [0.07, 0]], 0.018, '#d5dce6'));
                }
            });
            p.box(1.6, 0.09, 0.1, 0.16, 0.02, '#3a3f4b');
            for (const [x, y, r] of p.time ? [] : [[1.6, 0.06, 0.05], [1.5, 0.045, 0.036]])
                p.disc(x, y, r, WHITE, {alpha: 0.8});
            p.stream(5, 1.8,
                (at, strong) => p.disc(1.65 - at * 0.6, 0.09 - at * 0.03, 0.03 + at * 0.035, WHITE,
                    {alpha: strong * 0.8}));
        },
    },
    planets: {
        aspect: 1.6, places: [[0.17, 0.4, 0.24], [0.68, 0.3, 0.24], [1.2, 0.4, 0.24]], colour: WHITE,
        floats: (p, i) => [0.012 * p.sway(3, i / 3), 0.035 * p.sway(4, i * 0.4)],
        draw(p) {
            for (const [x, y, r] of [[0.1, 0.16, 0.035], [0.5, 0.1, 0.05], [1.08, 0.13, 0.035], [1.5, 0.12, 0.05],
                [0.55, 0.88, 0.04], [1.08, 0.85, 0.05]])
                p.star(x, y, r * p.pulse(1.9, x, 0.4), '#ffe9a8');
            for (const [i, [x, y, r, c]] of [[0.29, 0.52, 0.215, ['#ff9a6b', '#d9483f']],
                [0.8, 0.42, 0.225, ['#b08cff', '#6a45d1']], [1.32, 0.52, 0.215,
                    ['#5cc8ff', '#2464c9']]].entries())
                p.disc(x + this.floats(p, i)[0], y + this.floats(p, i)[1], r, c);
            p.at(...this.floats(p, 1), {},
                () => p.path('M0.6 0.5 C0.38 0.68 0.72 0.72 0.98 0.5 C1.24 0.3 1.12 0.2 0.99 0.31', '#ffd98a',
                    {line: 0.035}));
        },
    },
    washing: {
        aspect: 1.75, places: row(0.55, 0.24, 0.34, 0.875, 1.41), colour: WHITE,
        floats: (p, i) => [0.045 * p.sway(1.9, -i / 5), 0],
        draw(p) {
            for (const x of [0.04, 1.71])
                p.line([[x, 0.08], [x, 0.96]], 0.045, '#a8692f');
            p.path('M0.04 0.16 Q0.875 0.32 1.71 0.16', '#e8ecf3', {line: 0.02});
            [[0.34, '#ff7d92', 0.23], [0.875, '#4a9dff', 0.26], [1.41, '#3fb873', 0.23]].forEach(([x, c, y], i) => {
                const over = this.floats(p, i)[0]; // in the wind
                p.shape([[x - 0.12, y], [x - 0.25 + over / 2, y + 0.13], [x - 0.2 + over, y + 0.27],
                    [x - 0.14 + over, y + 0.22], [x - 0.14 + over * 1.8,
                        y + 0.56],
                    [x + 0.14 + over * 1.8, y + 0.56], [x + 0.14 + over, y + 0.22], [x + 0.2 + over, y + 0.27],
                    [x + 0.25 + over / 2, y + 0.13], [x + 0.12, y],
                    [x, y + 0.055]], c);
                for (const dx of [-0.1, 0.1])
                    p.box(x + dx - 0.018, y - 0.07, 0.036, 0.11, 0.01, '#f0c98a');
            });
        },
    },
    icecream: {
        moves: {y: 0.99, turn: 0.02, seconds: 2.4},
        places: [[0.18, 0.31, 0.22], [0.39, 0.09, 0.22], [0.6, 0.31, 0.22]], colour: WHITE,
        draw(p) {
            p.shape([[0.2, 0.52], [0.8, 0.52], [0.5, 0.99]], ['#f2c27a', '#c9893c']);
            for (const [a, b] of [[[0.34, 0.54], [0.6, 0.83]], [[0.52, 0.54], [0.67, 0.71]],
                [[0.66, 0.54], [0.4, 0.83]], [[0.48, 0.54], [0.33, 0.71]]])
                p.line([a, b], 0.014, '#a86a25');
            for (const [x, y, c] of [[0.29, 0.42, '#ff7ea8'], [0.71, 0.42, '#48b89a'], [0.5, 0.21, '#8a5a3c']])
                p.disc(x, y, 0.2, c);
            p.box(0.16, 0.5, 0.68, 0.09, 0.04, '#e0a853');
        },
    },
    filmstrip: {
        aspect: 1.75, places: row(0.5, 0.27, 0.36, 0.875, 1.39), colour: WHITE,
        draw(p) {
            p.box(0.04, 0.1, 1.67, 0.8, 0.04, '#23262e');
            p.within(0.06, 0.1, 1.63, 0.8, 0.02, () => { // one hole more than there is room for: they run on
                for (let i = 0; i < (p.time ? 12 : 11); i++) {
                    for (const y of [0.145, 0.785])
                        p.box(0.095 + (i - p.goes(0.9)) * 0.146, y, 0.08, 0.07, 0.015, '#d5dce6');
                }
            });
            [[0.13, ['#ff9a5c', '#d9483f']], [0.645, ['#9a7bf0', '#5d3fc0']],
                [1.16, ['#5cc8ff', '#2464c9']]].forEach(([x, c]) => p.box(x, 0.26, 0.46,
                0.48, 0.04, c));
        },
    },
    neon: {
        aspect: 1.75, places: row(0.5, 0.32, 0.4, 0.875, 1.35), colour: '#eafcff',
        draw(p) {
            p.box(0.04, 0.12, 1.67, 0.76, 0.24, '#160f26');
            p.within(0.04, 0.12, 1.67, 0.76, 0.24,
                () => [[0.4, '#ff3fa4'], [0.875, '#7a4bff'], [1.35, '#39c6ff']].forEach(([x, c]) => p.glow(x, 0.5,
                    0.36, c, 0.75)));
            p.box(0.1, 0.18, 1.55, 0.64, 0.19, '#7a4bff', {line: 0.07, alpha: 0.35 * p.flicker()});
            p.box(0.1, 0.18, 1.55, 0.64, 0.19, '#d9ccff', {line: 0.022, alpha: p.flicker()});
        },
    },
});
