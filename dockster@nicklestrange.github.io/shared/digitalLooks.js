// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the digital clock looks. Each draws {hours, minutes, half: 'AM', 'PM' or '', date}.

import Cairo from 'cairo';

import {Looks} from './pen.js';

const WHITE = '#ffffff', BLACK = '#1e1e22';

/** How strong the colon is: it comes and goes with the seconds, if anything moves. */
export const colon = p => p.pulse(2, 0, 0.12);

/** Hours and minutes, with AM or PM small beside them. */
function time(p, {hours, minutes, half}, x, y, w, h, colour, options) {
    const side = half ? w * 0.26 : 0;
    p.text(`${hours}:${minutes}`, x, y, w - side, h, colour, {like: '08:08', colon: colon(p), ...options});
    if (half)
        p.text(half, x + w - side * 0.86, y + h * 0.32, side * 0.86, h * 0.36, colour,
            {...options, alpha: 0.75, like: 'PM'});
}

/** Its four figures, the first may be ' '. */
const figures = ({hours, minutes}) => [...hours.padStart(2, ' '), ...minutes];
const small = (p, {half}, x, y, w, h, colour) => half && p.text(half, x, y, w, h, colour, {like: 'PM'});

const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];

/** A figure of an old digital watch. */
function segments(p, digit, x, y, w, h, ink) {
    const {cr} = p, t = h * 0.13, half = h / 2, gap = t * 0.18;
    const flat = at => [x + t / 2 + gap, at, w - t - 2 * gap, 0];
    const tall = (at, from) => [at, from + t / 2 + gap, 0, half - t - 2 * gap + t / 2];
    const lines = {
        a: flat(y + t / 2), g: flat(y + half), d: flat(y + h - t / 2),
        f: tall(x + t / 2, y), b: tall(x + w - t / 2, y),
        e: tall(x + t / 2, y + half - t / 2), c: tall(x + w - t / 2, y + half - t / 2),
    };
    cr.setLineWidth(t);
    cr.setLineCap(Cairo.LineCap.BUTT);
    for (const [name, [lx, ly, dx, dy]] of Object.entries(lines)) {
        cr.setSourceRGBA(...ink.map(c => c / 255), SEGMENTS[digit]?.includes(name) ? 1 : 0.08);
        cr.moveTo(lx, ly);
        cr.relLineTo(dx, dy);
        cr.stroke();
    }
}

/** A card of a flip clock. */
export function flipCard(p, text, x, y, w, h, like = '08') {
    p.box(x, y, w, h, h * 0.13, ['#454549', '#36363a']);
    p.within(x, y, w, h, h * 0.13, () => p.box(x, y + h / 2, w, h / 2, 0, ['#232327', '#19191d']));
    p.text(text, x + w * 0.1, y + h * 0.2, w * 0.8, h * 0.6, WHITE, {like});
    p.box(x, y + h * 0.485, w, h * 0.03, 0, '#000000', {alpha: 0.65}); // the gap it turns at
}

/** Its upper half on the way down, 0 to 1: it gets lower up to the gap, and comes out below that. */
export function turningCard(p, text, x, y, w, h, down) {
    const {cr} = p, isAbove = down < 0.5, high = Math.max(0.02, Math.abs(1 - 2 * down));
    cr.save();
    cr.translate(0, y + h / 2);
    cr.scale(1, high);
    cr.translate(0, -y - h / 2);
    p.within(x, isAbove ? y : y + h / 2, w, h / 2, 0, () => {
        flipCard(p, text, x, y, w, h);
        p.box(x, y, w, h, h * 0.13, '#000000', {alpha: 0.35 * (1 - high)});
    });
    cr.restore();
}

const CANDY = ['#ff5d8f', '#ffb52e', '#35c98a', '#4a9dff'];

