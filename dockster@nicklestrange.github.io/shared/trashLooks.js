// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the trash looks. Each draws a state: 'empty', 'items' or 'full'. The first look, the bin of the system's icons,
// is not drawn on the dock.

import {Looks} from './pen.js';

const WHITE = '#ffffff';

/** Paper that was thrown away; more of it when full. */
export function papers(p, x, y, w, state, colours = ['#ffffff', '#dfe7f2', '#fff0c2']) {
    if (state === 'empty')
        return;
    const spots = state === 'full'
        ? [[-0.36, 0.01], [0.36, 0], [-0.14, -0.09], [0.16, -0.1], [0, -0.2]]
        : [[-0.24, 0], [0.2, -0.01]];
    spots.forEach(([dx, dy], i) => p.star(x + dx * w, y + dy * w - w * 0.07 * Math.max(0, p.sway(1.9, i * 0.29)),
        w * 0.19, colours[i % colours.length],
        {points: 7, inner: 0.82}));
}

/** A bin between a wide top and a narrower bottom. */
export const bin = (y, [top, bottom] = [0.3, 0.23]) =>
    `M${0.5 - top} ${y} L${0.5 + top} ${y} L${0.5 + bottom} 0.9 Q${0.5 + bottom} 0.95 ${0.45 + bottom} 0.95 L${0.55 - bottom} 0.95 ` +
        `Q${0.5 - bottom} 0.95 ${0.5 - bottom} 0.9 Z`;

/** A lid that lifts for a moment now and then, 0 to 1. */
const lifts = p => Math.max(0, p.sway(3.4)) ** 3;

