// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the calendar looks. Each draws what dates.js pageText() gives: {head, body, foot}, some of them empty, or
// {lines}.

import Cairo from 'cairo';

import {_} from './language.js';
import {Looks} from './pen.js';

const WHITE = '#ffffff', BLACK = '#1e1e22', RED = '#e01b24';

/** The date in a box: the day with what goes under it, or a date in figures. */
function day(p, {body, foot, lines}, [x, y, w, h], ink, options) {
    const line = (text, from, high, more) => p.text(text, x, y + h * from, w, h * high, ink, {...options, ...more});
    if (lines?.length > 1) {
        lines.forEach((text, i) => line(text, 0.04 + i * 0.52, 0.42));
    } else if (lines) {
        line(lines[0], 0.18, 0.66);
    } else if (foot) {
        line(body, 0.02, 0.62, {like: '28'});
        line(foot, 0.74, 0.26, {alpha: 0.8});
    } else {
        line(body, 0.06, 0.88, {like: '28'});
    }
}

/** With the month or weekday in a box of its own, which only counts if there is one. */
export function page(p, text, {head, body, ink, headInk = ink, options}) {
    if (text.head)
        p.text(text.head, ...head, headInk, options);
    day(p, text, text.head ? body : [body[0], (head[1] + body[1]) / 2, body[2], body[3] + (body[1] - head[1]) / 2], ink,
        options);
}

/** For looks with no room over the day: the month or weekday goes under it, if nothing else does. */
const headBelow = text => text.head && !text.foot && !text.lines ? {...text, foot: text.head} : text;

const paper = (p, colour = WHITE) => p.box(0.06, 0.06, 0.88, 0.88, 0.16, colour);

