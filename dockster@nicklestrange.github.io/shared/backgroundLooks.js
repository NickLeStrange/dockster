// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the apps that run in the background are shown. Side by side: one drawing for each app, `aspect` wide, with its
// icon at `icon` [x, y, size]. Or all together: `places` for the first of them, with `front` drawn over the icons.

import {Looks} from './pen.js';

const WHITE = '#ffffff';
const BRIGHT = ['#ff6b81', '#ffb52e', '#4fc97f', '#4a9dff', '#a06bff', '#38c6c6'];
const own = index => BRIGHT[index % BRIGHT.length];
const at = (x, y, size) => [x - size / 2, y - size / 2, size];

const SIDE_BY_SIDE = {
    icons: {aspect: 0.7, moves: {up: 0.06, seconds: 1.8, each: -0.25}, icon: at(0.35, 0.5, 0.5), draw() {}},
    bubbles: {
        aspect: 0.82, moves: {up: 0.035, size: 0.025, seconds: 2.4, each: -0.3}, icon: at(0.41, 0.5, 0.42),
        draw(p) {
            p.disc(0.41, 0.5, 0.36, ['#bfeaff', '#8fb4ff'], {alpha: 0.38});
            p.disc(0.41, 0.5, 0.355, WHITE, {line: 0.018, alpha: 0.75});
        },
        front(p, index) {
            p.oval(0.27, 0.29, 0.075, 0.045, WHITE, {alpha: 0.85, turn: -0.12});
            p.disc(0.71, 0.13 + index % 2 * 0.72, 0.05, WHITE, {line: 0.014, alpha: 0.75});
        },
    },
    coins: {
        aspect: 0.82, moves: {up: 0.03, seconds: 1.6, each: -0.25}, icon: at(0.41, 0.49, 0.42),
        draw(p) {
            p.disc(0.41, 0.53, 0.37, '#a86a14');
            p.glint(() => p.disc(0.41, 0.49, 0.37, ['#ffe58a', '#e8a51e']), {alpha: 0.9});
            p.disc(0.41, 0.49, 0.3, '#c98a1a', {line: 0.02});
        },
    },
    polaroids: {
        aspect: 0.76, moves: {y: 0.05, turn: 0.014, seconds: 2.8, each: -0.3}, icon: at(0.38, 0.45, 0.4),
        draw(p, index) {
            p.at(0.38, 0.5, {turn: index % 2 ? 0.014 : -0.014}, () => {
                p.box(-0.31, -0.38, 0.62, 0.78, 0.025, [WHITE, '#e3e7ee']);
                p.box(-0.255, -0.325, 0.51, 0.55, 0.015, own(index), {alpha: 0.35});
            });
        },
    },
    balloons: {
        aspect: 0.74, moves: {up: 0.035, turn: 0.01, seconds: 2.8, each: -0.3}, icon: at(0.37, 0.39, 0.38),
        draw(p, index) {
            const c = own(index);
            p.path('M0.37 0.78 Q0.29 0.87 0.39 0.99', '#c9d4e2', {line: 0.02});
            p.oval(0.37, 0.4, 0.31, 0.36, c);
            p.shape([[0.32, 0.82], [0.37, 0.74], [0.42, 0.82]], c);
            p.oval(0.2, 0.21, 0.035, 0.065, WHITE, {alpha: 0.75, turn: 0.1});
        },
    },
    lilypads: {
        aspect: 0.86, moves: {up: 0.022, turn: 0.006, seconds: 2.6, each: -0.25}, icon: at(0.43, 0.44, 0.46),
        draw(p, index) {
            p.oval(0.43, 0.74, 0.41, 0.17, ['#7bd66b', '#38944a']);
            p.shape([[0.43, 0.74], [0.7, 0.6], [0.83, 0.68]], '#1f6b7a', {alpha: 0.55});
            if (index % 2) {
                p.round(5, 0.055).forEach(([dx, dy]) => p.oval(0.16 + dx, 0.77 + dy * 0.7, 0.045, 0.035, '#ff9bbd'));
                p.disc(0.16, 0.77, 0.03, '#ffe08a');
            }
        },
    },
    lanterns: {
        aspect: 0.8, moves: {y: 0, turn: 0.016, seconds: 3, each: -0.3}, icon: at(0.4, 0.48, 0.38),
        draw(p, index) {
            p.line([[0.4, 0], [0.4, 0.13]], 0.02, '#d9a62c');
            p.glow(0.4, 0.48, 0.4, '#ff9a3d', 0.55);
            p.oval(0.4, 0.48, 0.35, 0.31, index % 2 ? ['#ffb84d', '#ee7a1f'] : ['#ff7a55', '#e03a3a']);
            p.box(0.26, 0.12, 0.28, 0.07, 0.02, '#d9a62c');
            p.box(0.26, 0.77, 0.28, 0.07, 0.02, '#d9a62c');
            for (const x of [0.33, 0.4, 0.47])
                p.line([[x, 0.84], [x, 0.95]], 0.018, '#ffcf6b');
        },
    },
    train: {
        aspect: 0.86, moves: {up: 0.009, seconds: 0.5, each: -0.4}, icon: at(0.43, 0.46, 0.4),
        draw(p, index) {
            p.line([[0, 0.7], [0.86, 0.7]], 0.04, '#8d99ab');
            p.box(0.06, 0.18, 0.74, 0.6, 0.09, own(index));
            p.box(0.17, 0.24, 0.52, 0.44, 0.07, WHITE, {alpha: 0.9});
            for (const x of [0.23, 0.63]) {
                p.disc(x, 0.82, 0.105, '#3a3f4b');
                p.disc(x, 0.82, 0.04, '#d5dce6');
                p.at(x, 0.82, {turn: p.goes(1.3)}, () => p.time && p.line([[-0.075, 0], [0.075, 0]], 0.018, '#d5dce6'));
            }
        },
    },
    cookies: {
        aspect: 0.82, moves: {turn: 0.018, size: 0.015, seconds: 2.2, each: -0.3}, icon: at(0.41, 0.5, 0.4),
        draw(p) {
            p.star(0.41, 0.5, 0.39, ['#e8b06a', '#c98a42'], {points: 14, inner: 0.94});
            for (const [dx, dy] of p.round(8, 0.31))
                p.disc(0.41 + dx, 0.5 + dy, 0.034, '#5b3317');
            p.disc(0.41, 0.5, 0.25, '#f3cf95');
        },
    },
    neon: {
        aspect: 0.82, icon: at(0.41, 0.5, 0.42),
        draw(p, index) {
            const c = own(index);
            p.box(0.05, 0.14, 0.72, 0.72, 0.18, '#160f26');
            p.within(0.05, 0.14, 0.72, 0.72, 0.18, () => p.glow(0.41, 0.5, 0.4, c, 0.6));
            p.box(0.09, 0.18, 0.64, 0.64, 0.14, c, {line: 0.075, alpha: 0.35 * p.flicker(index / 3)});
            p.box(0.09, 0.18, 0.64, 0.64, 0.14, WHITE, {line: 0.02, alpha: p.flicker(index / 3)});
        },
    },
};

