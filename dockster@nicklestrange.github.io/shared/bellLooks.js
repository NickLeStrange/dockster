// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the notification bell looks. Each draws {waiting: there are some, quiet: they don't pop up, and then most of them
// sleep}.

import Cairo from 'cairo';

import {Looks} from './pen.js';

const WHITE = '#ffffff';

export const bell = (k = 1) => {
    const n = (...v) => v.map(c => 0.5 + c * k).join(' ');
    return `M${n(-0.33, 0.21)} C${n(-0.24, 0.13)} ${n(-0.24, 0.04)} ${n(-0.24, -0.07)} C${n(-0.24, -0.24)} ${n(-0.13, -0.33)} ${n(0, -0.33)} ` +
        `C${n(0.13, -0.33)} ${n(0.24, -0.24)} ${n(0.24, -0.07)} C${n(0.24, 0.04)} ${n(0.24, 0.13)} ${n(0.33, 0.21)} Z`;
};

function solidBell(p, colour, k = 1) {
    p.path(bell(k), colour);
    p.path(bell(k), colour, {line: 0.05 * k});
    p.arc(0.5, 0.5 + 0.3 * k, 0.05 * k, 0.25, 0.75, 0.085 * k, colour);
}

const RINGS_S = 2.4; // from one ring to the next

/** A bell rings again and again while something waits. Otherwise it only breathes, and hangs still. */
export function ringing(p, {waiting, quiet}, draw) {
    if (!waiting || quiet) {
        p.moving(0.5, 0.5, {size: 0.03, up: 0.012, seconds: quiet ? 4.5 : 3.4}, draw);
        return;
    }
    const since = p.goes(RINGS_S) * RINGS_S;
    const fades = Math.min(1, since * 8) * Math.max(0, 1 - since / (RINGS_S * 0.8)) ** 1.5;
    p.at(0.5, 0.12, {turn: p.time && 0.075 * fades * Math.sin(since * 5.5 * Math.PI)},
        () => p.at(-0.5, -0.12, {}, draw));
}

/** What is drawn cuts a hole into what is there. */
function cut(p, draw) {
    p.cr.save();
    p.cr.setOperator(Cairo.Operator.DEST_OUT);
    draw();
    p.cr.restore();
}

/** In one colour, crossed out while it is quiet. */
const oneColour = (draw, crossed = true) => (p, state, ink) => {
    const {cr} = p;
    cr.save();
    cr.translate(0.125, 0.125); // smaller than those in colour
    cr.scale(0.75, 0.75);
    cr.pushGroup();
    ringing(p, state, () => draw(p, state, ink));
    if (state.quiet) {
        cut(p, () => p.line([[0.17, 0.17], [0.83, 0.83]], 0.2, WHITE));
        if (crossed)
            p.line([[0.17, 0.17], [0.83, 0.83]], 0.06, ink);
    }
    cr.popGroupToSource();
    cr.paint();
    cr.restore();
};

/** While it is quiet it is a little smaller, with a z or two beside it. */
export function snoozing(p, {quiet}, ink, draw) {
    if (!quiet) {
        draw();
        return;
    }
    p.at(0.18, 0.18, {size: 0.82}, draw);
    p.snooze(0.1, 0.26, 0.15, ink);
}
const sleeper = draw => (p, state, ink) => snoozing(p, state, ink, () => draw(p, state, ink));

