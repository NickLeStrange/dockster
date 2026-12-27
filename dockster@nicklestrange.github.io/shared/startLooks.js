// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the start menu's icon stands on. icon: [x, y, size], where it goes; colour: of one that has none of its own.

import {Looks} from './pen.js';

const WHITE = '#ffffff';
const middle = (size, y = 0.5) => [0.5 - size / 2, y - size / 2, size];

export const STARTS = new Looks({
    plain: {icon: [0, 0, 1], draw() {}},
    tile: {icon: middle(0.6), draw: (p, _d, ink) => p.box(0.04, 0.04, 0.92, 0.92, 0.24, ink, {alpha: 0.17})},
    disc: {
        icon: middle(0.56),
        draw(p) {
            p.disc(0.5, 0.5, 0.47, ['#5aa7ff', '#7b5cff']);
            p.disc(0.5, 0.5, 0.45, WHITE, {line: 0.03, alpha: 0.35});
            for (const far of [0, 0.5]) // two lights run round it
                p.time && p.arc(0.5, 0.5, 0.45, p.goes(3) + far, p.goes(3) + far + 0.14, 0.035, WHITE, {alpha: 0.9});
        },
    },
    neon: {
        icon: middle(0.52),
        draw(p) {
            p.disc(0.5, 0.5, 0.47, '#160f26');
            p.within(0.03, 0.03, 0.94, 0.94, 0.47, () => p.glow(0.5, 0.5, 0.46, '#7a4bff', 0.7));
            p.disc(0.5, 0.5, 0.4, '#ff3fa4', {line: 0.1, alpha: 0.35 * p.flicker()});
            p.disc(0.5, 0.5, 0.4, '#ffc2e2', {line: 0.03, alpha: p.flicker()});
            if (p.time)
                p.arc(0.5, 0.5, 0.4, p.goes(2.4), p.goes(2.4) + 0.12, 0.05, '#7af0ff', {alpha: 0.9});
        },
    },
    cookie: {
        icon: middle(0.5), colour: '#5b3317',
        draw(p) {
            p.star(0.5, 0.5, 0.48, ['#e8b06a', '#c98a42'], {points: 16, inner: 0.95});
            for (const [dx, dy] of p.round(9, i => 0.36 + i % 2 * 0.05))
                p.disc(0.5 + dx, 0.5 + dy, 0.042, '#5b3317');
            p.disc(0.5, 0.5, 0.29, '#f3cf95');
        },
    },
    planet: {
        icon: middle(0.46),
        draw(p) {
            p.disc(0.5, 0.5, 0.35, ['#ff9a8a', '#a045b8']);
            p.oval(0.5, 0.56, 0.49, 0.14 + 0.03 * p.sway(3.4), '#ffe08a',
                {turn: -0.04 + 0.02 * p.sway(5), line: 0.045});
            p.within(0.1, 0.1, 0.8, 0.42, 0, () => p.disc(0.5, 0.5, 0.35, ['#ff9a8a', '#a045b8']));
            p.star(0.14, 0.18, 0.06 * p.pulse(1.7, 0, 0.3), '#ffe9a8');
            p.star(0.88, 0.86, 0.05 * p.pulse(1.7, 0.5, 0.3), '#ffe9a8');
            if (p.time) // its moon
                p.disc(0.5 + 0.45 * Math.sin(p.time * 1.4), 0.5 - 0.3 * Math.cos(p.time * 1.4), 0.045, '#fff3d0');
        },
    },
    paw: {
        icon: middle(0.4, 0.68),
        draw(p) {
            for (const [x, y] of [[0.14, 0.4], [0.36, 0.19], [0.64, 0.19], [0.86, 0.4]])
                p.oval(x, y, 0.11, 0.145, ['#ffb0c4', '#ee7d9a']);
            p.path('M0.5 0.4 C0.78 0.4 0.94 0.7 0.84 0.88 C0.74 1.02 0.62 0.95 0.5 0.95 C0.38 0.95 0.26 1.02 0.16 0.88 C0.06 0.7 0.22 0.4 0.5 0.4 Z',
                ['#ffb0c4', '#ee7d9a']);
        },
    },
    shield: {
        icon: middle(0.5, 0.46),
        draw(p) {
            p.path('M0.5 0.02 Q0.7 0.12 0.92 0.12 C0.95 0.6 0.78 0.86 0.5 0.99 C0.22 0.86 0.05 0.6 0.08 0.12 Q0.3 0.12 0.5 0.02 Z',
                ['#ffe58a', '#d9921d']);
            p.path('M0.5 0.09 Q0.68 0.18 0.85 0.19 C0.87 0.58 0.73 0.8 0.5 0.91 C0.27 0.8 0.13 0.58 0.15 0.19 Q0.32 0.18 0.5 0.09 Z',
                ['#3f7fd9', '#1f3f8a']);
            p.clipped(() =>
                p.trace('M0.5 0.02 Q0.7 0.12 0.92 0.12 C0.95 0.6 0.78 0.86 0.5 0.99 C0.22 0.86 0.05 0.6 0.08 0.12 Q0.3 0.12 0.5 0.02 Z'),
                () => p.time && p.box(p.goes(3) * 2.4 - 0.6, -0.2, 0.16, 1.4, 0, WHITE, {turn: 0.06, alpha: 0.4}));
        },
    },
    gem: {
        icon: middle(0.42, 0.46),
        draw(p) {
            p.shape([[0.22, 0.08], [0.78, 0.08], [0.98, 0.36], [0.5, 0.97], [0.02, 0.36]], ['#7ff0e0', '#2378c9']);
            p.shape([[0.22, 0.08], [0.02, 0.36], [0.28, 0.36]], WHITE, {alpha: 0.35});
            p.shape([[0.22, 0.08], [0.5, 0.08], [0.28, 0.36]], WHITE, {alpha: 0.18});
            p.shape([[0.78, 0.08], [0.98, 0.36], [0.72, 0.36]], '#0f3f7a', {alpha: 0.2});
            p.shape([[0.02, 0.36], [0.28, 0.36], [0.5, 0.97]], '#0f3f7a', {alpha: 0.16});
            p.shape([[0.28, 0.36], [0.72, 0.36], [0.5, 0.97]], WHITE, {alpha: 0.28 * Math.abs(p.sway(3))});
            p.twinkle([[0.2, 0.12], [0.8, 0.2], [0.62, 0.72], [0.36, 0.6]], 0.13);
        },
    },
    flower: {
        icon: middle(0.4), colour: '#7a4b0c',
        draw(p) {
            p.turning(0.5, 0.5, 14, () =>
                p.round(8,
                    0.31).forEach(([dx, dy], i) => p.oval(0.5 + dx, 0.5 + dy, 0.13, 0.18, i % 2 ? '#c79bff' : '#b07df5',
                        {turn: i / 8})));
            p.disc(0.5, 0.5, 0.25, ['#ffe58a', '#f7b61c']);
        },
    },
    cloud: {
        icon: middle(0.46, 0.55), colour: '#3f6fae',
        draw(p) {
            for (const [x, y, r] of [[0.27, 0.52, 0.22], [0.5, 0.36, 0.28], [0.75, 0.5, 0.22]])
                p.disc(x, y - 0.02 * p.sway(2.6, x), r, [WHITE, '#dcecff']);
            p.box(0.04, 0.46, 0.92, 0.4, 0.2, ['#f3f9ff', '#bcd8f7']);
        },
    },
    television: {
        icon: middle(0.42, 0.57),
        draw(p) {
            p.line([[0.3, 0.03], [0.5, 0.2], [0.7, 0.03]], 0.035, '#8d99ab');
            p.box(0.05, 0.19, 0.9, 0.73, 0.14, ['#ff9a6b', '#e0564c']);
            p.box(0.14, 0.28, 0.72, 0.55, 0.12, ['#2a4a5c', '#16242e']);
            p.within(0.14, 0.28, 0.72, 0.55, 0.12, () => { // the picture runs
                p.stream(3, 2.2,
                    (at, strong) => p.box(0.14, 0.22 + at * 0.6, 0.72, 0.05, 0, '#7af0ff', {alpha: strong * 0.35}));
                if (p.now(4.1, 0.25))
                    p.box(0.14, 0.28, 0.72, 0.55, 0, WHITE, {alpha: 0.25});
            });
            p.path('M0.2 0.5 Q0.2 0.34 0.36 0.33', WHITE, {line: 0.025, alpha: 0.5});
            for (const x of [0.25, 0.75])
                p.line([[x, 0.93], [x, 0.97]], 0.05, '#8a3a2a');
        },
    },
    balloon: {
        icon: middle(0.44, 0.38),
        draw(p) {
            p.path('M0.5 0.8 Q0.42 0.88 0.52 0.99', '#c9d4e2', {line: 0.025});
            p.oval(0.5, 0.4, 0.37, 0.39, ['#ff8fa3', '#e8415f']);
            p.shape([[0.43, 0.85], [0.5, 0.76], [0.57, 0.85]], '#e8415f');
            p.oval(0.28, 0.2, 0.05, 0.09, WHITE, {alpha: 0.7, turn: 0.1});
        },
    },
    sun: {
        icon: middle(0.42), colour: '#8a4b0c',
        draw(p) {
            p.turning(0.5, 0.5, 9,
                () => p.star(0.5, 0.5, 0.49, '#ffb52e', {points: 12, inner: 0.74 + 0.03 * p.sway(1.6)}));
            p.disc(0.5, 0.5, 0.34, ['#ffe97a', '#ffc93d']);
        },
    },
    saucer: {
        icon: middle(0.34, 0.28),
        draw(p) {
            p.shape([[0.36, 0.6], [0.64, 0.6], [0.86, 0.98], [0.14, 0.98]], ['#b6ffb0', '#6fe08a'],
                {alpha: 0.45 * p.pulse(1.6, 0, 0.4)});
            p.path('M0.24 0.48 C0.22 0 0.78 0 0.76 0.48 Z', '#8fdcff', {alpha: 0.55});
            p.oval(0.5, 0.53, 0.48, 0.14, ['#dfe6f0', '#7e8a9d']);
            for (const [i, c] of ['#ffd15c', '#ff6b81', '#5cc8ff', '#ff6b81', '#ffd15c'].entries())
                p.disc(0.16 + i * 0.17, 0.54 + (i % 4 ? 0.035 : 0), 0.035, c, {alpha: p.pulse(1, -i / 5, 0.2)});
        },
    },
    heart: {
        icon: middle(0.42, 0.45),
        draw: p =>
            p.path('M0.5 0.95 C-0.12 0.52 0 0.04 0.28 0.06 C0.4 0.07 0.47 0.15 0.5 0.22 C0.53 0.15 0.6 0.07 0.72 0.06 C1 0.04 1.12 0.52 0.5 ' +
                '0.95 Z', ['#ff8fa3', '#e0355a']),
    },
    jelly: {
        icon: middle(0.4, 0.35),
        draw(p) {
            p.path('M0.06 0.94 C0.04 0.3 0.16 0.04 0.5 0.04 C0.84 0.04 0.96 0.3 0.94 0.94 Q0.5 1.02 0.06 0.94 Z',
                ['#8ff0b8', '#2fae7a'], {alpha: 0.92});
            p.oval(0.22, 0.3, 0.045, 0.11, WHITE, {alpha: 0.7, turn: 0.06});
            p.face(0.5, 0.72, 0.42);
        },
    },
    medal: {
        icon: middle(0.4, 0.62), colour: '#8a5a10',
        draw(p) {
            p.shape([[0.14, 0], [0.4, 0], [0.6, 0.36], [0.36, 0.42]], '#4a7dff');
            p.shape([[0.86, 0], [0.6, 0], [0.4, 0.36], [0.64, 0.42]], '#e8464f');
            p.turning(0.5, 0.62, 12, () => p.star(0.5, 0.62, 0.38, '#e8a51e', {points: 20, inner: 0.92}));
            p.glint(() => p.disc(0.5, 0.62, 0.29, ['#fff0b0', '#ffcf4d']), {alpha: 0.95});
        },
    },
    lilypad: {
        icon: middle(0.52, 0.42),
        draw(p) {
            p.oval(0.5, 0.74, 0.5, 0.22, '#3f9ae0', {alpha: 0.8});
            p.oval(0.5, 0.71, 0.43, 0.17, ['#7bd66b', '#38944a']);
            p.shape([[0.5, 0.71], [0.78, 0.58], [0.9, 0.66]], '#3f9ae0');
            p.round(6, 0.075).forEach(([dx, dy]) => p.oval(0.2 + dx, 0.75 + dy * 0.7, 0.055, 0.04, '#ff9bbd'));
            p.disc(0.2, 0.75, 0.04, '#ffe08a');
        },
    },
    egg: {
        icon: middle(0.4), colour: '#8a4b0c',
        draw(p) {
            p.path('M0.06 0.44 C0.04 0.16 0.3 0.02 0.5 0.06 C0.68 0 0.92 0.12 0.94 0.34 C1.02 0.56 0.94 0.72 0.84 0.82 C0.7 0.98 0.54 0.9 0.44 0.95 ' +
                'C0.2 0.98 0.04 0.78 0.08 0.62 Z', [WHITE, '#e3e8ef']);
            p.disc(0.5, 0.5, 0.29, ['#ffd84a', '#ffa41f']);
            p.oval(0.38, 0.34, 0.07, 0.04, WHITE, {alpha: 0.75, turn: -0.1});
        },
    },
}).rocking({
    plain: {size: 0.06, seconds: 2.4}, tile: {size: 0.05, seconds: 2.4}, cookie: {turn: 0.018, seconds: 2.4},
    paw: {y: 0.95, turn: 0.022, seconds: 1.5},
        cloud: {over: 0.03, seconds: 3.6},
    balloon: {up: 0.03, turn: 0.012, seconds: 3}, saucer: {up: 0.025, over: 0.025, seconds: 2.8},
    heart: {size: 0.05, seconds: 1.1},
    jelly: {y: 0.98, turn: 0.012, size: 0.02, seconds: 1.2}, lilypad: {up: 0.02, turn: 0.01, seconds: 2.8},
    egg: {turn: 0.012, size: 0.015, seconds: 1.4},
});
