// SPDX-License-Identifier: GPL-2.0-or-later
//
// Themes: looks that every widget has, so that a whole dock can match. themeLooks.js draws the widgets with them.
//
// Each has `art(p, w)`, what it is painted with, w wide and 1 high, with little in the middle where the widget goes;
// and
//   ink, accent   the colours of what is on it, and of what matters there
//   shape         how round its corners are, 'cut' or 'pixel'
//   rim           the colour round it
//   mark          its own sign (marks.js)
//   gauge         how it shows how full something is: 'ring', 'bar', 'blocks' or 'marks'
// and it may have
//   veil          the colour behind what is on it, where the painting is too lively
//   light         dark things are on it, on something light
//   over(p, w)    what sticks out at the top, which gets `top` of the height
//   font, weight  of its texts; digits: 'dots' for a clock's as on an old computer; ghosts: colours beside them
//   colours       those of its flag

import {MARKS} from './marks.js';
import {PRIDE} from './prideThemes.js';

const WHITE = '#ffffff';

/** The same places each time it is drawn, spread over w by 1. */
const spread = (count, w) => Array.from({length: count},
    (_v, i) => [(i * 0.618 + 0.13) % 1 * w, (i * 0.377 + 0.21) % 1, i]);

/** Lines this far apart, both ways. */
function lattice(p, w, step, line, colour, options) {
    for (let x = step; x < w; x += step)
        p.line([[x, 0], [x, 1]], line, colour, options);
    for (let y = step; y < 1; y += step)
        p.line([[0, y], [w, y]], line, colour, options);
}

/** Houses side by side, their windows lit. */
function skyline(p, w, ground, colour, lights) {
    for (let i = 0; i * 0.14 < w; i++) {
        const high = 0.2 + i * 0.37 % 0.24, x = i * 0.14;
        p.box(x, ground - high, 0.125, high + 0.1, 0, colour);
        for (let k = 0; k < 5; k++) {
            if ((i * 3 + k * 5) % 4 && !p.now(6, 1.6, (i * 5 + k * 3) % 11 / 11)) // (someone puts the light out)
                p.box(x + 0.025 + k % 2 * 0.05, ground - high + 0.03 + Math.floor(k / 2) * 0.06, 0.025, 0.03, 0,
                    lights[(i + k) % lights.length]);
        }
    }
}

