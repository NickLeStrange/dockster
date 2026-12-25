// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the analogue clock looks. The faces are drawn round (0, 0), in a circle of radius 1.
//
// Each has face(p, ink), all but the hands, and hands: their colour, or how to draw them: hands(p, hour, minute, ink), given how far
// round each is (0 to 1).

import {Looks} from './pen.js';

const WHITE = '#ffffff', BLACK = '#1e1e22', RED = '#e01b24';

const way = (turn, far) => [Math.sin(turn * 2 * Math.PI) * far, -Math.cos(turn * 2 * Math.PI) * far];
const hand = (p, turn, from, to, line, colour) => p.line([way(turn, from), way(turn, to)], line, colour);

/** A bar without round ends. */
const bar = (p, turn, from, to, w, colour) => p.at(0, 0, {turn}, () => p.box(-w / 2, -to, w, to - from, 0, colour));

function ticks(p, count, from, to, w, colour, skip = 0) {
    for (let i = 0; i < count; i++) {
        if (!skip || i % skip)
            bar(p, i / count, from, to, w, colour);
    }
}

const numbers = (p, all, far, size, colour, options) => all.forEach(n => {
    const [x, y] = way(n / 12, far);
    p.text(n, x - size * 0.75, y - size / 2, size * 1.5, size, colour, {like: '8', ...options});
});
const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], QUARTERS = [12, 3, 6, 9];

