// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the meters look. Each draws {name, text, fraction (0 to 1, or null if not known), history (of fractions), colour,
// alarm}, and textOf(a fraction), if it isn't in percent; isLong: the name has a temperature after it; isHot: that is
// nearly too high.

import {mix} from './colours.js';
import {Looks} from './pen.js';

export const HISTORY = 30; // how many of the last values there are for a graph
const HIGH = 0.9; // from here on in red
const RED = [224, 27, 36], WHITE = '#ffffff';

/** In its own colour, or in red when it is nearly full. */
export const own = ({alarm, fraction, colour, isHot}) => isHot || alarm && fraction >= HIGH ? RED : colour;
const lighter = colour => mix(colour, [255, 255, 255], 0.35);
const darker = colour => mix(colour, [0, 0, 0], 0.25);
const label = (p, {name}, ink) => p.text(name, 0.05, 0.84, 0.9, 0.15, ink, {alpha: 0.85, like: 'CPU'});
const value = (p, {text}, x, y, w, h, colour, options) => p.text(text, x, y, w, h, colour, {like: '88%', ...options});

/**
 * The name on the larger looks. With a temperature after it, it gets more room in the small places; tight: there is
 * none.
 */
export function name(p, {name: text, isLong}, x, y, w, h, colour = WHITE, {tight = false, ...options} = {}) {
    const more = isLong && !tight && !options.left && w < 0.5 ? w * 0.3 : 0;
    p.text(text, x - more, y, w + 2 * more, h, colour, {like: 'DISK', ...options});
}

/** The last values as a shape in a box, the newest at the right. */
export function graph(p, history, x, y, w, h, colour, options) {
    const step = w / (HISTORY - 1), first = HISTORY - history.length;
    if (history.length > 1) {
        p.shape([[x + first * step, y + h], ...history.map((f, i) => [x + (first + i) * step, y + h * (1 - f * 0.94)]),
            [x + w, y + h]],
            colour, options);
    }
}

/** The last values with small waves on them, if things move. */
export const wavy = (p, history) => p.time
    ? history.map((f, i) => Math.max(0, f + 0.035 * p.sway(1.6, i * 0.13)))
    : history;

/** A look with the name under it: draw(p, how full, its colour, the meter, ink) */
const named = draw => (p, meter, ink) => {
    draw(p, meter.fraction ?? 0, own(meter), meter, ink);
    label(p, meter, ink);
};

/** Something that fills up, in the shape a path has; from, to: its bottom and its top. */
function filled(p, path, from, to, fraction, colour) {
    p.cr.save();
    p.cr.newPath();
    p.cr.rectangle(0, from - (from - to) * fraction, 1, 1);
    p.cr.clip();
    p.path(path, colour);
    p.cr.restore();
}

/** A stalk with leaves up to `top`, and a flower if it is nearly full. */
function grow(p, fraction, top) {
    p.line([[0.28, 0.6], [0.28, top]], 0.035, '#3f9a56');
    for (let i = 0; i < Math.ceil(fraction * 5); i++) {
        const side = i % 2 ? 1 : -1, y = 0.54 - i * 0.09;
        if (y > top)
            p.oval(0.28 + side * 0.09, y, 0.09, 0.04, '#5cc46f', {turn: side * (-0.08 + 0.025 * p.sway(1.8, i / 5))});
    }
    if (fraction >= HIGH)
        p.round(6, 0.075).forEach(([dx, dy]) => p.disc(0.28 + dx, top + dy, 0.05, '#ff7eb0'));
    p.disc(0.28, top, fraction >= HIGH ? 0.045 : 0.05, fraction >= HIGH ? '#ffd15c' : '#8be07a');
}

