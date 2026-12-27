// SPDX-License-Identifier: GPL-2.0-or-later
//
// Large looks for what is playing, on the desktop (see desktopClocks.js). Their parts are as in musicLooks.js.

import {drawSound, note, record, rising, speaker, songWords} from './musicLooks.js';
import {Looks} from './pen.js';

const WHITE = '#ffffff', DARK = '#1b1d26';

/** draw(p, d, ink), over(p, d, ink): as there; text, sound: the boxes for the words and for the sound */
const large = ({cover, isRound = false, text, sound, ink = WHITE, accent = ink, second = ink, options = {}, over,
    ...look}) => ({
    cover, isRound, colour: ink, ...look,
    sound: (p, d) => drawSound(p, d, sound, accent, [...cover, isRound]),
    front(p, d, dockInk) {
        over?.(p, d, dockInk);
        songWords(p, d, text, ink, {second, ...options});
    },
});

const cat = (p, x, y, s, colour, draw) => p.moving(x, y, {turn: 0.02, up: 0.015, seconds: 1.1, phase: x}, () => {
    p.path(`M${x - s * 0.34} ${y + s} C${x - s * 0.4} ${y + s * 0.3} ${x + s * 0.4} ${y + s * 0.3} ${x + s * 0.34} ${y + s} Z`,
        colour);
    for (const way of [-1, 1])
        p.shape([[x + way * s * 0.3, y - s * 0.36], [x + way * s * 0.33, y], [x + way * s * 0.06, y - s * 0.2]],
            colour);
    p.oval(x, y + s * 0.06, s * 0.36, s * 0.3, colour);
    p.face(x, y + s * 0.04, s * 0.5);
    draw?.();
});

