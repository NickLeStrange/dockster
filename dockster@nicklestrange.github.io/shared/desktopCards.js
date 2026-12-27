// SPDX-License-Identifier: GPL-2.0-or-later
//
// Wide cards for the widgets that are buttons, on the desktop: the widget's picture at `icon` [x, y, size], with its
// name and what there is to tell beside it. `aspect` is without the picture's extra width, as some are wider than high.
// Each draws {name, detail, extra: how much wider the card is}.

import {Looks} from './pen.js';

const WHITE = '#ffffff', DARK = '#23262e';

/** Both texts, one above the other; only the name in the middle if there is nothing to tell. */
export function words(p, {name, detail, extra}, ink, {x = 0.98, w = 1.7, y = 0.24, h = 0.52, ...options} = {}) {
    const left = x + extra;
    if (!detail) {
        p.text(name, left, y + h * 0.25, w, h * 0.5, ink, {left: true, like: 'Clipboard', ...options});
        return;
    }
    p.text(name, left, y, w, h * 0.5, ink, {left: true, like: 'Clipboard', ...options});
    p.text(detail, left, y + h * 0.66, w, h * 0.34, ink,
        {left: true, weight: 500, alpha: 0.8, like: '8 waiting', ...options});
}

const card = (aspect, draw, icon = [0.16, 0.16, 0.68], colour = null) => ({aspect, size: 1.35, icon, colour, draw});

/** A light that slides over a card, if things move. */
const sheen = (p, [x, y, w, h, r], colour = WHITE, alpha = 0.3) => p.within(x, y, w, h, r, () =>
    p.time && p.box(x + p.goes(4.5) * (w + 1.6) - 0.8, y - 0.3, 0.3, h + 0.6, 0, colour, {turn: 0.06, alpha}));

