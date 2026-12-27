// SPDX-License-Identifier: GPL-2.0-or-later
//
// Themes (themes.js) for everyone under the rainbow, for furries and for femboys.

import {MARKS} from './marks.js';

const WHITE = '#ffffff', NIGHT = '#17131f';
const RAINBOW = ['#e40303', '#ff8c00', '#ffed00', '#008026', '#24408e', '#732982'];
const TRANS = ['#5bcefa', '#f5a9b8', WHITE, '#f5a9b8', '#5bcefa'];
const LESBIAN = ['#d52d00', '#ef7627', '#ff9a56', WHITE, '#d162a4', '#b55690', '#a30262'];
const GAY = ['#078d70', '#26ceaa', '#98e8c1', WHITE, '#7bade2', '#5049cc', '#3d1a78'];
const PAN = ['#ff218c', '#ffd800', '#21b1ff'];
const NON_BINARY = ['#fcf434', WHITE, '#9c59d1', '#2c2c2c'];
const ACE = ['#000000', '#a3a3a3', WHITE, '#800080'];
const ARO = ['#3da542', '#a7d379', WHITE, '#a9a9a9', '#000000'];
const FLUID = ['#ff75a2', WHITE, '#be18d6', '#000000', '#333ebd'];

/** A flag, w by 1. */
const stripes = (p, w, colours) =>
    colours.forEach((c, i) => p.box(0, i / colours.length, w, 1 / colours.length + 0.004, 0, c));

/** A flag in the wind. bend: how much */
function waving(p, w, colours, bend) {
    const each = (1 + 2 * bend) / colours.length;
    colours.forEach((c, i) => {
        const y = i * each - bend;
        const [a, b] = p.time ? [Math.max(bend, 0.07) * 1.9 * p.sway(2.2),
            Math.max(bend, 0.07) * 1.9 * p.sway(2.2, -0.22)]
            : [-bend * 1.6, bend * 1.8];
        p.path(`M0 ${y} C${w * 0.3} ${y + a} ${w * 0.6} ${y + b} ${w} ${y + (p.time && b / 3)} L${w} 1.3 L0 1.3 Z`, c);
    });
}