const TECH = {
    circuitboard: {
        ink: '#d9ffe9', accent: '#ffd15c', shape: 0.12, rim: '#1f7a4d', mark: MARKS.chip, gauge: 'blocks',
        font: 'Monospace',
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#0d4a30', '#06281b']);
            for (const [side, end] of [[0, 1], [w, -1]]) {
                for (const [y, far, down] of [[0.14, 0.18, 0.1], [0.3, 0.08, 0.08], [0.7, 0.08, -0.08],
                    [0.86, 0.18, -0.1]]) {
                    const x = side + end * far;
                    p.line([[side, y], [x, y], [x + end * 0.08, y + down * 0.6]], 0.022, '#35c98a');
                    p.disc(x + end * 0.08, y + down * 0.6, 0.032, '#ffd15c', {alpha: p.pulse(1.8, -y, 0.35)});
                    p.stream(1, 1.5, at => { // what goes through it
                        const on = (at + y) % 1;
                        p.disc(side + end * far * on, y, 0.024, '#eafff4', {alpha: Math.min(1, on * 6, (1 - on) * 6)});
                    });
                }
            }
            for (let x = w / 2 - 0.12; x < w / 2 + 0.15; x += 0.08) {
                p.line([[x, 0], [x, 0.09]], 0.022, '#ffd15c');
                p.line([[x, 0.91], [x, 1]], 0.022, '#ffd15c');
            }
        },
    },
    hologram: {
        ink: '#dffcff', accent: '#7df3ff', shape: 0.16, rim: '#7df3ff', mark: MARKS.cube, gauge: 'ring', weight: 400,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#0b2a45', '#0a5570'], {alpha: 0.85});
            p.shape([[w * 0.38, 1], [w * 0.62, 1], [w * 1.1, 0], [-w * 0.1, 0]], ['#7df3ff', '#c9fbff'], {alpha: 0.16});
            for (let y = 0.03; y < 1; y += 0.055)
                p.line([[0, y], [w, y]], 0.008, '#7df3ff', {alpha: 0.28});
            p.stream(1, 3,
                (at, strong) => p.box(0, 1 - at * 1.1, w, 0.1, 0, ['#0b2a45', '#7df3ff'], {alpha: strong * 0.5}));
            if (p.now(4.3, 0.12))
                p.box(0, 0, w, 1, 0, '#c9fbff', {alpha: 0.25});
            p.oval(w / 2, 0.98, w * 0.3 * p.pulse(1.9, 0, 0.8), 0.07, '#c9fbff', {alpha: 0.8});
            for (const [x, y, dx, dy] of [[0.1, 0.1, 1, 1], [w - 0.1, 0.1, -1, 1]])
                p.line([[x, y + dy * 0.12], [x, y], [x + dx * 0.12, y]], 0.018, '#c9fbff');
        },
    },
    codeeditor: {
        ink: '#e6e9f5', accent: '#7ee787', shape: 0.1, rim: '#3b4261', mark: MARKS.brackets, gauge: 'bar',
        font: 'Monospace',
        art(p, w) {
            p.box(0, 0, w, 1, 0, '#1a1e2e');
            p.box(0, 0, w, 0.13, 0, '#2a3047');
            ['#ff6b61', '#ffd15c', '#4fe08a'].forEach((c, i) => p.disc(0.09 + i * 0.075, 0.065, 0.025, c));
            const written = p.time ? p.fills(6) * 7.5 : 8;
            for (let i = 0; i < Math.min(7, written); i++) {
                const y = 0.2 + i * 0.115, inner = 0.09 + [0, 1, 2, 1, 2, 1, 0][i] * 0.05;
                p.line([[0.035, y], [0.05, y]], 0.018, '#57608a');
                p.line([[inner, y], [inner + 0.08 + i % 3 * 0.04, y]], 0.026, ['#ff7ab8', '#7aa8ff', '#ffb86b'][i % 3],
                    {alpha: 0.38});
                p.line([[w - 0.3 + i % 2 * 0.08, y], [w - 0.12 + i % 3 * 0.03, y]], 0.026,
                    ['#7ee787', '#c9a6ff'][i % 2], {alpha: 0.3});
                if (written < i + 1)
                    p.box(inner + 0.12 + i % 3 * 0.04, y - 0.035, 0.03, 0.07, 0, '#7ee787');
            }
        },
    },
    blueprint: {
        ink: '#f2f8ff', accent: '#ffe27a', shape: 0.03, rim: '#cfe3ff', mark: MARKS.compass, gauge: 'bar',
        font: 'Monospace', weight: 500,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#2460ad', '#184684']);
            lattice(p, w, 0.1, 0.004, WHITE, {alpha: 0.3});
            for (const [x, y] of [[0.02, 0.98], [w - 0.02, 0.02]])
                [0.2, 0.28].forEach(r => {
                    if (p.time) // drawn with compasses
                        p.arc(x, y, r, 0.1, 0.1 + Math.max(0.02, p.fills(5)), 0.012, WHITE, {alpha: 0.65});
                    else
                        p.disc(x, y, r, WHITE, {line: 0.012, alpha: 0.65});
                });
            p.stream(1, 4, (at, strong) => p.line([[w * at, 0], [w * at, 1]], 0.01, '#ffe27a', {alpha: strong * 0.7}));
            p.line([[0.12, 0.09], [w - 0.32, 0.09]], 0.01, WHITE, {alpha: 0.75});
            for (const x of [0.12, w - 0.32])
                p.line([[x, 0.05], [x, 0.13]], 0.01, WHITE, {alpha: 0.75});
        },
    },
};