export const DESKTOP_CARDS = new Looks({
    glass: card(2.85, (p, d, ink) => {
        p.box(0.02, 0.03, 2.81 + d.extra, 0.94, 0.24, '#0f1220', {alpha: 0.42});
        p.box(0.03, 0.04, 2.79 + d.extra, 0.92, 0.23, ink, {line: 0.018, alpha: 0.35});
        sheen(p, [0.02, 0.03, 2.81 + d.extra, 0.94, 0.24], ink, 0.16);
        words(p, d, ink);
    }),
    light: card(2.85, (p, d) => {
        p.box(0.02, 0.03, 2.81 + d.extra, 0.94, 0.2, [WHITE, '#eef1f6']);
        sheen(p, [0.02, 0.03, 2.81 + d.extra, 0.94, 0.2], '#7aa8ff', 0.28);
        words(p, d, DARK);
    }, undefined, DARK),
    sunrise: card(2.85, (p, d) => {
        p.box(0.02, 0.03, 2.81 + d.extra, 0.94, 0.3, ['#ff8a7a', '#8a5cf0']);
        p.within(0.02, 0.03, 2.81 + d.extra, 0.94, 0.3, () => {
            p.disc(2.5 + d.extra - 0.25 * p.sway(7), 0.9 + 0.08 * p.sway(3), 0.55, WHITE, {alpha: 0.12});
            p.disc(2.2 + d.extra + 0.3 * p.sway(5.5), 0.1 + 0.1 * p.sway(3.7), 0.3, WHITE, {alpha: 0.1});
            p.stream(5, 4.5,
                (at, strong, i) => p.disc((0.3 + i * 0.618) % 1 * (2.8 + d.extra), 1 - at, 0.05 + i % 3 * 0.03, WHITE,
                    {alpha: strong * 0.2}));
        });
        words(p, d, WHITE);
    }),
    neon: card(2.85, (p, d) => {
        const w = 2.81 + d.extra;
        p.box(0.02, 0.03, w, 0.94, 0.24, '#140e24');
        for (const [line, alpha, c] of [[0.08, 0.35, '#39e6ff'], [0.022, 1, '#d5fbff']])
            p.box(0.07, 0.08, w - 0.1, 0.84, 0.2, c, {line, alpha: alpha * p.flicker()});
        p.stream(1, 3,
            (at, strong) => p.line([[0.2 + at * (w - 0.7), 0.08], [0.4 + at * (w - 0.7), 0.08]], 0.035, '#ffb3dc',
                {alpha: strong}));
        p.stream(1, 3,
            (at, strong) => p.line([[w - 0.2 - at * (w - 0.7), 0.92], [w - 0.4 - at * (w - 0.7), 0.92]], 0.035,
                '#ffb3dc', {alpha: strong}));
        words(p, d, '#ffb3dc', {weight: 400});
    }, [0.19, 0.19, 0.62]),
    paper: card(2.85, (p, d) => {
        const w = 2.78 + d.extra;
        p.box(0.04, 0.09, w, 0.88, 0.02, '#000000', {alpha: 0.2});
        p.box(0.02, 0.05, w, 0.88, 0.02, ['#fffdf3', '#f7f0d9']);
        for (let i = 0; i < 4; i++)
            p.line([[0.1, 0.26 + i * 0.17], [w - 0.06, 0.26 + i * 0.17]], 0.008, '#a8c8ee');
        p.box(w * 0.42, 0, 0.5, 0.13, 0.01, '#ffd98a', {alpha: 0.85, turn: -0.006});
        words(p, d, '#33507d');
    }, undefined, '#33507d'),
    wood: card(2.85, (p, d) => {
        const w = 2.81 + d.extra;
        for (const x of [0.4, w - 0.36])
            p.line([[x, 0], [x, 0.14]], 0.03, '#c9b48a');
        p.box(0.02, 0.1, w, 0.86, 0.08, ['#c98a4c', '#93592a']);
        for (const [y, bend] of [[0.3, 0.05], [0.55, -0.05], [0.78, 0.04]])
            p.path(`M0.08 ${y} Q${w * 0.3} ${y + bend} ${w * 0.55} ${y} Q${w * 0.8} ${y - bend} ${w - 0.05} ${y}`,
                '#7a4520', {line: 0.012, alpha: 0.55});
        for (const x of [0.4, w - 0.36])
            p.disc(x, 0.165, 0.028, '#5e3a1c');
        words(p, d, '#fff3d9', {y: 0.29});
    }, [0.18, 0.22, 0.63]),
    ticket: card(2.85, (p, d) => {
        const w = 2.81 + d.extra, cut = 0.92 + d.extra;
        p.box(0.02, 0.06, cut - 0.02, 0.88, [0.1, 0.05, 0.05, 0.1], ['#ffd76b', '#f7a93b']);
        p.box(cut, 0.06, w - cut, 0.88, [0.05, 0.1, 0.1, 0.05], ['#ffe08a', '#fbb84a']);
        for (let i = 0; i < 8; i++)
            p.box(cut - 0.008, 0.11 + i * 0.1, 0.016, 0.055, 0.008, '#b56a12');
        for (let i = 0; i < 12; i++)
            p.box(w - 0.24, 0.17 + i * 0.056, 0.13, i % 3 ? 0.018 : 0.034, 0, '#8a4d0c');
        if (p.time) { // it is read
            const y = 0.5 + 0.34 * p.sway(2.4);
            p.line([[w - 0.3, y], [w - 0.05, y]], 0.022, '#ff3b30', {alpha: 0.85});
        }
        words(p, d, '#6b3a08', {x: 1.02, w: 1.45});
    }, [0.14, 0.17, 0.66], '#6b3a08'),
    /** It says so itself. */
    speech: card(2.95, (p, d) => {
        p.box(0.98 + d.extra, 0.06, 1.95, 0.82, 0.24, [WHITE, '#e6edf7']);
        p.shape([[1.04 + d.extra, 0.4], [0.84 + d.extra, 0.56], [1.04 + d.extra, 0.64]], '#f0f4fa');
        words(p, d, DARK, {x: 1.14, w: 1.62, y: 0.22, h: 0.5});
    }, [0.02, 0.1, 0.8]),
    cassette: card(2.85, (p, d) => {
        const w = 2.81 + d.extra;
        p.box(0.02, 0.03, w, 0.94, 0.09, ['#4fc3b5', '#24756b']);
        p.box(0.1, 0.12, w - 0.16, 0.6, 0.05, '#fff6e2');
        p.box(0.1, 0.58, w - 0.16, 0.07, 0, '#ff9a5c');
        p.box(0.1, 0.65, w - 0.16, 0.07, 0, '#e8464f');
        p.shape([[w * 0.3, 0.97], [w * 0.34, 0.79], [w * 0.68, 0.79], [w * 0.72, 0.97]], '#175049');
        for (const x of [0.1, w - 0.06])
            p.disc(x, 0.88, 0.025, '#175049');
        for (const x of [w * 0.42, w * 0.5, w * 0.58]) // its reels
            p.at(x, 0.88, {turn: p.goes(2.4)},
                () => p.time && p.round(5, 0.04).forEach(([dx, dy]) => p.disc(dx, dy, 0.012, '#fff6e2')));
        words(p, d, '#24453f', {x: 0.78, y: 0.165, h: 0.37, w: 1.9});
    }, [0.17, 0.13, 0.44], '#24453f'),
    cloud: card(2.9, (p, d) => {
        const w = 2.86 + d.extra;
        for (const [x, y, r] of [[0.42, 0.46, 0.34], [w * 0.36, 0.36, 0.33], [w * 0.6, 0.38, 0.35],
            [w * 0.8, 0.44, 0.31]])
            p.disc(x + 0.03 * p.sway(3.4, x), y - 0.03 * p.sway(2.6, x), r, [WHITE, '#e2efff']);
        p.box(0.03, 0.36, w - 0.02, 0.58, 0.29, ['#f7fbff', '#cfe3fa']);
        words(p, d, '#3f6fae', {y: 0.3, w: 1.6});
    }, [0.2, 0.22, 0.6], '#3f6fae'),
}).rocking({
    paper: {x: 1.2, y: 0, turn: 0.004, seconds: 2.8}, wood: {y: 0, turn: 0.005, seconds: 2.6},
    ticket: {turn: 0.004, up: 0.012, seconds: 2.4},
        speech: {up: 0.025, seconds: 2.2},
    cloud: {over: 0.03, up: 0.012, seconds: 4},
});