const PRIDE_FLAGS = {
    rainbowpride: {
        ink: WHITE, accent: '#ffed00', shape: 0.26, rim: WHITE, mark: MARKS.heart, colours: RAINBOW, gauge: 'marks',
        weight: 800, veil: [NIGHT, 0.66],
        art: (p, w) => waving(p, w, RAINBOW, 0.07),
    },
    /** The rainbow, with a place for everyone who was left out for too long. */
    progresspride: {
        ink: WHITE, accent: '#74d7ee', shape: 0.12, rim: NIGHT, mark: MARKS.chevron, colours: RAINBOW, gauge: 'bar',
        weight: 800, veil: [NIGHT, 0.7],
        art(p, w) {
            if (p.time)
                waving(p, w, RAINBOW, 0.04);
            else
                stripes(p, w, RAINBOW);
            ['#000000', '#784f17', '#74d7ee', '#ffafc7', WHITE].forEach((c, i) => {
                const x = 0.5 - i * 0.095 + 0.03 * p.sway(1.8, -i * 0.1);
                p.shape([[-0.6, -0.1], [x - 0.5, -0.1], [x, 0.5], [x - 0.5, 1.1], [-0.6, 1.1]], c);
            });
        },
    },
    transpride: {
        ink: '#3a4a78', accent: '#e0568a', shape: 0.3, rim: WHITE, mark: MARKS.butterfly, colours: TRANS, gauge: 'ring',
        light: true, veil: [WHITE, 0.72],
        art(p, w) {
            if (p.time)
                waving(p, w, TRANS, 0.04);
            else
                stripes(p, w, TRANS);
            for (const [x, y, size, turn] of [[0.13, 0.17, 0.22, -0.06], [w - 0.13, 0.84, 0.2, 0.07]])
                p.at(x, y - 0.03 * p.sway(1.9, x), {size, turn}, () => {
                    p.cr.scale(1 - 0.45 * Math.abs(p.sway(0.9, x)), 1); // it flutters
                    MARKS.butterfly(p, '#4a5fc4');
                });
        },
    },
    bipride: {
        ink: WHITE, accent: '#ff7ac0', shape: 0.5, rim: ['#ff5aa8', '#4a7dff'], mark: MARKS.moons,
        colours: ['#d60270', '#9b4f96', '#0038a8'], gauge: 'ring',
        weight: 600,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#d60270', '#b0287f', '#7a3f96', '#2a3fa4', '#0038a8']);
            for (const [x, y, r] of [[0.13, 0.4, 0.013], [0.2, 0.2, 0.018], [w - 0.15, 0.55, 0.016],
                [w - 0.22, 0.16, 0.013], [0.17, 0.72, 0.016],
                [w - 0.24, 0.82, 0.014]])
                p.star(x, y, r * 2 * p.pulse(1.9, x + y, 0.2) * (p.time ? 1.5 : 1), WHITE, {points: 4, inner: 0.35});
            p.oval(w / 2, 1.02, w * 0.35 * (1 + 0.15 * p.sway(3)), 0.16, '#6a7dff', {alpha: 0.35});
            p.stream(1, 3.8,
                (at, strong) =>
                    p.line([[w * (0.1 + at * 0.9), 0.06 + at * 0.3],
                        [w * (0.1 + at * 0.9) - 0.16, 0.06 + at * 0.3 - 0.05]], 0.014,
                        WHITE, {alpha: strong}));
        },
    },
    lesbianpride: {
        ink: '#7a0f45', accent: '#d9481e', shape: 0.22, rim: '#a30262', mark: MARKS.twohearts, colours: LESBIAN,
        gauge: 'marks', light: true,
        veil: ['#fff6f2', 0.76],
        art(p, w) { // as a sunset
            p.box(0, 0, w, 1, 0, LESBIAN[0]);
            LESBIAN.slice(1)
                .forEach((c, i) => p.oval(w / 2, 1.1, w * (0.78 - i * 0.09),
                    1.02 - i * 0.14 + 0.05 * p.sway(2.6, -i * 0.12), c));
            p.stream(4, 3,
                (at, strong, i) => p.heart((i * 0.618 + 0.12) % 1 * w, 1 - at * 0.95, 0.09, WHITE,
                    {alpha: strong * 0.9}));
        },
    },
    gaypride: {
        ink: WHITE, accent: '#98e8c1', shape: 0.16, rim: '#98e8c1', mark: MARKS.hands, colours: GAY, gauge: 'ring',
        veil: ['#10214a', 0.68],
        art(p, w) { // from one corner to the other
            const each = (w + 1) / GAY.length;
            const all = p.time ? [...GAY, ...GAY.slice(1, -1).reverse()] : GAY; // there and back without a seam
            p.at(-p.goes(14) * all.length * each, 0, {},
                () => (p.time
                    ? [...all, ...all]
                    : all).forEach((c, i) =>
                        p.shape([[i * each, 0], [(i + 1) * each + 0.01, 0], [(i + 1) * each - 0.99, 1],
                        [i * each - 1, 1]], c)));
        },
    },
    panpride: {
        ink: '#2a1a3a', accent: '#e0127a', shape: 0.2, rim: null, mark: MARKS.brush, colours: PAN, gauge: 'blocks',
        light: true, weight: 800,
        art(p, w) { // splashes of paint
            p.box(0, 0, w, 1, 0, '#fffdf6');
            for (const [x, y, size, turn, c] of [[0.1, 0.12, 0.62, 0.05, 0], [w - 0.08, 0.16, 0.56, 0.3, 1],
                [w - 0.12, 0.9, 0.62, 0.6, 2], [0.1, 0.9, 0.5,
                    0.8, 1],
                [w * 0.5, 0.02, 0.3, 0.2, 2], [w * 0.48, 0.99, 0.3, 0.45, 0]])
                p.at(x, y, {size: size * (1 + 0.12 * p.sway(2.2, x + y)), turn: turn + 0.03 * p.sway(3.1, x)},
                    () => MARKS.brush(p, PAN[c]));
        },
    },
    nonbinarypride: {
        ink: '#fcf434', accent: '#c98aff', shape: 'cut', rim: '#fcf434', mark: MARKS.burst,
        colours: ['#fcf434', WHITE, '#9c59d1'], gauge: 'blocks',
            weight: 800,
        veil: ['#2c2c2c', 0.86],
        art(p, w) { // rays of it
            for (let i = 0; i < 16; i++)
                p.slice(w / 2, 0.5, w, i / 16 + p.goes(16), (i + 1) / 16 + 0.002 + p.goes(16), NON_BINARY[i % 4]);
        },
    },
    acepride: {
        ink: '#f4ecff', accent: '#c06bff', shape: 0.09, rim: '#d9d9d9', mark: MARKS.spade,
        colours: ['#a3a3a3', WHITE, '#a03ac0'], gauge: 'bar', font: 'Serif',
        art(p, w) { // a playing card
            p.box(0, 0, w, 1, 0, ACE[0]);
            const [a, b] = [0.07 * p.sway(3.2), 0.05 * p.sway(3.2, -0.15)];
            p.shape([[0, 1], [0, 0.72 + a], [w, 0.5 - a], [w, 1]], ACE[1]);
            p.shape([[0, 1], [0, 0.8 + b], [w, 0.66 - b], [w, 1]], ACE[2]);
            p.shape([[0, 1], [0, 0.88], [w, 0.82], [w, 1]], ACE[3]);
            p.box(0.17, 0.14, w - 0.34, 0.68, 0.06, '#1c1424', {alpha: 0.88});
            for (const [x, y, turn, c] of [[0.1, 0.13, 0, '#c06bff'], [w - 0.1, 0.87, 0.5, WHITE]])
                p.at(x, y, {size: 0.17, turn}, () => {
                    p.cr.scale(p.time ? Math.cos(p.time * 1.6) : 1, 1);
                    MARKS.spade(p, c);
                });
        },
    },
    aropride: {
        ink: '#143d1c', accent: '#2f8f3a', shape: [0.06, 0.4, 0.06, 0.4], rim: '#3da542', mark: MARKS.arrow,
        colours: ['#3da542', '#a7d379', '#6b6b6b'],
        gauge: 'bar', light: true, veil: ['#f7fff2', 0.78],
        art(p, w) {
            waving(p, w, ARO, 0.12);
            const at = p.goes(3); // it is shot across the top
            p.at(w - 0.12 +
                (p.time && (at < 0.3 ? -w * (0.3 - at) / 0.3 : 0.05 * Math.sin(at * 60) * Math.max(0, 0.5 - at))), 0.14,
                {size: 0.24},
                () => MARKS.arrow(p, WHITE));
        },
    },
    genderfluidpride: {
        ink: WHITE, accent: '#ff9abc', shape: 0.34, rim: '#ff75a2', mark: MARKS.wave, colours: FLUID, gauge: 'ring',
        veil: ['#1c1038', 0.62],
        art(p, w) { // all of it flows
            p.box(0, 0, w, 1, 0, FLUID[0]);
            FLUID.slice(1).forEach((c, i) => {
                const y = 0.24 + i * 0.19 + 0.02 * p.sway(2, i / 5), up = (i % 2
                    ? 0.16
                    : -0.16) * (p.time ? 1.2 * p.sway(3, 0.25 + i * 0.13) : 1);
                p.path(`M0 ${y} C${w * 0.2} ${y + up} ${w * 0.35} ${y + up} ${w * 0.5} ${y} ` +
                    `C${w * 0.65} ${y - up} ${w * 0.8} ${y - up} ${w} ${y} L${w} 1 L0 1 Z`, c);
            });
        },
    },
    intersexpride: {
        ink: '#4f0a70', accent: '#7902aa', shape: 0.5, rim: '#7902aa', mark: MARKS.ring, colours: ['#7902aa'],
        gauge: 'ring', light: true, weight: 800,
        art(p, w) { // whole, and just right as it is
            p.box(0, 0, w, 1, 0, ['#ffe23d', '#ffd000']);
            p.stream(3, 3.4,
                (at, strong) => p.disc(w / 2, 0.5, 0.1 + at * w * 0.6, '#7902aa', {line: 0.028, alpha: strong * 0.35}));
            for (const x of w > 1.3 ? [0.02, w - 0.02] : [])
                [0.3, 0.42].forEach(r => p.disc(x, 0.5, r, '#7902aa', {line: 0.028, alpha: 0.4}));
        },
    },
};