const GAMES = {
    pixelquest: {
        ink: WHITE, accent: '#ffd83d', shape: 'pixel', rim: '#1d2b53', mark: MARKS.pixelheart, digits: 'dots',
        gauge: 'marks', font: 'Monospace', weight: 800,
        veil: ['#1d2b53', 0.62],
        art(p, w) {
            p.box(0, 0, w, 1, 0, '#5ac8fa');
            const block = (x, y, wide, high, c) => p.box(x * 0.0625, y * 0.0625, wide * 0.0625, high * 0.0625, 0, c);
            const wide = Math.ceil((w * 16 + 9) / 9) * 9, wind = p.goes(wide * 0.45) * wide;
            for (let own = 0; own < (p.time ? wide : w * 16); own += 9) {
                const x = (own + wind + 5) % wide - 5;
                block(x + 1, 2, 4, 1, WHITE);
                block(x + 2, 1, 2, 1, WHITE);
            }
            for (let x = 0; x < w * 16; x++) {
                block(x, 13, 1, 1, x % 2 ? '#5bd64f' : '#46b83c');
                block(x, 14, 1, 2, x % 3 ? '#a8653a' : '#8a4f2c');
            }
            const right = w * 16 - 3;
            block(right, 10, 2, 3, '#35a853');
            block(right - 0.5, 9.5, 3, 1, '#5bd64f');
            const jump = 2.2 * Math.max(0, p.sway(1.4));
            block(1, 11 - jump, 1, 2, '#ffd83d');
            if (p.time) { // someone runs along
                const x = p.goes(4) * (w * 16 + 4) - 3, step = Math.floor(x) % 2 ? 0.5 : 0;
                block(x, 11, 2, 1, '#ff4d5e');
                block(x, 11.5 + step, 1, 1, '#1d2b53');
                block(x + 1, 12 - step, 1, 1, '#1d2b53');
            }
        },
    },
    arcadehall: {
        ink: '#fff6d9', accent: '#ff4fa0', shape: 0.1, rim: '#ff4fa0', mark: MARKS.joystick, gauge: 'blocks',
        font: 'Monospace', weight: 800,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#2a1258', '#12082c']);
            for (const [x, y, i] of spread(Math.round(w * 13), w)) {
                const c = ['#39e6ff', '#ffd83d', '#ff4fa0', '#7dff8a'][i % 4];
                const edge = Math.min(x, w - x, y, 1 - y) < 0.17;
                if (!edge || p.time && p.now(2.4, 0.7, i * 0.29))
                    continue;
                if (i % 3 === 0)
                    p.shape([[x, y - 0.06], [x + 0.06, y + 0.045], [x - 0.06, y + 0.045]], c, {line: 0.018});
                else if (i % 3 === 1)
                    p.disc(x, y, 0.04, c, {line: 0.018});
                else
                    p.line([[x - 0.07, y], [x - 0.035, y - 0.045], [x, y], [x + 0.035, y - 0.045], [x + 0.07, y]],
                        0.018, c);
            }
        },
    },
    gaminglights: {
        ink: WHITE, accent: '#39ff9a', shape: 0.18, rim: null, mark: MARKS.gamepad, gauge: 'ring', weight: 800,
        art(p, w) {
            const lights = ['#ff3b5c', '#ff9a3d', '#f5e63d', '#39ff7a', '#39d8ff', '#6b5cff', '#e04fff'];
            const run = p.goes(4) * 7; // round and round
            lights.forEach((_c, i) => p.box((i - run % 1) * w / 7, 0, w / 7 + 0.01, 1, 0,
                lights[(i + Math.floor(run)) % 7]));
            if (p.time)
                p.box((7 - run % 1) * w / 7, 0, w / 7, 1, 0, lights[Math.floor(run) % 7]);
            for (let i = p.time ? -2 : 0; i < (p.time ? 9 : 6); i++)
                p.glow((i + 1 - run % 1) * w / 7, 0.5, 0.3, lights[(i + 7 + Math.floor(run)) % 7], 0.8);
            p.box(0.055, 0.055, w - 0.11, 0.89, 0.13, ['#1d1f29', '#0b0c11']);
            for (let y = 0.12; y < 0.92; y += 0.07) {
                for (let x = 0.1 + (Math.round(y * 100) % 2) * 0.035; x < 0.24; x += 0.07) {
                    p.disc(x, y, 0.014, '#363a4a');
                    p.disc(w - x, y, 0.014, '#363a4a');
                }
            }
        },
    },
    legendaryloot: {
        ink: '#fff3c9', accent: '#ffb52e', shape: 0.08, rim: ['#ffe08a', '#c97a14'], mark: MARKS.gem,
        gauge: 'bar', font: 'Serif',
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#5a2a0c', '#2a1206']);
            for (let i = 0; i < 14; i++)
                p.slice(w / 2, 0.5, w, i / 14 + p.goes(28), i / 14 + 0.035 + p.goes(28), '#ffb52e', {alpha: 0.2});
            p.glow(w / 2, 0.5, 0.55, '#ff9a2e', 0.45);
            for (const [x, y] of [[0.1, 0.1], [w - 0.1, 0.1], [0.1, 0.9], [w - 0.1, 0.9]]) {
                p.star(x, y, 0.085, ['#fff0b3', '#e89a1e'], {points: 4, inner: 0.4});
                p.disc(x, y, 0.025, '#ff5a3d');
            }
            p.twinkle([[0.12, 0.3], [w - 0.12, 0.66], [w * 0.4, 0.1], [w * 0.62, 0.92], [0.1, 0.72], [w - 0.1, 0.28]],
                0.09, '#fff0b3');
        },
    },
};