export const CALENDAR = new Looks({
    classic(p, text) {
        paper(p);
        p.within(0.06, 0.06, 0.88, 0.88, 0.16, () => p.glint(() => p.box(0, 0, 1, 0.35, 0, RED)));
        if (text.head) {
            p.text(text.head, 0.14, 0.118, 0.72, 0.174, WHITE);
        } else { // the rings it hangs from
            for (const x of [0.324, 0.676])
                p.disc(x, 0.205, 0.05, WHITE, {alpha: 0.9});
        }
        p.moving(0.5, 0.64, {size: 0.05, seconds: 2.4}, () => day(p, text, [0.14, 0.42, 0.72, 0.44], BLACK));
    },
    dark(p, text) {
        paper(p, ['#34363f', '#1f2026']);
        p.twinkle([[0.17, 0.2], [0.84, 0.36], [0.2, 0.82], [0.8, 0.84], [0.86, 0.14]], 0.07, '#7ab8ff');
        page(p, text, {head: [0.16, 0.15, 0.68, 0.17], body: [0.14, 0.4, 0.72, 0.42], ink: WHITE, headInk: '#7ab8ff'});
    },
    minimal(p, text, ink) {
        p.glint(() => page(p, text, {head: [0.1, 0.08, 0.8, 0.19], body: [0.06, 0.34, 0.88, 0.58], ink}),
            {colour: '#5aa7ff', alpha: 0.85});
    },
    accent(p, text) {
        paper(p, ['#5aa7ff', '#7b5cff']);
        p.within(0.06, 0.06, 0.88, 0.88, 0.16, () => p.stream(5, 5, (at, strong, i) =>
            p.disc(0.15 + i * 0.382 % 0.75, 1 - at * 0.95, 0.06 + i % 3 * 0.04, WHITE, {alpha: strong * 0.18})));
        page(p, text, {head: [0.16, 0.14, 0.68, 0.17], body: [0.14, 0.38, 0.72, 0.46], ink: WHITE});
    },
    notebook(p, text) {
        p.box(0.1, 0.12, 0.8, 0.82, 0.07, '#fffdf3');
        for (let i = 0; i < 5; i++)
            p.line([[0.14, 0.38 + i * 0.12], [0.86, 0.38 + i * 0.12]], 0.008, '#a8c8ee');
        p.line([[0.23, 0.2], [0.23, 0.92]], 0.01, '#ff9a9a');
        for (let i = 0; i < 6; i++) {
            p.disc(0.2 + i * 0.12, 0.175, 0.026, '#c9c4b4');
            p.arc(0.2 + i * 0.12, 0.115, 0.05, -0.32, 0.5, 0.022, '#8b93a3');
        }
        if (p.time) { // a pencil writes
            const x = 0.3 + 0.5 * p.fills(3.4), y = 0.86 + 0.012 * p.sway(0.35);
            p.line([[0.3, 0.86], [x, 0.86]], 0.014, '#ff9a5c');
            p.line([[x, y], [x + 0.07, y - 0.14]], 0.045, '#ffb52e');
            p.disc(x, y, 0.014, '#33507d');
        }
        page(p, text, {head: [0.28, 0.23, 0.56, 0.13], body: [0.27, 0.42, 0.58, 0.44], ink: '#33507d',
            options: {weight: 600}});
    },
    /** The corner of the page comes loose. */
    tearoff(p, text) {
        p.box(0.1, 0.13, 0.8, 0.82, 0.06, '#c8ccd6');
        p.box(0.1, 0.1, 0.8, 0.82, 0.06, '#e6e8ee');
        const loose = 0.04 * p.sway(2.6);
        p.path('M0.1 0.13 L0.9 0.13 L0.9 0.62 Q0.8 0.7 0.62 0.88 L0.1 0.88 Z', WHITE);
        p.path(`M0.62 0.88 Q0.7 0.72 ${0.65 - loose} ${0.64 - loose} Q0.78 0.7 0.9 0.62 Q0.8 0.7 0.62 0.88 Z`,
            ['#f7f8fb', '#c4c9d6']);
        p.box(0.1, 0.07, 0.8, 0.13, [0.06, 0.06, 0, 0], '#23a094');
        page(p, text, {head: [0.2, 0.25, 0.6, 0.13], body: [0.18, 0.42, 0.5, 0.36], ink: BLACK, headInk: '#23a094'});
    },
    blocks(p, text) {
        p.box(0.05, 0.82, 0.9, 0.12, 0.04, ['#b57a42', '#8f5b2b']);
        p.box(0.11, 0.34, 0.78, 0.48, 0.05, ['#f7ddb3', '#e3b97d']);
        if (!text.lines && !text.foot)
            p.line([[0.5, 0.36], [0.5, 0.8]], 0.014, '#b98a50');
        p.box(0.11, 0.08, 0.78, 0.24, 0.05, ['#ff8a6b', '#ec6446']);
        if (text.head)
            p.text(text.head, 0.18, 0.125, 0.64, 0.15, WHITE);
        else
            p.heart(0.5, 0.2, 0.13 + 0.015 * p.sway(1), WHITE);
        for (const x of [0.17, 0.83]) // two ladybirds on a walk
            p.time && p.disc(x + 0.05 * p.sway(3, x), 0.82, 0.025, '#e8464f');
        day(p, text, [0.17, 0.38, 0.66, 0.4], '#5c3a1a');
    },
    chalk(p, text) {
        p.box(0.04, 0.06, 0.92, 0.88, 0.07, ['#c08a4f', '#9b6a37']);
        p.box(0.11, 0.13, 0.78, 0.74, 0.03, ['#2f5646', '#264638']);
        page(p, text, {head: [0.2, 0.18, 0.6, 0.15], body: [0.18, 0.4, 0.64, 0.4], ink: '#f4f4ea', headInk: '#ffe08a',
            options: {weight: 400}});
        if (text.head)
            p.within(0.24, 0.3, 0.52 * Math.max(0.02, p.fills(4)), 0.12, 0,
                () => p.line([[0.26, 0.365], [0.5, 0.355], [0.74, 0.37]], 0.014,
                    '#ffb3c7'));
        p.stream(4, 3,
            (at, strong, i) => p.disc(0.2 + i * 0.19 + 0.02 * p.sway(1.7, i / 3), 0.2 + at * 0.6, 0.01, '#f4f4ea',
                {alpha: strong * 0.7}));
    },
    neon(p, text) {
        paper(p, '#160f26');
        p.within(0.06, 0.06, 0.88, 0.88, 0.16, () => p.glow(0.5, 0.55, 0.55, '#7a3cff', 0.6));
        p.box(0.12, 0.12, 0.76, 0.76, 0.11, '#ff3fa4', {line: 0.055, alpha: 0.3 * p.flicker()});
        p.box(0.12, 0.12, 0.76, 0.76, 0.11, '#ffb3dc', {line: 0.018, alpha: p.flicker()});
        page(p, text, {head: [0.22, 0.18, 0.56, 0.14], body: [0.2, 0.39, 0.6, 0.4], ink: '#9cf3ff', headInk: '#ffd76b',
            options: {weight: 300}});
    },
    cat(p, text) {
        for (const side of [-1, 1]) {
            p.shape([[0.5 + side * (0.4 + 0.03 * p.sway(1.9, side / 4)), 0.02], [0.5 + side * 0.43, 0.4],
                [0.5 + side * 0.08, 0.2]], '#f0a04b');
            p.shape([[0.5 + side * 0.35, 0.1], [0.5 + side * 0.37, 0.28], [0.5 + side * 0.2, 0.2]], '#ffc9cf');
        }
        p.box(0.06, 0.16, 0.88, 0.78, 0.3, ['#f7b264', '#ee9a42']);
        p.box(0.16, 0.4, 0.68, 0.46, 0.17, '#fff4e2');
        p.face(0.5, 0.29, 0.36);
        day(p, headBelow(text), [0.23, 0.435, 0.54, 0.39], '#5b3a1e');
    },
    bear(p, text) {
        for (const x of [0.2, 0.8]) {
            const y = 0.2 - 0.02 * p.sway(1.7, x);
            p.disc(x, y, 0.16, '#a9743f');
            p.disc(x, y, 0.09, '#e6bd8d');
        }
        p.disc(0.5, 0.42, 0.37, ['#bb854c', '#a06c38']);
        p.face(0.5, 0.34, 0.42);
        p.box(0.14, 0.47, 0.72, 0.47, 0.08, WHITE);
        for (const x of [0.15, 0.85])
            p.oval(x, 0.62, 0.08, 0.06, '#a06c38');
        day(p, headBelow(text), [0.24, 0.505, 0.52, 0.4], '#5b3a1e');
    },
    polaroid(p, text) {
        p.at(0.5, 0.5, {turn: -0.012}, () => {
            p.box(-0.4, -0.45, 0.8, 0.9, 0.035, ['#ffffff', '#eceef2']);
            p.box(-0.33, -0.38, 0.66, 0.6, 0.02, ['#77c7ff', '#ffe3b0']);
            p.within(-0.33, -0.38, 0.66, 0.6, 0.02, () => {
                p.disc(0.17, -0.2, 0.09 + 0.012 * p.sway(2.2), '#fff3a8');
                p.stream(2, 7,
                    (at, strong, i) => p.oval(-0.45 + at * 0.9, -0.24 + i * 0.12, 0.09, 0.03, WHITE,
                        {alpha: strong * 0.85}));
                p.shape([[-0.4, 0.24], [-0.12, -0.02], [0.08, 0.14], [0.2, 0.05], [0.4, 0.24]], '#3f9d78',
                    {alpha: 0.9});
            });
            day(p, {...text, foot: ''}, [-0.25, -0.33, 0.5, 0.5], WHITE, {weight: 800});
            p.text(text.head || text.foot || '♥', -0.28, 0.255, 0.56, 0.14, '#4a4f5c', {weight: 500});
        });
    },
    stamp(p, text) {
        p.box(0.09, 0.07, 0.82, 0.86, 0, '#fbf5e6');
        const {cr} = p;
        for (let i = 0; i < 9; i++) { // its teeth
            for (const [x, y] of [[0.09 + i * 0.1025, 0.07], [0.09 + i * 0.1025, 0.93], [0.09, 0.07 + i * 0.1075],
                [0.91, 0.07 + i * 0.1075]]) {
                cr.save();
                cr.setOperator(Cairo.Operator.CLEAR);
                p.disc(x, y, 0.028, WHITE);
                cr.restore();
            }
        }
        p.box(0.17, 0.15, 0.66, 0.7, 0.015, ['#e8604c', '#c23b3b']);
        page(p, text, {head: [0.24, 0.2, 0.52, 0.13], body: [0.22, 0.38, 0.56, 0.4], ink: '#fbf5e6'});
        const pressed = p.time ? Math.min(1, p.goes(3.5) * 6) : 1; // the postmark comes down
        for (const r of [0.17, 0.12])
            p.disc(0.8, 0.22, r * (1.8 - 0.8 * pressed), '#2f3a56',
                {line: 0.014, alpha: 0.7 * pressed * Math.min(1, 6 - 6 * p.goes(3.5))});
    },
    cake(p, text) {
        for (const [x, c] of [[0.3, '#6fd3ff'], [0.5, '#ffd15c'], [0.7, '#9be27a']]) {
            p.box(x - 0.022, 0.14, 0.044, 0.18, 0.012, c);
            p.glow(x, 0.09, 0.1, '#ffb52e', 0.6);
            p.path(`M${x + 0.02 * p.sway(0.7, x)} ${0.03 + 0.015 * p.sway(0.43, x)} Q${x + 0.045} 0.1 ${x} 0.135 Q${x - 0.045} 0.1 ${x} 0.03 Z`,
                ['#ffe066',
                    '#ff8a2b']);
        }
        p.box(0.1, 0.32, 0.8, 0.56, 0.08, ['#fff0d9', '#f3cf9d']);
        p.path('M0.1 0.44 L0.1 0.38 Q0.1 0.3 0.18 0.3 L0.82 0.3 Q0.9 0.3 0.9 0.38 L0.9 0.44 Q0.83 0.54 0.77 0.44 Q0.68 0.58 0.6 0.44 Q0.5 0.53 0.42 0.44 ' +
            'Q0.32 0.57 0.25 0.44 Q0.17 0.52 0.1 0.44 Z', '#ff8fc0');
        p.box(0.04, 0.87, 0.92, 0.055, 0.027, '#dfe5ef');
        day(p, headBelow(text), [0.2, 0.52, 0.6, 0.33], '#7a3f57');
    },
    ghost(p, text) {
        p.path('M0.1 0.92 L0.1 0.46 C0.1 -0.1 0.9 -0.1 0.9 0.46 L0.9 0.92 Q0.83 0.82 0.77 0.9 Q0.7 0.98 0.63 0.9 Q0.56 0.82 0.5 0.9 Q0.43 0.98 0.37 ' +
            '0.9 Q0.3 0.82 0.23 0.9 Q0.17 0.98 0.1 0.92 Z',
            ['#ffffff', '#d9def2']);
        p.face(0.5, 0.25, 0.4, {mouth: 'open'});
        day(p, headBelow(text), [0.22, 0.42, 0.56, 0.38], '#565f8a');
    },
    ticket(p, text) {
        const {cr} = p;
        p.at(0.5, 0.5, {turn: -0.015}, () => {
            p.box(-0.45, -0.34, 0.9, 0.68, 0.06, ['#ffd06b', '#f7a93b']);
            for (const x of [-0.45, 0.45]) {
                cr.save();
                cr.setOperator(Cairo.Operator.CLEAR);
                p.disc(x, 0, 0.075, WHITE);
                cr.restore();
            }
            for (let i = 0; i < 7; i++)
                p.box(-0.21, -0.28 + i * 0.085, 0.016, 0.045, 0.006, p.now(2, 0.4, -i / 7) ? '#fff3c9' : '#c97a1c');
            p.at(-0.3, 0, {turn: -0.25}, () => p.text(text.head || _('TODAY'), -0.24, -0.05, 0.48, 0.1, '#8a4d0c'));
            day(p, text, [-0.14, -0.25, 0.48, 0.5], '#5c3208');
        });
    },
    /** A page of an old computer game. */
    pixel(p, text) {
        p.box(0.06, 0.06, 0.88, 0.88, 0, '#1a1c2c');
        p.box(0.1, 0.1, 0.8, 0.8, 0, '#f4f4f4');
        p.box(0.1, 0.1, 0.8, 0.2, 0, '#b13e53');
        for (const x of [0.22, 0.7])
            p.box(x, 0.02, 0.08, 0.16, 0, '#5d275d');
        if (p.time) { // round the edge
            const at = p.goes(4) * 4, side = Math.floor(at), far = at - side;
            const corner = [[0.1 + 0.755 * far, 0.855], [0.855, 0.855 - 0.54 * far], [0.855 - 0.755 * far, 0.315],
                [0.1, 0.315 + 0.54 * far]][side];
            p.box(...corner, 0.045, 0.045, 0, '#38b764');
        }
        if (text.head)
            p.text(text.head, 0.32, 0.135, 0.36, 0.13, '#f4f4f4', {font: 'Monospace'});
        const {body, lines} = text;
        if (/^\d+$/.test(body ?? '') && !lines) {
            const cell = text.foot ? 0.062 : 0.084, columns = body.length * 4 - 1;
            p.dots(body, 0.5 - columns * cell / 2, 0.38, cell, '#1a1c2c');
            if (text.foot)
                p.text(text.foot, 0.2, 0.74, 0.6, 0.12, '#1a1c2c', {font: 'Monospace'});
        } else {
            day(p, text, [0.16, 0.36, 0.68, 0.48], '#1a1c2c', {font: 'Monospace'});
        }
    },
    leaf(p, text) {
        p.path('M0.5 0.98 C0.02 0.86 -0.04 0.36 0.14 0.04 C0.32 0.16 0.42 0.1 0.52 0.02 C0.62 0.1 0.72 0.14 0.87 0.04 C1.06 0.4 0.96 0.86 0.5 0.98 Z',
            ['#8bd17c', '#3f9a56']);
        p.line([[0.5, 0.95], [0.5, 0.1]], 0.014, '#d5f3c6', {alpha: 0.5});
        for (const [y, side] of [[0.4, -1], [0.4, 1], [0.62, -1], [0.62, 1]])
            p.line([[0.5, y + 0.1], [0.5 + side * 0.32, y - 0.1]], 0.01, '#d5f3c6', {alpha: 0.45});
        page(p, text, {head: [0.24, 0.17, 0.52, 0.14], body: [0.2, 0.36, 0.6, 0.4], ink: WHITE});
    },
    moon(p, text) {
        p.disc(0.5, 0.5, 0.46, ['#1c2352', '#43347f']);
        for (const [x, y, r] of [[0.2, 0.3, 0.022], [0.82, 0.38, 0.018], [0.7, 0.14, 0.026], [0.16, 0.62, 0.016],
            [0.84, 0.66, 0.024]])
            p.star(x, y, r * 2, '#ffe9a8');
        p.twinkle([[0.2, 0.3], [0.82, 0.38], [0.7, 0.14], [0.16, 0.62], [0.84, 0.66], [0.5, 0.9]], 0.09);
        p.path('M0.42 0.07 C0.3 0.12 0.28 0.28 0.42 0.31 C0.34 0.24 0.35 0.13 0.42 0.07 Z', '#ffe9a8');
        page(p, text, {head: [0.4, 0.14, 0.26, 0.12], body: [0.2, 0.36, 0.6, 0.42], ink: WHITE, headInk: '#c9c3ff'});
    },
    gift(p, text) {
        p.box(0.1, 0.34, 0.8, 0.6, 0.05, ['#6fd0c0', '#38a596']);
        p.twinkle([[0.1, 0.12], [0.88, 0.14], [0.16, 0.6], [0.86, 0.7], [0.5, 0.04]], 0.08, '#ffe066');
        p.box(0.05, 0.24, 0.9, 0.17, 0.045, ['#8be0d2', '#4bb9a9']);
        for (const side of [-1, 1])
            p.path(`M0.5 0.24 C${0.5 + side * 0.1} -0.02 ${0.5 + side * 0.38} 0.02 ${0.5 + side * 0.3} 0.15 C${0.5 + side * 0.27} 0.22 ` +
                `${0.5 + side * 0.12} 0.23 0.5 0.24 Z`, '#ff6b81');
        p.box(0.44, 0.24, 0.12, 0.17, 0, '#ff6b81');
        p.disc(0.5, 0.22, 0.065 + 0.008 * p.sway(1.2), '#e84a63');
        p.box(0.2, 0.46, 0.6, 0.42, 0.05, '#fffaf0');
        day(p, headBelow(text), [0.26, 0.49, 0.48, 0.36], '#2d6b62');
    },
}).rocking({
    tearoff: {y: 0.1, turn: 0.006}, blocks: {turn: 0.004, seconds: 2.4}, polaroid: {y: 0.05, turn: 0.014, seconds: 3.6},
    ghost: {up: 0.035, over: 0.015,
        seconds: 3.2},
    ticket: {turn: 0.01, seconds: 3.4}, leaf: {y: 0.98, turn: 0.018, seconds: 3.8},
    gift: {y: 0.94, turn: 0.008, seconds: 1.6}, cat: {y: 0.94, turn: 0.006},
});