/** Two ears of a shape, on something w wide. inner: the colour in them */
function ears(p, w, [x, y], turn, path, inner, colour, within) {
    for (const side of [-1, 1]) {
        const twitch = p.now(3.3, 0.4, side / 5) ? 0.035 * Math.sin(p.time * 24) : 0.014 * p.sway(2.6);
        p.at(w / 2 + side * (w / 2 - x), y, {turn: side * (turn + twitch)}, () => {
            p.cr.scale(side, 1);
            p.path(path, colour);
            p.path(inner, within);
        });
    }
}

const FURRY = {
    furryfox: {
        ink: '#4a2010', accent: '#d9541e', shape: 0.36, rim: '#a8431a', mark: MARKS.fox, gauge: 'ring',
        light: true, top: 0.2,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#ff9a4a', '#f0742a']);
            p.path(`M0 0.46 Q${w * 0.18} 0.16 ${w * 0.5} 0.26 Q${w * 0.82} 0.16 ${w} 0.46 L${w} 1 L0 1 Z`,
                ['#fff8ee', '#ffe9d2']);
            for (const x of [0.02, w - 0.02]) {
                for (const y of [0.6, 0.72, 0.84])
                    p.line([[x, y], [x + (x < 1 && x < w / 2 ? 0.12 : -0.12), y - 0.02 + 0.02 * p.sway(0.8, y)]], 0.014,
                        '#c97a4a', {alpha: 0.7});
            }
            p.oval(w / 2, 0.965, 0.06 + 0.012 * p.sway(0.9), 0.04, '#3a1a10');
        },
        over: (p, w) => ears(p, w, [0.21, 0.14], 0, 'M-0.17 0.12 L0.08 -0.33 Q0.17 -0.12 0.17 0.14 Z',
            'M-0.07 0.04 L0.07 -0.2 Q0.11 -0.08 0.1 0.06 Z',
            ['#4a2010', '#f0742a'], '#ffd9c2'),
    },
    furrywolf: {
        ink: '#eef4ff', accent: '#7ad4ff', shape: 0.28, rim: '#2a3144', mark: MARKS.wolf, gauge: 'blocks', top: 0.2,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#56617c', '#333c52']);
            for (const [x, side] of [[0, 1], [w, -1]]) { // the fur of its cheeks
                p.shape([[x, 0.3], [x + side * 0.12, 0.42], [x + side * 0.07, 0.48], [x + side * 0.17, 0.62],
                    [x + side * 0.1, 0.66], [x + side * 0.24, 0.84],
                    [x + side * 0.17, 0.86], [x + side * 0.36, 1], [x, 1]], ['#c9d4e8', '#eef3fb']);
            }
            p.shape([[w / 2 - 0.08, 0], [w / 2 + 0.08, 0], [w / 2, 0.17]], '#c9d4e8');
            p.oval(w / 2, 0.96, 0.055 + 0.01 * p.sway(0.9), 0.04, '#12151f');
            p.stream(8, 3.6,
                (at, strong, i) => p.disc((i * 0.618 + 0.1) % 1 * w + 0.03 * p.sway(2.2, i / 4), at, 0.014, WHITE,
                    {alpha: strong * 0.85}));
        },
        over: (p, w) => ears(p, w, [0.2, 0.14], 0,
            'M-0.14 0.1 L-0.03 -0.33 L0.03 -0.24 L0.06 -0.27 Q0.16 -0.1 0.16 0.12 Z',
            'M-0.06 0.03 L0 -0.19 Q0.09 -0.07 0.09 0.05 Z', ['#2a3144', '#56617c'], '#a9b8d4'),
    },
    furrypaws: {
        ink: '#4a2c5e', accent: '#ff6b9e', shape: 0.42, rim: '#c9a0e8', mark: MARKS.paw, gauge: 'marks',
        light: true, weight: 800,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#f4e4ff', '#ffdcea']);
            for (const [x, y, size, turn, c] of [[0.14, 0.24, 0.24, -0.06, '#ff9abf'],
                [0.17, 0.78, 0.2, 0.05, '#b58ae8'], [w - 0.14, 0.76, 0.24, 0.07,
                    '#ff9abf'],
                [w - 0.18, 0.22, 0.2, -0.04, '#8ac4f0'], [w / 2, 0.06, 0.16, 0.02, '#8ac4f0'],
                [w / 2, 0.95, 0.15, 0, '#b58ae8']])
                p.at(x, y, {size: size * (p.time ? 0.75 + 0.4 * Math.max(0, p.sway(2.4, -x / w * 0.8 - y * 0.3)) : 1),
                    turn}, () => MARKS.paw(p, c));
        },
    },
};