const WORK = {
    executive: {
        ink: '#f4ead2', accent: '#d9b46a', shape: 0.07, rim: ['#f0d79a', '#9c7430'], mark: MARKS.diamond, gauge: 'bar',
        font: 'Serif', weight: 500,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#1c2b48', '#101a30']);
            for (let x = 0.05; x < w; x += 0.07)
                p.line([[x, 0], [x, 1]], 0.004, '#aebfe0', {alpha: 0.22});
            p.glint(() => p.box(0.065, 0.065, w - 0.13, 0.87, 0.03, '#d9b46a',
                {line: p.time ? 0.016 : 0.008, alpha: 0.8}), {colour: '#fffbe6', alpha: 1,
                wide: 0.35});
            if (p.time)
                p.box(p.goes(5) * (w + 1) - 0.6, -0.2, 0.25, 1.4, 0, '#aebfe0', {turn: 0.06, alpha: 0.12});
        },
    },
    marble: {
        ink: '#2d3138', accent: '#a67c2e', shape: 0.12, rim: ['#e8c987', '#b0823a'], mark: MARKS.ring, gauge: 'ring',
        font: 'Serif', light: true, weight: 500,
        art(p, w) {
            p.box(0, 0, w, 1, 0, [WHITE, '#e6e8ec']);
            p.path(`M0 0.2 C${w * 0.2} 0.3 ${w * 0.25} 0.02 ${w * 0.5} 0.1 C${w * 0.7} 0.16 ${w * 0.8} 0.02 ${w} 0.12`,
                '#aab0bb', {line: 0.018, alpha: 0.6});
            p.path(`M0 0.8 C${w * 0.25} 0.7 ${w * 0.35} 1 ${w * 0.6} 0.88 C${w * 0.75} 0.82 ${w * 0.9} 0.95 ${w} 0.76`,
                '#9aa1ad', {line: 0.024, alpha: 0.5});
            p.glint(() => p.path(`M${w * 0.12} 0 C${w * 0.05} 0.3 ${w * 0.16} 0.6 ${w * 0.04} 1`, '#c9a15a',
                {line: 0.01, alpha: 0.7}));
            if (p.time)
                p.box(p.goes(4.5) * (w + 1) - 0.6, -0.2, 0.2, 1.4, 0, '#c9a15a', {turn: 0.06, alpha: 0.22});
            p.twinkle([[0.12, 0.16], [w - 0.13, 0.84], [w - 0.14, 0.14], [0.14, 0.86]], 0.08, '#c9a15a');
            p.path(`M${w * 0.93} 0 C${w * 0.86} 0.4 ${w * 0.99} 0.6 ${w * 0.9} 1`, '#aab0bb',
                {line: 0.012, alpha: 0.7});
        },
    },
    swissposter: {
        ink: '#16181d', accent: '#e2231a', shape: 0, rim: null, mark: MARKS.square, gauge: 'blocks',
        light: true, weight: 800,
        art(p, w) {
            p.box(0, 0, w, 1, 0, '#f6f4ee');
            p.box(0, 0, w * (p.time ? 0.25 + 0.75 * p.pulse(5, 0) : 1), 0.09, 0, '#e2231a');
            p.box(0, 0, 0.075, p.time ? 0.3 + 0.7 * p.pulse(5, 0.4) : 1, 0, '#16181d');
            p.disc(w, 1, 0.2 + 0.05 * p.sway(2.5), '#e2231a');
            p.stream(1, 5,
                (at, strong) => p.box(0.1 + at * (w - 0.2), 0.94, 0.06, 0.06, 0, '#16181d', {alpha: strong}));
        },
    },
};

