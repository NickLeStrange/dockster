// SPDX-License-Identifier: GPL-2.0-or-later
//
// Large meters for the desktop (desktopMeters.js): from games and legends, from neon streets, and from greener days to
// come.

import {mix} from './colours.js';
import {name, own} from './meterLooks.js';

const WHITE = '#ffffff', MONO = 'Monospace', TURN = 2 * Math.PI;
const part = ({fraction}) => Math.min(1, Math.max(0, fraction ?? 0));
const light = colour => mix(colour, [255, 255, 255], 0.45);
const dark = colour => mix(colour, [0, 0, 0], 0.5);
const value = (p, {text}, x, y, w, h, colour = WHITE, options) =>
    p.text(text, x, y, w, h, colour, {like: '88%', ...options});

/** A picture of cells, one letter for the colour of each. */
const pixels = (p, rows, x, y, cell, colours) => rows.forEach((row, r) => [...row].forEach((letter, c) => {
    if (colours[letter])
        p.box(x + c * cell, y + r * cell, cell * 1.03, cell * 1.03, 0, colours[letter]);
}));
const HEART = ['.11.11.', '1w11111', '1111111', '.11111.', '..111..', '...1...'];
const MONSTER = ['h........h', 'hh.1111.hh', '.h111111h.', '.1ww11ww1.', '.1w1111w1.', '1111111111', '11tmtmtm11',
    '11mmmmmm11', '.11111111.'];

