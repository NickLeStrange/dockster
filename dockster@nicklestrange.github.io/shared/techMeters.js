// SPDX-License-Identifier: GPL-2.0-or-later
//
// Large meters for the desktop (desktopMeters.js): technical ones, those for work, and those of the future.

import {mix} from './colours.js';
import {name, own, wavy} from './meterLooks.js';

const WHITE = '#ffffff', MONO = 'Monospace', TURN = 2 * Math.PI;
const part = ({fraction}) => Math.min(1, Math.max(0, fraction ?? 0));
const light = colour => mix(colour, [255, 255, 255], 0.45);
const dark = colour => mix(colour, [0, 0, 0], 0.55);
const value = (p, {text}, x, y, w, h, colour = WHITE, options) =>
    p.text(text, x, y, w, h, colour, {like: '88%', ...options});
const way = (turn, far) => [Math.sin(turn * TURN) * far, -Math.cos(turn * TURN) * far];
/** The newest `count` of the values there were, the last at the end; 0 where there is none yet. */
const latest = ({history}, count) => Array.from({length: count}, (_v, i) => history[history.length - count + i] ?? 0);

export const TECH_METERS = {
    /** More of it lights up as it works harder. */
    processor: {
        size: 2.3,
        draw(p, meter) {
            const f = part(meter), colour = own(meter);
            p.box(0.02, 0.02, 0.96, 0.96, 0.06, ['#0f3b2c', '#071f17']);
            for (let i = 0; i < 9; i++) {
                const at = 0.26 + i * 0.06, lit = f > i / 9;
                for (const [from, to] of [[[at, 0.05], [at, 0.2]], [[at, 0.95], [at, 0.8]], [[0.05, at], [0.2, at]],
                    [[0.95, at], [0.8, at]]]) {
                    p.line([from, to], 0.018, lit ? colour : '#2c6b52');
                    p.disc(...from, 0.016, lit ? light(colour) : '#c9a94a');
                    if (lit && p.time) { // what goes in and out
                        const on = p.goes(0.9, i * 0.29);
                        p.disc(from[0] + (to[0] - from[0]) * on, from[1] + (to[1] - from[1]) * on, 0.015, WHITE);
                    }
                }
            }
            p.box(0.19, 0.19, 0.62, 0.62, 0.04, ['#d3dae6', '#8a95a8']);
            p.box(0.23, 0.23, 0.54, 0.54, 0.03, ['#2a2f3d', '#12151d']);
            p.within(0.23, 0.23, 0.54, 0.54, 0.03, () => p.glow(0.5, 0.5, 0.36, colour, 0.15 + f * 0.6));
            p.shape([[0.255, 0.255], [0.3, 0.255], [0.255, 0.3]], '#ffd15c');
            name(p, meter, 0.33, 0.32, 0.34, 0.08, WHITE, {alpha: 0.8});
            value(p, meter, 0.3, 0.46, 0.4, 0.17);
        },
    },
    terminal: {
        aspect: 1.7, size: 2,
        draw(p, meter) {
            const f = part(meter), text = {font: MONO, left: true}, full = Math.round(f * 18);
            p.box(0.02, 0.02, 1.66, 0.96, 0.07, '#0b0f0c');
            p.box(0.02, 0.02, 1.66, 0.13, [0.07, 0.07, 0, 0], '#2a312c');
            ['#ff6b61', '#ffd15c', '#4fe08a'].forEach((c, i) => p.disc(0.1 + i * 0.07, 0.085, 0.023, c));
            p.text(`$ watch ${meter.name.toLowerCase()}`, 0.1, 0.22, 1.2, 0.085, '#6be58c',
                {...text, like: '$ watch disk'});
            value(p, meter, 0.1, 0.37, 0.8, 0.22, '#d9ffe2', text);
            for (let i = 0; i < 18; i++)
                p.box(0.1 + i * 0.082, 0.66, 0.064, 0.1, 0, i < full ? own(meter) : '#1f2a22',
                    {alpha: i < full ? p.pulse(1.8, -i / 18, 0.5) : 1});
            p.text('$', 0.1, 0.83, 0.06, 0.085, '#6be58c', text);
            const typed = p.time ? `${meter.name.toLowerCase()} --live`.slice(0, Math.floor(p.fills(5) * 16)) : '';
            if (typed)
                p.text(typed, 0.2, 0.83, typed.length * 0.055, 0.085, '#6be58c', text);
            p.box(0.2 + typed.length * 0.058, 0.825, 0.055, 0.095, 0, '#6be58c', {alpha: p.now(1, 0.5) ? 0.1 : 1});
        },
    },
    serverrack: {
        aspect: 0.85, size: 2.7,
        draw(p, meter) {
            const f = part(meter), colour = own(meter), last = latest(meter, 6);
            p.box(0.04, 0.02, 0.77, 0.94, 0.03, ['#3a4152', '#1b1f2a']);
            for (const x of [0.1, 0.65])
                p.box(x, 0.95, 0.1, 0.04, 0.01, '#12151d');
            p.box(0.09, 0.06, 0.67, 0.17, 0.02, '#080b12');
            name(p, meter, 0.12, 0.1, 0.24, 0.09, WHITE, {left: true, alpha: 0.8});
            value(p, meter, 0.44, 0.09, 0.29, 0.11, colour, {font: MONO});
            for (let i = 0; i < 6; i++) {
                const y = 0.255 + i * 0.113, busy = f > (5 - i) / 6;
                p.box(0.09, y, 0.67, 0.1, 0.012, ['#525c72', '#343b4c']);
                for (let k = 0; k < 7; k++)
                    p.box(0.115 + k * 0.045, y + 0.022, 0.028, 0.056, 0.008, '#1a1e29');
                p.box(0.45, y + 0.035, 0.18, 0.03, 0.01, '#12151d');
                p.box(0.45, y + 0.035, Math.max(0.02, 0.18 * Math.min(1, last[i] + 0.12 * p.sway(1.1, i * 0.37))), 0.03,
                    0.01, colour, {alpha: 0.8});
                const blinks = p.now(1.1, 0.35, i * 0.31);
                if (busy && !blinks)
                    p.glow(0.7, y + 0.05, 0.05, '#4fe08a', 0.8);
                p.disc(0.7, y + 0.05, 0.016, busy && !blinks ? '#7dffb0' : '#1f4a35');
            }
        },
    },
    ledmatrix: {
        aspect: 1.9, size: 1.8,
        draw(p, meter) {
            p.box(0.02, 0.02, 1.86, 0.96, 0.05, ['#23262f', '#0f1116']);
            const last = wavy(p, latest(meter, 26));
            for (let x = 0; x < 26; x++) {
                for (let y = 0; y < 9; y++) {
                    const lit = last[x] > (8 - y) / 9 + 0.01;
                    p.disc(0.105 + x * 0.0675, 0.32 + y * 0.069, 0.024,
                        lit ? ['#ff4f5a', '#ff8a3d', '#ffd15c', '#ffd15c',
                            '#8aff7a'][Math.min(4, y)] : '#2c303b');
                    const near = p.time && 1 - Math.abs(p.goes(2.6) * 34 - 4 - x) / 1.5; // a light goes over it
                    if (near > 0 && !lit)
                        p.disc(0.105 + x * 0.0675, 0.32 + y * 0.069, 0.024, '#8a94b0', {alpha: 0.6 * near});
                }
            }
            name(p, meter, 0.1, 0.09, 0.6, 0.12, '#ffb52e', {left: true, font: MONO});
            value(p, meter, 1.4, 0.08, 0.4, 0.14, '#ffb52e', {font: MONO});
        },
    },
    nixietubes: {
        aspect: 1.7, size: 1.9,
        draw(p, meter) {
            const figures = [...`${Math.round(part(meter) * 100)}`.padStart(3, ' ')];
            p.box(0.06, 0.78, 1.58, 0.18, 0.04, ['#8a5530', '#4a2a14']);
            p.box(0.55, 0.82, 0.6, 0.1, 0.02, ['#e8c987', '#b0823a']);
            p.text(`${meter.name} ${meter.text}`, 0.6, 0.838, 0.5, 0.065, '#3a200e', {like: 'DISK 88%'});
            figures.forEach((figure, i) => {
                const x = 0.17 + i * 0.48;
                p.box(x + 0.02, 0.72, 0.36, 0.08, 0.02, '#1c1a1a');
                p.box(x, 0.08, 0.4, 0.68, [0.2, 0.2, 0.04, 0.04], ['#3a2a26', '#1a1212'], {alpha: 0.82});
                p.line([[x + 0.2, 0.08], [x + 0.2, 0.03]], 0.02, '#a3afc0');
                p.text('8', x + 0.08, 0.24, 0.24, 0.4, '#ff8a3d', {alpha: 0.1, weight: 300});
                if (figure !== ' ') {
                    p.glow(x + 0.2, 0.44, 0.27, '#ff6a1e', 0.65);
                    p.text(figure, x + 0.08, 0.24, 0.24, 0.4, '#ffcf9a',
                        {like: '8', weight: 300, alpha: p.flicker(i * 0.37)});
                    p.stream(2, 1.6,
                        (at, strong, k) =>
                            p.disc(x + 0.12 + k * 0.15, 0.68 - at * 0.5, 0.01, '#ffb52e', {alpha: strong * 0.8}));
                }
                p.line([[x + 0.07, 0.24], [x + 0.07, 0.62]], 0.022, WHITE, {alpha: 0.3});
            });
        },
    },
    /** It turns a little further each time, the busier the more. */
    coolingfan: {
        size: 2.4,
        draw(p, meter) {
            const f = part(meter);
            const colour = own(meter);
            const turned = p.time ? p.goes(3.2 - 2.4 * f) : meter.history.reduce((sum, v) => sum + v, 0) * 0.37;
            p.box(0.02, 0.02, 0.96, 0.96, 0.08, ['#363b49', '#171a22']);
            for (const [x, y] of [[0.09, 0.09], [0.91, 0.09], [0.09, 0.91], [0.91, 0.91]])
                p.disc(x, y, 0.028, ['#c9d2df', '#6b7688']);
            p.disc(0.5, 0.5, 0.45, '#0b0d13');
            p.disc(0.5, 0.5, 0.435, colour, {line: 0.07, alpha: 0.2 + f * 0.25});
            p.disc(0.5, 0.5, 0.435, colour, {line: 0.026});
            for (let i = 0; i < 7; i++) {
                p.at(0.5, 0.5, {turn: i / 7 + turned},
                    () => p.path('M-0.06 -0.1 C-0.1 -0.24 -0.02 -0.36 0.1 -0.39 C0.18 -0.36 0.18 -0.28 0.14 -0.24 ' +
                        'C0.08 -0.2 0.07 -0.16 0.07 -0.1 Z', [light(colour), dark(colour)], {alpha: 0.75}));
            }
            p.disc(0.5, 0.5, 0.165, ['#2a2f3d', '#12151d']);
            value(p, meter, 0.38, 0.425, 0.24, 0.1);
            name(p, meter, 0.41, 0.55, 0.18, 0.055, WHITE, {alpha: 0.75});
        },
    },

    // ---- For work ----
    report: {
        aspect: 1.8, size: 1.9,
        draw(p, meter) {
            const f = part(meter), colour = own(meter), {history} = meter, ink = '#2b3040';
            const all = history.length ? history : [f];
            const average = all.reduce((a, b) => a + b, 0) / all.length;
            p.box(0.02, 0.02, 1.76, 0.96, 0.08, [WHITE, '#f1f4f9']);
            p.arc(0.44, 0.5, 0.29, 0, 1, 0.09, '#e1e6ef');
            if (f > 0.005)
                p.arc(0.44, 0.5, 0.29, 0, f, 0.09, colour);
            if (p.time)
                p.arc(0.44, 0.5, 0.29, f * p.goes(3) * 0.92, f * p.goes(3), 0.06, WHITE,
                    {alpha: 0.6 * p.passing(3)[1]});
            value(p, meter, 0.26, 0.42, 0.36, 0.16, ink);
            name(p, meter, 0.9, 0.14, 0.7, 0.13, ink, {left: true});
            for (const [i, [sign, v]] of [['↑', Math.max(...all)], ['⌀', average], ['↓', Math.min(...all)]].entries()) {
                const y = 0.4 + i * 0.18;
                p.text(sign, 0.9, y - 0.005, 0.09, 0.1, colour);
                p.box(1.05, y + 0.03, 0.36, 0.04, 0.02, '#e1e6ef');
                p.glint(() => p.box(1.05, y + 0.03, Math.max(0.04, 0.36 * v), 0.04, 0.02, colour),
                    {seconds: 3, alpha: 0.9});
                p.text(meter.textOf?.(v) ?? `${Math.round(v * 100)}%`, 1.47, y, 0.22, 0.1, ink,
                    {like: '88%', weight: 500});
            }
        },
    },
    halfgauge: {
        aspect: 1.5, size: 1.9,
        draw(p, meter, ink) {
            const f = part(meter), colour = own(meter);
            p.box(0.02, 0.02, 1.46, 0.96, 0.12, '#101522', {alpha: 0.62});
            for (let i = 0; i < 25; i++) {
                const turn = -0.25 + (i + 0.5) / 50, lit = i / 25 < f;
                p.line([way(turn, 0.45), way(turn, 0.58)].map(([x, y]) => [0.75 + x, 0.72 + y]), 0.03,
                    lit ? colour : ink,
                    {alpha: lit ? p.pulse(2, -i / 25, 0.45) : 0.2 + 0.25 * p.now(2, 0.16, -i / 25)});
            }
            value(p, meter, 0.48, 0.44, 0.54, 0.24, ink);
            name(p, meter, 0.5, 0.79, 0.5, 0.1, ink, {alpha: 0.75});
        },
    },
    columns: {
        aspect: 2, size: 1.7,
        draw(p, meter) {
            const last = latest(meter, 14), colour = own(meter);
            p.box(0.02, 0.02, 1.96, 0.96, 0.07, ['#22304d', '#131c30']);
            name(p, meter, 0.12, 0.1, 0.7, 0.12, WHITE, {left: true, weight: 500, alpha: 0.85});
            value(p, meter, 1.4, 0.08, 0.47, 0.17);
            for (let i = 1; i < 5; i++)
                p.line([[0.12, 0.88 - i * 0.14], [1.88, 0.88 - i * 0.14]], 0.004, WHITE, {alpha: 0.15});
            wavy(p, last).forEach((v, i) => {
                const high = Math.max(0.012, v * 0.56);
                p.box(0.125 + i * 0.1265, 0.88 - high, 0.095, high, [0.02, 0.02, 0, 0].map(r => Math.min(r, high)),
                    i === 13 ? light(colour) : colour,
                    {alpha: i === 13 ? p.pulse(1.4, 0, 0.6) : 0.45 + i * 0.03 + 0.25 * p.now(2.8, 0.4, -i / 14)});
            });
            p.line([[0.12, 0.885], [1.88, 0.885]], 0.01, WHITE, {alpha: 0.5});
        },
    },
    /** Brass and mahogany, as in a boardroom. */
    boardroom: {
        size: 2.3,
        draw(p, meter) {
            const f = part(meter);
            p.box(0.02, 0.02, 0.96, 0.96, 0.05, ['#7a3f26', '#43200f']);
            p.box(0.06, 0.06, 0.88, 0.88, 0.03, '#d9b46a', {line: 0.012});
            p.glint(() => p.disc(0.5, 0.47, 0.37, ['#f7dfa0', '#a67a30']), {alpha: 0.9});
            p.disc(0.5, 0.47, 0.335, ['#fffdf5', '#ece3cc']);
            for (let i = 0; i <= 10; i++) {
                const turn = -0.33 + i * 0.066, [x, y] = way(turn, 0.225);
                p.line([way(turn, 0.27), way(turn, i % 5 ? 0.295 : 0.31)].map(([a, b]) => [0.5 + a, 0.47 + b]),
                    i % 5 ? 0.006 : 0.012, '#3a2414');
                if (i % 2 === 0)
                    p.text(i * 10, 0.5 + x - 0.04, 0.47 + y - 0.02, 0.08, 0.04, '#3a2414',
                        {font: 'Serif', like: '80', weight: 500});
            }
            value(p, meter, 0.39, 0.61, 0.22, 0.08, '#3a2414', {font: 'Serif'});
            p.at(0.5, 0.47, {turn: -0.33 + 0.66 * f + 0.008 * p.sway(0.5) + 0.012 * p.sway(1.9)},
                () => p.shape([[-0.014, 0.07], [0, -0.27], [0.014, 0.07]],
                    own(meter)));
            p.disc(0.5, 0.47, 0.03, ['#f7dfa0', '#a67a30']);
            p.box(0.33, 0.85, 0.34, 0.075, 0.01, ['#f7dfa0', '#b98d3e']);
            name(p, meter, 0.36, 0.863, 0.28, 0.05, '#3a2414', {font: 'Serif'});
        },
    },

    // ---- Of the future ----
    /** The harder it works, the brighter its core. */
    reactor: {
        size: 2.5,
        draw(p, meter) {
            const f = part(meter), colour = own(meter);
            p.disc(0.5, 0.5, 0.485, ['#4a5468', '#1a1f2b']);
            p.disc(0.5, 0.5, 0.44, '#070a12');
            p.glow(0.5, 0.5, 0.45, colour, 0.25 + f * 0.6);
            for (let i = 0; i < 10; i++) {
                const lit = f > i / 10;
                p.arc(0.5, 0.5, 0.385, i / 10 + 0.012, (i + 1) / 10 - 0.012, 0.055, lit ? colour : '#29303f',
                    {alpha: lit ? p.pulse(1.4, -i / 10, 0.45) : 1});
                p.at(0.5, 0.5, {turn: (i + 0.5) / 10},
                    () => p.shape([[-0.045, -0.33], [0.045, -0.33], [0.025, -0.25], [-0.025, -0.25]],
                        ['#8d99ab', '#3a4354']));
            }
            p.disc(0.5, 0.5, 0.23, light(colour), {line: 0.014, alpha: 0.8});
            for (const far of [0, 1 / 3, 2 / 3])
                p.time && p.arc(0.5, 0.5, 0.21, p.goes(2.4 - 1.4 * f) + far, p.goes(2.4 - 1.4 * f) + far + 0.12, 0.016,
                    WHITE, {alpha: 0.9});
            p.stream(2, 1.8,
                (at, strong) => p.disc(0.5, 0.5, 0.23 + at * 0.12, light(colour), {line: 0.008, alpha: strong * 0.6}));
            p.disc(0.5, 0.5, 0.19, '#070a12', {alpha: 0.75});
            value(p, meter, 0.36, 0.42, 0.28, 0.12);
            name(p, meter, 0.4, 0.57, 0.2, 0.055, light(colour));
        },
    },
    /** What it did shows as blips, the newest where the beam is. */
    radar: {
        size: 2.4,
        draw(p, meter) {
            const last = latest(meter, 24);
            const now = p.time ? p.goes(4) : meter.history.length ? meter.history.length % 12 / 12 : 0.1;
            const green = '#4dffa0';
            p.disc(0.5, 0.5, 0.485, ['#4d5a52', '#1c2620']);
            p.disc(0.5, 0.5, 0.45, ['#0d3323', '#051a10']);
            for (let i = 0; i < 16; i++)
                p.slice(0.5, 0.5, 0.45, now - (i + 1) * 0.013, now - i * 0.013, green, {alpha: 0.42 - i * 0.026});
            for (const r of [0.15, 0.3, 0.44])
                p.disc(0.5, 0.5, r, green, {line: 0.005, alpha: 0.5});
            p.line([[0.06, 0.5], [0.94, 0.5]], 0.004, green, {alpha: 0.4});
            p.line([[0.5, 0.06], [0.5, 0.94]], 0.004, green, {alpha: 0.4});
            last.forEach((v, i) => {
                const at = p.time ? i / 24 : now - (24 - i) / 24;
                const [x, y] = way(at, 0.06 + v * 0.37); // they stay, the beam goes on
                const lit = p.time ? 1 - (now - at + 1) % 1 : i / 24;
                p.glow(0.5 + x, 0.5 + y, 0.035, green, lit);
                p.disc(0.5 + x, 0.5 + y, 0.011, '#d2ffe5', {alpha: 0.2 + lit * 0.8});
            });
            p.line([[0.5, 0.5], way(now, 0.44).map(v => v + 0.5)], 0.01, '#c2ffdc');
            p.box(0.33, 0.62, 0.34, 0.2, 0.04, '#051a10', {alpha: 0.8});
            value(p, meter, 0.37, 0.645, 0.26, 0.09, '#d2ffe5', {font: MONO});
            name(p, meter, 0.41, 0.753, 0.18, 0.045, green, {font: MONO});
        },
    },
    cockpit: {
        aspect: 1.8, size: 2,
        draw(p, meter) {
            const f = part(meter), colour = own(meter), blue = '#7de0ff';
            p.path('M0.16 0.04 L1.64 0.04 L1.77 0.3 L1.68 0.94 L0.12 0.94 L0.03 0.3 Z', ['#0b2036', '#081020'],
                {alpha: 0.88});
            p.path('M0.16 0.04 L1.64 0.04 L1.77 0.3 L1.68 0.94 L0.12 0.94 L0.03 0.3 Z', blue,
                {line: 0.014, alpha: 0.8});
            for (const [x, side] of [[0.26, 1], [1.54, -1]]) {
                for (let i = 0; i <= 10; i++)
                    p.line([[x, 0.84 - i * 0.066], [x + side * (i % 5 ? 0.05 : 0.09), 0.84 - i * 0.066]], 0.009, blue,
                        {alpha: 0.7});
                p.shape([[x - side * 0.03, 0.84 - f * 0.66], [x - side * 0.1, 0.8 - f * 0.66],
                    [x - side * 0.1, 0.88 - f * 0.66]], colour);
            }
            p.disc(0.9, 0.5, 0.32, blue, {line: 0.008, alpha: 0.6});
            for (const far of [0, 0.5])
                p.time && p.arc(0.9, 0.5, 0.32, p.goes(5) + far, p.goes(5) + far + 0.12, 0.018, blue);
            p.stream(1, 3,
                (at, strong) => p.line([[0.12, 0.1 + at * 0.8], [1.68, 0.1 + at * 0.8]], 0.007, blue,
                    {alpha: strong * 0.45}));
            p.arc(0.9, 0.5, 0.36, -0.25, -0.25 + f * 0.5, 0.024, colour);
            for (const side of [-1, 1])
                p.at(0.9, 0.5, {turn: 0.02 * p.sway(4)},
                    () => p.line([[side * 0.42, 0], [side * 0.3, 0], [side * 0.26, 0.05]], 0.012, blue));
            for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
                p.line([[0.9 + dx * 0.16, 0.5 + dy * 0.2], [0.9 + dx * 0.21, 0.5 + dy * 0.2],
                    [0.9 + dx * 0.21, 0.5 + dy * 0.15]], 0.01, colour);
            value(p, meter, 0.73, 0.42, 0.34, 0.15);
            name(p, meter, 0.78, 0.62, 0.24, 0.065, blue);
        },
    },
    /** The stars fly past faster as it works harder. */
    warpdrive: {
        aspect: 1.7, size: 2,
        draw(p, meter) {
            const f = part(meter), colour = own(meter);
            p.within(0.02, 0.02, 1.66, 0.96, 0.12, () => {
                p.box(0, 0, 1.7, 1, 0, '#04040f');
                p.glow(0.85, 0.5, 0.75, colour, 0.45);
                for (let i = 0; i < 64; i++) {
                    const turn = i * 0.618 % 1, from = 0.2 +
                        (i * 0.377 + p.goes(2.2 - 1.6 * f) * 0.55) % 0.55, long = 0.015 +
                            f * 0.42 * (0.4 + i % 5 * 0.15);
                    p.line([way(turn, from), way(turn, from + long)].map(([x, y]) => [0.85 + x * 1.2, 0.5 + y]),
                        0.006 + from * 0.012,
                        i % 3 ? WHITE : light(colour), {alpha: 0.35 + from * 0.7});
                }
                p.glow(0.85, 0.5, 0.34, '#04040f', 1);
            });
            value(p, meter, 0.6, 0.39, 0.5, 0.21);
            name(p, meter, 0.7, 0.65, 0.3, 0.08, light(colour));
        },
    },
    hologlobe: {
        aspect: 1, size: 2.6,
        draw(p, meter) {
            const f = part(meter), colour = own(meter), blue = '#7df3ff';
            p.path('M0.32 0.9 L0.68 0.9 L0.97 0.3 L0.03 0.3 Z', [blue, '#0b2a45'], {alpha: 0.2});
            p.oval(0.5, 0.92, 0.27, 0.055, ['#5d6a7e', '#1b2230']);
            p.oval(0.5, 0.9, 0.18, 0.028, '#c9fbff');
            p.glow(0.5, 0.43, 0.46, blue, 0.35);
            p.disc(0.5, 0.43, 0.35, ['#0f4a6b', '#0a2440'], {alpha: 0.7});
            p.cr.save();
            p.cr.rectangle(0, 0.78 - f * 0.7, 1, 0.7);
            p.cr.clip();
            p.disc(0.5, 0.43, 0.35, colour, {alpha: 0.5});
            p.cr.restore();
            for (const rx of p.time
                ? [0, 1, 2, 3].map(i => Math.abs(Math.cos((p.goes(8) + i) * Math.PI / 4)) * 0.35)
                : [0.12, 0.25, 0.35])
                p.oval(0.5, 0.43, Math.max(0.004, rx), 0.35, blue, {line: 0.007, alpha: 0.75});
            for (const dy of [-0.2, 0, 0.2]) {
                const half = Math.sqrt(0.35 * 0.35 - dy * dy);
                p.oval(0.5, 0.43 + dy, half, 0.045, blue, {line: 0.007, alpha: 0.6});
            }
            p.oval(0.5, 0.43, 0.46, 0.1, light(colour), {line: 0.012, turn: -0.04 + 0.02 * p.sway(5), alpha: 0.9});
            if (p.time) // what flies round it
                p.at(0.5, 0.43, {turn: -0.04 + 0.02 * p.sway(5)},
                    () => p.disc(0.46 * Math.sin(p.time * 1.7), 0.1 * Math.cos(p.time * 1.7), 0.02, WHITE));
            p.box(0.3, 0.33, 0.4, 0.2, 0.05, '#0a1c30', {alpha: 0.7});
            value(p, meter, 0.34, 0.355, 0.32, 0.1);
            name(p, meter, 0.4, 0.47, 0.2, 0.045, blue);
        },
    },
};