const EPIC = {
    dragonfire: {
        ink: '#fff0d2', accent: '#ffc23d', shape: 0.14, rim: ['#ffb03d', '#7a1408'], mark: MARKS.flame, gauge: 'marks',
        font: 'Serif', weight: 800,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#1c0708', '#5e1108']);
            for (const [layer, c] of [[1, ['#ff7a1e', '#e0301e']], [0.62, ['#ffd84a', '#ff8a1e']]]) {
                for (let x = -0.05, i = 0; x < w + 0.1; x += 0.17, i++) {
                    const edge = Math.abs(x + 0.08 - w / 2) / (w / 2);
                    const high = (0.13 + edge * edge * 0.4 +
                        i % 2 * 0.05) * layer * (1 + 0.28 * p.sway(0.7, i * 0.37) + 0.12 * p.sway(0.31, i * 0.61));
                    const lean = 0.03 * p.sway(0.9, i * 0.23);
                    p.path(`M${x} 1.02 C${x - 0.02} ${1 - high * 0.5} ${x + 0.09} ${1 - high * 0.6} ${x + 0.07 + lean} ${1 - high} C${x + 0.16} ` +
                        `${1 - high * 0.7} ${x + 0.21} ${1 - high * 0.3} ${x + 0.18} 1.02 Z`, c);
                }
            }
            for (const [x, y] of spread(9, w))
                p.disc(x + 0.03 * p.sway(1.9, y), y * 0.6, 0.011, '#ffb03d', {alpha: p.time ? 0 : 0.85});
            p.stream(12, 2.2,
                (at, strong, i) => p.disc((i * 0.618 + 0.1) % 1 * w + 0.04 * p.sway(1.7, i / 5), 1 - at, 0.013,
                    '#ffb03d', {alpha: strong}));
        },
    },
    ancientrunes: {
        ink: '#e4fbff', accent: '#5ff0e0', shape: 0.2, rim: '#7f8794', mark: MARKS.rune, gauge: 'ring', font: 'Serif',
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#565d69', '#2c313a']);
            for (const [x, y, i] of spread(16, w))
                p.oval(x, y, 0.05 + i % 3 * 0.02, 0.022, i % 2 ? '#6b7380' : '#3b414c', {alpha: 0.5});
            p.box(0.17, 0.17, w - 0.34, 0.66, 0.1, '#1b2027', {alpha: 0.75});
            const count = Math.max(4, Math.round(w * 5));
            for (let i = 0; i < count; i++) {
                const x = 0.17 + (i + 0.5) * (w - 0.34) / count;
                for (const [y, k] of [[0.09, i], [0.91, i + 2]]) {
                    const lit = p.pulse(2.8, -(y < 0.5 ? i : 2 * count - i) / (2 * count), 0.2); // one after the other
                    p.glow(x, y, 0.09, '#5ff0e0', 0.45 * lit);
                    p.line([[[-0.02, 0.05], [-0.02, -0.05], [0.03, -0.015], [-0.02, 0.01]],
                        [[0, 0.05], [0, -0.05], [0.035, -0.02]],
                        [[-0.03, -0.05], [0.03, 0.05], [0.03, -0.05], [-0.03, 0.05]],
                        [[-0.03, 0.05], [0, -0.05], [0.03, 0.05]]][k % 4]
                        .map(([dx, dy]) => [x + dx, y + dy]), 0.014, '#b3fff5', {alpha: lit});
                }
            }
        },
    },
    thunderstorm: {
        ink: '#f4f1ff', accent: '#ffe95c', shape: 0.22, rim: '#8a7df0', mark: MARKS.bolt, gauge: 'bar', weight: 800,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#191438', '#4a3f94']);
            for (let x = 0; x <= w + 0.1; x += 0.19)
                p.disc(x + 0.04 * p.sway(4, x), 0.02, 0.13 + Math.round(x * 100) % 3 * 0.015, ['#6d67a8', '#322c66']);
            for (const [x, side] of [[0.1, 1], [w - 0.1, -1]]) {
                if (p.time) { // they strike in turn
                    if (!p.now(2.6, 0.3, side / 4) && !p.now(2.6, 0.75, side / 4 - 0.05))
                        continue;
                    p.box(0, 0, w, 1, 0, '#c9b8ff', {alpha: 0.22});
                }
                p.glow(x, 0.5, 0.3, '#c9b8ff', 0.55);
                p.shape([[0.03, -0.38], [-0.07, 0.02], [0, 0.02], [-0.04, 0.4], [0.09, -0.08], [0.02, -0.08],
                    [0.08, -0.38]]
                    .map(([dx, dy]) => [x + dx * side * 0.8, 0.5 + dy * 0.8]), ['#fffbd0', '#ffd83d']);
            }
            for (const [x, y] of spread(Math.round(w * 12), w))
            {
                const down = 0.25 + (y + p.goes(0.7)) % 1 * 0.7;
                p.line([[x, down], [x - 0.02, down + 0.06]], 0.008, '#c9d4ff', {alpha: 0.5});
            }
        },
    },
};