export const METERS = new Looks({
    ring: named((p, fraction, colour, meter, ink) => {
        p.arc(0.5, 0.4, 0.35, 0, 1, 0.085, ink, {alpha: 0.2});
        if (fraction > 0.005)
            p.arc(0.5, 0.4, 0.35, 0, fraction, 0.085, colour);
        if (p.time) // a light runs to where it is
            p.arc(0.5, 0.4, 0.35, fraction * p.goes(2.4) * 0.97, fraction * p.goes(2.4), 0.085, WHITE,
                {alpha: 0.75 * p.passing(2.4)[1]});
        value(p, meter, 0.262, 0.274, 0.476, 0.252, ink);
    }),
    bar(p, meter, ink) {
        p.text(meter.name, 0.06, 0.12, 0.88, 0.18, ink, {alpha: 0.85, like: 'CPU'});
        value(p, meter, 0.06, 0.4, 0.88, 0.26, ink);
        p.box(0.06, 0.77, 0.88, 0.13, 0.065, ink, {alpha: 0.2});
        if (meter.fraction !== null)
            p.glint(() => p.box(0.06, 0.77, Math.max(0.13, 0.88 * meter.fraction), 0.13, 0.065, own(meter)),
                {seconds: 2, alpha: 0.9, wide: 0.3});
    },
    graph(p, meter, ink) {
        p.box(0.03, 0.06, 0.94, 0.88, 0.14, ink, {alpha: 0.14});
        p.within(0.03, 0.06, 0.94, 0.88, 0.14, () => {
            p.glint(() => graph(p, wavy(p, meter.history), 0.03, 0.06, 0.94, 0.88, own(meter), {alpha: 0.85}));
        });
        p.text(meter.name, 0.1, 0.17, 0.8, 0.17, ink, {alpha: 0.85, like: 'CPU'});
        value(p, meter, 0.1, 0.44, 0.8, 0.27, ink);
    },
    /** As in a car. */
    speedometer: named((p, fraction, colour, meter) => {
        p.disc(0.5, 0.43, 0.4, ['#2b2f3a', '#171a21']);
        for (let i = 0; i <= 8; i++) {
            const c = ['#35c98a', '#35c98a', '#35c98a', '#9bd04a', '#ffd15c', '#ffb52e', '#ff8a3d', '#ff5a5f',
                '#ff5a5f'][i];
            p.at(0.5, 0.43, {turn: -0.36 + i * 0.09},
                () => p.box(-0.02, -0.36, 0.04, 0.085, 0.015, c, {alpha: p.pulse(1.8, -i / 9, 0.45)}));
        }
        value(p, meter, 0.36, 0.6, 0.28, 0.15, WHITE);
        p.at(0.5, 0.43, {turn: -0.36 + 0.72 * fraction + 0.012 * p.sway(0.5) + 0.02 * p.sway(1.9)},
            () => p.shape([[-0.028, 0.05], [0, -0.27], [0.028, 0.05]],
                colour));
        p.disc(0.5, 0.43, 0.05, WHITE);
    }),
    thermometer: named((p, fraction, colour, meter, ink) => {
        p.box(0.2, 0.02, 0.17, 0.62, 0.085, WHITE);
        p.disc(0.285, 0.66, 0.15, WHITE);
        p.disc(0.285, 0.66, 0.105, colour);
        const high = 0.5 * fraction + (fraction && 0.018 * p.sway(1.7));
        p.box(0.247, 0.59 - high, 0.076, high + 0.08, 0.035, colour);
        p.stream(3, 2,
            (at, strong, i) => p.disc(0.285 + 0.02 * p.sway(1, i / 3), 0.68 - at * (0.1 + high), 0.015, WHITE,
                {alpha: strong * 0.7}));
        for (let i = 0; i < 5; i++)
            p.line([[0.42, 0.1 + i * 0.12], [i % 2 ? 0.47 : 0.52, 0.1 + i * 0.12]], 0.025, ink, {alpha: 0.6});
        value(p, meter, 0.52, 0.56, 0.44, 0.2, ink);
    }),
    battery: named((p, fraction, colour, meter, ink) => {
        p.box(0.03, 0.18, 0.84, 0.46, 0.1, ink, {line: 0.045, alpha: 0.75});
        p.box(0.9, 0.32, 0.07, 0.18, 0.03, ink, {alpha: 0.75});
        for (let i = 0; i < 5; i++)
            p.box(0.085 + i * 0.149, 0.235, 0.128, 0.35, 0.04,
                fraction > i / 5 + 0.01 ? [lighter(colour), colour] : ink,
                {alpha: fraction > i / 5 + 0.01 ? p.pulse(1.8, -i / 5, 0.55) : 0.1});
        value(p, meter, 0.2, 0.31, 0.5, 0.2, WHITE);
    }),
    /** A wizard's bottle. */
    potion: named((p, fraction, colour, meter) => {
        const flask =
            'M0.4 0.14 L0.4 0.28 C0.2 0.34 0.14 0.5 0.18 0.62 C0.22 0.76 0.34 0.8 0.5 0.8 C0.66 0.8 0.78 0.76 0.82 0.62 C0.86 0.5 0.8 0.34 ' +
            '0.6 0.28 L0.6 0.14 Z';
        p.path(flask, WHITE, {alpha: 0.2});
        filled(p, flask, 0.8, 0.3, fraction, [lighter(colour), colour]);
        p.stream(7, 2.2,
            (at, strong, i) => p.disc(0.3 + i * 0.382 % 0.4 + 0.02 * p.sway(1.3, i / 4),
                0.76 - at * (0.5 * fraction + 0.12),
                0.014 + i % 3 * 0.009,
                WHITE, {alpha: strong * 0.7}));
        for (const [x, y, r] of [[0.32, 0.68, 0.03], [0.63, 0.6, 0.04], [0.45, 0.73, 0.025]])
            p.disc(x, y, r, WHITE, {alpha: fraction > (0.8 - y) * 2 ? 0.5 : 0});
        p.path(flask, WHITE, {line: 0.03, alpha: 0.85});
        p.box(0.39, 0.03, 0.22, 0.12, 0.03, '#b8803f');
        value(p, meter, 0.29, 0.47, 0.42, 0.19, WHITE);
    }),
    lights: named((p, fraction, _colour, meter, ink) => {
        for (let i = 0; i < 10; i++) {
            const c = i < 6 ? '#35d07f' : i < 8 ? '#ffd15c' : '#ff5a5f';
            const lit = fraction > i / 10 + 0.01;
            const hops = p.time && Math.abs(fraction * 10 - i - 0.5 + 1.6 * p.sway(0.9)) < 0.6; // the top one dances
            p.box(0.1, 0.74 - i * 0.076, 0.32, 0.055, 0.018, c, {alpha: hops ? 0.7 : lit ? 1 : 0.18});
        }
        value(p, meter, 0.48, 0.3, 0.48, 0.24, ink);
    }),
    /** Blocks that fall into place, as in the old game. */
    blocks: named((p, fraction, _colour, meter) => {
        const colours = ['#ff5a5f', '#ffb52e', '#35c98a', '#4a9dff', '#a06bff'];
        const count = Math.round(fraction * 40);
        p.box(0.08, 0.02, 0.84, 0.79, 0.05, '#12151d');
        for (let i = 0; i < count; i++) {
            const x = 0.12 + i % 5 * 0.153;
            const y = 0.7 - Math.floor(i / 5) * 0.09;
            const c = colours[(Math.floor(i / 5) * 2 + Math.floor(i % 5 / 2)) % 5];
            p.box(x, y, 0.143, 0.08, 0.015, c);
            p.box(x + 0.015, y + 0.01, 0.11, 0.018, 0.009, WHITE, {alpha: 0.4});
        }
        if (p.time && count < 40) { // the next one falls
            const x = 0.12 + count % 5 * 0.153;
            const to = 0.7 - Math.floor(count / 5) * 0.09;
            const [at, strong] = p.passing(1.6);
            p.box(x, 0.04 + (to - 0.04) * at, 0.143, 0.08, 0.015, colours[Math.floor(p.time / 1.6) % 5],
                {alpha: strong});
        }
        p.box(0.27, 0.07, 0.46, 0.2, 0.05, '#12151d', {alpha: 0.75});
        value(p, meter, 0.3, 0.09, 0.4, 0.16, WHITE);
    }),
    coffee: named((p, fraction, _colour, meter) => {
        for (const x of [0.32, 0.5])
        {
            const bend = 0.07 * (p.time ? p.sway(1.7, x) : 1);
            p.path(`M${x} 0.2 Q${x - bend} 0.14 ${x} 0.1 Q${x + bend} 0.06 ${x} 0.01`, WHITE, {line: 0.03,
                alpha: (0.15 + 0.7 * fraction) * p.pulse(2.3, x, 0.5)});
        }
        p.arc(0.75, 0.48, 0.13, 0, 0.5, 0.07, '#e8ecf3');
        const mug = 'M0.12 0.26 L0.72 0.26 L0.72 0.62 Q0.72 0.8 0.56 0.8 L0.28 0.8 Q0.12 0.8 0.12 0.62 Z';
        p.path(mug, [WHITE, '#d5dbe6']);
        filled(p, 'M0.17 0.31 L0.67 0.31 L0.67 0.6 Q0.67 0.75 0.54 0.75 L0.3 0.75 Q0.17 0.75 0.17 0.6 Z', 0.75, 0.31,
            fraction, ['#9a6238', '#5e3517']);
        value(p, meter, 0.21, 0.44, 0.42, 0.19, fraction > 0.5 ? WHITE : '#5e3517');
    }),
    heart: named((p, fraction, colour, meter) => {
        const heart =
            'M0.5 0.8 C-0.06 0.44 0.06 0.02 0.3 0.04 C0.42 0.05 0.48 0.13 0.5 0.19 C0.52 0.13 0.58 0.05 0.7 0.04 C0.94 0.02 1.06 0.44 0.5 0.8 Z';
        p.path(heart, WHITE, {alpha: 0.18});
        filled(p, heart, 0.8, 0.04, fraction, [lighter(colour), colour]);
        p.path(heart, lighter(colour), {line: 0.03});
        value(p, meter, 0.27, 0.27, 0.46, 0.21, WHITE);
    }),
    /** The busier, the longer the cat. */
    longcat: named((p, fraction, _colour, meter, ink) => {
        const top = 0.42 - 0.36 * fraction + 0.02 * p.sway(1.9);
        p.path(`M0.42 0.78 Q0.58 0.78 ${0.54 + 0.06 * p.sway(1.4)} 0.62`, '#c9ccd8', {line: 0.06});
        p.box(0.12, top + 0.06, 0.3, 0.76 - top, 0.13, ['#f4f5fa', '#d5d8e4']);
        for (const side of [-1, 1])
            p.shape([[0.27 + side * 0.16, top - 0.03], [0.27 + side * 0.17, top + 0.13],
                [0.27 + side * 0.03, top + 0.05]], '#f4f5fa');
        p.oval(0.27, top + 0.13, 0.18, 0.12, '#f4f5fa');
        p.face(0.27, top + 0.12, 0.24);
        for (const x of [0.18, 0.36])
            p.oval(x, 0.79, 0.07, 0.035, '#f4f5fa');
        value(p, meter, 0.5, 0.26, 0.47, 0.22, ink);
    }),
    rocket: named((p, fraction, _colour, meter, ink) => {
        const y = 0.5 - 0.34 * fraction + 0.012 * p.sway(0.8), flame = 0.05 * p.sway(0.23);
        for (const [sx, sy] of [[0.08, 0.1], [0.5, 0.3], [0.6, 0.06], [0.04, 0.42]])
            p.star(sx, (sy + 0.75 * p.goes(1.7)) % 0.78, 0.03, '#ffe9a8');
        p.glow(0.27, y + 0.3, 0.17, '#ffb52e', 0.8);
        p.path(`M0.2 ${y + 0.2} Q0.27 ${y + 0.36 + 0.16 * fraction} 0.27 ${y + 0.4 + 0.12 * fraction + flame} Q0.27 ${y + 0.36} 0.34 ${y + 0.2} Z`,
            ['#ffe066', '#ff6b3d']);
        for (const side of [-1, 1])
            p.shape([[0.27 + side * 0.08, y + 0.05], [0.27 + side * 0.19, y + 0.24], [0.27 + side * 0.08, y + 0.2]],
                '#ff5a5f');
        p.path(`M0.27 ${y - 0.14} C0.41 ${y - 0.02} 0.39 ${y + 0.12} 0.35 ${y + 0.23} L0.19 ${y + 0.23} C0.15 ${y + 0.12} 0.13 ${y - 0.02} 0.27 ` +
            `${y - 0.14} Z`, [WHITE, '#c7cfdd']);
        p.disc(0.27, y + 0.04, 0.055, '#4a9dff');
        value(p, meter, 0.48, 0.42, 0.48, 0.22, ink);
    }),
    /** It grows, and flowers when it is nearly full. */
    plant: named((p, fraction, _colour, meter, ink) => {
        const top = 0.56 - 0.44 * fraction;
        p.at(0.28, 0.6, {turn: 0.012 * p.sway(3)}, () => p.at(-0.28, -0.6, {}, () => {
            grow(p, fraction, top);
        }));
        p.path('M0.1 0.56 L0.46 0.56 L0.41 0.81 L0.15 0.81 Z', ['#e88a5a', '#c4623a']);
        p.box(0.07, 0.53, 0.42, 0.08, 0.025, '#f09a6b');
        value(p, meter, 0.52, 0.34, 0.46, 0.22, ink);
    }),
    fishbowl: named((p, fraction, _colour, meter) => {
        const bowl = 'M0.28 0.06 C0.02 0.18 0.02 0.8 0.34 0.8 L0.66 0.8 C0.98 0.8 0.98 0.18 0.72 0.06 Z';
        p.path(bowl, WHITE, {alpha: 0.18});
        filled(p, bowl, 0.8, 0.1, Math.max(0.3, fraction), ['#7fd6ff', '#2f8fe0']);
        const y = 0.66 - 0.36 * Math.max(0.1, fraction) * 0.6;
        p.stream(4, 2.4,
            (at, strong, i) => p.disc(0.55 + 0.03 * p.sway(1.2, i / 3) + i * 0.06,
                0.74 - at * 0.4 * Math.max(0.3, fraction),
                0.016 + i % 2 * 0.01, WHITE,
                {line: 0.01, alpha: strong * 0.9}));
        p.moving(0.4, y, {over: 0.09, up: 0.012, seconds: 4}, () => {
            const tail = 0.04 * p.sway(0.5);
            p.shape([[0.3, y], [0.16, y - 0.07 + tail], [0.16, y + 0.07 + tail]], '#ff8a2b');
            p.oval(0.39, y, 0.13, 0.085, ['#ffb052', '#ff7a2b']);
            p.disc(0.46, y - 0.02, 0.018, '#2b2320');
        });
        p.box(0.26, 0.03, 0.48, 0.05, 0.025, '#e8f4fb');
        value(p, meter, 0.5, 0.56, 0.32, 0.16, WHITE);
    }),
    moon: named((p, fraction, colour, meter) => {
        const {cr} = p, r = 0.37, k = 1 - 2 * fraction;
        p.disc(0.5, 0.41, r, '#2b3050');
        cr.newPath(); // the lit part: half a disc, and more or less than that
        cr.arc(0.5, 0.41, r, -Math.PI / 2, Math.PI / 2);
        for (let i = 0; i <= 24; i++) {
            const angle = Math.PI / 2 - i / 24 * Math.PI;
            cr.lineTo(0.5 + Math.cos(angle) * r * k, 0.41 + Math.sin(angle) * r);
        }
        cr.closePath();
        cr.setSourceRGB(1, 0.93, 0.7);
        cr.fill();
        for (const [x, y, s] of [[0.62, 0.26, 0.05], [0.7, 0.5, 0.07], [0.42, 0.6, 0.045], [0.32, 0.34, 0.06]])
            p.disc(x, y, s, '#8d86a8', {alpha: 0.28});
        p.twinkle([[0.1, 0.12], [0.9, 0.2], [0.08, 0.66], [0.93, 0.62], [0.84, 0.05]], 0.07, '#ffe9a8');
        p.disc(0.5, 0.41, r + 0.03 * p.goes(2.6), '#fff0c0', {line: 0.012, alpha: 0.5 * p.passing(2.6)[1]});
        value(p, meter, 0.29, 0.31, 0.42, 0.2, colour === RED ? '#e01b24' : WHITE);
        value(p, meter, 0.285, 0.305, 0.42, 0.2, colour === RED ? '#e01b24' : '#3b3560',
            {alpha: fraction > 0.6 ? 1 : 0});
    }),
    /** What is left is what is free. */
    pizza: named((p, fraction, _colour, meter, ink) => {
        p.disc(0.5, 0.41, 0.38, ink, {alpha: 0.12});
        for (let i = 0; i < 8; i++) {
            if (fraction <= i / 8 + 0.01)
                continue;
            const [from, to] = [i / 8 + 0.006, (i + 1) / 8 - 0.006];
            p.slice(0.5, 0.41, 0.39, from, to, '#d08a3e');
            p.slice(0.5, 0.41, 0.33, from, to, '#ffd060');
            const [[dx, dy]] = [[Math.sin((from + to) * Math.PI) * 0.24, -Math.cos((from + to) * Math.PI) * 0.24]];
            p.disc(0.5 + dx, 0.41 + dy, 0.045, '#d2402c');
        }
        p.stream(4, 2.4,
            (at, strong, i) => p.disc(0.26 + i * 0.16 + 0.03 * p.sway(1.5, i / 3), 0.35 - at * 0.3,
                0.02 + at * 0.04, WHITE,
                {alpha: strong * 0.35}));
        p.box(0.28, 0.3, 0.44, 0.22, 0.11, '#2b1a10', {alpha: 0.75});
        value(p, meter, 0.33, 0.335, 0.34, 0.15, WHITE);
    }),
    neon: named((p, fraction, colour, meter) => {
        p.disc(0.5, 0.41, 0.4, '#120d20');
        p.arc(0.5, 0.41, 0.32, 0, 1, 0.03, colour, {alpha: 0.25});
        if (fraction > 0.005) {
            for (const [line, alpha] of [[0.15, 0.2], [0.09, 0.4]])
                p.arc(0.5, 0.41, 0.32, 0, fraction, line, colour, {alpha: alpha * p.flicker()});
            p.arc(0.5, 0.41, 0.32, 0, fraction, 0.035, mix(colour, [255, 255, 255], 0.7), {alpha: p.flicker()});
        }
        if (p.time)
            p.arc(0.5, 0.41, 0.32, p.goes(3), p.goes(3) + 0.05, 0.03, WHITE, {alpha: 0.7});
        value(p, meter, 0.29, 0.3, 0.42, 0.22, mix(colour, [255, 255, 255], 0.75), {weight: 400});
    }),
    /** The hotter, the angrier. */
    mood: named((p, fraction, _colour, meter, ink) => {
        const colour = fraction < 0.5
            ? mix([88, 205, 120], [255, 209, 72], fraction * 2)
            : mix([255, 209, 72], [240, 70, 60], fraction * 2 - 1);
        p.at(0.5 + 0.012 * fraction * p.sway(0.13), 0.31, {size: 0.9, turn: 0.02 * p.sway(2)},
            () => p.at(-0.5, -0.34, {}, () => {
                p.disc(0.5, 0.34, 0.32, [lighter(colour), darker(colour)]);
                for (const side of [-1, 1]) {
                    p.oval(0.5 + side * 0.12, 0.3, 0.04, p.now(3.1, 0.17) ? 0.008 : 0.055, '#2b2320');
                    p.line([[0.5 + side * 0.2, 0.2 - 0.05 * fraction], [0.5 + side * 0.06, 0.19 + 0.06 * fraction]],
                        0.028, '#2b2320',
                        {alpha: fraction > 0.4 ? 1 : 0});
                }
                p.path(`M0.38 0.46 Q0.5 ${0.58 - 0.22 * fraction} 0.62 0.46`, '#2b2320', {line: 0.035});
                if (fraction >= HIGH)
                    [0.22, 0.78].forEach(x => p.oval(x, 0.14, 0.03, 0.05, '#8fd3ff'));
            }));
        value(p, meter, 0.25, 0.64, 0.5, 0.16, ink);
    }),
    circuit: named((p, fraction, colour, meter) => {
        for (let i = 0; i < 5; i++) {
            const at = 0.21 + i * 0.145;
            for (const [a, b] of [[[at, 0.03], [at, 0.79]], [[0.11, at - 0.09], [0.89, at - 0.09]]])
                p.line([a, b], 0.035, '#c9a24a');
            p.stream(1, 1.8, far => { // what goes through it
                const [down, over] = [0.23, 0.41].map(own => (far + i * own) % 1);
                const alpha = on => Math.min(1, on * 6, (1 - on) * 6);
                p.disc(at, 0.03 + 0.76 * down, 0.028, '#fff3b0', {alpha: alpha(down)});
                p.disc(0.11 + 0.78 * over, at - 0.09, 0.028, '#fff3b0', {alpha: alpha(over)});
            });
        }
        p.box(0.17, 0.09, 0.66, 0.64, 0.06, ['#2f3541', '#1c2029']);
        p.within(0.22, 0.14, 0.56, 0.54, 0.04, () => {
            p.box(0.22, 0.14, 0.56, 0.54, 0, '#0f1218');
            graph(p, wavy(p, meter.history), 0.22, 0.14, 0.56, 0.54, colour, {alpha: 0.8});
        });
        if (fraction > 0.5)
            p.glow(0.5, 0.41, 0.3, colour, fraction * 0.4);
        value(p, meter, 0.29, 0.3, 0.42, 0.21, WHITE);
    }),
}).rocking({heart: {size: 0.045, seconds: 1.1, y: 0.4}});
