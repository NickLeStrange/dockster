// SPDX-License-Identifier: GPL-2.0-or-later
//
// More looks for the weather widget (weatherLooks.js): the weather with something or someone round it.

import {drawScene, warmth} from './weatherSky.js';
import {drawSign, palette} from './weatherSigns.js';

const WHITE = '#ffffff', LIKE = {like: '28°'};

const sign = (p, view, x, y, size, light = false) =>
    drawSign(p.cr, {...view, time: p.time}, x, y, size, palette(light));
const isWet = ({kind}) => ['rain', 'showers', 'storm'].includes(kind);

/** The sky as it is, in a box with round corners. */
function sky(p, view, x, y, w, h, r) {
    p.at(x, y, {}, () => drawScene(p.cr, w, h, {...view, time: p.time}, r));
}

/** How far the temperature is from freezing to hot, 0 to 1. */
const heat = ({celsius}) => Number.isFinite(celsius) ? Math.min(1, Math.max(0.04, (celsius + 10) / 50)) : 0.4;

export const SCENES = {
    /** Someone who dresses for it. */
    friend(p, view) {
        const cold = view.celsius < 8, hot = view.celsius > 24;
        p.disc(0.5, 0.5, 0.46, cold ? ['#cfe6ff', '#8fbcf2'] : hot ? ['#ffd98a', '#ff9e5e'] : ['#ffe9a6', '#ffc95c']);
        if (isWet(view)) {
            p.path('M0.12 0.36 C0.16 -0.06 0.84 -0.06 0.88 0.36 Q0.78 0.28 0.69 0.36 Q0.6 0.28 0.5 0.36 Q0.4 0.28 0.31 0.36 Q0.22 0.28 0.12 0.36 Z',
                ['#ff7d92', '#e84a63']);
            p.line([[0.5, 0.33], [0.5, 0.42]], 0.02, '#8a5a3c');
        } else if (cold) {
            p.path('M0.16 0.32 C0.18 0.02 0.82 0.02 0.84 0.32 Z', ['#ff6b81', '#d9435c']);
            p.box(0.12, 0.27, 0.76, 0.1, 0.05, WHITE);
            p.disc(0.5, 0.07, 0.065, WHITE);
        }
        if (hot) {
            for (const x of [0.33, 0.67])
                p.box(x - 0.14, 0.37, 0.28, 0.15, 0.07, '#2b2f3a');
            p.line([[0.4, 0.41], [0.6, 0.41]], 0.035, '#2b2f3a');
            p.arc(0.5, 0.54, 0.09, 0.32, 0.68, 0.03, '#5b3a1e');
        } else {
            p.face(0.5, 0.45, 0.5, {asleep: !view.day});
        }
        if (cold)
            p.box(0.15, 0.6, 0.7, 0.09, 0.045, '#ff6b81');
        p.text(view.temp, 0.24, cold ? 0.71 : 0.65, 0.52, cold ? 0.19 : 0.24, '#5b3a1e', LIKE);
    },
    /** Out of the window, with a plant on the sill. */
    window(p, view) {
        sky(p, view, 0.1, 0.06, 0.8, 0.76, 0.05);
        p.box(0.1, 0.06, 0.8, 0.76, 0.05, WHITE, {line: 0.065});
        p.line([[0.5, 0.08], [0.5, 0.8]], 0.035, WHITE);
        p.line([[0.12, 0.38], [0.88, 0.38]], 0.035, WHITE);
        p.box(0.02, 0.82, 0.96, 0.11, 0.03, ['#ffffff', '#cfd6e2']);
        p.shape([[0.12, 0.68], [0.29, 0.68], [0.26, 0.84], [0.15, 0.84]], '#d9784a');
        for (const [x, turn] of [[0.14, -0.1], [0.205, 0], [0.27, 0.1]])
            p.oval(x, 0.6, 0.035, 0.1, '#4fae64', {turn: turn + 0.025 * p.sway(3.1, x)});
        p.text(view.temp, 0.37, 0.5, 0.49, 0.26, '#10203c', {...LIKE, alpha: 0.5});
        p.text(view.temp, 0.36, 0.49, 0.49, 0.26, WHITE, LIKE);
    },
    snowglobe(p, view) {
        p.within(0.1, 0.02, 0.8, 0.8, 0.4, () => {
            sky(p, view, 0.1, 0.02, 0.8, 0.8, 0);
            p.oval(0.5, 0.86, 0.5, 0.2, view.kind === 'snow' ? WHITE : '#6fbf73');
            p.shape([[0.26, 0.74], [0.35, 0.44], [0.44, 0.74]], '#2f8a57');
            p.box(0.5, 0.58, 0.2, 0.17, 0.01, '#ffe0b0');
            p.shape([[0.47, 0.6], [0.6, 0.47], [0.73, 0.6]], '#e0564c');
            p.box(0.57, 0.65, 0.06, 0.1, 0.01, '#8a5a3c');
            p.stream(12, 4,
                (at, strong, i) => p.disc(0.14 + i * 0.382 % 0.74 + 0.03 * p.sway(3, i * 0.3), 0.04 + at * 0.74, 0.014,
                    WHITE, {alpha: strong}));
        });
        p.disc(0.5, 0.42, 0.4, WHITE, {line: 0.025, alpha: 0.7});
        p.arc(0.5, 0.42, 0.33, 0.78, 0.92, 0.04, WHITE, {alpha: 0.7});
        p.path('M0.2 0.76 L0.8 0.76 L0.88 0.97 L0.12 0.97 Z', ['#b57a42', '#7e4f25']);
        p.text(view.temp, 0.3, 0.8, 0.4, 0.14, WHITE, LIKE);
    },
    thermometer: {
        aspect: 1.35,
        draw(p, view, ink) {
            const colour = warmth(view.celsius), high = 0.52 * heat(view) + 0.02 * p.sway(2.7);
            p.box(0.13, 0.03, 0.22, 0.76, 0.11, WHITE);
            p.disc(0.24, 0.78, 0.19, WHITE);
            p.disc(0.24, 0.78, 0.135, colour);
            p.box(0.19, 0.68 - high, 0.1, high + 0.08, 0.05, colour);
            p.oval(0.19, 0.74, 0.03, 0.045, WHITE, {alpha: 0.6});
            for (let i = 0; i < 6; i++)
                p.line([[0.42, 0.12 + i * 0.1], [i % 2 ? 0.47 : 0.52, 0.12 + i * 0.1]], 0.022, ink, {alpha: 0.6});
            sign(p, view, 0.68, 0.02, 0.54);
            p.text(view.temp, 0.56, 0.6, 0.74, 0.3, ink, LIKE);
        },
    },
    /** The forecast is on. */
    television: {
        aspect: 1.35,
        draw(p, view) {
            for (const x of [0.42, 0.93])
                p.line([[0.675, 0.2], [x, 0.03]], 0.025, '#8d99ab');
            for (const x of [0.28, 1.07])
                p.line([[x, 0.88], [x + (x < 0.6 ? -0.05 : 0.05), 0.97]], 0.05, '#5e3a1c');
            p.box(0.06, 0.16, 1.23, 0.75, 0.13, ['#c98a4c', '#93592a']);
            sky(p, view, 0.14, 0.24, 0.84, 0.59, 0.12);
            p.text(view.temp, 0.23, 0.48, 0.42, 0.26, '#10203c', {...LIKE, alpha: 0.45});
            p.text(view.temp, 0.22, 0.47, 0.42, 0.26, WHITE, LIKE);
            for (const y of [0.35, 0.53])
                p.disc(1.13, y, 0.06, ['#ffe9c4', '#d9a564']);
            const [down, strong] = p.passing(3.3); // a line runs down the picture
            if (strong)
                p.box(0.16, 0.26 + 0.5 * down, 0.8, 0.035, 0.015, WHITE, {alpha: 0.22 * strong});
            for (let i = 0; i < 3; i++)
                p.line([[1.07, 0.67 + i * 0.05], [1.19, 0.67 + i * 0.05]], 0.016, '#5e3a1c');
        },
    },
    neon: {
        aspect: 1.75,
        draw(p, view) {
            const glow = warmth(view.celsius);
            p.box(0.04, 0.1, 1.67, 0.8, 0.22, '#140e24');
            p.within(0.04, 0.1, 1.67, 0.8, 0.22, () => p.glow(0.5, 0.5, 0.7, glow, 0.45));
            for (const [line, alpha] of [[0.08, 0.3], [0.025, 1]])
                p.box(0.1, 0.16, 1.55, 0.68, 0.17, alpha < 1 ? glow : '#fff6e0', {line, alpha: alpha * p.flicker()});
            sign(p, view, 0.2, 0.2, 0.6);
            p.text(view.temp, 0.86, 0.32, 0.66, 0.36, '#ffffff', {...LIKE, weight: 300});
        },
    },
    /** From a ship. */
    porthole(p, view) {
        p.disc(0.5, 0.5, 0.47, ['#e8c26a', '#a9772a']);
        p.within(0.16, 0.16, 0.68, 0.68, 0.34, () => {
            sky(p, view, 0.16, 0.1, 0.68, 0.6, 0);
            for (const [y, colour, start] of [[0.6, '#2f86d1', 0], [0.68, '#1d63ad', 0.09]]) {
                const from = start - 0.2 * p.goes(start ? 2.2 : 3.4);
                const waves = Array.from({length: 6},
                    (_v, i) => `Q${0.05 + from + i * 0.2} ${y - 0.05} ${0.1 + from + i * 0.2} ${y} ` +
                        `Q${0.15 + from + i * 0.2} ${y + 0.05} ${0.2 + from + i * 0.2} ${y}`);
                p.path(`M${from} ${y} ${waves.join(' ')} L1.1 1 L0 1 Z`, colour);
            }
            p.text(view.temp, 0.25, 0.4, 0.5, 0.24, '#10203c', {...LIKE, alpha: 0.45});
            p.text(view.temp, 0.24, 0.39, 0.5, 0.24, WHITE, LIKE);
        });
        p.disc(0.5, 0.5, 0.34, '#7d5519', {line: 0.025});
        for (const [dx, dy] of p.round(8, 0.405))
            p.disc(0.5 + dx, 0.5 + dy, 0.024, '#7d5519');
    },
    balloon(p, view) {
        p.path('M0.5 0.72 C0.02 0.5 0.06 0.02 0.5 0.02 C0.94 0.02 0.98 0.5 0.5 0.72 Z', ['#ff8a5c', '#ec5a4c']);
        p.path('M0.5 0.72 C0.26 0.5 0.26 0.02 0.5 0.02 C0.74 0.02 0.74 0.5 0.5 0.72 Z', ['#ffe08a', '#ffbf47']);
        p.text(view.temp, 0.24, 0.2, 0.52, 0.26, '#6b2a12', LIKE);
        for (const x of [0.43, 0.57])
            p.line([[x, 0.69], [x + (x < 0.5 ? 0.01 : -0.01), 0.8]], 0.014, '#8a5a3c');
        p.box(0.4, 0.79, 0.2, 0.15, 0.03, ['#b57a42', '#8a5a2b']);
        sign(p, view, 0.62, 0.6, 0.38);
        sign(p, {kind: 'cloudy', day: true}, 0.02, 0.66, 0.26);
    },
    chalk: {
        aspect: 1.75,
        draw(p, view) {
            p.box(0.03, 0.08, 1.69, 0.8, 0.06, ['#c08a4f', '#9b6a37']);
            p.box(0.1, 0.15, 1.55, 0.66, 0.03, ['#2f5646', '#264638']);
            p.at(0.17, 0.19, {}, () => drawSign(p.cr, {...view, time: p.time}, 0, 0, 0.56, new Proxy({cut: true},
                {get: (own, name) => own[name] ?? [[244, 244, 234],
                [220, 226, 214]]})));
            p.text(view.temp, 0.84, 0.27, 0.68, 0.36, '#f4f4ea', {...LIKE, weight: 400});
            const far = Math.max(0.02, p.fills(4)); // it is drawn again and again
            p.line([[0.9, 0.7], [0.9 + 0.25 * far, 0.7 - 0.015 * far], [0.9 + 0.56 * far, 0.7 + 0.005 * far]], 0.018,
                '#ffe08a');
            p.box(1.2, 0.84, 0.2, 0.045, 0.02, WHITE);
        },
    },
    /** A postage stamp from there. */
    postcard: {
        aspect: 1.45,
        draw(p, view) {
            p.at(0.725, 0.5, {turn: -0.01 + 0.006 * p.sway(4)}, () => {
                p.box(-0.68, -0.43, 1.36, 0.86, 0.03, ['#ffffff', '#eef0f4']);
                sky(p, view, -0.62, -0.37, 1.24, 0.74, 0.02);
                p.shape([[-0.62, 0.37], [-0.62, 0.22], [-0.36, 0.02], [-0.12, 0.2], [0.1, 0.08], [0.4, 0.26],
                    [0.62, 0.16], [0.62, 0.37]], ['#4fae7a',
                    '#2c7a5a'], {alpha: 0.95});
                p.text(view.temp, -0.51, -0.21, 0.56, 0.34, '#10203c', {...LIKE, alpha: 0.45});
                p.text(view.temp, -0.525, -0.225, 0.56, 0.34, WHITE, LIKE);
            });
        },
    },
};