const FACES = {
    classic: {
        face(p) {
            p.disc(0, 0, 0.96, WHITE);
            p.disc(0, 0, 0.92, '#3c3c42', {line: 0.08});
            ticks(p, 12, 0.68, 0.8, 0.05, BLACK);
        },
        hands: BLACK,
    },
    numbers: {
        face(p) {
            p.disc(0, 0, 0.96, '#faf6ec');
            p.disc(0, 0, 0.93, '#a68452', {line: 0.06});
            numbers(p, HOURS, 0.7, 0.2, '#46341e');
        },
        hands: '#46341e',
    },
    minimal: {
        face: (p, ink) => p.disc(0, 0, 0.88, ink, {line: 0.09, alpha: 0.9}),
        hands: null,
    },
    night: {
        face(p) {
            p.disc(0, 0, 0.96, '#161822');
            p.disc(0, 0, 0.94, '#5a6282', {line: 0.04});
            ticks(p, 12, 0.76, 0.84, 0.05, '#6ec8ff');
            numbers(p, QUARTERS, 0.58, 0.25, '#e1ebff');
        },
        hands: '#6ec8ff',
    },
    station: {
        face(p) {
            p.disc(0, 0, 0.96, WHITE);
            p.disc(0, 0, 0.95, '#96969c', {line: 0.03});
            ticks(p, 60, 0.82, 0.88, 0.022, BLACK);
            ticks(p, 12, 0.64, 0.88, 0.075, BLACK);
        },
        hands(p, hour, minute) {
            bar(p, hour, -0.16, 0.46, 0.14, BLACK);
            bar(p, minute, -0.16, 0.7, 0.1, BLACK);
        },
    },
    cat: {
        face(p) {
            for (const side of [-1, 1]) {
                p.shape([[side * 0.82, -0.98], [side * 0.86, -0.25], [side * 0.22, -0.72]], '#5b5f73');
                p.shape([[side * 0.73, -0.8], [side * 0.74, -0.42], [side * 0.42, -0.66]], '#ffb3c0');
            }
            p.disc(0, 0.08, 0.86, ['#6c7088', '#4c5063']);
            p.disc(0, 0.08, 0.7, '#eef0f7');
            for (const side of [-1, 1]) {
                for (const dy of [0.36, 0.48])
                    p.line([[side * 0.62, dy], [side * 0.98, dy + (dy - 0.42) * 0.8]], 0.03, '#d5d8e4');
            }
            ticks(p, 4, 0.5, 0.58, 0.05, '#9aa0b5');
            p.face(0, 0.36, 0.55, {mouth: 'smile'});
        },
        hands: '#ff7d5c',
    },
    /** Its eyes look at the hour and at the minutes. */
    owl: {
        face(p) {
            p.path('M-0.86 -0.98 Q-0.5 -0.76 0 -0.76 Q0.5 -0.76 0.86 -0.98 C0.98 -0.3 0.98 0.98 0 0.98 C-0.98 0.98 -0.98 -0.3 -0.86 -0.98 Z',
                ['#a9774f', '#7c5233']);
            p.oval(0, 0.62, 0.5, 0.36, '#e8cda6');
            for (const [x, y] of [[-0.2, 0.55], [0.2, 0.55], [0, 0.66], [-0.2, 0.78], [0.2, 0.78]])
                p.arc(x, y, 0.08, 0.3, 0.7, 0.04, '#a9774f');
            for (const x of [-0.42, 0.42]) {
                p.disc(x, -0.16, 0.46, '#f7ead2');
                p.disc(x, -0.16, 0.36, WHITE);
                p.disc(x, -0.16, 0.36, '#f0b43c', {line: 0.06});
            }
            p.shape([[-0.12, 0.12], [0.12, 0.12], [0, 0.36]], '#f0a02c');
        },
        hands(p, hour, minute) {
            for (const [x, turn, colour] of [[-0.42, hour, '#2b2320'], [0.42, minute, '#2b2320']]) {
                const [dx, dy] = way(turn, 0.18);
                p.disc(x + dx, -0.16 + dy, 0.15, colour);
                p.disc(x + dx * 1.2, -0.16 + dy * 1.2, 0.045, WHITE);
            }
        },
    },
    pizza: {
        face(p) {
            p.disc(0, 0, 0.96, ['#e2a04e', '#b9722c']);
            p.disc(0, 0, 0.8, '#d2402c');
            p.disc(0, 0, 0.76, ['#ffd766', '#fbbf45']);
            for (const i of [0, 2, 4, 6, 8, 10]) {
                const [x, y] = way(i / 12, 0.55);
                p.disc(x, y, 0.13, '#c93a2b');
                p.disc(x - 0.03, y - 0.03, 0.03, '#e8745f');
            }
            for (const i of [1, 3, 5, 7, 9, 11])
                p.oval(...way(i / 12, 0.6), 0.1, 0.045, '#4f9a3a', {turn: i / 12});
        },
        hands: '#6b3315',
    },
    melon: {
        face(p) {
            p.disc(0, 0, 0.96, '#2f7d3b');
            ticks(p, 12, 0.86, 0.96, 0.12, '#1f5c2a');
            p.disc(0, 0, 0.86, '#e8f6d6');
            p.disc(0, 0, 0.78, ['#ff6b70', '#f04a55']);
            for (let i = 0; i < 12; i++)
                p.oval(...way(i / 12, 0.62), 0.04, 0.075, '#3a1e1e', {turn: i / 12});
        },
        hands: WHITE,
    },
    sunflower: {
        face(p) {
            for (let i = 0; i < 24; i++)
                p.oval(...way(i / 24, i % 2 ? 0.76 : 0.7), 0.12, 0.25, i % 2 ? '#f5a91d' : '#ffcf3d', {turn: i / 24});
            p.disc(0, 0, 0.62, ['#8a5527', '#5d3513']);
            for (let i = 0; i < 40; i++)
                p.disc(...way(i * 0.382, 0.09 * Math.sqrt(i)), 0.025, '#b67b3c');
        },
        hands: '#fff3c4',
    },
    record: {
        face(p) {
            p.disc(0, 0, 0.96, '#17171b');
            for (const r of [0.88, 0.78, 0.68, 0.58, 0.48])
                p.disc(0, 0, r, '#34343c', {line: 0.018});
            for (const at of [0.06, 0.56])
                p.slice(0, 0, 0.93, at, at + 0.09, WHITE, {alpha: 0.12});
            p.disc(0, 0, 0.36, ['#ff8a3d', '#ff5a5f']);
            numbers(p, QUARTERS, 0.8, 0.16, '#e9e9ef');
        },
        hands: '#ffe9d2',
    },
    doughnut: {
        face(p) {
            p.disc(0, 0, 0.96, ['#e8b06a', '#c98a42']);
            p.star(0, 0, 0.88, '#ff8fc0', {points: 14, inner: 0.94});
            p.disc(0, 0, 0.84, '#ff8fc0');
            for (let i = 0; i < 36; i++) {
                const [x, y] = way(i * 0.382, 0.42 + (i * 0.618 % 1) * 0.36);
                p.at(x, y, {turn: i * 0.27}, () => p.line([[-0.045, 0], [0.045, 0]], 0.045, ['#ffffff', '#ffe066', '#7be0ff', '#9b6bff'][i % 4]));
            }
            p.disc(0, 0, 0.28, '#c98a42');
            p.disc(0, 0.03, 0.24, '#5b3317');
        },
        hands: '#6b2346',
    },
    egg: {
        face(p) {
            p.path('M-0.9 -0.1 C-0.98 -0.62 -0.5 -1 -0.05 -0.92 C0.3 -1 0.86 -0.8 0.9 -0.32 C1.06 0.1 0.9 0.42 0.74 0.62 C0.5 0.98 0.12 0.86 -0.12 ' +
                '0.94 C-0.62 1 -0.9 0.6 -0.86 0.3 Z', [WHITE, '#e9edf2']);
            p.disc(0, 0, 0.5, ['#ffd23f', '#ff9f1c']);
            p.oval(-0.17, -0.22, 0.14, 0.09, WHITE, {alpha: 0.7, turn: -0.1});
            ticks(p, 12, 0.66, 0.74, 0.045, '#b9c0cb');
        },
        hands: '#5b3a12',
    },
    neon: {
        face(p) {
            p.disc(0, 0, 0.96, '#150d26');
            p.glow(0, 0, 0.95, '#8a2be2', 0.5);
            p.disc(0, 0, 0.82, '#ff3fa4', {line: 0.16, alpha: 0.28});
            p.disc(0, 0, 0.82, '#ffb3dc', {line: 0.05});
            QUARTERS.forEach(n => hand(p, n / 12, 0.56, 0.64, 0.07, '#8ff4ff'));
        },
        hands: '#8ff4ff',
    },
    radar: {
        face(p) {
            p.disc(0, 0, 0.96, '#0b1f14');
            for (const r of [0.3, 0.58, 0.86])
                p.disc(0, 0, r, '#2f9e5b', {line: 0.025, alpha: 0.7});
            p.line([[-0.86, 0], [0.86, 0]], 0.02, '#2f9e5b', {alpha: 0.6});
            p.line([[0, -0.86], [0, 0.86]], 0.02, '#2f9e5b', {alpha: 0.6});
            p.disc(0, 0, 0.94, '#5a6b62', {line: 0.07});
        },
        hands(p, hour, minute) {
            for (let i = 0; i < 12; i++)
                p.slice(0, 0, 0.86, minute - (i + 1) * 0.016, minute - i * 0.016, '#5dff9a', {alpha: 0.42 * (1 - i / 12)});
            hand(p, minute, 0, 0.86, 0.045, '#a8ffc8');
            const [x, y] = way(hour, 0.58);
            p.glow(x, y, 0.26, '#ffdf5d', 0.7);
            p.disc(x, y, 0.1, '#ffdf5d');
        },
    },
    clockwork: {
        face(p) {
            p.disc(0, 0, 0.96, ['#4a3826', '#2c2015']);
            for (const [x, y, r, colour, points] of [[-0.3, -0.26, 0.5, '#c9913f', 12], [0.44, 0.1, 0.38, '#a56e2b', 10], [-0.12, 0.52, 0.32, '#dcb15f', 9]]) {
                p.star(x, y, r, colour, {points, inner: 0.82});
                p.disc(x, y, r * 0.55, '#3a2b1c');
                for (let i = 0; i < 3; i++)
                    p.at(x, y, {turn: i / 6}, () => p.box(-r * 0.6, -r * 0.07, r * 1.2, r * 0.14, 0, colour));
                p.disc(x, y, r * 0.16, colour);
            }
            p.disc(0, 0, 0.9, '#d9a84f', {line: 0.13});
            ticks(p, 12, 0.85, 0.95, 0.045, '#4a3012');
        },
        hands: '#fff1cf',
    },
    /** The hours are stars, and a moon goes round with the minutes. */
    space: {
        face(p) {
            p.disc(0, 0, 0.96, ['#141a4a', '#3b2a72']);
            for (let i = 0; i < 12; i++)
                p.star(...way(i / 12, 0.78), i % 3 ? 0.05 : 0.1, '#ffe9a8');
            for (let i = 0; i < 14; i++)
                p.disc(...way(i * 0.382, 0.2 + (i * 0.618 % 1) * 0.45), 0.014, WHITE, {alpha: 0.7});
            p.disc(0, 0, 0.55, WHITE, {line: 0.012, alpha: 0.25});
        },
        hands(p, hour, minute) {
            hand(p, hour, 0, 0.4, 0.09, '#ff9e6d');
            const [x, y] = way(minute, 0.55);
            hand(p, minute, 0, 0.4, 0.035, '#cfd6ff');
            p.disc(x, y, 0.13, ['#ffffff', '#c3c9e6']);
            p.disc(x + 0.03, y - 0.02, 0.03, '#a9b0d0');
            p.disc(0, 0, 0.17, ['#5cc8ff', '#2f7de0']);
            p.oval(0.02, -0.03, 0.09, 0.05, '#63d08a', {turn: 0.1});
        },
    },
    lemon: {
        face(p) {
            p.disc(0, 0, 0.96, ['#ffd92e', '#f2b705']);
            p.disc(0, 0, 0.86, '#fffbe0');
            for (let i = 0; i < 12; i++)
                p.slice(...way((i + 0.5) / 12, 0.09), 0.7, i / 12 + 0.012, (i + 1) / 12 - 0.012, '#ffe45c');
        },
        hands: '#3d7a2f',
    },
    ladybird: {
        face(p) {
            for (const side of [-1, 1])
                p.path(`M${side * 0.15} -0.8 Q${side * 0.25} -1 ${side * 0.46} -0.98`, '#23232b', {line: 0.05});
            p.disc(0, -0.62, 0.34, '#23232b');
            for (const side of [-1, 1])
                p.disc(side * 0.15, -0.8, 0.06, WHITE);
            p.disc(0, 0.12, 0.82, ['#ff5148', '#d3261f']);
            p.line([[0, -0.68], [0, 0.93]], 0.04, '#23232b');
            for (const [x, y, r] of [[-0.42, -0.2, 0.14], [0.42, -0.2, 0.14], [-0.5, 0.35, 0.13], [0.5, 0.35, 0.13], [-0.24, 0.66, 0.1], [0.24, 0.66, 0.1]])
                p.disc(x, y, r, '#23232b');
        },
        hands: '#fff4e0',
    },
    panda: {
        face(p) {
            for (const side of [-1, 1])
                p.disc(side * 0.66, -0.66, 0.3, '#2a2a31');
            p.disc(0, 0.05, 0.9, [WHITE, '#e8ebf2']);
            for (const side of [-1, 1]) {
                p.oval(side * 0.36, 0.02, 0.2, 0.26, '#2a2a31', {turn: side * 0.08});
                p.disc(side * 0.33, -0.02, 0.07, WHITE);
                p.oval(side * 0.6, 0.38, 0.11, 0.07, '#ff9fb0', {alpha: 0.7});
            }
            p.oval(0, 0.33, 0.1, 0.07, '#2a2a31');
            p.arc(0, 0.42, 0.13, 0.32, 0.68, 0.045, '#2a2a31');
            ticks(p, 12, 0.76, 0.84, 0.05, '#9aa3b5');
        },
        hands: '#3f9b57',
    },
};

/** On p, round (0, 0). time: a Date; seconds: with a hand for them */
export function drawHands(p, hands, {time, seconds}, ink) {
    const minute = (time.getMinutes() + (seconds ? time.getSeconds() / 60 : 0)) / 60, hour = (time.getHours() % 12 + minute) / 12;
    if (typeof hands === 'function') {
        hands(p, hour, minute, ink);
    } else {
        hand(p, hour, 0, 0.46, 0.11, hands ?? ink);
        hand(p, minute, 0, 0.7, 0.08, hands ?? ink);
    }
    if (seconds) {
        hand(p, time.getSeconds() / 60, -0.18, 0.72, 0.035, RED);
        p.disc(0, 0, 0.07, RED);
    } else if (typeof hands !== 'function') {
        p.disc(0, 0, 0.07, hands ?? ink);
    }
}

export const ANALOG = new Looks(Object.fromEntries(Object.entries(FACES).map(([name, {face, hands}]) => [name, (p, now, ink) => p.at(0.5, 0.5,
    {size: 0.5}, () => {
    face(p, ink);
    drawHands(p, hands, now, ink);
})])));