export const DESKTOP_MUSIC = new Looks({
    /** The cover, large, with the rest beside it. */
    nowplaying: large({
        aspect: 2.5, size: 2.2, cover: [0.09, 0.09, 0.82], accent: '#8ab4ff',
        text: [1.04, 0.16, 1.34, 0.4], sound: [1.04, 0.64, 1.34, 0.24],
        draw(p) {
            p.box(0.02, 0.02, 2.46, 0.96, 0.1, '#0f1220', {alpha: 0.5});
            p.box(0.03, 0.03, 2.44, 0.94, 0.095, WHITE, {line: 0.012, alpha: 0.25});
            p.within(0.02, 0.02, 2.46, 0.96, 0.1, () =>
                p.time && p.box(p.goes(6) * 4 - 0.9, -0.3, 0.3, 1.6, 0, WHITE, {turn: 0.06, alpha: 0.09}));
        },
    }),
    poster: large({
        aspect: 0.76, size: 3.6, cover: [0.07, 0.06, 0.62], ink: '#23262e', accent: '#e8464f',
        text: [0.07, 0.84, 0.62, 0.11], sound: [0.07, 0.71, 0.62, 0.1],
        draw(p, {levels}) {
            p.box(0.03, 0.025, 0.71, 0.96, 0.02, '#000000', {alpha: 0.25});
            p.box(0.02, 0.01, 0.72, 0.96, 0.02, ['#fffdf7', '#ece5d6']);
            if (!levels)
                p.stream(3, 4, (at, strong, i) => note(p, 0.2 + i * 0.18, 0.82 - at * 0.1, 0.06, '#e8464f',
                    {alpha: strong * 0.7}));
        },
    }),
    turntable: large({
        aspect: 1.5, size: 2.9, cover: [0.38, 0.32, 0.26], isRound: true, spins: 3.2, ink: '#fff3df', accent: '#ffb347',
        text: [1.02, 0.6, 0.4, 0.14], sound: [1.02, 0.78, 0.4, 0.12],
        draw(p) {
            p.box(0.03, 0.03, 1.44, 0.94, 0.07, ['#9b6238', '#6a3d1f']);
            p.box(0.07, 0.07, 1.36, 0.86, 0.05, ['#4a4e5b', '#2a2d36']);
            p.disc(0.51, 0.45, 0.375, '#8d93a3');
            record(p, 0.51, 0.45, 0.35, 0.13);
        },
        over(p) {
            p.disc(0.51, 0.45, 0.014, '#e9ebf0');
            p.disc(1.17, 0.19, 0.07, ['#d5dae4', '#8d93a3']);
            const sway = 0.012 * p.sway(3.2);
            p.path(`M1.17 0.19 L1.13 ${0.5 + sway} L${0.84 + sway} 0.68`, '#d5dae4', {line: 0.024});
            p.box(0.8 + sway, 0.655, 0.09, 0.045, 0.01, '#ffb347', {turn: -0.08});
            p.disc(1.35, 0.17, 0.03, p.now(1.6, 0.8) ? '#7dff9c' : '#2fa352');
        },
    }),
    boombox: large({
        aspect: 2.1, size: 2.5, cover: [0.84, 0.3, 0.42], accent: '#ffd93d',
        text: [0.62, 0.76, 0.86, 0.14], sound: [0.86, 0.6, 0.38, 0.1], options: {middle: true},
        draw(p) {
            p.path('M0.3 0.24 L0.3 0.07 Q0.3 0.04 0.34 0.04 L1.76 0.04 Q1.8 0.04 1.8 0.07 L1.8 0.24', '#c7ccd8',
                {line: 0.045});
            p.box(0.02, 0.18, 2.06, 0.8, 0.09, ['#e8464f', '#9b2130']);
            for (let i = 0; i < 4; i++)
                p.box(0.68 + i * 0.2, 0.21, 0.13, 0.05, 0.015, ['#eef1f6', '#b5bdcb']);
            speaker(p, 0.33, 0.6, 0.27);
            speaker(p, 1.77, 0.6, 0.27, {phase: 0.5});
            p.box(0.81, 0.28, 0.48, 0.46, 0.03, '#15171d');
        },
    }),
    cassette: large({
        aspect: 1.55, size: 2.6, cover: [0.17, 0.16, 0.3], ink: '#3b2f2a', accent: '#d9542b',
        text: [0.52, 0.18, 0.84, 0.17], sound: [0.52, 0.38, 0.84, 0.09],
        draw(p) {
            p.box(0.03, 0.03, 1.49, 0.94, 0.07, ['#4d525f', '#2b2e38']);
            p.box(0.12, 0.11, 1.31, 0.64, 0.04, ['#fff4dc', '#f1dfb8']);
            ['#d9542b', '#e89b2f',
                '#3d9b8f'].forEach((colour, i) => p.box(0.12, 0.5 + i * 0.05, 1.31, 0.05, 0, colour));
            p.box(0.42, 0.46, 0.71, 0.24, 0.12, '#2b2e38');
            for (const [x, way] of [[0.55, 1], [1, 1]]) {
                p.disc(x, 0.58, 0.085, WHITE);
                p.turning(x, 0.58, 2.6 * way, () => p.star(x, 0.58, 0.065, DARK, {points: 6, inner: 0.55}));
            }
            p.box(0.69, 0.52, 0.17, 0.12, 0.01, '#8d6a4a');
            p.shape([[0.34, 0.97], [0.39, 0.81], [1.16, 0.81], [1.21, 0.97]], '#23262e');
            for (const x of [0.5, 0.77, 1.05])
                p.disc(x, 0.9, 0.022, '#8d93a3');
        },
    }),
    jukebox: large({
        aspect: 0.74, size: 3.8, cover: [0.21, 0.2, 0.32], ink: '#fff0c9', accent: '#ffd93d',
        text: [0.15, 0.55, 0.44, 0.09], sound: [0.17, 0.68, 0.4, 0.18], options: {middle: true},
        draw(p) {
            const arch = by =>
                `M${0.03 + by} ${0.97 - by * 0.4} L${0.03 + by} 0.36 C${0.03 + by} ${-0.08 + by * 1.3} ${0.71 - by} ${-0.08 + by * 1.3} ${0.71 - by} 0.36 L${0.71 - by} ${0.97 - by * 0.4} Z`;
            p.path(arch(0), ['#a8573a', '#6b2f1d']);
            const lights = ['#ff5fa8', '#ffd93d', '#5fe0ff'];
            lights.forEach((colour, i) => p.path(arch(0.025 + i * 0.026), colour,
                {line: 0.019, alpha: 0.45 + 0.55 * p.turnOf(i, 3, 1.8)}));
            p.path(arch(0.105), ['#3a1420', '#1e0a12']);
            p.box(0.13, 0.535, 0.48, 0.12, 0.02, '#8a2f3f');
            for (let i = 0; i < 6; i++)
                p.line([[0.17 + i * 0.08, 0.69], [0.17 + i * 0.08, 0.88]], 0.008, '#ffd93d', {alpha: 0.25});
        },
    }),
    /** Everyone came. */
    concert: large({
        aspect: 1.7, size: 2.8, cover: [0.6, 0.09, 0.5], accent: '#ffe05f',
        text: [0.35, 0.62, 1, 0.13], sound: [0.35, 0.775, 1, 0.07], options: {middle: true},
        draw(p) {
            p.box(0.02, 0.02, 1.66, 0.96, 0.06, ['#160c2c', '#3f1b5e']);
            p.within(0.02, 0.02, 1.66, 0.96, 0.06, () => {
                ['#ff5fa8', '#5fd0ff', '#ffe05f', '#8dff7a', '#c98aff'].forEach((colour, i) => {
                    const x = 0.17 + i * 0.34, to = x + 0.3 * p.sway(2.4 + i * 0.35, i / 5);
                    p.shape([[x - 0.02, 0], [x + 0.02, 0], [to + 0.2, 0.9], [to - 0.2, 0.9]], colour, {alpha: 0.2});
                });
                for (const x of [0.17, 1.53]) {
                    p.box(x - 0.13, 0.22, 0.26, 0.52, 0.02, '#0d0818');
                    speaker(p, x, 0.35, 0.095);
                    speaker(p, x, 0.59, 0.115, {phase: 0.5});
                }
                p.box(0.57, 0.06, 0.56, 0.56, 0.015, '#0d0818');
                for (let i = 0; i < 15; i++) {
                    const x = 0.05 + i * 0.115, y = 0.95 - 0.03 * Math.abs(p.sway(0.9, i * 0.37));
                    p.disc(x, y, 0.06, '#0a0614');
                    if (i % 3 === 0)
                        p.line([[x + 0.03, y], [x + 0.07 + 0.02 * p.sway(1.2, i / 7), y - 0.13]], 0.025, '#0a0614');
                }
            });
        },
    }),
    gramophone: large({
        aspect: 1.3, size: 3, cover: [0.42, 0.49, 0.26], isRound: true, spins: 4, ink: WHITE, accent: '#ffd98a',
        text: [0.12, 0.845, 0.56, 0.1], sound: [0.74, 0.85, 0.42, 0.09],
        draw(p, _d, ink) {
            rising(p, 0.72, 0.24, 0.5, 0.2, 0.13, ink, 3);
            record(p, 0.55, 0.62, 0.21, 0.13);
            p.box(0.06, 0.8, 1.18, 0.18, 0.03, ['#9b5a32', '#5e2f16']);
        },
        over(p) {
            p.disc(0.55, 0.62, 0.012, '#ffe9ae');
            p.moving(0.95, 0.5, {size: 0.025, seconds: 0.9}, () => {
                p.path('M0.68 0.7 Q0.92 0.8 0.93 0.55', '#c98a2b', {line: 0.035});
                p.path('M0.9 0.58 C0.92 0.42 0.8 0.3 0.62 0.2 C0.75 0.02 1.18 0.05 1.26 0.3 C1.14 0.36 0.98 0.44 0.96 0.58 Z',
                    ['#ffe9ae', '#c98a2b']);
                p.path('M0.62 0.2 C0.75 0.02 1.18 0.05 1.26 0.3 C1.08 0.38 0.8 0.33 0.62 0.2 Z',
                    ['#a8701a', '#e8b95a']);
            });
        },
    }),
    /** Three who play it for you. */
    catband: large({
        aspect: 1.75, size: 2.9, cover: [0.66, 0.07, 0.4], accent: '#ffd98a',
        text: [0.1, 0.86, 1, 0.1], sound: [1.15, 0.86, 0.5, 0.09],
        draw(p) {
            p.box(0.02, 0.02, 1.71, 0.96, 0.06, ['#2b3a67', '#7a4f8f']);
            p.twinkle([[0.2, 0.14], [0.48, 0.24], [1.24, 0.12], [1.52, 0.26]], 0.05);
            p.box(0.63, 0.04, 0.46, 0.46, 0.015, '#ffe9c9');
            p.box(0.02, 0.82, 1.71, 0.16, [0, 0, 0.06, 0.06], ['#8a5a34', '#5e3a1c']);
        },
        over(p) {
            cat(p, 0.3, 0.5, 0.33, '#f0a04b', () => { // the guitar
                p.line([[0.22, 0.75], [0.5, 0.58]], 0.03, '#5e3a1c');
                p.disc(0.24, 0.74, 0.085, ['#e8464f', '#a52733']);
                p.disc(0.27, 0.72, 0.025, '#3a1420');
            });
            cat(p, 1.45, 0.5, 0.33, '#d5dae4', () => { // the drum
                p.box(1.34, 0.7, 0.24, 0.13, 0.02, ['#38b6ff', '#1f6fb0']);
                p.oval(1.46, 0.7, 0.12, 0.03, WHITE);
                for (const way of [-1, 1])
                    p.line([[1.46 + way * 0.14, 0.62],
                        [1.46 + way * 0.04, 0.69 - 0.05 * Math.abs(p.sway(0.7, way / 4))]],
                        0.014, '#ffe9c9');
            });
            cat(p, 0.87, 0.6, 0.24, '#5a5f86', () => { // it sings
                p.line([[1.0, 0.84], [0.94, 0.69]], 0.014, '#15171d');
                p.disc(0.935, 0.68, 0.025, '#8d93a3');
            });
        },
    }),
    pocketplayer: large({
        aspect: 0.62, size: 3.7, cover: [0.17, 0.09, 0.28], ink: '#23262e', accent: '#3584e4',
        text: [0.09, 0.39, 0.44, 0.075], sound: [0.09, 0.48, 0.44, 0.05], options: {middle: true},
        draw(p) {
            p.box(0.03, 0.02, 0.56, 0.96, 0.07, [WHITE, '#c5ccd9']);
            p.box(0.07, 0.06, 0.48, 0.49, 0.02, '#dcebf5');
            p.disc(0.31, 0.77, 0.17, '#f7f9fc');
            p.disc(0.31, 0.77, 0.17, '#aab3c2', {line: 0.008});
            p.arc(0.31, 0.77, 0.12, p.goes(2.8), p.goes(2.8) + 0.12, 0.05, '#3584e4', {alpha: p.time ? 0.45 : 0});
            p.disc(0.31, 0.77, 0.065, ['#cfd6e2', WHITE]);
            for (const way of [-1, 1])
                p.shape([[0.31 + way * 0.145, 0.77], [0.31 + way * 0.115, 0.753], [0.31 + way * 0.115, 0.787]],
                    '#8a92a3');
            p.box(0.295, 0.875, 0.01, 0.026, 0, '#8a92a3');
            p.box(0.315, 0.875, 0.01, 0.026, 0, '#8a92a3');
        },
    }),
});