export const GAME_METERS = {
    /** What is still free is what is left of its health. */
    healthbar: {
        aspect: 2.1, size: 1.6,
        draw(p, meter) {
            const left = (1 - part(meter)) * 5;
            p.box(0.02, 0.02, 2.06, 0.96, 0, '#1d2b53');
            p.box(0.06, 0.06, 1.98, 0.88, 0, WHITE, {line: 0.03});
            name(p, meter, 0.17, 0.16, 0.6, 0.17, '#ffd83d', {left: true, font: MONO});
            value(p, meter, 1.42, 0.16, 0.5, 0.17, WHITE, {font: MONO});
            for (let i = 0; i < 5; i++) {
                const hop = p.now(2.4, 0.3, -i * 0.12) && i < left ? 0.04 : 0; // one after the other
                const x = 0.17 + i * 0.36;
                const draw = colours => pixels(p, HEART, x, 0.47 - hop, 0.047, colours);
                draw({1: '#3b4a7a', w: '#3b4a7a'});
                p.within(x, 0.4, Math.max(0, Math.min(1, left - i)) * 0.33, 0.5, 0,
                    () => draw({1: '#ff2a5a', w: '#ffc2d0'}));
            }
        },
    },
    bossbattle: {
        aspect: 1.9, size: 1.9,
        draw(p, meter) {
            const f = part(meter), colour = own(meter);
            p.box(0.02, 0.02, 1.86, 0.96, 0.03, ['#2a0f3d', '#0f0618']);
            p.box(0.02, 0.78, 1.86, 0.2, 0, ['#4a2a5e', '#2a1538']);
            p.glow(1.3, 0.55, 0.4, '#c93aff', 0.4);
            const step = Math.abs(p.sway(1.2));
            const strikes = p.time && Math.sin(Math.PI * Math.min(1, p.goes(2.4) * 4)); // out and back
            p.stream(1, 2.4, (at, strong) => p.disc(1 - at * 0.35, 0.62, 0.03, '#ffb03d', {alpha: strong}));
            pixels(p, MONSTER, 1.05, 0.345 - step * 0.026,
                0.053, {1: f > 0.9 ? '#ff5a5a' : '#a05cff', w: '#fff27a', h: '#ffb03d', t: WHITE, m: '#3a0f4a'});
            // The one who dares
            p.at(0.106 * strikes, step * -0.02, {}, () => {
                pixels(p, ['.hhh.', '.hss.', '.bbb.', 'sbbb.', '.b.b.'], 0.32, 0.53, 0.053,
                    {h: '#c98a3d', s: '#ffd9b0', b: '#3fa0ff'});
                p.line([[0.61, 0.7], [0.78 + 0.07 * strikes, 0.53 + 0.13 * strikes]], 0.03, '#e6f2ff');
                p.line([[0.61, 0.62], [0.69, 0.7]], 0.026, '#ffd15c');
            });
            name(p, meter, 0.12, 0.09, 0.6, 0.11, WHITE, {left: true, font: MONO});
            value(p, meter, 1.38, 0.09, 0.4, 0.11, WHITE, {font: MONO});
            p.box(0.11, 0.235, 1.68, 0.095, 0, WHITE);
            p.box(0.125, 0.25, 1.65, 0.065, 0, '#3a1420');
            p.box(0.125, 0.25, 1.65 * f, 0.065, 0, [light(colour), colour]);
        },
    },
    arcademachine: {
        aspect: 0.66, size: 3.4,
        draw(p, meter) {
            const f = part(meter), last = meter.history.slice(-9);
            p.shape([[0.06, 0.03], [0.6, 0.03], [0.6, 0.56], [0.64, 0.68], [0.6, 0.98], [0.06, 0.98], [0.02, 0.68],
                [0.06, 0.56]], ['#5a2ad0', '#28106b']);
            p.glint(() => p.box(0.09, 0.05, 0.48, 0.11, 0.015, ['#ffe27a', '#ff8a3d']), {seconds: 2.4, alpha: 0.9});
            name(p, meter, 0.13, 0.072, 0.4, 0.068, '#5a1050', {weight: 900});
            p.box(0.09, 0.18, 0.48, 0.37, 0.02, '#120a24');
            p.box(0.115, 0.205, 0.43, 0.32, 0.02, ['#0b1a3d', '#05091c']);
            for (let i = 0; i < 9; i++) {
                const v = (last[last.length - 9 + i] ?? 0) + (p.time && 0.16 * p.sway(1, i * 0.37));
                for (let k = 0; k < Math.round(v * 6); k++)
                    p.box(0.135 + i * 0.044, 0.49 - k * 0.028, 0.036, 0.021, 0,
                        k > 4 ? '#ff4f7a' : k > 2 ? '#ffd83d' : '#39e6ff');
            }
            value(p, meter, 0.2, 0.222, 0.26, 0.08, WHITE, {font: MONO});
            p.shape([[0.06, 0.58], [0.6, 0.58], [0.64, 0.69], [0.02, 0.69]], ['#2b2f42', '#14161f']);
            p.at(0.2, 0.64, {turn: -0.07 + f * 0.14 + 0.05 * p.sway(0.9)}, () => {
                p.line([[0, 0], [0, -0.075]], 0.016, '#c9d2df');
                p.disc(0, -0.085, 0.028, '#ff3b5c');
            });
            ['#39e6ff', '#ffd83d',
                '#7dff8a'].forEach((c, i) => p.oval(0.36 + i * 0.075, 0.635 + (p.now(0.9, 0.25, i / 3) ? 0.006 : 0),
                    0.025, 0.016,
                p.now(0.9, 0.25, i / 3) ? WHITE : c));
            p.box(0.24, 0.76, 0.18, 0.14, 0.01, '#14092e');
            for (const x of [0.28, 0.36])
                p.box(x, 0.79, 0.02, 0.05, 0.005, '#ffb52e');
        },
    },
    levelup: {
        aspect: 2.2, size: 1.5,
        draw(p, meter) {
            const f = part(meter), colour = own(meter), level = Math.floor(f * 10);
            p.box(0.35, 0.2, 1.81, 0.62, [0.04, 0.2, 0.04, 0.04], ['#2b3352', '#161b30']);
            name(p, meter, 0.95, 0.29, 0.6, 0.14, WHITE, {left: true});
            value(p, meter, 1.62, 0.28, 0.42, 0.16, light(colour));
            p.box(0.9, 0.56, 1.16, 0.13, 0.065, '#0b0e1c');
            p.glint(() => p.box(0.9, 0.56, Math.max(0.13, 1.16 * f), 0.13, 0.065, [light(colour), colour]),
                {seconds: 2.2, alpha: 0.9});
            for (let i = 1; i < 10; i++)
                p.line([[0.9 + i * 0.116, 0.57], [0.9 + i * 0.116, 0.68]], 0.007, '#0b0e1c', {alpha: 0.7});
            p.stream(6, 1.8,
                (at, strong, i) => p.star(0.45 + Math.sin(i * 3.9) * (0.3 + at * 0.2), 0.8 - at * 0.8, 0.03, '#ffe27a',
                    {points: 4, inner: 0.3,
                        alpha: strong}));
            p.turning(0.45, 0.5, 14, () => p.star(0.45, 0.5, 0.46, ['#fff0b3', '#d9922a'], {points: 6, inner: 0.84}));
            p.star(0.45, 0.5, 0.39, [light(colour), dark(colour)], {points: 6, inner: 0.84});
            p.text(level, 0.26, 0.3, 0.38, 0.38, WHITE, {like: '8', weight: 900});
            for (const x of [0.31, 0.45, 0.59])
                p.star(x, x === 0.45 ? 0.79 : 0.74, 0.055 + 0.012 * p.sway(1.4, -x), '#ffe27a');
        },
    },
    /** They pile up to where it is. */
    fallingblocks: {
        aspect: 0.8, size: 3,
        draw(p, meter) {
            const lit = Math.round(part(meter) * 14);
            const hues = ['#ff5a6b', '#ffb52e', '#ffe95c', '#5be08a', '#4ab8ff', '#b07aff'];
            p.box(0.02, 0.02, 0.76, 0.96, 0.03, ['#2a2f4a', '#14172a']);
            p.box(0.06, 0.19, 0.5, 0.75, 0.01, '#080a16');
            const block = (x, y, c, alpha = 1) => {
                p.box(0.067 + x * 0.0608, 0.885 - y * 0.0525, 0.057, 0.049, 0.008, c, {alpha});
                p.box(0.075 + x * 0.0608, 0.892 - y * 0.0525, 0.041, 0.012, 0.004, WHITE, {alpha: 0.4 * alpha});
            };
            for (let y = 0; y < lit; y++) {
                for (let x = 0; x < 8; x++) {
                    if ((x * 5 + y * 3) % 8 !== 7 || y < lit - 2)
                        block(x, y, hues[(Math.floor((x + y * 3) / 3) + y) % 6]);
                }
            }
            if (lit < 11)
            {
                const [far, strong] = p.passing(3.4);
                const down = far * (11 - lit);
                const over = 1.5 * p.sway(4.4); // it falls
                [[3, 12], [4, 12], [5, 12],
                    [4, 11]].forEach(([x, y]) => block(x + over, y - down, '#b07aff', p.time ? strong : 1));
            }
            name(p, meter, 0.07, 0.07, 0.3, 0.08, WHITE, {left: true, font: MONO});
            value(p, meter, 0.45, 0.065, 0.29, 0.09, '#ffe95c', {font: MONO});
            p.box(0.595, 0.22, 0.15, 0.16, 0.01, '#080a16');
            for (const [x, y] of [[0.63, 0.26], [0.67, 0.26], [0.67, 0.3], [0.67, 0.34]])
                p.box(x, y - 0.012, 0.037, 0.037, 0.005, '#ffb52e');
        },
    },

    // ---- Legends ----
    manapotion: {
        aspect: 0.8, size: 2.9,
        draw(p, meter) {
            const f = part(meter), colour = own(meter), y = 0.89 - f * 0.55;
            const flask =
                'M0.32 0.1 L0.48 0.1 L0.48 0.31 C0.66 0.36 0.76 0.5 0.76 0.63 C0.76 0.82 0.6 0.94 0.4 0.94 C0.2 0.94 0.04 0.82 0.04 0.63 ' +
                'C0.04 0.5 0.14 0.36 0.32 0.31 Z';
            p.glow(0.4, 0.62, 0.4, colour, 0.5);
            p.path(flask, ['#dcecff', '#8fa8d9'], {alpha: 0.35});
            p.clipped(() => p.trace(flask), () => {
                const wave = p.time ? 0.05 * p.sway(1.8) : 0.04;
                p.path(`M0 ${y} Q0.2 ${y - wave} 0.4 ${y} Q0.6 ${y + wave} 0.8 ${y} L0.8 1 L0 1 Z`,
                    [light(colour), dark(colour)]);
                for (const [x, up, r] of [[0.2, 0.2, 0.025], [0.55, 0.33, 0.035], [0.35, 0.45, 0.02],
                    [0.62, 0.12, 0.02], [0.44, 0.72, 0.026], [0.27, 0.86,
                        0.018]])
                    p.disc(x + 0.02 * p.sway(1.6, up), 0.93 - (up + p.goes(3)) % 1 * f * 0.55, r, WHITE, {alpha: 0.45});
            });
            p.path(flask, WHITE, {line: 0.018, alpha: 0.85});
            p.path('M0.12 0.62 C0.12 0.52 0.18 0.45 0.25 0.41', WHITE, {line: 0.03, alpha: 0.7});
            p.box(0.33, 0.01, 0.14, 0.11, 0.02, ['#c98a4c', '#7a4a22']);
            p.box(0.29, 0.1, 0.22, 0.045, 0.02, '#ffd98a');
            value(p, meter, 0.24, 0.56, 0.32, 0.13);
            name(p, meter, 0.29, 0.73, 0.22, 0.06, WHITE, {font: 'Serif'});
        },
    },
    /** The runes light up along the blade. */
    enchantedsword: {
        aspect: 2.8, size: 1.2,
        draw(p, meter, ink) {
            const f = part(meter);
            const colour = own(meter);
            const blade = [[0.66, 0.36], [2.5, 0.36], [2.76, 0.5], [2.5, 0.64], [0.66, 0.64]];
            if (f > 0.01)
                p.line([[0.72, 0.5], [0.72 + 1.95 * f, 0.5]], 0.42, colour, {alpha: 0.28});
            p.shape(blade, ['#f4f8ff', '#8d9bb5']);
            p.shape([[0.66, 0.5], [2.76, 0.5], [2.5, 0.64], [0.66, 0.64]], '#6b7896', {alpha: 0.45});
            p.clipped(() => blade.forEach(point => p.cr.lineTo(...point)),
                () => p.time && p.box(0.3 + p.goes(2.8) * 3, 0.2, 0.2, 0.6, 0, WHITE,
                    {turn: 0.08, alpha: 0.6}));
            p.stream(Math.ceil(f * 10), 1.6,
                (at, strong, i) => p.disc(0.8 + i * 0.618 % 1 * 1.9 * f, 0.5 - at * 0.42, 0.016, light(colour),
                    {alpha: strong}));
            for (let i = 0; i < 10; i++) {
                const x = 0.84 + i * 0.17, lit = f > i / 10, c = lit ? colour : '#7886a3';
                if (lit)
                    p.glow(x, 0.5, 0.11, colour, 0.8 * p.pulse(1.6, -i / 10, 0.3));
                p.line([[[-0.03, 0.07], [-0.03, -0.07], [0.04, -0.02], [-0.03, 0.02]],
                    [[-0.04, -0.07], [0.04, 0.07], [0.04, -0.07], [-0.04, 0.07]],
                    [[-0.04, 0.07], [0, -0.07], [0.04, 0.07]]][i % 3].map(([dx, dy]) => [x + dx, 0.5 + dy]), 0.022, c);
            }
            p.box(0.14, 0.43, 0.46, 0.14, 0.04, ['#8a4a2a', '#4a2412']);
            for (const x of [0.22, 0.32, 0.42, 0.52])
                p.line([[x, 0.43], [x - 0.04, 0.57]], 0.016, '#d9a868');
            p.box(0.57, 0.14, 0.11, 0.72, 0.05, ['#ffe9a8', '#b5802a']);
            p.disc(0.1, 0.5, 0.09, ['#ffe9a8', '#b5802a']);
            p.disc(0.1, 0.5, 0.045, colour);
            p.text(`${meter.name} ${meter.text}`, 0.8, 0.75, 1.5, 0.2, ink,
                {left: true, font: 'Serif', like: 'DISK 88%'});
        },
    },
    volcano: {
        aspect: 1.5, size: 2.2,
        draw(p, meter) {
            const f = part(meter);
            p.within(0.02, 0.02, 1.46, 0.96, 0.08, () => {
                p.box(0, 0, 1.5, 1, 0, ['#1f1433', '#7a2a3a']);
                p.glow(0.75, 0.42, 0.3 + f * 0.45, '#ff7a1e', 0.35 + f * 0.45);
                p.stream(Math.round(f * 22), 1.8, (at, strong, i) => {
                    const side = (i * 0.618 % 1 - 0.5) * 2;
                    p.disc(0.75 + side * at * 0.5, 0.42 - Math.sin(at * 2.6) * (0.12 + 0.3 * f), 0.01 + i % 3 * 0.006,
                        i % 2 ? '#ffd15c' : '#ff7a3d',
                        {alpha: strong});
                });
                for (let i = 0; i < (p.time ? 0 : Math.round(f * 26)); i++) {
                    const side = (i * 0.618 % 1 - 0.5) * 2;
                    const high = (0.15 + i * 0.377 % 0.8) * f * 0.45;
                    p.disc(0.75 + side * (0.08 + high * 0.9), 0.42 - high + side * side * 0.1, 0.01 + i % 3 * 0.006,
                        i % 2 ? '#ffd15c' : '#ff7a3d');
                }
                if (f > 0.05)
                    p.path(`M0.67 0.45 Q0.72 ${0.42 - f * 0.25} ${0.75 + 0.03 * p.sway(0.6)} ${0.42 - f * (0.38 + 0.06 * p.sway(0.37))} Q0.78 ` +
                        `${0.42 - f * 0.25} 0.83 0.45 Z`, ['#fff0a8', '#ff6a1e']);
                p.path('M0.05 1 C0.35 0.9 0.5 0.62 0.62 0.42 Q0.75 0.47 0.88 0.42 C1 0.62 1.15 0.9 1.45 1 Z',
                    ['#5a3a44', '#2a1a24']);
                p.oval(0.75, 0.43, 0.125, 0.028, '#ffb03d');
                for (const [x, bend, long] of [[0.7, -0.06, 0.55], [0.78, 0.05, 0.42], [0.84, 0.16, 0.5]]) {
                    const down = long * f;
                    p.path(`M${x} 0.44 Q${x + bend * 0.3} ${0.44 + down * 0.5} ${x + bend * 1.4} ${0.44 + down}`,
                        '#ff8a2b',
                        {line: 0.035 + 0.008 * p.sway(1.3, x)});
                }
            });
            p.box(0.49, 0.75, 0.52, 0.17, 0.05, '#1a0f16', {alpha: 0.75});
            p.text(`${meter.name} ${meter.text}`, 0.53, 0.785, 0.44, 0.1, '#ffe9c2', {like: 'DISK 88%'});
        },
    },
    crystalball: {
        aspect: 0.9, size: 2.7,
        draw(p, meter) {
            const f = part(meter), colour = own(meter);
            p.path('M0.2 0.76 L0.7 0.76 Q0.72 0.86 0.84 0.96 L0.06 0.96 Q0.18 0.86 0.2 0.76 Z', ['#f0c66a', '#8a5a1c']);
            for (const x of [0.28, 0.45, 0.62])
                p.disc(x, 0.88, 0.026, colour);
            p.glow(0.45, 0.42, 0.45, colour, 0.35 + f * 0.4);
            p.disc(0.45, 0.42, 0.38, [mix(own(meter), [20, 10, 50], 0.55), '#150a2e']);
            p.within(0.07, 0.04, 0.76, 0.76, 0.38, () => {
                for (let i = 0; i < 6; i++) {
                    const y = 0.8 - i * 0.1 * (0.3 + f) + 0.03 * p.sway(3.1, i / 6);
                    const a = 0.12 * p.sway(2.6, i / 5);
                    p.path(`M0 ${y} C0.2 ${y - 0.15 + a} 0.4 ${y + 0.1 - a} 0.55 ${y - 0.04} C0.7 ${y - 0.14 + a} 0.8 ${y - a} 0.95 ${y - 0.08}`,
                        i % 2 ? WHITE : light(colour),
                        {line: 0.05, alpha: 0.17});
                }
                for (let i = 0; i < 12; i++)
                    p.star(0.12 + i * 0.618 % 0.68, 0.1 + i * 0.377 % 0.66,
                        (p.time ? 0.035 : 0.018) * p.pulse(1.9, i * 0.29, 0.1), WHITE,
                        {points: 4, inner: 0.3, alpha: 0.8});
            });
            p.disc(0.45, 0.42, 0.37, WHITE, {line: 0.012, alpha: 0.5});
            p.oval(0.28, 0.22, 0.09, 0.045, WHITE, {turn: -0.12, alpha: 0.6});
            value(p, meter, 0.27, 0.35, 0.36, 0.15, WHITE, {font: 'Serif'});
            name(p, meter, 0.33, 0.55, 0.24, 0.065, WHITE, {font: 'Serif', alpha: 0.85});
        },
    },

    // ---- Neon streets ----
    neonring: {
        size: 2.4,
        draw(p, meter) {
            const f = part(meter), pink = '#ff3fa4', blue = '#39e6ff';
            p.box(0.02, 0.02, 0.96, 0.96, 0.12, ['#1a0b33', '#0b0618']);
            for (const [r, from, to, c] of [[0.39, 0, 1, '#4a2a6b'], [0.39, 0, f, pink], [0.31, 0.5, 0.5 + f, blue]]) {
                if (to - from < 0.005)
                    continue;
                if (c !== '#4a2a6b') {
                    p.arc(0.5, 0.5, r, from, to, 0.1, c, {alpha: 0.18});
                    p.arc(0.5, 0.5, r, from, to, 0.06, c, {alpha: 0.35 * p.flicker(r)});
                    if (p.time) { // a light runs along it
                        const [at, strong] = p.passing(2.4), on = from + (to - from) * at;
                        p.disc(0.5 + Math.sin(on * TURN) * r, 0.5 - Math.cos(on * TURN) * r, 0.032, WHITE,
                            {alpha: strong});
                    }
                }
                p.arc(0.5, 0.5, r, from, to, 0.02,
                    c === '#4a2a6b' ? c : mix([255, 255, 255], c === pink ? [255, 63, 164] : [57, 230, 255], 0.55));
            }
            p.glow(0.5, 0.5, 0.26, own(meter), 0.35);
            value(p, meter, 0.33, 0.405, 0.34, 0.14, '#ffe3f6', {weight: 400});
            name(p, meter, 0.39, 0.59, 0.22, 0.06, blue, {weight: 400});
        },
    },
    brokensignal: {
        aspect: 1.8, size: 1.8,
        draw(p, meter) {
            const f = part(meter);
            const red = '#ff2a5a';
            const blue = '#00f0ff';
            const text = {font: MONO, weight: 800};
            p.box(0.02, 0.02, 1.76, 0.96, 0.02, '#0a0b11');
            p.within(0.02, 0.02, 1.76, 0.96, 0.02, () => {
                for (let y = 0; y < 1; y += 0.035)
                    p.box(0, y, 1.8, 0.012, 0, WHITE, {alpha: 0.05});
                meter.history.slice(-14).forEach((v, i) =>
                    p.box((i * 0.311 + (p.time && Math.floor(p.time * 7 + i * 0.4) * 0.47)) % 1.6, 0.04 + i * 0.067,
                        0.06 + v * 0.42, 0.024, 0,
                        [red, blue, '#f5ee3d'][i % 3],
                    {alpha: 0.25 + v * 0.5}));
            });
            p.box(0.3, 0.2, 1.2, 0.44, 0, '#0a0b11', {alpha: 0.82});
            for (const [dx, c] of [[-0.022, red], [0.022, blue], [0, WHITE]])
                value(p, meter, 0.4 + dx * (0.6 + f) * (p.now(2.1, 0.3) ? 3 : 1), 0.26 + (p.now(2.1, 0.12) ? 0.03 : 0),
                    1, 0.32, c, text);
            p.box(0.12, 0.76, 1.56, 0.12, 0, '#0a0b11');
            for (let i = 0; i < 24; i++)
                p.box(0.14 + i * 0.064, 0.785 + (i % 7 === 3 ? 0.012 : 0), 0.048, 0.07, 0,
                    i / 24 < f ? own(meter) : '#2a2d3a',
                    {alpha: i / 24 < f && p.now(0.9, 0.12, i * 0.43) ? 0.3 : 1});
            name(p, meter, 0.12, 0.08, 0.4, 0.09, '#f5ee3d', {left: true, ...text});
        },
    },
    /** One house for each of the last moments, as high as it was busy. */
    neonskyline: {
        aspect: 2.2, size: 1.8,
        draw(p, meter) {
            const last = meter.history.slice(-14);
            const hues = ['#39e6ff', '#ff5ab8', '#ffe27a', '#a06bff'];
            p.within(0.02, 0.02, 2.16, 0.96, 0.08, () => {
                p.box(0, 0, 2.2, 1, 0, ['#0d0628', '#4a1266', '#ff4f8a']);
                p.disc(1.1, 0.6, 0.33, ['#fff07a', '#ff3f8a']);
                for (let i = 0; i < 14; i++) {
                    const v = last[last.length - 14 + i] ?? 0;
                    const high = 0.1 + v * 0.5 + (p.time && 0.025 * p.sway(1.8, i * 0.13));
                    const x = 0.05 + i * 0.151;
                    const c = hues[i % 4];
                    p.box(x, 0.86 - high, 0.135, high + 0.02, 0, '#120830');
                    p.line([[x, 0.86], [x, 0.86 - high], [x + 0.135, 0.86 - high], [x + 0.135, 0.86]], 0.01, c);
                    for (let k = 0; k < Math.floor(high / 0.06) * 3 - 3; k++) {
                        if ((k * 7 + i * 3) % 4 && !p.now(5, 1.2, (k * 5 + i * 3) % 13 / 13))
                            p.box(x + 0.02 + k % 3 * 0.037, 0.885 - high + Math.floor(k / 3) * 0.06, 0.022, 0.03, 0, c,
                                {alpha: 0.8});
                    }
                }
                p.box(0, 0.86, 2.2, 0.14, 0, ['#2a0f4a', '#0d0628']);
                p.line([[0, 0.86], [2.2, 0.86]], 0.014, '#39e6ff');
                p.stream(5, 2.8, (at, strong, i) => {
                    const x = i % 2 ? 2.2 - at * 2.2 : at * 2.2;
                    p.line([[x, 0.91 + i % 2 * 0.035], [x + 0.12, 0.91 + i % 2 * 0.035]], 0.012, hues[i % 4],
                        {alpha: strong});
                });
            });
            name(p, meter, 0.12, 0.08, 0.6, 0.11, '#39e6ff', {left: true});
            value(p, meter, 1.62, 0.07, 0.46, 0.15, '#ffe3f6');
        },
    },

    // ---- Greener days ----
    /** The sun stands as high as it is busy, and as many panels catch it. */
    solarpanels: {
        aspect: 1.7, size: 2.1,
        draw(p, meter) {
            const f = part(meter);
            const turn = (-0.21 + 0.42 * f) * TURN;
            const [x, y] = [0.85 + Math.sin(turn) * 0.68, 0.78 - Math.cos(turn) * 0.56];
            p.within(0.02, 0.02, 1.66, 0.96, 0.12, () => {
                p.box(0, 0, 1.7, 1, 0, ['#7cc8f5', '#fff0c2']);
                p.glow(x, y, 0.35, '#ffd15c', 0.8);
                for (let i = 0; i < 12; i++)
                    p.at(x, y, {turn: i / 12 + p.goes(16)},
                        () => p.line([[0, -0.125], [0, -0.16 - 0.015 * p.sway(1.8)]], 0.018, '#ffb52e'));
                p.stream(3, 12,
                    (at, strong, i) => p.oval(at * 2 - 0.15, 0.14 + i * 0.1, 0.13, 0.03, WHITE, {alpha: strong * 0.8}));
                p.disc(x, y, 0.1, ['#fff0a0', '#ffb52e']);
                p.path('M0 0.72 Q0.45 0.56 0.9 0.7 Q1.3 0.8 1.7 0.64 L1.7 1 L0 1 Z', ['#8fd66b', '#3f9448']);
                for (let i = 0; i < 4; i++) {
                    const px = 0.13 + i * 0.38, lit = f > i / 4;
                    p.line([[px + 0.17, 0.86], [px + 0.17, 0.95]], 0.025, '#5d6a7e');
                    p.shape([[px + 0.05, 0.66], [px + 0.35, 0.66], [px + 0.3, 0.88], [px, 0.88]],
                        lit ? ['#5ab8ff', '#1d4fb8'] : ['#4a5878', '#2a3450']);
                    if (lit && p.time) { // the sun in it
                        const on = p.goes(2.6, -i * 0.15) * 0.26;
                        p.shape([[px + 0.05 + on, 0.66], [px + 0.09 + on, 0.66], [px + 0.04 + on, 0.88],
                            [px + on, 0.88]], WHITE,
                            {alpha: 0.55 * Math.min(1, on * 23, (0.26 - on) * 23)});
                    }
                    p.line([[px + 0.025, 0.77], [px + 0.325, 0.77]], 0.008, WHITE, {alpha: 0.6});
                    for (const k of [0.1, 0.2])
                        p.line([[px + 0.05 + k, 0.66], [px + k, 0.88]], 0.008, WHITE, {alpha: 0.6});
                }
            });
            p.box(0.5, 0.31, 0.7, 0.25, 0.08, WHITE, {alpha: 0.72});
            value(p, meter, 0.86, 0.36, 0.3, 0.14, '#1f4a2e');
            name(p, meter, 0.55, 0.385, 0.27, 0.1, '#1f4a2e', {tight: true});
        },
    },
    /** Leaf by leaf it fills, and it flowers at the end. */
    treeoflife: {
        size: 2.7,
        draw(p, meter, ink) {
            const f = part(meter), full = Math.round(f * 46);
            p.oval(0.5, 0.88, 0.4, 0.07, ['#8fd66b', '#3f9448']);
            p.path('M0.42 0.88 Q0.47 0.7 0.46 0.52 L0.54 0.52 Q0.53 0.7 0.59 0.88 Q0.5 0.85 0.42 0.88 Z',
                ['#a8703a', '#6b4020']);
            for (const [dx, dy] of [[-0.25, -0.13], [0.26, -0.15], [-0.12, -0.26], [0.13, -0.27]])
                p.path(`M0.5 0.6 Q${0.5 + dx * 0.4} ${0.55 + dy * 0.2} ${0.5 + dx} ${0.55 + dy}`, '#8a5a2b',
                    {line: 0.028});
            for (let i = 0; i < 46; i++) {
                const far = Math.sqrt((i + 0.5) / 46);
                const turn = i * 0.618;
                const x = 0.5 + Math.sin(turn * TURN) * far * 0.42;
                const y = 0.32 - Math.cos(turn * TURN) * far * 0.28;
                const leaf = 'M0 0.05 Q-0.05 0 0 -0.055 Q0.05 0 0 0.05 Z', lit = i < full;
                p.at(x + 0.012 * p.sway(2.6, y), y, {turn: turn + 0.2 + 0.035 * p.sway(1.7, i * 0.29)}, () =>
                    p.path(leaf, lit ? ['#5cc46f', '#a5dc5a', '#2f9a55'][i % 3] : ink, {alpha: lit ? 1 : 0.16}));
                if (f > 0.75 && i % 5 === 0)
                    p.star(x, y, 0.028, '#ff9abf', {points: 5, inner: 0.6});
            }
            p.stream(Math.ceil(f * 4), 4,
                (at, strong, i) => p.at(0.2 + i * 0.2 + 0.05 * p.sway(1.9, i / 4), 0.42 + at * 0.44,
                    {turn: at + i * 0.3}, () =>
                        p.path('M0 0.04 Q-0.04 0 0 -0.045 Q0.04 0 0 0.04 Z', '#a5dc5a', {alpha: strong})));
            p.box(0.31, 0.25, 0.38, 0.15, 0.06, '#143d1c', {alpha: 0.72});
            value(p, meter, 0.35, 0.272, 0.3, 0.1);
            name(p, meter, 0.36, 0.935, 0.28, 0.06, ink);
        },
    },
    windpower: {
        aspect: 1.2, size: 2.5,
        draw(p, meter) {
            const f = part(meter);
            const turned = p.time ? p.goes(6 - 4.4 * f) : meter.history.reduce((sum, v) => sum + v, 0) * 0.29;
            p.within(0.02, 0.02, 1.16, 0.96, 0.12, () => {
                p.box(0, 0, 1.2, 1, 0, ['#8ad4ff', '#f2fbff']);
                for (let i = 0; i < Math.ceil(f * 5); i++) {
                    const y = 0.16 + i * 0.13;
                    const x = p.time ? (i * 0.29 + p.goes(4) * 1.7) % 1.7 - 0.45 : i * 0.29 % 0.7;
                    p.path(`M${x} ${y} Q${x + 0.15} ${y - 0.05} ${x + 0.28} ${y} Q${x + 0.4} ${y + 0.04} ${x + 0.42} ${y - 0.02}`,
                        WHITE, {line: 0.018,
                            alpha: 0.9});
                }
                p.path('M0 0.84 Q0.4 0.7 0.75 0.82 Q1 0.9 1.2 0.8 L1.2 1 L0 1 Z', ['#a5dc7a', '#4fae5a']);
                for (const [x, y, r] of [[0.26, 0.5, 0.2], [0.76, 0.36, 0.31]]) {
                    p.shape([[x - 0.012, y], [x + 0.012, y], [x + 0.022, 0.86], [x - 0.022, 0.86]], [WHITE, '#c2d4de']);
                    for (let i = 0; i < 3; i++) {
                        p.at(x, y, {turn: turned + i / 3 + r},
                            () => p.path(`M${-r * 0.06} 0 Q${-r * 0.16} ${-r * 0.4} 0 ${-r} Q${r * 0.07} ${-r * 0.4} ${r * 0.06} 0 Z`,
                            [WHITE, '#d2e4ee']));
                    }
                    p.disc(x, y, r * 0.11, own(meter));
                }
            });
            p.box(0.08, 0.8, 0.62, 0.14, 0.07, '#17455c', {alpha: 0.85});
            p.text(`${meter.name} ${meter.text}`, 0.13, 0.828, 0.52, 0.085, WHITE, {like: 'DISK 88%'});
        },
    },
};