const FUTURE = {
    starship: {
        ink: '#ffe9d2', accent: '#ff9a4a', shape: [0.34, 0.08, 0.08, 0.34], rim: null, mark: MARKS.rocket,
        gauge: 'blocks', weight: 600,
        art(p, w) {
            p.box(0, 0, w, 1, 0, '#0a0b14');
            for (const [x, y, i] of spread(12, w)) { // they fly past
                const long = w + 0.05, at = (x + long - p.goes(3 + i % 3) * long) % long - 0.05;
                if (p.time)
                    p.line([[at, y], [at + 0.05, y]], 0.008, WHITE, {alpha: 0.7});
                else
                    p.disc(x, y, 0.008, WHITE, {alpha: 0.7});
            }
            const lit = i => ({alpha: p.pulse(2.4, -i / 7, 0.4)});
            p.box(0, 0, 0.13, 0.44, 0, '#ff9a4a', lit(0));
            p.box(0, 0.47, 0.13, 0.2, 0, '#c98aff', lit(1));
            p.box(0, 0.7, 0.13, 0.3, 0, '#5ca8ff', lit(2));
            p.box(0, 0, w * 0.6, 0.09, 0, '#ff9a4a', lit(6));
            p.box(w * 0.62, 0, w * 0.4, 0.09, 0, '#ffcf8a', lit(5));
            p.box(0, 0.91, w * 0.36, 0.09, 0, '#5ca8ff', lit(3));
            p.box(w * 0.38, 0.91, w, 0.09, 0, '#c98aff', lit(4));
        },
    },
    spacestation: {
        ink: '#f0f5ff', accent: '#8ab8ff', shape: 0.3, rim: ['#f0f4fa', '#8d99ab'], mark: MARKS.planet, gauge: 'ring',
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#050818', '#141f4a']);
            for (const [x, y, i] of spread(Math.round(w * 22), w))
                p.disc(x, y, i % 4 ? 0.007 : 0.014, WHITE, {alpha: 0.85 * p.pulse(2.2, i * 0.29, 0.2)});
            p.disc(w * 0.5, 1.62 + w * 0.12, 0.8 + w * 0.12, ['#7cc4ff', '#1d5fc4']);
            p.disc(w * 0.5, 1.62 + w * 0.12, 0.83 + w * 0.12, '#9ad8ff', {line: 0.035, alpha: 0.4});
            const down = 0.02 * p.sway(4);
            p.disc(w - 0.17, 0.18 + down, 0.075, ['#ffe2b8', '#d9925c']);
            p.oval(w - 0.17, 0.18 + down, 0.125, 0.03 + 0.012 * p.sway(3), '#ffd9a0', {line: 0.014, turn: -0.06});
            p.stream(1, 4.5, (at, strong) => { // the station comes round
                p.at(at * w, 0.86 - Math.sin(at * Math.PI) * 0.12, {turn: 0.05 * (at - 0.5)}, () => {
                    p.box(-0.03, -0.015, 0.06, 0.03, 0.01, WHITE, {alpha: strong});
                    p.box(-0.1, -0.02, 0.06, 0.04, 0, '#8ab8ff', {alpha: strong});
                    p.box(0.04, -0.02, 0.06, 0.04, 0, '#8ab8ff', {alpha: strong});
                });
            });
        },
    },
    liquidchrome: {
        ink: '#1b2030', accent: '#5a3ff0', shape: 0.32, rim: [WHITE, '#6c7690'], mark: MARKS.drop, gauge: 'ring',
        light: true, weight: 800,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#f7f9ff', '#b9c2d9', '#eef1fb', '#98a3c0']);
            const [a, b] = [0.07 * p.sway(3), 0.07 * p.sway(2.3)];
            p.path(`M0 ${0.16 + b} Q${w * 0.25} ${0.02 + a} ${w * 0.5} 0.13 Q${w * 0.8} ${0.26 - a} ${w} ${0.06 + b} L${w} 0 L0 0 Z`,
                ['#8f7dff', '#c9e4ff'],
                {alpha: 0.75});
            p.path(`M0 ${0.86 - b} Q${w * 0.3} ${0.98 + a} ${w * 0.55} 0.87 Q${w * 0.8} ${0.77 - a} ${w} ${0.92 - b} L${w} 1 L0 1 Z`,
                ['#ffb8ec', '#7d8cff'],
                {alpha: 0.75});
            p.path(`M0.06 0.3 Q${w * 0.3} ${0.16 + a} ${w * 0.6} 0.24`, WHITE, {line: 0.035, alpha: 0.9});
            if (p.time)
                p.box(p.goes(3.4) * (w + 1) - 0.6, -0.2, 0.16, 1.4, 0, WHITE, {turn: 0.06, alpha: 0.5});
        },
    },
};