const LOOKS = {
    system(p) { // (in the settings window only)
        p.box(0.2, 0.26, 0.6, 0.64, [0.03, 0.03, 0.1, 0.1], ['#f2f4f8', '#c6ccd8']);
        p.box(0.14, 0.12, 0.72, 0.16, 0.05, ['#5bd08a', '#2f9e63']);
        for (const x of [0.36, 0.5, 0.64])
            p.line([[x, 0.4], [x, 0.76]], 0.04, '#98a2b3');
    },
    /** In the colour of the dock's text. */
    line(p, state, ink) {
        const open = (state === 'empty' ? 0 : -0.04) - 0.06 * lifts(p);
        p.path('M0.25 0.34 L0.75 0.34 L0.7 0.85 Q0.69 0.91 0.63 0.91 L0.37 0.91 Q0.31 0.91 0.3 0.85 Z', ink,
            {line: 0.06});
        p.at(0.82, 0.26, {turn: -open}, () => {
            p.line([[-0.64, 0], [0, 0]], 0.06, ink);
            p.line([[-0.42, 0], [-0.42, -0.1], [-0.22, -0.1], [-0.22, 0]], 0.06, ink);
        });
        for (const x of [0.42, 0.58])
            p.line([[x, state === 'empty' ? 0.6 : 0.5], [x, 0.76]], 0.055, ink);
    },
    steel(p, state) {
        papers(p, 0.5, 0.27, 0.5, state);
        p.path(bin(0.28), ['#d5dce6', '#8d99ab']);
        for (const x of [0.33, 0.44, 0.56, 0.67])
            p.line([[x, 0.4], [0.5 + (x - 0.5) * 0.85, 0.85]], 0.028, '#6f7c8f', {alpha: 0.7});
        p.box(0.17, 0.25, 0.66, 0.075, 0.037, '#eef2f7');
        p.at(state === 'empty' ? 0.5 : 0.68, state === 'empty' ? 0.2 : 0.13, {
            turn: (state === 'empty' ? 0 : 0.07) + 0.02 * p.sway(0.5) * lifts(p),
        }, () => {
            p.cr.translate(0, -0.07 * lifts(p));
            p.box(-0.35, -0.06, 0.7, 0.1, 0.04, ['#e6ebf2', '#a3afc0']);
            p.box(-0.09, -0.115, 0.18, 0.05, 0.025, '#8d99ab');
        });
    },
    /** Its lid opens with a pedal. */
    pedal(p, state) {
        if (state !== 'empty')
            papers(p, 0.48, 0.32, 0.4, state);
        p.box(0.23, 0.32, 0.52, 0.58, [0.03, 0.03, 0.08, 0.08], ['#ff8a80', '#d9483f']);
        p.box(0.3, 0.4, 0.06, 0.38, 0.03, WHITE, {alpha: 0.4});
        p.box(0.2, 0.86, 0.58, 0.08, 0.03, '#3a3f4b');
        p.box(0.73, 0.88 + 0.03 * lifts(p), 0.2, 0.05, 0.02, '#8d99ab');
        p.at(0.23, 0.31, {turn: (state === 'empty' ? 0 : -0.14) - 0.09 * lifts(p)},
            () => p.path('M0 0 Q0.02 -0.19 0.26 -0.19 Q0.5 -0.19 0.52 0 Z',
                ['#f4f7fb', '#b4bfce']));
    },
    /** Out on the street on its day. */
    wheelie(p, state) {
        papers(p, 0.5, 0.26, 0.5, state);
        p.path('M0.2 0.26 L0.82 0.26 L0.75 0.88 L0.28 0.88 Z', ['#5cc46f', '#2c8a49']);
        p.at(0.8, 0.24, {turn: (state === 'empty' ? 0 : state === 'full' ? 0.1 : 0.04) + 0.07 * lifts(p)},
            () => p.box(-0.64, -0.06, 0.7, 0.09, 0.035,
                '#237a3f'));
        p.disc(0.7, 0.88, 0.085, '#23262e');
        p.disc(0.7, 0.88, 0.035, '#a3afc0');
        p.at(0.5, 0.56, {turn: p.goes(6)}, () => p.star(0, 0, 0.12, WHITE, {points: 3, inner: 0.62, alpha: 0.9}));
    },
    basket(p, state) {
        papers(p, 0.5, 0.33, 0.56, state);
        p.path(bin(0.32, [0.33, 0.22]), '#8a5a2b');
        for (let row = 0; row < 6; row++) {
            for (let c = 0; c < 6; c++) {
                const y = 0.375 + row * 0.095, half = 0.31 - row * 0.017;
                p.box(0.5 - half + c * half / 3 + 0.008, y, half / 3 - 0.016, 0.066, 0.02,
                    (row + c) % 2 ? '#f0c98a' : '#d59f56');
            }
        }
        p.box(0.14, 0.29, 0.72, 0.08, 0.04, ['#e6b56d', '#b97f3a']);
    },
    recycling(p, state) {
        papers(p, 0.5, 0.31, 0.56, state, ['#6fd3ff', '#ffffff', '#ffd15c']);
        p.path('M0.14 0.32 L0.86 0.32 L0.78 0.92 L0.22 0.92 Z', ['#4a9dff', '#2563c9']);
        p.box(0.1, 0.27, 0.8, 0.09, 0.03, '#79b8ff');
        for (let i = 0; i < 3; i++) {
            p.at(0.5, 0.65, {turn: i / 3 + p.goes(6)}, () => {
                p.arc(0, 0, 0.145, -0.1, 0.13, 0.05, WHITE);
                p.at(0, 0, {turn: 0.165}, () => p.shape([[-0.055, -0.225], [0.05, -0.145], [-0.055, -0.07]], WHITE));
            });
        }
    },
    /** It eats what you throw away. */
    monster(p, state) {
        const full = state === 'full', empty = state === 'empty';
        for (const x of [0.27, 0.73])
            p.shape([[x - 0.07, 0.24], [x + (x - 0.5) * 0.45, 0.03], [x + 0.07, 0.24]], '#ffe2a8');
        p.path('M0.12 0.94 L0.12 0.5 C0.12 0.02 0.88 0.02 0.88 0.5 L0.88 0.94 Q0.78 0.84 0.69 0.94 Q0.6 0.84 0.5 0.94 Q0.4 0.84 0.31 0.94 Q0.22 0.84 ' +
            '0.12 0.94 Z', ['#a27bf0', '#6e48cf']);
        for (const x of [0.36, 0.64]) {
            p.disc(x, 0.34, 0.115, WHITE);
            p.disc(x + 0.045 * p.sway(2.9), (empty ? 0.38 : 0.34) + 0.03 * p.sway(1.9), p.now(3.4, 0.16) ? 0.01 : 0.055,
                '#2b2140');
        }
        if (empty) {
            p.path(`M0.36 0.63 Q0.5 ${0.54 + 0.07 * lifts(p)} 0.64 0.63`, '#2b2140', {line: 0.035});
            return;
        }
        p.box(0.25, 0.52, 0.5, full ? 0.27 : 0.19, 0.09, '#2b1430');
        papers(p, 0.5, 0.66, 0.34, state);
        for (const x of [0.31, 0.42, 0.53, 0.64])
            p.shape([[x, 0.52], [x + 0.09, 0.52], [x + 0.045, 0.6 + 0.05 * Math.abs(p.sway(0.9))]], WHITE);
    },
    /** If it fits, it sits. */
    catbox(p, state) {
        const empty = state === 'empty';
        if (!empty)
            papers(p, 0.5, 0.42, 0.72, state);
        for (const side of [-1, 1]) {
            p.shape([[0.5 + side * (0.23 + 0.03 * p.sway(1.7, side / 4)), 0.12], [0.5 + side * 0.25, 0.4],
                [0.5 + side * 0.04, 0.24]], '#f0a04b');
            p.shape([[0.5 + side * 0.2, 0.19], [0.5 + side * 0.21, 0.31], [0.5 + side * 0.11, 0.25]], '#ffc9cf');
        }
        const up = 0.02 * p.sway(2.6);
        p.at(0, -up, {}, () => p.oval(0.5, 0.42, 0.27, 0.21, ['#f7b264', '#ee9a42']));
        p.face(0.5, 0.41 - up, 0.34, {asleep: empty, mouth: state === 'full' ? 'open' : 'smile'});
        p.shape([[0.1, 0.54], [0.9, 0.54], [0.84, 0.94], [0.16, 0.94]], ['#d9a86c', '#b57f43']);
        p.shape([[0.1, 0.54], [0.9, 0.54], [0.98, 0.65], [0.02, 0.65]], '#e8bd86');
        for (const x of [0.38, 0.62])
            p.oval(x, 0.56, 0.065, 0.05, '#f7b264');
    },
    blackhole(p, state) {
        const size = {empty: 0.16, items: 0.21, full: 0.26}[state];
        p.glow(0.5, 0.5, 0.5, '#7a4bff', 0.55);
        for (const [rx, colour, alpha] of [[0.47, '#ff8a3d', 0.55], [0.41, '#ffd15c', 0.75], [0.35, '#fff3d0', 0.9]])
            p.oval(0.5, 0.5, rx * (1 + 0.03 * p.sway(2, rx * 3)), rx * (0.36 + 0.05 * p.sway(2.6, rx * 3)), colour,
                {turn: -0.05 + 0.02 * p.sway(5),
                    line: 0.035, alpha});
        p.stream(9, 2.6, (at, strong, i) => { // it takes in all that comes near
            const turn = i * 0.382 + at * 0.8, far = 0.48 * (1 - at) + 0.05;
            p.disc(0.5 + Math.sin(turn * 2 * Math.PI) * far, 0.5 - Math.cos(turn * 2 * Math.PI) * far * 0.6, 0.02,
                '#fff3d0', {alpha: strong});
        });
        p.disc(0.5, 0.5, size, '#08060f');
        p.disc(0.5, 0.5, size, '#ffe3a8', {line: 0.02});
        if (state === 'empty')
            return;
        for (const [x, y, turn, s] of [[0.2, 0.22, 0.1, 0.13], [0.82, 0.76, 0.3, 0.1], [0.78, 0.2, 0.7, 0.08]]) {
            const at = p.goes(3.2, turn);
            const strong = p.time ? Math.min(1, at * 6, (1 - at) * 6) : 1; // drawn in, and then the next
            p.at(x + (0.5 - x) * 0.6 * at, y + (0.5 - y) * 0.6 * at, {turn: turn + at, size: 1 - 0.75 * at}, () =>
                p.box(-s / 2, -s * 0.65, s, s * 1.3, 0.01, WHITE, {alpha: strong}));
        }
    },
    toilet(p, state) {
        p.box(0.27, 0.05, 0.46, 0.3, 0.05, [WHITE, '#dbe3ee']);
        p.box(0.33, 0.11, 0.1, 0.035, 0.017, '#8d99ab');
        if (state !== 'empty')
            p.box(0.31, 0.29, 0.38, 0.17, 0.08, '#c9d4e2');
        p.path('M0.3 0.62 C0.32 0.8 0.36 0.82 0.35 0.95 L0.65 0.95 C0.64 0.82 0.68 0.8 0.7 0.62 Z', [WHITE, '#c9d4e2']);
        p.oval(0.5, 0.55, 0.34, 0.14, WHITE);
        p.oval(0.5, 0.55, 0.26, 0.09, state === 'full' ? '#7fb8e6' : '#5aa7e8');
        for (const k of [0, 0.5]) // it is flushed
            p.time && p.arc(0.5, 0.55, 0.07, p.goes(1.1) + k, p.goes(1.1) + k + 0.3, 0.018, WHITE, {alpha: 0.75});
        if (state === 'empty')
            p.oval(0.42, 0.53, 0.06, 0.02, WHITE, {alpha: 0.7});
        else
            papers(p, 0.5, 0.53, 0.36, state);
    },
    shark(p, state) {
        const empty = state === 'empty';
        p.path('M0.16 0.94 C0.1 0.5 0.2 0.1 0.5 0.03 C0.8 0.1 0.9 0.5 0.84 0.94 Z', ['#7f9bb8', '#4d6a89']);
        for (const x of [0.33, 0.67]) {
            p.disc(x, 0.3, 0.045, '#1c2530');
            p.disc(x + 0.015, 0.285, 0.015, WHITE);
        }
        p.path(empty
            ? 'M0.24 0.62 Q0.5 0.46 0.76 0.62 Q0.5 0.78 0.24 0.62 Z'
            : 'M0.2 0.66 Q0.5 0.28 0.8 0.66 Q0.5 1.02 0.2 0.66 Z', '#7a1f33');
        papers(p, 0.5, 0.68, 0.36, state);
        for (let i = 0; i < 5; i++) {
            const x = 0.32 + i * 0.09, y = (empty ? 0.555 : 0.5) + Math.abs(i - 2) * 0.022;
            p.shape([[x - 0.042, y], [x + 0.042, y], [x, y + 0.075]], WHITE);
        }
        p.within(0, 0.7, 1, 0.3, 0,
            () => p.at(-0.5 * p.goes(1.9), 0, {},
                () => p.path('M0 0.9 Q0.13 0.8 0.25 0.9 Q0.38 1 0.5 0.9 Q0.63 0.8 0.75 0.9 ' +
                    `Q0.88 1 1 0.9 ${p.time ? 'Q1.13 0.8 1.25 0.9 Q1.38 1 1.5 0.9 L1.5 1' : 'L1 1'} L0 1 Z`,
                    '#3fa9e8')));
    },
    shredder(p, state) {
        if (state !== 'empty') {
            const [at, strong] = p.passing(2.8);
            const down = 0.26 * at;
            const shown = {alpha: p.time ? strong : 1};
            p.box(0.3, 0.04 + down, 0.4, 0.36 - down, 0.02, WHITE, shown);
            for (let i = 0; i < 3; i++)
                p.line([[0.36, 0.11 + i * 0.07 + down], [i === 1 ? 0.56 : 0.64, 0.11 + i * 0.07 + down]], 0.02,
                    '#a3afc0', shown);
        }
        p.box(0.16, 0.42, 0.68, 0.5, 0.05, WHITE, {alpha: 0.2});
        const strips = {empty: 0, items: 6, full: 9}[state];
        for (let i = 0; i < strips; i++) {
            const x = 0.22 + i * (0.56 / strips) + 0.012 * p.sway(0.5, i * 0.3);
            p.path(`M${x} 0.44 Q${x + 0.05} 0.58 ${x} 0.7 Q${x - 0.03} 0.8 ${x + 0.02} ${state === 'full' ? 0.9 : 0.8}`,
                i % 3 ? WHITE : '#cfd9e6',
                {line: 0.03});
        }
        p.box(0.16, 0.42, 0.68, 0.5, 0.05, '#a3afc0', {line: 0.03});
        p.box(0.09, 0.27, 0.82, 0.18, 0.05, ['#4d5563', '#2b303a']);
        p.box(0.25, 0.3, 0.5, 0.03, 0.015, '#0f1218');
        p.disc(0.8, 0.385, 0.025 + 0.008 * p.sway(1.2), state === 'full' ? '#ff5a5f' : '#4fe08a');
    },
    volcano(p, state) {
        if (state !== 'empty') {
            p.glow(0.5, 0.25, 0.32, '#ff8a2b', 0.7);
            const spots = state === 'full'
                ? [[0.28, 0.14], [0.72, 0.12], [0.5, 0.05], [0.38, 0.05], [0.63, 0.2]]
                : [[0.38, 0.12], [0.6, 0.08]];
            if (!p.time)
                spots.forEach(([x, y]) => p.disc(x, y, 0.035, '#ff6b3d'));
            p.stream(spots.length * 2, 1.7,
                (at, strong, i) => p.disc(0.5 + (i * 0.382 % 1 - 0.5) * 1.1 * at, 0.3 - Math.sin(at * 2.6) * 0.27, 0.03,
                    i % 2 ? '#ff6b3d' : '#ffb52e',
                    {alpha: strong}));
            p.path(`M0.42 0.36 Q0.4 0.2 ${0.5 + 0.03 * p.sway(0.6)} ${0.12 + 0.03 * p.sway(0.43)} Q0.6 0.2 0.58 0.36 Z`,
                ['#ffe066', '#ff6b3d']);
        } else {
            if (!p.time) {
                p.disc(0.52, 0.17, 0.06, '#d5dce6', {alpha: 0.8});
                p.disc(0.46, 0.25, 0.045, '#d5dce6', {alpha: 0.8});
            }
            p.stream(4, 3.4,
                (at, strong, i) => p.disc(0.5 + 0.05 * p.sway(2.6, i / 3), 0.31 - at * 0.27, 0.03 + at * 0.05,
                    '#d5dce6', {alpha: strong * 0.75}));
        }
        p.path('M0.04 0.94 C0.22 0.84 0.3 0.5 0.36 0.34 L0.64 0.34 C0.7 0.5 0.78 0.84 0.96 0.94 Z',
            ['#8a6455', '#533a35']);
        p.oval(0.5, 0.345, 0.14, 0.035, state === 'empty' ? '#3a2624' : '#ff8a2b');
        if (state !== 'empty')
            p.path('M0.42 0.35 Q0.44 0.5 0.39 0.62 Q0.45 0.7 0.48 0.56 Q0.5 0.5 0.53 0.62 Q0.58 0.8 0.6 0.6 Q0.56 0.5 0.58 0.35 Z',
                ['#ffd15c', '#ff5a3d']);
        p.face(0.5, 0.76, 0.32, {ink: '#2b1a18', asleep: state === 'empty'});
    },
    robot(p, state) {
        const lit = {empty: '#4fe08a', items: '#ffd15c', full: '#ff5a5f'}[state];
        papers(p, 0.5, 0.25, 0.5, state);
        p.box(0.2, 0.26, 0.6, 0.56, 0.07, ['#dfe6f0', '#98a6bb']);
        p.box(0.14, 0.22, 0.72, 0.09, 0.03, '#7a879a');
        p.box(0.28, 0.37, 0.44, 0.2, 0.09, '#101a2c');
        for (const x of [0.4, 0.6])
            p.disc(x + 0.03 * p.sway(2.4), 0.47, p.now(3.1, 0.16) ? 0.012 : 0.045, lit);
        for (let i = 0; i < 3; i++)
            p.line([[0.38, 0.65 + i * 0.05], [0.62, 0.65 + i * 0.05]], 0.02, p.now(1.2, 0.4, -i / 3) ? lit : '#5d6a7e');
        for (const x of [0.05, 0.83])
            p.box(x, 0.42, 0.12, 0.25, 0.05, '#7a879a');
        for (const x of [0.32, 0.68]) {
            p.disc(x, 0.88, 0.085, '#23262e');
            p.disc(x, 0.88, 0.035, '#a3afc0');
        }
    },
    /** With its tongue out for the next one. */
    frog(p, state) {
        const full = state === 'full';
        p.oval(0.5, 0.92, 0.46, 0.06, '#3a8fd0');
        p.oval(0.5, 0.66, full ? 0.42 : 0.35, 0.27, ['#7fdc6b', '#3fa94c']);
        p.oval(0.5, 0.78, (full ? 0.31 : 0.23) + 0.025 * p.sway(1.4), 0.14, '#d9f5b8');
        for (const x of [0.3, 0.7]) {
            p.disc(x, 0.34, 0.14, '#6fcf5e');
            p.disc(x, 0.33, 0.095, WHITE);
            p.disc(x + 0.03 * p.sway(3.1), 0.34, p.now(3.6, 0.17) ? 0.01 : 0.05, '#1d2b1a');
        }
        if (state === 'empty') {
            p.path('M0.26 0.56 Q0.5 0.7 0.74 0.56', '#1f6b2c', {line: 0.035});
        } else {
            p.path('M0.26 0.54 Q0.5 0.86 0.74 0.54 Z', '#7a1f33');
            papers(p, 0.5, 0.6, 0.24, 'items');
        }
        for (const x of [0.2, 0.8])
            p.oval(x, 0.9, 0.12, 0.05, '#4fb558');
    },
    raccoon(p, state) {
        p.box(0.2, 0.52, 0.6, 0.42, 0.05, ['#8d99ab', '#5d6a7e']);
        for (const side of [-1, 1]) {
            const y = 0.15 - 0.018 * p.sway(1.5, side / 4);
            p.disc(0.5 + side * 0.25, y, 0.09, '#6b717d');
            p.disc(0.5 + side * 0.25, y, 0.045, '#d5dce6');
        }
        p.oval(0.5, 0.34, 0.33, 0.25, ['#aab1bd', '#828996']);
        for (const side of [-1, 1])
            p.oval(0.5 + side * 0.15, 0.33, 0.145, 0.085, '#343842', {turn: side * 0.05});
        p.oval(0.5, 0.45, 0.13, 0.1, WHITE);
        p.face(0.5, 0.33, 0.42, {ink: '#0f1116', blush: null, mouth: 'none'});
        for (const side of [-1, 1])
            p.disc(0.5 + side * 0.134, 0.33, 0.05, WHITE, {line: 0.012});
        p.oval(0.5, 0.41, 0.045, 0.03, '#1b1e25');
        p.box(0.13, 0.5, 0.74, 0.1, 0.04, ['#c9d4e2', '#98a6bb']);
        papers(p, 0.5, 0.52, 0.5, state === 'full' ? 'full' : 'empty');
        if (state !== 'empty')
            p.star(0.76, 0.42 - 0.04 * Math.abs(p.sway(1.3)), 0.11, '#ffd15c', {points: 7, inner: 0.82});
        for (const x of [0.27, 0.73])
            p.oval(x, 0.53, 0.07, 0.05, '#343842');
    },
    cauldron(p, state) {
        const brew = {empty: '#2b303a', items: '#7ddc4a', full: '#b06bff'}[state];
        if (state !== 'empty') {
            p.glow(0.5, 0.3, 0.42, brew, 0.6);
            for (const [x, y, r] of state === 'full'
                ? [[0.34, 0.2, 0.06], [0.62, 0.14, 0.08], [0.48, 0.05, 0.045], [0.74, 0.27, 0.04]]
                : [[0.4, 0.2,
                    0.05], [0.6, 0.13, 0.035]])
                p.disc(x, y + 0.03 * p.sway(1.6, x), r, brew);
            p.stream(6, 1.9,
                (at, strong, i) => p.disc(0.24 + i * 0.382 % 0.52, 0.36 - at * 0.3, 0.02 + i % 3 * 0.01, brew,
                    {alpha: strong}));
        }
        for (const [a, b] of [[0.14, 0.4], [0.86, 0.6]])
            p.line([[a, 0.97], [b, 0.89]], 0.07, '#8a5a2b');
        p.path(`M0.5 0.98 Q0.36 0.92 ${0.42 + 0.02 * p.sway(0.5)} 0.84 Q0.48 0.9 ${0.5 + 0.02 * p.sway(0.37)} ${0.8 - 0.02 * p.sway(0.43)} Q0.54 0.9 ` +
            `0.6 0.84 Q0.64 0.94 0.5 0.98 Z`, ['#ffe066', '#ff6b3d']);
        p.path('M0.16 0.36 C-0.04 0.62 0.16 0.9 0.5 0.9 C0.84 0.9 1.04 0.62 0.84 0.36 Z', ['#4d5563', '#1c2029']);
        p.oval(0.5, 0.36, 0.38, 0.09, '#5d6a7e');
        p.oval(0.5, 0.36, 0.31, 0.06, brew);
        p.path('M0.2 0.5 Q0.17 0.62 0.25 0.72', WHITE, {line: 0.035, alpha: 0.35});
    },
    /** Its beak holds more than its belly can. */
    pelican(p, state) {
        const deep = {empty: 0.5, items: 0.72, full: 0.95}[state] + 0.06 * p.sway(1.4);
        for (const x of [0.62, 0.76])
            p.line([[x, 0.8], [x, 0.95], [x - 0.06, 0.95]], 0.035, '#ff9f3d');
        p.oval(0.7, 0.66, 0.26, 0.2, [WHITE, '#d5dce6']);
        p.path('M0.62 0.62 C0.52 0.5 0.54 0.36 0.6 0.3', WHITE, {line: 0.13});
        p.disc(0.6, 0.22, 0.13, WHITE);
        p.path(`M0.54 0.24 L0.02 0.38 Q0.2 ${deep} 0.56 0.36 Z`, ['#ffb84d', '#ff8a2b']);
        if (state !== 'empty')
            p.star(0.32, 0.36 + (deep - 0.36) * 0.28, state === 'full' ? 0.1 : 0.07, '#ffe9c4',
                {points: 7, inner: 0.82});
        p.line([[0.55, 0.22], [0.02, 0.38]], 0.045, '#ffcf6b');
        p.disc(0.61, 0.19, 0.028, '#23262e');
        p.path(`M0.62 0.6 Q0.86 0.52 0.98 ${0.7 - 0.08 * Math.max(0, p.sway(1.1))} Q0.8 0.82 0.62 0.6 Z`, '#b4bfce');
    },
    neon(p, state) {
        const colour = {empty: '#39e6ff', items: '#ffd15c', full: '#ff4f8b'}[state];
        p.box(0.05, 0.05, 0.9, 0.9, 0.2, '#160f26');
        p.glow(0.5, 0.54, 0.42, colour, 0.45);
        for (const [line, alpha, c] of [[0.11, 0.28, colour], [0.035, 1, '#ffffff']]) {
            const own = {line, alpha: (alpha === 1 ? 0.95 : alpha) * p.flicker()};
            p.path('M0.28 0.38 L0.72 0.38 L0.68 0.81 L0.32 0.81 Z', c, own);
            p.line([[0.22, state === 'empty' ? 0.3 : 0.27], [0.78, state === 'empty' ? 0.3 : 0.21]], line, c, own);
            for (let i = 0; i < {empty: 0, items: 2, full: 3}[state]; i++)
                p.line([[0.38, 0.72 - i * 0.12], [0.62, 0.72 - i * 0.12]], line, c, own);
        }
    },
};

/** Full ones have a mark in a corner as well. */
export const TRASHES = new Looks(Object.fromEntries(Object.entries(LOOKS)
    .map(([name, draw]) => [name, (p, state, ink) => {
        draw(p, state, ink);
        if (state === 'full') {
            p.disc(0.83, 0.17, 0.165, '#e01b24');
            p.text('!', 0.7, 0.07, 0.26, 0.2, WHITE, {weight: 900});
        }
    }]))).rocking({
    system: {y: 0.9, turn: 0.012, seconds: 1.4}, basket: {y: 0.95, turn: 0.01, seconds: 1.6},
    monster: {y: 0.94, size: 0.025, seconds: 1.8},
    shark: {up: 0.025, seconds: 2.6}, robot: {over: 0.035, seconds: 3}, frog: {up: 0.02, seconds: 1.5},
    raccoon: {turn: 0.008, seconds: 2.2},
        steel: {y: 0.95, turn: 0.004, seconds: 0.9},
    toilet: {turn: 0.004, seconds: 0.6}, shredder: {over: 0.006, seconds: 0.16}, pelican: {turn: 0.008, seconds: 2.4},
        wheelie: {y: 0.9, turn: 0.006, seconds: 2},
});