const FEMBOY = {
    /** Pastels, a ribbon, and stripes as of long socks. */
    femboy: {
        ink: '#a03a72', accent: '#ff5a9e', shape: 0.24, rim: '#ff9ac4', mark: MARKS.bow, gauge: 'marks', light: true,
        weight: 800, veil: ['#fff7fb', 0.8],
            top: 0.08,
        art(p, w) {
            for (let i = p.time ? -4 : 0; i < 9; i++)
                p.box(0, (i + p.goes(8) * 4) / 9, w, 1 / 9 + 0.004, 0,
                    ['#ffb8d6', WHITE, '#a9dcff', WHITE][(i + 4) % 4]);
            p.stream(4, 3,
                (at, strong, i) => p.heart((i * 0.618 + 0.1) % 1 * w, 1 - at * 0.95, 0.09, '#ff5a9e',
                    {alpha: strong * 0.85}));
        },
        over: (p, w) => p.at(w - 0.15, 0.09,
            {size: 0.31 * (1 + 0.05 * p.sway(1.6)), turn: 0.04 + 0.025 * p.sway(1.6)}, () => {
                MARKS.bow(p, ['#ff8abf', '#ff4a94']);
                p.disc(0, 0, 0.09, '#ffd0e4');
            }),
    },
    /** With a headset for the game. */
    catboy: {
        ink: '#ffe6f3', accent: '#ff7ac0', shape: 0.32, rim: '#ff7ac0', mark: MARKS.cat, gauge: 'ring', top: 0.2,
        art(p, w) {
            p.box(0, 0, w, 1, 0, ['#352a4f', '#1c1630']);
            p.glow(w / 2, 1, 0.6, '#ff5ab0', 0.35);
            for (const [x, side] of [[0, 1], [w, -1]]) {
                p.oval(x, 0.52, 0.095, 0.2, '#ff7ac0');
                p.oval(x, 0.52, 0.05, 0.13, '#7af0ff', {alpha: p.pulse(1.2, 0, 0.35)});
                p.stream(2, 1.8,
                    (at, strong) => p.arc(x, 0.52, 0.12 + at * 0.16, side * 0.25 - 0.1, side * 0.25 + 0.1, 0.014,
                        '#7af0ff',
                        {alpha: strong * 0.8}));
                for (const y of [0.78, 0.86])
                    p.line([[x + side * 0.1, y], [x + side * 0.23, y - (y - 0.82) * 0.4]], 0.014, '#ffb8dc',
                        {alpha: 0.8});
            }
            p.heart(w / 2, 0.95, 0.08 + 0.015 * p.sway(0.9), '#ff7ac0');
        },
        over: (p, w) => ears(p, w, [0.24, 0.13], 0.01, 'M-0.17 0.1 L-0.04 -0.31 Q0 -0.34 0.04 -0.3 L0.17 0.12 Z',
            'M-0.08 0.04 L0 -0.2 L0.09 0.05 Z',
            ['#4a3a6b', '#352a4f'], '#ff9acb'),
    },
};

export const PRIDE = {...PRIDE_FLAGS, ...FURRY, ...FEMBOY};