export const DIGITAL = new Looks({
    plain: {aspect: 1.75,
        draw: (p, now, ink) => p.glint(() => time(p, now, 0.07, 0.26, 1.61, 0.48, ink),
            {colour: '#5aa7ff', alpha: 0.8})},
    card: {
        aspect: 1.75,
        draw(p, now) {
            p.box(0.035, 0.12, 1.68, 0.76, 0.17, WHITE);
            p.glint(() => time(p, now, 0.175, 0.3, 1.4, 0.4, BLACK), {colour: '#5aa7ff', alpha: 0.9});
        },
    },
    stacked(p, {hours, minutes, half}, ink) {
        const w = half ? 0.66 : 0.84, x = half ? 0.02 : 0.08;
        p.glint(() => {
            p.text(hours, x, 0.08, w, 0.39, ink, {weight: 800, like: '08'});
            p.text(minutes, x, 0.54, w, 0.39, ink, {weight: 300, like: '08', alpha: 0.9});
        }, {colour: '#ff9a5c', alpha: 0.8});
        if (half)
            p.text(half, 0.7, 0.74, 0.28, 0.19, ink, {alpha: 0.75, like: 'PM'});
    },
    flip: {
        aspect: 1.75,
        draw(p, {hours, minutes, half}) {
            flipCard(p, hours, 0.035, 0.1, 0.82, 0.8);
            flipCard(p, minutes, 0.895, 0.1, 0.82, 0.8);
            const at = p.goes(4) * 4 / 0.45; // the cards turn, one after the other
            for (const [x, text, down] of [[0.035, hours, at], [0.895, minutes, at - 0.6]]) {
                if (p.time && down > 0 && down < 1)
                    turningCard(p, text, x, 0.1, 0.82, 0.8, down);
            }
            if (half)
                p.text(half, 0.1, 0.13, 0.2, 0.1, WHITE, {alpha: 0.75, like: 'PM'});
        },
    },
    lcd: {
        aspect: 1.75,
        draw(p, now) {
            const ink = [34, 44, 30], y = now.half ? 0.35 : 0.29;
            p.box(0.035, 0.1, 1.68, 0.8, 0.1, '#464a48');
            p.box(0.0875, 0.16, 1.575, 0.68, 0.06, '#b2c49e');
            figures(now)
                .forEach((digit, i) => segments(p, digit.trim(), [0.175, 0.5, 0.97, 1.295][i], y, 0.27, 0.42, ink));
            for (const at of [0.126, 0.294])
                p.box(0.84, y + at - 0.03, 0.06, 0.06, 0, ink, {alpha: colon(p)});
            for (let i = 0; p.time && i < 12; i++) // the seconds, a few at a time
                p.box(0.175 + i * 0.1165, 0.775, 0.095, 0.022, 0, ink,
                    {alpha: 0.1 + 0.75 * Math.max(0, Math.min(1, p.fills(12) * 12 - i))});
            small(p, now, 0.175, 0.2, 0.245, 0.1, ink);
        },
    },
    /** As on a taskbar: the date under it. */
    date: {
        aspect: 1.75,
        draw(p, now, ink) {
            p.glint(() => time(p, now, 0.175, 0.13, 1.4, 0.36, ink), {colour: '#5aa7ff', alpha: 0.8});
            p.text(now.date ?? '', 0.07, 0.6, 1.61, 0.25, ink, {like: '08/08/2028', alpha: 0.9});
        },
    },
    neon: {
        aspect: 1.75,
        draw(p, now) {
            p.box(0.04, 0.12, 1.67, 0.76, 0.2, '#160f26');
            p.within(0.04, 0.12, 1.67, 0.76, 0.2, () => p.glow(0.875, 0.5, 0.75, '#ff3fa4', 0.45));
            p.box(0.1, 0.18, 1.55, 0.64, 0.15, '#39e6ff', {line: 0.07, alpha: 0.25 * p.flicker()});
            p.box(0.1, 0.18, 1.55, 0.64, 0.15, '#aef6ff', {line: 0.022, alpha: p.flicker()});
            time(p, now, 0.24, 0.31, 1.27, 0.38, '#ff9bd3', {weight: 300, alpha: p.flicker(0.4)});
        },
    },
    terminal: {
        aspect: 1.75,
        draw(p, now) {
            p.box(0.035, 0.1, 1.68, 0.8, 0.09, '#0c1410');
            p.box(0.035, 0.1, 1.68, 0.16, [0.09, 0.09, 0, 0], '#39413d');
            ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => p.disc(0.13 + i * 0.1, 0.18, 0.033, c));
            p.text('>', 0.11, 0.42, 0.14, 0.3, '#2fae5c', {font: 'Monospace'});
            time(p, now, 0.3, 0.38, 1.13, 0.38, '#5dff92', {font: 'Monospace', weight: 500});
            p.box(1.49, 0.4, 0.13, 0.34, 0.01, '#5dff92', {alpha: p.now(1.1, 0.5) ? 0 : 0.8});
            const [down, strong] = p.passing(3);
            if (strong)
                p.box(0.035, 0.26 + 0.55 * down, 1.68, 0.05, 0, '#5dff92', {alpha: 0.12 * strong});
        },
    },
    /** The sign on a station platform. */
    departures: {
        aspect: 1.75,
        draw(p, now) {
            for (const x of [0.4, 1.35])
                p.box(x - 0.02, 0, 0.04, 0.16, 0, '#7d828a');
            p.box(0.03, 0.12, 1.69, 0.76, 0.07, ['#3a3e46', '#23262c']);
            p.box(0.1, 0.2, 1.55, 0.6, 0.03, '#0d0d0a');
            const text = `${now.hours}:${now.minutes}`;
            const columns = text.replace(':', '').length * 4 + 1;
            const cell = 0.079;
            // it runs in from the right, and on
            const at = p.goes(8), from = p.time && (Math.max(0, 1 - at * 7) - Math.max(0, at * 7 - 6));
            p.within(0.1, 0.2, 1.55, 0.6, 0.03, () =>
                p.dots(text, 0.875 - columns * cell / 2 + from * 1.5, 0.3, cell, '#ffb22e', {round: true}));
            small(p, now, 1.42, 0.66, 0.2, 0.1, '#ffb22e');
        },
    },
    sweets: {
        aspect: 1.75,
        draw(p, now) {
            p.box(0.035, 0.1, 1.68, 0.8, 0.3, ['#fff6fb', '#ffdcec']);
            for (let i = 0; i < 16; i++)
                p.line([[0.2 + (i * 0.618 % 1) * 1.35, i % 2 ? 0.19 : 0.81],
                    [0.24 + (i * 0.618 % 1) * 1.35, 0.022 + (i % 2 ? 0.19 : 0.79)]], 0.03,
                    CANDY[i % 4]);
            figures(now)
                .forEach((digit, i) => p.text(digit, [0.17, 0.52, 0.96, 1.31][i],
                    (i % 2 ? 0.27 : 0.31) - 0.05 * Math.abs(p.sway(2.4, i / 8)), 0.29,
                    0.42, CANDY[i], {weight: 900, like: '8'}));
            CANDY.slice(1, 3).forEach((c, i) => p.disc(0.885, 0.41 + i * 0.18, 0.043 + 0.012 * p.sway(1), c));
            small(p, now, 1.42, 0.74, 0.16, 0.1, '#ff5d8f');
        },
    },
    chalk: {
        aspect: 1.75,
        draw(p, now) {
            p.box(0.03, 0.08, 1.69, 0.8, 0.06, ['#c08a4f', '#9b6a37']);
            p.box(0.1, 0.15, 1.55, 0.66, 0.03, ['#2f5646', '#264638']);
            p.oval(0.6, 0.4, 0.4, 0.12, WHITE, {alpha: 0.06, turn: 0.03});
            time(p, now, 0.26, 0.26, 1.23, 0.36, '#f4f4ea', {weight: 400, alpha: 0.93});
            const drawn = Math.max(0.02, p.fills(4)); // it is drawn again and again
            p.within(0.3, 0.6, 1.16 * drawn, 0.2, 0,
                () => p.line([[0.33, 0.7], [0.7, 0.68], [1.1, 0.705], [1.42, 0.685]], 0.018, '#ffe08a', {alpha: 0.8}));
            p.stream(4, 1.6,
                (at, strong, i) => p.disc(0.3 + 1.16 * drawn + 0.02 * p.sway(1, i / 3), 0.7 + at * 0.12, 0.01, WHITE,
                    {alpha: strong * 0.7}));
            p.box(1.2, 0.84, 0.2, 0.045, 0.02, WHITE);
            p.box(0.9, 0.84, 0.14, 0.045, 0.02, '#ff9fb8');
        },
    },
    /** Keys of a keyboard. */
    keys: {
        aspect: 1.9,
        draw(p, now) {
            figures(now).forEach((digit, i) => {
                const x = 0.03 + i * 0.465;
                const down = i > 1 ? ['#ffd9a0', '#f3b45c'] : ['#fdfdfd', '#dfe3ea'];
                p.box(x, 0.18, 0.44, 0.7, 0.09, i > 1 ? '#b97a26' : '#9aa1ad');
                p.at(0, p.now(3, 0.25, -i * 0.12) ? 0.06 : 0, {}, () => { // pressed, one after the other
                    p.box(x, 0.12, 0.44, 0.66, 0.09, down);
                    p.box(x + 0.045, 0.15, 0.35, 0.53, 0.07, WHITE, {alpha: 0.45});
                    p.text(digit, x + 0.08, 0.23, 0.28, 0.38, '#33363d', {weight: 600, like: '8'});
                });
                if (p.time)
                    p.box(x, 0.12, 0.44, 0.76, 0.09, CANDY[i], {line: 0.02, alpha: p.pulse(3, -i * 0.12)});
            });
            small(p, now, 1.62, 0.63, 0.2, 0.1, '#33363d');
        },
    },
    /** A child's wooden blocks. */
    blocks: {
        aspect: 1.9,
        draw(p, now) {
            figures(now).forEach((digit, i) => p.at(0.25 + i * 0.465, 0.52 - 0.07 * Math.max(0, p.sway(2.2, -i / 6)), {
                turn: [-0.012, 0.015, -0.008, 0.018][i] + 0.012 * p.sway(1.5, i / 3),
            }, () => {
                p.box(-0.21, -0.21, 0.42, 0.42, 0.05, ['#f3d2a2', '#dcb079']);
                p.box(-0.165, -0.165, 0.33, 0.33, 0.03, CANDY[i], {line: 0.028});
                p.text(digit, -0.11, -0.125, 0.22, 0.25, CANDY[i], {weight: 900, like: '8'});
            }));
            small(p, now, 1.6, 0.8, 0.22, 0.12, '#f3d2a2');
        },
    },
    cat: {
        aspect: 1.75,
        draw(p, now) {
            p.path(`M1.52 0.62 C1.78 0.62 1.78 0.3 ${1.62 + 0.07 * p.sway(1.8)} ${0.2 + 0.03 * p.sway(1.8, 0.2)}`,
                '#f0a04b', {line: 0.09});
            for (const [x, way] of [[0.32, 1], [1.2, -1]]) {
                p.shape([[x - way * 0.13, 0.32], [x - way * (0.06 + 0.03 * p.sway(2.3, way / 4)), 0.02],
                    [x + way * 0.17, 0.24]], '#f0a04b', {line: 0});
                p.shape([[x - way * 0.07, 0.24], [x - way * 0.03, 0.1], [x + way * 0.08, 0.22]], '#ffc9cf');
            }
            p.box(0.12, 0.17, 1.4, 0.72, 0.3, ['#f7b264', '#ee9a42']);
            for (const x of [0.72, 0.82, 0.92])
                p.line([[x, 0.17], [x, 0.255]], 0.035, '#c9742a');
            p.box(0.24, 0.36, 1.16, 0.44, 0.2, '#fff4e2');
            time(p, now, 0.34, 0.42, 0.96, 0.32, '#5b3a1e');
            for (const x of [0.42, 1.22])
                p.oval(x, 0.9, 0.12, 0.065, '#fff4e2');
            p.face(0.82, 0.3, 0.3, {mouth: 'none'});
        },
    },
    robot: {
        aspect: 1.75,
        draw(p, now) {
            p.line([[0.875, 0.18], [0.875, 0.07]], 0.03, '#8d99ab');
            p.glow(0.875, 0.06, 0.13, '#ff5470', 0.7);
            p.disc(0.875, 0.065, 0.045, '#ff5470', {alpha: p.pulse(1.2, 0, 0.35)});
            for (const x of [0.06, 1.55])
                p.box(x, 0.4, 0.14, 0.26, 0.05, '#7a879a');
            p.box(0.15, 0.16, 1.45, 0.74, 0.18, ['#dfe6f0', '#a9b5c8']);
            p.box(0.24, 0.26, 1.27, 0.42, 0.11, '#101a2c');
            time(p, now, 0.33, 0.32, 1.09, 0.3, '#54e6ff', {weight: 600});
            for (let i = 0; i < 5; i++)
                p.box(0.68 + i * 0.085, 0.75, 0.05, 0.08, 0.02, p.now(1.5, 0.5, -i * 0.12) ? '#54e6ff' : '#5d6a7e');
            for (const x of [0.28, 1.47])
                p.disc(x, 0.79, 0.03, '#5d6a7e');
        },
    },
    cloud: {
        aspect: 1.75,
        draw(p, now) {
            for (const [x, y, r] of [[0.42, 0.5, 0.29], [0.8, 0.36, 0.33], [1.22, 0.42, 0.3], [1.42, 0.6, 0.25],
                [0.3, 0.64, 0.22]])
                p.disc(x, y, r + 0.02 * p.sway(3.4, x), ['#ffffff', '#e2efff']);
            p.box(0.2, 0.45, 1.4, 0.42, 0.21, ['#f6faff', '#d3e5fb']);
            time(p, now, 0.38, 0.37, 1.0, 0.34, '#4d6f9f');
            p.face(0.88, 0.76, 0.3, {ink: '#4d6f9f', asleep: true});
        },
    },
    /** The time is toast. */
    toaster: {
        aspect: 1.75,
        draw(p, now) {
            for (const [x, y, turn] of [[0.55, 0.23, -0.015], [1.14, 0.19, 0.02]]) {
                p.at(x, y + (p.time
                    ? 0.15 - 0.17 * Math.min(1, p.goes(4.5, turn * 3) * 9) * Math.min(1,
                        (1 - p.goes(4.5, turn * 3)) * 9)
                    : 0), {turn}, () => {
                    p.box(-0.22, -0.17, 0.44, 0.4, [0.13, 0.13, 0.02, 0.02], '#b8742f');
                    p.box(-0.175, -0.125, 0.35, 0.36, [0.1, 0.1, 0, 0], '#f2cd8b');
                    p.face(0, 0.02, 0.22);
                });
            }
            p.box(0.1, 0.36, 1.5, 0.53, 0.17, ['#ff8a80', '#e0554e']);
            p.box(0.26, 0.36, 1.18, 0.035, 0.015, '#7b2a28');
            p.box(1.58, 0.5, 0.1, 0.08, 0.03, '#4a4a52');
            for (const x of [0.3, 1.26])
                p.box(x, 0.88, 0.18, 0.05, 0.02, '#4a4a52');
            time(p, now, 0.36, 0.47, 0.98, 0.31, WHITE);
        },
    },
    /** A little games console. */
    handheld: {
        aspect: 1.75,
        draw(p, now) {
            p.box(0.02, 0.1, 1.71, 0.8, 0.26, ['#8f7cf0', '#6a55d6']);
            p.box(0.42, 0.18, 0.91, 0.64, 0.07, '#2c2650');
            p.box(0.48, 0.25, 0.79, 0.5, 0.02, '#a5cc6b');
            const text = `${now.hours}:${now.minutes}`;
            const cell = 0.045;
            const columns = text.replace(':', '').length * 4 + 1;
            p.dots(text, 0.875 - columns * cell / 2, 0.37, cell, '#25401c');
            small(p, now, 1.08, 0.65, 0.16, 0.08, '#25401c');
            p.box(0.105, 0.455, 0.24, 0.09, 0.02, '#2c2650');
            p.box(0.18, 0.38, 0.09, 0.24, 0.02, '#2c2650');
            p.disc(1.47, 0.57, p.now(1.4, 0.3) ? 0.048 : 0.062, '#ff6b9a');
            p.disc(1.6, 0.44, p.now(1.4, 0.3, 0.5) ? 0.048 : 0.062, '#ffd15c');
            if (p.time) { // someone runs and jumps under it
                const x = 0.43 + 0.85 * p.goes(3.6), y = 0.69 - 0.05 * Math.max(0, p.sway(0.9));
                p.within(0.48, 0.25, 0.79, 0.5, 0.02, () => {
                    p.box(x, y, 0.045, 0.045, 0, '#25401c');
                    p.box(x + (p.now(0.3, 0.15) ? 0 : 0.03), y + 0.04, 0.015, 0.018, 0, '#25401c');
                });
            }
        },
    },
    /** Sunset on a road into the eighties. */
    sunset: {
        aspect: 1.75,
        draw(p, now) {
            p.within(0.03, 0.08, 1.69, 0.84, 0.14, () => {
                p.box(0, 0, 1.75, 0.64, 0, ['#2a0e52', '#b02a86', '#ff7a59']);
                p.disc(0.875, 0.5, 0.33, ['#ffe66d', '#ff4f8b']);
                for (let i = 0; i < 4; i++)
                    p.box(0.5, 0.45 + i * 0.055, 0.75, 0.012 + i * 0.005, 0, '#b02a86');
                p.box(0, 0.62, 1.75, 0.4, 0, ['#1b0b3a', '#39136b']);
                for (let i = -6; i < 7; i++)
                    p.line([[0.875 + i * 0.07, 0.62], [0.875 + i * 0.32, 0.95]], 0.012, '#ff5fd2', {alpha: 0.8});
                for (const y of p.time
                    ? [0, 1, 2, 3, 4].map(i => 0.62 + 0.36 * ((i + p.goes(0.9)) / 5) ** 2)
                    : [0.625, 0.68, 0.77,
                        0.89]) // the road comes nearer
                    p.line([[0, y], [1.75, y]], 0.012, '#ff5fd2', {alpha: 0.8});
            });
            time(p, now, 0.235, 0.265, 1.31, 0.4, '#5b1366');
            time(p, now, 0.22, 0.25, 1.31, 0.4, WHITE);
        },
    },
    /** For those who can: from the bottom, lights for 1, 2, 4 and 8. */
    binary: {
        aspect: 1.35,
        draw(p, now) {
            p.box(0.03, 0.06, 1.29, 0.88, 0.14, ['#1d2433', '#111722']);
            figures(now).forEach((digit, i) => {
                for (let bit = 0; bit < 4; bit++) {
                    const x = [0.22, 0.48, 0.87, 1.13][i];
                    const y = 0.8 - bit * 0.2;
                    const lit = Number(digit) >> bit & 1;
                    if (lit)
                        p.glow(x, y, 0.15, CANDY[i], 0.5);
                    p.disc(x, y, 0.066, lit ? CANDY[i] : '#39445a',
                        {alpha: lit ? p.pulse(1.6, i / 4 + bit / 8, 0.6) : 1});
                    if (!lit && p.now(2.4, 0.12, i * 0.27 + bit * 0.41))
                        p.disc(x, y, 0.05, CANDY[i], {alpha: 0.6});
                }
            });
        },
    },
}).rocking({cloud: {over: 0.025, up: 0.02, seconds: 5}, robot: {turn: 0.004, seconds: 2.2},
    departures: {x: 0.875, y: 0, turn: 0.005, seconds: 3.6}});