const CYBER = {
    neoncity: {
        ink: '#ffe3f6', accent: '#39e6ff', shape: 0.12, rim: '#ff3fa4', mark: MARKS.city, gauge: 'bar', weight: 600,
        veil: ['#12062e', 0.66],
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#170836', '#7a1f7a', '#ff5a8a']);
            p.disc(w / 2, 0.62, 0.36, ['#fff07a', '#ff3f8a']);
            for (let i = 0; i < 4; i++) {
                const down = p.goes(1.8), strong = i === 0 ? down : i === 3 ? 1 - down : 1;
                p.box(0, 0.62 + (i + down) * 0.07, w, 0.018 + (i + down) * 0.006, 0, '#5a1766',
                    {alpha: p.time ? strong : 1});
            }
            skyline(p, w, 0.96, '#140a2e', ['#39e6ff', '#ff5ab8', '#ffe27a']);
            p.box(0, 0.95, w, 0.05, 0, '#39e6ff', {alpha: 0.85 * p.flicker()});
            p.stream(3, 2.6,
                (at, strong, i) => p.line([[at * (w + 0.2) - 0.1, 0.12 + i * 0.09], [at * (w + 0.2), 0.12 + i * 0.09]],
                    0.014, ['#39e6ff',
                        '#ffe27a', '#ff5ab8'][i]));
        },
    },
    glitched: {
        ink: WHITE, accent: '#00f0ff', shape: 0.02, rim: null, mark: MARKS.glitch, gauge: 'blocks', font: 'Monospace',
        weight: 800, ghosts: ['#ff2a5a',
            '#00f0ff'],
        art(p, w) {
            p.box(0, 0, w, 1, 0, '#0c0d13');
            for (let y = 0; y < 1; y += 0.04)
                p.box(0, y, w, 0.014, 0, WHITE, {alpha: 0.05});
            for (const [x, y, wide, c] of [[0, 0.06, 0.4, '#ff2a5a'], [0.12, 0.12, 0.2, '#00f0ff'],
                [0.68, 0.09, 0.32, '#00f0ff'], [0.55, 0.15, 0.2, '#f5ee3d'],
                [0, 0.86, 0.24, '#f5ee3d'], [0.1, 0.92, 0.36, '#00f0ff'], [0.62, 0.88, 0.38, '#ff2a5a'],
                [0, 0.42, 0.05, '#ff2a5a'], [0.94, 0.55, 0.06,
                    '#00f0ff']]) {
                const jump = p.time && Math.floor(p.time * 8);
                const over = p.time ? ((jump * 37 + y * 100 * 13) % 17 - 8) / 60 * (jump % 5 < 3) : 0;
                p.box((x + over) * w, y, wide * w, 0.035, 0, c);
            }
            if (p.now(2.7, 0.14)) {
                p.box(0, 0.3, w, 0.1, 0, '#ff2a5a', {alpha: 0.5});
                p.box(0, 0.62, w, 0.07, 0, '#00f0ff', {alpha: 0.5});
            }
        },
    },
    streettech: {
        ink: '#101114', accent: '#d4141f', shape: 'cut', rim: '#101114', mark: MARKS.hazard, gauge: 'bar',
        font: 'Monospace', light: true, weight: 800,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#ffef3d', '#f5d400']);
            for (let x = -0.1 - 0.15 * (p.time && 1 - p.goes(1.1)); x < w; x += 0.15)
                p.shape([[x, 1], [x + 0.075, 1], [x + 0.175, 0.87], [x + 0.1, 0.87]], '#101114');
            p.box(w - 0.32, 0.06, 0.26 * (0.2 + 0.8 * p.fills(2.4)), 0.04, 0, '#101114');
            p.box(w - 0.18, 0.12, 0.12, 0.025, 0, '#101114');
            for (let i = 0; i < 4; i++)
                p.box(0.05, 0.42 + i * 0.07, 0.035, 0.035, 0,
                    i === (p.time ? Math.floor(p.goes(1.6) * 4) : 1) ? '#d4141f' : '#101114');
        },
    },
};