export const BELLS = new Looks({
    line: oneColour((p, _state, ink) => {
        p.path(bell(), ink, {line: 0.06});
        p.arc(0.5, 0.79, 0.085, 0.32, 0.68, 0.06, ink);
    }),
    solid: oneColour((p, _state, ink) => solidBell(p, ink)),
    tile: oneColour((p, _state, ink) => {
        p.box(0.06, 0.06, 0.88, 0.88, 0.22, ink);
        cut(p, () => solidBell(p, WHITE, 0.8));
    }, false),
    bubble: oneColour((p, _state, ink) => {
        p.box(0.1, 0.14, 0.8, 0.56, 0.16, ink);
        p.shape([[0.3, 0.6], [0.3, 0.9], [0.57, 0.68]], ink);
        cut(p, () =>
            [0.32, 0.5, 0.68].forEach(x => p.disc(x, 0.42 - 0.06 * Math.max(0, p.sway(1.4, -x)), 0.05, WHITE)));
    }),
    dot: oneColour((p, {waiting}, ink) => {
        p.disc(0.5, 0.5, 0.17 + 0.02 * p.sway(1.6), ink, waiting ? {} : {line: 0.06});
        p.stream(2, 2.2,
            (at, strong) => p.disc(0.5, 0.5, 0.17 + 0.3 * at, ink, {line: 0.03, alpha: strong * (1 - at) * 0.8}));
    }),
    gnome: oneColour((p, _state, ink) => {
        p.path(bell(0.78), ink);
        p.arc(0.5, 0.735, 0.04, 0.25, 0.75, 0.07, ink);
    }),
    golden: sleeper((p, state) => ringing(p, state,
        () => p.at(0.5, 0.5, {turn: state.waiting ? 0.03 : 0}, () => p.at(-0.5, -0.5, {}, () => {
            p.disc(0.5, 0.13, 0.055, '#d18f1e', {line: 0.04});
            p.disc(0.5, 0.8, 0.09, '#b87412');
            p.path(bell(1.08), ['#ffe27a', '#f0a51f']);
            p.path('M0.37 0.3 C0.32 0.4 0.33 0.5 0.32 0.6', WHITE, {line: 0.05, alpha: 0.65});
            p.box(0.13, 0.69, 0.74, 0.08, 0.04, '#d9921d');
            p.twinkle([[0.36, 0.3], [0.66, 0.55], [0.5, 0.2]], 0.1);
        })))),
    neon: sleeper((p, {waiting}) => {
        p.box(0.05, 0.05, 0.9, 0.9, 0.2, '#160f26');
        p.glow(0.5, 0.5, 0.42, '#ffb52e', waiting ? 0.6 : 0.2);
        p.path(bell(0.8), '#ffb52e', {line: 0.12, alpha: 0.3 * p.flicker()});
        p.path(bell(0.8), waiting ? '#fff0c2' : '#c99a4a', {line: 0.04, alpha: p.flicker()});
        p.arc(0.5 + 0.05 * p.sway(1), 0.735, 0.06, 0.32, 0.68, 0.045, '#ff7ac0');
    }),
    /** On the desk of a hotel: ring for attention. */
    desk: sleeper((p, {waiting}) => {
        p.box(0.08, 0.76, 0.84, 0.12, 0.05, '#7a4a25');
        p.path('M0.14 0.76 C0.14 0.26 0.86 0.26 0.86 0.76 Z', ['#f4f7fb', '#a8b3c4']);
        p.path('M0.25 0.66 C0.28 0.5 0.36 0.44 0.45 0.42', WHITE, {line: 0.05, alpha: 0.9});
        const isDown = p.time ? p.now(waiting ? 1.2 : 4, 0.2) : waiting;
        const knob = isDown ? 0.31 : 0.27;
        p.box(0.46, knob, 0.08, 0.12, 0.03, '#d9a62c');
        p.disc(0.5, knob, 0.07, '#f4c542');
        if (waiting) {
            const alpha = p.pulse(1.2, 0, 0.1);
            [[-1, 0.2],
                [1, 0.2]].forEach(([side, y]) => p.line([[0.5 + side * 0.2, y + 0.06], [0.5 + side * 0.32, y - 0.04]],
                    0.04, '#f4c542', {alpha}));
        }
        p.within(0.14, 0.3, 0.72, 0.46, 0,
            () => p.time && p.box(p.goes(3) * 1.6 - 0.3, 0.2, 0.09, 0.6, 0, WHITE, {turn: 0.05, alpha: 0.35}));
    }),
    /** Its flag is up when there is post. */
    mailbox: sleeper((p, {waiting}) => {
        p.box(0.43, 0.6, 0.12, 0.36, 0.02, '#9b6a37');
        p.path('M0.08 0.68 L0.08 0.42 C0.08 0.14 0.44 0.14 0.44 0.42 L0.44 0.68 Z', '#2f64b5');
        p.path('M0.26 0.21 L0.72 0.21 C0.94 0.21 0.94 0.42 0.94 0.42 L0.94 0.68 L0.44 0.68 L0.44 0.42 C0.44 0.3 0.36 0.22 0.26 0.21 Z',
            ['#5b9bf2', '#3d79d1']);
        p.box(0.14, 0.42, 0.24, 0.05, 0.02, '#173a72');
        if (waiting)
            p.box(0.12, 0.32 - 0.03 * p.sway(1.7), 0.28, 0.13, 0.01, WHITE);
        p.at(0.72, 0.42, {turn: (waiting ? 0 : 0.25) + 0.025 * p.sway(1.7)}, () => {
            p.box(-0.025, -0.3, 0.05, 0.32, 0.02, '#e0463c');
            p.box(-0.025, -0.3, 0.2, 0.13, 0.02, '#ff6a5c');
        });
    }),
    letter: sleeper((p, {waiting}) => {
        if (waiting) {
            p.shape([[0.08, 0.42], [0.5, 0.08], [0.92, 0.42]], '#d8b87e');
            const up = 0.05 * p.sway(2.4);
            p.box(0.2, 0.16 - up, 0.6, 0.5, 0.03, WHITE);
            p.heart(0.5, 0.33 - up, 0.16 + 0.02 * p.sway(0.8), '#ff5d7a');
        }
        p.box(0.08, 0.4, 0.84, 0.5, 0.05, ['#ffe9bd', '#f2cf8d']);
        p.line([[0.12, 0.86], [0.42, 0.63]], 0.025, '#cfa65c');
        p.line([[0.88, 0.86], [0.58, 0.63]], 0.025, '#cfa65c');
        p.line([[0.11, 0.44], [0.5, 0.7], [0.89, 0.44]], 0.035, '#cfa65c');
        if (!waiting)
            p.disc(0.5, 0.68, 0.085 + 0.008 * p.sway(2), '#d9434f');
    }),
    cat: sleeper((p, {waiting, quiet}) => {
        for (const side of [-1, 1]) {
            p.shape([[0.5 + side * (0.36 + 0.03 * p.sway(1.8, side / 4)), 0.06], [0.5 + side * 0.38, 0.42],
                [0.5 + side * 0.08, 0.2]], '#5b5f73');
            p.shape([[0.5 + side * 0.31, 0.15], [0.5 + side * 0.32, 0.32], [0.5 + side * 0.17, 0.22]], '#ffb3c0');
        }
        p.oval(0.5, 0.47, 0.4, 0.34, ['#737892', '#555a70']);
        p.face(0.5, 0.45, 0.5, {ink: '#22232c', asleep: quiet, mouth: waiting && !quiet ? 'open' : 'smile'});
        p.path('M0.2 0.75 Q0.5 0.93 0.8 0.75', '#ff5a5f', {line: 0.09});
        const over = 0.035 * p.sway(0.9);
        p.disc(0.5 + over, 0.86, 0.095, ['#ffe27a', '#f0a51f']);
        p.line([[0.43 + over, 0.87], [0.57 + over, 0.87]], 0.02, '#8a5a10');
    }),
    owl: sleeper((p, {quiet}) => {
        p.path('M0.12 0.08 Q0.3 0.18 0.5 0.18 Q0.7 0.18 0.88 0.08 C0.95 0.4 0.93 0.94 0.5 0.94 C0.07 0.94 0.05 0.4 0.12 0.08 Z',
            ['#9a78d6', '#6b4bae']);
        p.oval(0.5, 0.75, 0.22, 0.17, '#d9c6ff');
        for (const x of [0.32, 0.68]) {
            p.disc(x, 0.42, 0.18, WHITE);
            const over = 0.05 * p.sway(3.2), isShut = quiet || p.now(3.7, 0.18);
            if (isShut)
                p.arc(x, 0.4, 0.09, 0.3, 0.7, 0.04, '#33254f');
            else
                p.disc(x + over, 0.42, 0.1, '#33254f');
            if (!isShut)
                p.disc(x + 0.035 + over, 0.385, 0.035, WHITE);
        }
        p.shape([[0.44, 0.52], [0.56, 0.52], [0.5, 0.64]], '#ffb52e');
    }),
    ghost: sleeper((p, {waiting, quiet}) => {
        p.path('M0.16 0.9 L0.16 0.45 C0.16 -0.02 0.84 -0.02 0.84 0.45 L0.84 0.9 Q0.76 0.78 0.67 0.88 Q0.58 0.98 0.5 0.88 Q0.42 0.78 0.33 0.88 Q0.24 ' +
            '0.98 0.16 0.9 Z', [WHITE, '#cfd6f2']);
        p.face(0.5, 0.42, 0.46, {asleep: quiet, mouth: waiting && !quiet ? 'open' : 'smile'});
        if (waiting && !quiet)
            p.text('!', 0.42, 0.6 - 0.03 * p.sway(0.8), 0.16, 0.2, '#7a86bd');
    }),
    duck: sleeper((p, {waiting, quiet}) => {
        p.path('M0.1 0.6 C0.2 0.64 0.3 0.62 0.36 0.56 L0.74 0.52 C0.9 0.6 0.86 0.9 0.6 0.9 L0.4 0.9 C0.2 0.9 0.1 0.76 0.1 0.6 Z',
            ['#ffd93d', '#f7b61c']);
        p.disc(0.62, 0.36, 0.23, ['#ffe25e', '#fccb2b']);
        p.path('M0.34 0.68 Q0.48 0.62 0.58 0.7 Q0.5 0.84 0.34 0.68 Z', '#ea9f12');
        if (quiet)
            p.arc(0.67, 0.32, 0.05, 0.3, 0.7, 0.03, '#4a3508');
        else
            p.disc(0.67, 0.32, 0.036, '#2f2410');
        p.path(waiting && !quiet && !p.now(0.9, 0.45) ? 'M0.79 0.34 L0.98 0.28 L0.88 0.4 L0.98 0.5 L0.79 0.46 Z'
            : 'M0.79 0.34 Q0.97 0.36 0.97 0.42 Q0.88 0.48 0.79 0.45 ' +
            'Z', '#ff8a2b');
        if (p.time)
            p.line(Array.from({length: 23}, (_v, i) => [0.06 + i * 0.04, 0.93 + 0.018 * p.sway(1.5, i * 0.13)]), 0.035,
                '#7cc7ff');
        else
            p.line([[0.06, 0.93], [0.94, 0.93]], 0.035, '#7cc7ff');
    }),
    robot: sleeper((p, {waiting, quiet}) => {
        p.line([[0.5, 0.28], [0.5, 0.14]], 0.04, '#8d99ab');
        if (waiting)
            p.glow(0.5, 0.11, 0.2, '#ff5470', 0.8);
        p.disc(0.5, 0.11, 0.07, waiting ? '#ff5470' : '#74808f', {alpha: p.pulse(1, 0, 0.45)});
        p.box(0.02, 0.45, 0.12, 0.24, 0.04, '#7a879a');
        p.box(0.86, 0.45, 0.12, 0.24, 0.04, '#7a879a');
        p.box(0.1, 0.25, 0.8, 0.66, 0.18, ['#dfe6f0', '#a9b5c8']);
        p.box(0.19, 0.37, 0.62, 0.32, 0.12, '#101a2c');
        for (const x of [0.36, 0.64])
            p.moving(x, 0.5, {over: 0.035, seconds: 2.7}, () => {
                const isShut = quiet || p.now(3.3, 0.18);
                p.box(x - 0.055, isShut ? 0.54 : 0.44, 0.11, isShut ? 0.03 : 0.17, isShut ? 0.015 : 0.045, '#54e6ff');
            });
        p.box(0.36, 0.77, 0.28, 0.045, 0.02, '#5d6a7e');
    }),
    bee: sleeper((p, {quiet}) => {
        for (const [x, turn] of [[0.38, -0.05], [0.6, 0.06]])
            p.oval(x, 0.27, 0.13 - 0.05 * Math.abs(p.sway(0.24)), 0.21, '#d6f0ff',
                {turn: turn * (1 + p.sway(0.24)), alpha: 0.85});
        p.shape([[0.08, 0.6], [0.22, 0.52], [0.22, 0.68]], '#2b2320');
        p.oval(0.52, 0.6, 0.35, 0.27, ['#ffdc4a', '#f7b51c']);
        p.within(0.17, 0.33, 0.7, 0.54, 0.26, () => [0.27, 0.43].forEach(x => p.box(x, 0.3, 0.085, 0.6, 0, '#2b2320')));
        p.face(0.7, 0.58, 0.28, {asleep: quiet});
        for (const [x, dx] of [[0.68, -0.04], [0.78, 0.05]]) {
            p.line([[x, 0.36], [x + dx, 0.22]], 0.025, '#2b2320');
            p.disc(x + dx, 0.21, 0.03, '#2b2320');
        }
    }),
    lantern: sleeper((p, {waiting, quiet}) => {
        const lit = waiting && !quiet;
        p.line([[0.5, 0.02], [0.5, 0.16]], 0.025, '#d9a62c');
        if (lit)
            p.glow(0.5, 0.48, 0.5, '#ff9a3d', 0.75);
        p.oval(0.5, 0.48, 0.36, 0.29, lit ? ['#ff7a55', '#f03e3e'] : ['#b8443f', '#8c2c31']);
        for (const rx of [0.12, 0.25])
            p.oval(0.5, 0.48, rx, 0.29, lit ? '#ffc46b' : '#d97a5c', {line: 0.02, alpha: 0.7});
        p.box(0.34, 0.15, 0.32, 0.07, 0.02, '#d9a62c');
        p.box(0.34, 0.74, 0.32, 0.07, 0.02, '#d9a62c');
        for (const x of [0.42, 0.5, 0.58])
            p.line([[x, 0.81], [x + 0.03 * p.sway(1.9, x), 0.95]], 0.022, '#e8483f');
    }),
    gift: sleeper((p, {waiting}) => {
        p.box(0.14, 0.42, 0.72, 0.5, 0.05, ['#ff7d92', '#e84a63']);
        p.box(0.43, 0.42, 0.14, 0.5, 0, '#ffe27a');
        if (waiting)
            [['#6fd3ff', 0.24, 0.14], ['#ffd15c', 0.5, 0.06], ['#9be27a', 0.76, 0.14]].forEach(([c, x, y]) =>
                p.star(x, y + 0.04 * p.sway(1.3, x), 0.075, c, {turn: 0}));
        p.at(0.5, (waiting ? 0.31 : 0.36) - 0.03 * Math.abs(p.sway(1.5)), {turn: waiting ? -0.03 : 0}, () => {
            p.box(-0.42, -0.08, 0.84, 0.17, 0.04, ['#ff94a6', '#f0607a']);
            p.box(-0.07, -0.08, 0.14, 0.17, 0, '#ffe27a');
            for (const side of [-1, 1])
                p.oval(side * 0.1, -0.12, 0.1, 0.06, '#f5c63d', {turn: side * -0.07, line: 0.04});
        });
    }),
    saucer: sleeper((p, {waiting, quiet}) => {
        if (waiting)
            p.shape([[0.38, 0.56], [0.62, 0.56], [0.88, 0.97], [0.12, 0.97]], ['#b6ffb0', '#3f8f5a'], {alpha: 0.55});
        p.path('M0.27 0.44 C0.27 0.08 0.73 0.08 0.73 0.44 Z', '#a9e8ff', {alpha: 0.85});
        p.oval(0.5, 0.34, 0.11, 0.12, '#7ed46a');
        p.face(0.5, 0.32, 0.2, {asleep: quiet, blush: null});
        p.oval(0.5, 0.49, 0.45, 0.14, ['#cdd5e2', '#7c879b']);
        ['#ffd15c', '#ff6b81', '#ffd15c', '#ff6b81', '#ffd15c'].forEach((c, i) =>
            p.disc(0.18 + i * 0.16, 0.5 + (i % 4 ? 0.03 : 0), 0.035, c, {alpha: p.pulse(1, -i / 5, 0.25)}));
    }),
}).rocking({
    gnome: {y: 0.15, turn: 0.03, seconds: 1.8}, ghost: {up: 0.035, over: 0.015, seconds: 3},
    duck: {y: 0.93, turn: 0.012, up: 0.012, seconds: 2.4},
    bee: {up: 0.03, over: 0.03, seconds: 1.7}, lantern: {y: 0.02, turn: 0.018, seconds: 3.2},
    saucer: {up: 0.025, over: 0.03, seconds: 2.8}, owl: {turn: 0.01,
        seconds: 3.2},
    letter: {turn: 0.008, seconds: 1.9}, cat: {turn: 0.008, seconds: 2.6}, robot: {turn: 0.007, seconds: 1.6},
});
