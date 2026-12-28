// SPDX-License-Identifier: GPL-2.0-or-later
//
// Characters for the button of the mind maps (buttonLooks.js).

const WHITE = '#ffffff';
const COLOURS = ['#5aa9ff', '#4fd18b', '#ff9f43', '#c58cff', '#ff6b81', '#ffd23f'];

/** Around the middle: draw(x, y, i) for each of `count`, `far` away. */
const around = (count, far, draw, turn = 0) => {
    for (let i = 0; i < count; i++) {
        const angle = (i / count + turn) * 2 * Math.PI;
        draw(0.5 + far * Math.sin(angle), 0.5 - far * Math.cos(angle), i);
    }
};

export const MINDMAPS = {
    brain(p) {
        for (const [x, y, r] of [[0.33, 0.3, 0.19], [0.24, 0.5, 0.19], [0.34, 0.68, 0.18], [0.67, 0.3, 0.19],
            [0.76, 0.5, 0.19], [0.66, 0.68, 0.18], [0.5, 0.5, 0.26]])
            p.disc(x, y, r, ['#ffb7cf', '#f284ab']);
        p.line([[0.5, 0.16], [0.48, 0.3], [0.5, 0.4]], 0.03, '#c9557f');
        p.path('M0.22 0.36 Q0.34 0.34 0.32 0.24 M0.78 0.36 Q0.66 0.34 0.68 0.24 M0.2 0.64 Q0.3 0.6 0.3 0.7 ' +
            'M0.8 0.64 Q0.7 0.6 0.7 0.7', '#c9557f', {line: 0.03});
        p.face(0.5, 0.54, 0.4);
        p.twinkle([[0.12, 0.16], [0.88, 0.16], [0.9, 0.84]], 0.12);
    },
    tree(p) {
        p.path('M0.44 0.95 L0.47 0.5 L0.53 0.5 L0.56 0.95 Z', ['#a8692f', '#7e4b1f']);
        p.path('M0.5 0.68 L0.24 0.46 M0.5 0.62 L0.77 0.42 M0.5 0.55 L0.5 0.24', '#8f5826', {line: 0.05});
        for (const [x, y, r, c] of [[0.23, 0.42, 0.18, '#4fbf74'], [0.78, 0.38, 0.18, '#3aa862'],
            [0.5, 0.22, 0.2, '#6ad48c']])
            p.disc(x, y, r, c);
        [[0.18, 0.4], [0.28, 0.48], [0.74, 0.33], [0.84, 0.42], [0.45, 0.17], [0.57, 0.27]].forEach(([x, y], i) =>
            p.disc(x, y, 0.04, COLOURS[(i * 2 + 2) % 6]));
    },
    spider(p) {
        around(8, 0.46, (x, y) => p.line([[0.5, 0.5], [x, y]], 0.014, '#c9d3e6'));
        for (const far of [0.22, 0.33, 0.44]) {
            const web = [];
            around(8, far, (x, y) => web.push([x, y]));
            p.line([...web, web[0]], 0.014, '#c9d3e6');
        }
        for (const side of [-1, 1]) {
            for (const [dy, end] of [[-0.09, -0.2], [0, -0.03], [0.08, 0.16]])
                p.line([[0.5, 0.52 + dy], [0.5 + side * 0.2, 0.48 + dy + end * 0.4], [0.5 + side * 0.28, 0.56 + end]],
                    0.03, '#9d7fe0');
        }
        p.disc(0.5, 0.52, 0.19, ['#8d6bd1', '#5b4390']);
        p.face(0.5, 0.52, 0.28);
    },
    jellyfish(p) {
        [0.26, 0.42, 0.58, 0.74].forEach((x, i) => {
            const sway = 0.04 * p.sway(1.8, i * 0.2);
            p.path(`M${x} 0.5 Q${x + 0.07 + sway} 0.64 ${x} 0.74 Q${x - 0.07 - sway} 0.84 ${x + sway} 0.94`,
                COLOURS[i], {line: 0.045});
            p.disc(x + sway, 0.93, 0.045, COLOURS[i]);
        });
        p.path('M0.12 0.54 C0.1 0.16 0.3 0.06 0.5 0.06 C0.7 0.06 0.9 0.16 0.88 0.54 Q0.79 0.62 0.69 0.54 ' +
            'Q0.6 0.62 0.5 0.54 Q0.4 0.62 0.31 0.54 Q0.21 0.62 0.12 0.54 Z', ['#ffb3e2', '#c479f2'], {alpha: 0.95});
        p.oval(0.3, 0.22, 0.05, 0.09, WHITE, {alpha: 0.6, turn: 0.08});
        p.face(0.5, 0.38, 0.38);
    },
    dandelion(p) {
        p.path('M0.5 0.42 Q0.46 0.7 0.52 0.97', '#5fa84a', {line: 0.04});
        p.path('M0.5 0.94 Q0.3 0.9 0.22 0.74 Q0.42 0.76 0.5 0.94 Z', '#74c05c');
        for (const [count, far, turn] of [[12, 0.32, 0], [8, 0.2, 0.05]]) {
            around(count, far, (x, y) => {
                const [cx, cy] = [x, y - 0.12];
                p.line([[0.5, 0.38], [cx, cy]], 0.013, '#d8e2ef');
                p.disc(cx, cy, 0.045, '#eef4fb');
                p.disc(cx, cy, 0.017, '#a9bcd6');
            }, turn);
        }
        p.disc(0.5, 0.38, 0.07, '#c69b5b');
        p.stream(3, 0.5, (at, strong, i) =>
            p.disc(0.7 + at * 0.26, 0.26 - at * 0.18 + i * 0.12, 0.028, WHITE, {alpha: strong}));
    },
    treasuremap(p) {
        p.path('M0.05 0.2 L0.35 0.12 L0.65 0.2 L0.95 0.12 L0.95 0.8 L0.65 0.88 L0.35 0.8 L0.05 0.88 Z',
            ['#ffe9b8', '#e9c37e']);
        p.path('M0.35 0.12 L0.35 0.8 M0.65 0.2 L0.65 0.88', '#c99b55', {line: 0.015});
        const way = [[0.16, 0.7], [0.24, 0.56], [0.36, 0.52], [0.46, 0.6], [0.58, 0.56], [0.62, 0.42]];
        const far = p.fills(3) * way.length;
        way.forEach(([x, y], i) => i <= far && p.disc(x, y, 0.024, '#8a5a2b'));
        p.line([[0.71, 0.26], [0.83, 0.4]], 0.05, '#e84a4a');
        p.line([[0.83, 0.26], [0.71, 0.4]], 0.05, '#e84a4a');
        p.shape([[0.14, 0.42], [0.22, 0.26], [0.3, 0.42]], '#7fb069');
    },
    planets(p) {
        p.disc(0.5, 0.5, 0.48, ['#2b2358', '#151033']);
        for (const far of [0.26, 0.4])
            p.disc(0.5, 0.5, far, WHITE, {line: 0.012, alpha: 0.35});
        p.glow(0.5, 0.5, 0.26, '#ffb52e', 0.7);
        p.disc(0.5, 0.5, 0.14, ['#ffe27a', '#ff9f2e']);
        around(2, 0.26, (x, y, i) => p.disc(x, y, 0.055, COLOURS[i]), p.goes(6) + 0.1);
        around(3, 0.4, (x, y, i) => p.disc(x, y, 0.065, COLOURS[i + 2]), 0.2 - p.goes(11));
    },
    compass(p) {
        p.disc(0.5, 0.5, 0.46, ['#f7d58a', '#c08a35']);
        p.disc(0.5, 0.5, 0.37, ['#fdfaf0', '#e8e0cb']);
        around(4, 0.31, (x, y, i) => p.disc(x, y, 0.032, i ? '#8a7a5c' : '#e84a4a'));
        p.at(0.5, 0.5, {turn: 0.1 + 0.05 * p.sway(1.7)}, () => {
            p.shape([[-0.075, 0], [0.075, 0], [0, -0.3]], '#e84a4a');
            p.shape([[-0.075, 0], [0.075, 0], [0, 0.3]], '#4a6fa5');
            p.disc(0, 0, 0.045, '#fdfaf0');
        });
    },
    network(p) {
        const nodes = [];
        around(6, 0.37, (x, y) => nodes.push([x, y]));
        nodes.forEach(([x, y], i) => {
            p.line([[0.5, 0.5], [x, y]], 0.03, '#8fa3bf');
            p.line([[x, y], nodes[(i + 1) % 6]], 0.016, '#8fa3bf', {alpha: 0.7});
        });
        if (p.time) {
            const at = p.goes(1.2);
            around(6, 0.37 * at, (x, y, i) => p.disc(x, y, 0.024, COLOURS[i]));
        }
        nodes.forEach(([x, y], i) => p.disc(x, y, 0.09, COLOURS[i]));
        p.disc(0.5, 0.5, 0.15, ['#566b8f', '#33425e']);
        p.face(0.5, 0.5, 0.22, {blush: null, ink: WHITE});
    },
    snowflake(p) {
        around(6, 0.44, (x, y) => {
            const at = part => [0.5 + (x - 0.5) * part, 0.5 + (y - 0.5) * part];
            const [dx, dy] = [(y - 0.5) * 0.3, (0.5 - x) * 0.3];
            p.line([[0.5, 0.5], [x, y]], 0.05, '#7cc8ff');
            for (const part of [0.45, 0.7]) {
                const [fx, fy] = at(part), [tx, ty] = at(part + 0.24);
                p.line([[tx + dx, ty + dy], [fx, fy], [tx - dx, ty - dy]], 0.035, '#a8dcff');
            }
        });
        p.disc(0.5, 0.5, 0.09, WHITE);
        p.twinkle([[0.18, 0.5], [0.72, 0.14], [0.8, 0.8]], 0.1);
    },
    bubbles(p) {
        [[0.16, 0.9, 0.035], [0.27, 0.78, 0.055], [0.74, 0.86, 0.04]].forEach(([x, y, r], i) =>
            p.disc(x, y - 0.012 * p.sway(1.4, i * 0.3), r, '#8fd3ff'));
        for (const [x, y, r] of [[0.26, 0.42, 0.18], [0.44, 0.28, 0.21], [0.66, 0.32, 0.2], [0.76, 0.5, 0.17],
            [0.54, 0.54, 0.2], [0.36, 0.56, 0.17]])
            p.disc(x, y, r, '#e3f3ff');
        p.line([[0.5, 0.42], [0.32, 0.33]], 0.022, '#7b93b5');
        p.line([[0.5, 0.42], [0.7, 0.32]], 0.022, '#7b93b5');
        p.line([[0.5, 0.42], [0.62, 0.57]], 0.022, '#7b93b5');
        p.line([[0.5, 0.42], [0.34, 0.54]], 0.022, '#7b93b5');
        [[0.32, 0.33], [0.7, 0.32], [0.62, 0.57], [0.34, 0.54]].forEach(([x, y], i) => p.disc(x, y, 0.052, COLOURS[i]));
        p.disc(0.5, 0.42, 0.075, '#ffd23f');
    },
};