const SOLAR = {
    solargarden: {
        ink: '#1f4a2e', accent: '#e87a14', shape: 0.24, rim: '#5aa84a', mark: MARKS.sun, gauge: 'ring', light: true,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#fff3c4', '#d9f2c0']);
            p.at(w - 0.05, 0.05, {}, () => {
                for (let i = 0; i < 12; i++)
                    p.at(0, 0, {turn: i / 12 + p.goes(18)},
                        () => p.shape([[-0.03, -0.2], [0.03, -0.2], [0, -0.34 - 0.03 * p.sway(1.8)]], '#ffb52e'));
                p.disc(0, 0, 0.18, ['#ffe27a', '#ffb52e']);
            });
            p.path(`M0 0.9 Q${w * 0.3} 0.76 ${w * 0.6} 0.88 Q${w * 0.8} 0.95 ${w} 0.84 L${w} 1 L0 1 Z`,
                ['#6cc45c', '#3f9448']);
            for (const [x, turn] of [[0.06, 0.1], [0.12, 0.02], [w - 0.1, -0.08]])
                p.at(x, 0.9, {turn: turn + 0.025 * p.sway(2.2, x)},
                    () => p.path('M0 0 Q-0.08 -0.12 0 -0.24 Q0.08 -0.12 0 0 Z', ['#7cd06a', '#2f8a45']));
            for (const [x, c] of [[0.24, '#ff7a9a'], [w - 0.26, '#8a7dff']]) {
                p.round(5, 0.03).forEach(([dx, dy]) => p.disc(x + dx, 0.88 + dy, 0.02, c));
                p.disc(x, 0.88, 0.017, '#ffe27a');
            }
            p.stream(1, 5, at => { // a butterfly
                const x = at * (w + 0.2) - 0.1;
                const y = 0.74 + 0.08 * p.sway(1.4);
                const open = 0.02 + 0.03 * Math.abs(p.sway(0.4));
                p.oval(x - open / 2, y, open, 0.035, '#ff7a9a', {turn: -0.05});
                p.oval(x + open / 2, y, open, 0.035, '#ff7a9a', {turn: 0.05});
            });
        },
    },
    greenhouse: {
        ink: '#f4fff0', accent: '#ffd76b', shape: [0.45, 0.45, 0.06, 0.06], rim: ['#f4ead2', '#c9a15a'],
        mark: MARKS.leaf, gauge: 'bar',
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#3fa08a', '#14523f']);
            p.glow(w / 2, 0.2, 0.7, '#e9ffd0', 0.3);
            for (let x = w / 4; x < w - 0.01; x += w / 4)
                p.line([[x, 0], [x, 1]], 0.01, '#f4ead2', {alpha: 0.3});
            p.line([[0, 0.3], [w, 0.3]], 0.01, '#f4ead2', {alpha: 0.3});
            for (const [x, side] of [[0, 1], [w, -1]]) {
                for (const [y, far] of [[0.98, 0.3], [0.82, 0.24], [0.66, 0.18], [0.5, 0.13]]) {
                    const down = 0.045 * p.sway(2.4, y + x);
                    p.path(`M${x} ${y} Q${x + side * far * 0.4} ${y - 0.15} ${x + side * far} ${y - 0.1 + down} Q${x + side * far * 0.7} ${y + 0.03} ` +
                        `${x} ${y} Z`,
                        ['#8ee07a', '#2f9a55']);
                }
            }
            p.stream(8, 3.4, (at, strong, i) =>
                p.disc((i * 0.618 + 0.1) % 1 * w + 0.03 * p.sway(2, i / 4), 0.95 - at * 0.9, 0.012, '#fff6c0',
                    {alpha: strong * 0.9}));
        },
    },
    windvalley: {
        ink: '#17455c', accent: '#0f8f7a', shape: 0.2, rim: WHITE, mark: MARKS.turbine, gauge: 'marks', light: true,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#a8e2ff', '#f0fbff']);
            p.stream(3, 7,
                (at, strong, i) => p.oval(at * (w + 0.3) - 0.15, 0.1 + i * 0.12, 0.13, 0.035, WHITE,
                    {alpha: strong * 0.9}));
            p.path(`M0 0.88 Q${w * 0.35} 0.72 ${w * 0.65} 0.87 L${w} 0.78 L${w} 1 L0 1 Z`, ['#9fe08a', '#58b368']);
            for (const [x, y, r, turn] of [[0.14, 0.4, 0.17, 0.05], [w - 0.13, 0.32, 0.2, 0.2]]) {
                p.line([[x, y], [x, 0.9]], 0.022, WHITE);
                for (let i = 0; i < 3; i++)
                    p.at(x, y, {turn: turn + i / 3 + p.goes(3.5 + r * 5)}, () =>
                        p.path(`M-0.014 0 Q-0.03 ${-r * 0.5} 0 ${-r} Q0.02 ${-r * 0.4} 0.014 0 Z`, [WHITE, '#d2e4ee']));
                p.disc(x, y, 0.024, '#0f8f7a');
            }
        },
    },
};

export const THEMES = {...TECH, ...GAMES, ...WORK, ...EPIC, ...FUTURE, ...CYBER, ...SOLAR, ...PRIDE};