/** The icons in it bob one after the other: how far each is off its place. */
const bobbing = (up, seconds = 2.4, over = 0) =>
    (p, i) => [over * p.sway(seconds * 1.4, i * 0.3), up * p.sway(seconds, -i * 0.25)];

const TOGETHER = {
    single: {
        floats: bobbing(0.025),
        places: [at(0.31, 0.31, 0.3), at(0.69, 0.31, 0.3), at(0.31, 0.69, 0.3), at(0.69, 0.69, 0.3)],
        draw: (p, _i, ink) => p.box(0.07, 0.07, 0.86, 0.86, 0.24, ink, {alpha: 0.16}),
    },
    jar: {
        floats: bobbing(0.02, 3),
        places: [at(0.36, 0.76, 0.28), at(0.64, 0.75, 0.28), at(0.4, 0.5, 0.28), at(0.63, 0.47, 0.26)],
        draw(p) {
            p.box(0.13, 0.2, 0.74, 0.76, 0.17, '#dff1ff', {alpha: 0.35});
        },
        front(p) {
            p.twinkle([[0.3, 0.35], [0.72, 0.62], [0.45, 0.6], [0.66, 0.34]], 0.09, '#fff3a8'); // fireflies
            p.box(0.13, 0.2, 0.74, 0.76, 0.17, WHITE, {line: 0.025, alpha: 0.7});
            p.line([[0.21, 0.4], [0.21, 0.7]], 0.04, WHITE, {alpha: 0.65});
            p.moving(0.5, 0.14, {turn: 0.008, up: 0.012, seconds: 1.1}, () => {
                p.box(0.2, 0.05, 0.6, 0.17, 0.05, ['#ff8fa3', '#e0455f']);
                p.disc(0.5, 0.06, 0.05, '#ffd15c');
            });
        },
    },
    fishbowl: {
        floats: bobbing(0.03, 2.6, 0.05),
        places: [at(0.34, 0.6, 0.25), at(0.66, 0.54, 0.25), at(0.47, 0.8, 0.22), at(0.5, 0.36, 0.2)],
        draw(p) {
            p.path('M0.26 0.08 C-0.06 0.24 -0.02 0.94 0.32 0.94 L0.68 0.94 C1.02 0.94 1.06 0.24 0.74 0.08 Z', '#dff4ff',
                {alpha: 0.3});
            const wave = p.time ? 0.06 * p.sway(1.8) : 0.06;
            p.path(`M0.12 0.28 C-0.02 0.5 0.02 0.94 0.32 0.94 L0.68 0.94 C0.98 0.94 1.02 0.5 0.88 0.28 Q0.7 ${0.28 + wave} 0.5 0.28 Q0.3 ` +
                `${0.28 - wave} 0.12 0.28 Z`,
                ['#6fd0ff', '#2f86d8'], {alpha: 0.8});
        },
        front(p) {
            p.stream(6, 2.6,
                (at, strong, i) => p.disc(0.2 + i * 0.382 % 0.62, 0.86 - at * 0.52, 0.014 + i % 3 * 0.006, WHITE,
                    {alpha: strong * 0.8}));
            for (const [x, y, r] of [[0.2, 0.42, 0.025], [0.24, 0.35, 0.018], [0.82, 0.38, 0.022]])
                p.disc(x, y, r, WHITE, {alpha: 0.8});
            p.path('M0.13 0.44 Q0.12 0.62 0.2 0.75', WHITE, {line: 0.03, alpha: 0.6});
            p.box(0.22, 0.04, 0.56, 0.06, 0.03, '#eaf7ff');
        },
    },
    basket: {
        floats: bobbing(0.03, 1.8), moves: {y: 0.95, turn: 0.008, seconds: 2.2},
        places: [at(0.27, 0.42, 0.28), at(0.73, 0.42, 0.28), at(0.5, 0.32, 0.3), at(0.5, 0.5, 0.26)],
        draw: p => p.path('M0.14 0.56 C0.14 -0.1 0.86 -0.1 0.86 0.56', '#a8692f', {line: 0.055}),
        front(p) {
            p.path('M0.06 0.54 L0.94 0.54 L0.84 0.95 L0.16 0.95 Z', '#8a5a2b');
            for (let row = 0; row < 3; row++) {
                for (let c = 0; c < 6; c++) {
                    const half = 0.4 - row * 0.03;
                    p.box(0.5 - half + c * half / 3 + 0.01, 0.62 + row * 0.108, half / 3 - 0.02, 0.085, 0.025,
                        (row + c) % 2 ? '#f0c98a' : '#d59f56');
                }
            }
            p.box(0.03, 0.52, 0.94, 0.09, 0.045, ['#e6b56d', '#b97f3a']);
        },
    },
    /** Beamed up. */
    saucer: {
        floats: bobbing(0.05, 2.4, 0.015), moves: {over: 0.02, turn: 0.006, seconds: 3},
        places: [at(0.5, 0.56, 0.24), at(0.34, 0.76, 0.24), at(0.64, 0.79, 0.24), at(0.5, 0.24, 0.2)],
        draw(p) {
            p.shape([[0.34, 0.42], [0.66, 0.42], [0.94, 0.98], [0.06, 0.98]], ['#d2ffc9', '#6fe08a'],
                {alpha: 0.5 * p.pulse(1.8, 0, 0.55)});
            p.path('M0.28 0.32 C0.26 0 0.74 0 0.72 0.32 Z', '#8fdcff', {alpha: 0.6});
        },
        front(p) {
            p.oval(0.5, 0.36, 0.46, 0.105, ['#dfe6f0', '#7e8a9d']);
            for (const [i, c] of ['#ffd15c', '#ff6b81', '#5cc8ff', '#ff6b81', '#ffd15c'].entries())
                p.disc(0.18 + i * 0.16, 0.36 + (i % 4 ? 0.03 : 0), 0.028, c, {alpha: p.pulse(1, -i / 5, 0.2)});
        },
    },
    backpack: {
        floats: bobbing(0.025, 1.6), moves: {y: 0.95, turn: 0.012, seconds: 1.8},
        places: [at(0.31, 0.3, 0.27), at(0.69, 0.3, 0.27), at(0.5, 0.22, 0.29), at(0.5, 0.72, 0.22)],
        draw(p) {
            p.arc(0.5, 0.17, 0.11, -0.25, 0.25, 0.05, '#c2452f');
            p.box(0.14, 0.28, 0.72, 0.5, 0.1, '#a83a28');
        },
        front(p) {
            for (const x of [0.03, 0.83])
                p.box(x, 0.54, 0.14, 0.32, 0.06, '#c2452f');
            p.box(0.12, 0.4, 0.76, 0.55, [0.06, 0.06, 0.16, 0.16], ['#ff8a5c', '#e0523c']);
            p.box(0.25, 0.6, 0.5, 0.28, 0.07, '#c2452f');
            p.box(0.3, 0.655, 0.4, 0.03, 0.015, '#ffd98a');
            p.line([[0.5, 0.67], [0.5, 0.75]], 0.03, '#ffd98a');
            p.face(0.5, 0.49, 0.34);
        },
    },
    nest: {
        floats: bobbing(0.035, 1.7), moves: {y: 0.95, turn: 0.006, seconds: 2.6},
        places: [at(0.28, 0.46, 0.29), at(0.72, 0.46, 0.29), at(0.5, 0.36, 0.31), at(0.5, 0.56, 0.24)],
        draw: p => p.oval(0.5, 0.6, 0.44, 0.17, '#5e3a1c'),
        front(p) {
            p.path('M0.05 0.6 Q0.5 0.78 0.95 0.6 C0.9 0.98 0.1 0.98 0.05 0.6 Z', ['#a8743f', '#6f4520']);
            for (let i = 0; i < 9; i++)
                p.path(`M${0.04 + i * 0.06} ${0.62 + i % 3 * 0.06} Q${0.24 + i * 0.06} ${0.8 + i % 2 * 0.05} ${0.44 + i * 0.062} ` +
                    `${0.66 + i % 4 * 0.04}`, i % 2 ? '#d9a868' : '#8a5a2b', {line: 0.02});
            p.oval(0.93, 0.6, 0.06, 0.03, '#5cc46f', {turn: -0.1});
        },
    },
    chest: {
        floats: bobbing(0.03, 2.2),
        places: [at(0.3, 0.42, 0.27), at(0.7, 0.42, 0.27), at(0.5, 0.36, 0.3), at(0.5, 0.52, 0.22)],
        draw(p) {
            p.path('M0.08 0.3 C0.1 0 0.9 0 0.92 0.3 L0.92 0.4 L0.08 0.4 Z', ['#a8652a', '#7a4216']);
            p.glow(0.5, 0.4, 0.42, '#ffd15c', 0.7);
        },
        front(p) {
            p.box(0.07, 0.54, 0.86, 0.41, 0.04, ['#c98544', '#8a4f1c']);
            for (const x of [0.13, 0.78])
                p.box(x, 0.54, 0.09, 0.41, 0, '#f0b63c');
            p.glint(() => p.box(0.07, 0.54, 0.86, 0.07, 0.02, '#f0b63c'), {alpha: 0.9});
            p.twinkle([[0.16, 0.4], [0.84, 0.36], [0.5, 0.18], [0.3, 0.24], [0.7, 0.2]], 0.1, '#fff0b0');
            p.box(0.42, 0.56, 0.16, 0.19, 0.03, '#ffe08a');
            p.disc(0.5, 0.63, 0.026, '#5e3517');
            p.shape([[0.487, 0.63], [0.513, 0.63], [0.52, 0.7], [0.48, 0.7]], '#5e3517');
        },
    },
    snowglobe: {
        floats: bobbing(0.015, 3),
        places: [at(0.33, 0.58, 0.25), at(0.67, 0.58, 0.25), at(0.5, 0.38, 0.26), at(0.5, 0.66, 0.2)],
        draw(p) {
            p.within(0.07, 0.02, 0.86, 0.84, 0.42, () => {
                p.box(0, 0, 1, 1, 0, ['#4a7dd1', '#bfe0ff'], {alpha: 0.85});
                p.oval(0.5, 0.88, 0.5, 0.18, WHITE);
            });
        },
        front(p) {
            p.within(0.08, 0.02, 0.84, 0.84, 0.42, () => p.stream(14, 3.4, (at, strong, i) =>
                p.disc(0.12 + i * 0.382 % 0.76 + 0.04 * p.sway(2.4, i / 5), 0.04 + at * 0.76, 0.012 + i % 3 * 0.004,
                    WHITE, {alpha: strong})));
            for (const [x, y] of p.time
                ? []
                : [[0.24, 0.3], [0.38, 0.17], [0.62, 0.14], [0.76, 0.34], [0.85, 0.5], [0.16, 0.48]])
                p.disc(x, y, 0.018, WHITE);
            p.disc(0.5, 0.44, 0.42, WHITE, {line: 0.022, alpha: 0.8});
            p.path('M0.2 0.79 L0.8 0.79 L0.87 0.97 L0.13 0.97 Z', ['#b57a42', '#7e4f25']);
        },
    },
    /** Tea for all of them. */
    teacup: {
        floats: bobbing(0.025, 2.2),
        places: [at(0.3, 0.36, 0.28), at(0.62, 0.36, 0.28), at(0.46, 0.25, 0.3), at(0.46, 0.68, 0.22)],
        draw(p) {
            p.stream(4, 2.4, (at, strong, i) =>
                p.disc(0.24 + i * 0.15 + 0.04 * p.sway(1.8, i / 3), 0.4 - at * 0.34, 0.03 + at * 0.05, WHITE,
                    {alpha: strong * 0.3}));
            p.arc(0.81, 0.6, 0.13, 0, 0.5, 0.06, '#e6ebf5');
            p.oval(0.46, 0.48, 0.4, 0.09, '#b8743a');
        },
        front(p) {
            p.path('M0.06 0.47 Q0.46 0.61 0.86 0.47 C0.86 0.8 0.68 0.9 0.46 0.9 C0.24 0.9 0.06 0.8 0.06 0.47 Z',
                [WHITE, '#d9e0ee']);
            p.path('M0.07 0.54 Q0.46 0.68 0.85 0.54', '#ff9bbd', {line: 0.025});
            p.oval(0.46, 0.93, 0.43, 0.045, '#eef2f9');
        },
    },
};

export const BACKGROUNDS = new Looks({...SIDE_BY_SIDE, ...TOGETHER});
export const isTogether = name => name in TOGETHER;
