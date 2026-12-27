// SPDX-License-Identifier: GPL-2.0-or-later
//
// Characters for the button of the sticky notes (buttonLooks.js).

const WHITE = '#ffffff';
const lines = (p, x, y, w, count, gap, colour, thick = 0.025) => {
    for (let i = 0; i < count; i++)
        p.line([[x, y + i * gap], [x + w * (i === count - 1 ? 0.6 : 1), y + i * gap]], thick, colour);
};

export const NOTES = {
    happy(p) {
        p.path('M0.08 0.08 L0.92 0.08 L0.92 0.66 L0.66 0.92 L0.08 0.92 Z', ['#ffe97a', '#ffd23f']);
        p.path('M0.92 0.66 L0.66 0.92 L0.68 0.7 Z', '#dba51f');
        p.box(0.34, 0.02, 0.32, 0.13, 0.01, '#ffffff', {alpha: 0.55, turn: -0.01});
        p.face(0.48, 0.47, 0.52);
    },
    notebook(p) {
        p.box(0.16, 0.06, 0.72, 0.88, 0.07, ['#ff7d92', '#d9435c']);
        p.box(0.78, 0.09, 0.06, 0.82, 0.02, '#fff6e2');
        p.box(0.3, 0.2, 0.38, 0.22, 0.03, '#fff6e2');
        lines(p, 0.36, 0.28, 0.26, 2, 0.07, '#d9435c');
        if (p.time) { // a page turns
            const far = p.goes(3);
            const fold = Math.cos(Math.max(0, Math.min(1, far * 2 - 0.5)) * Math.PI);
            p.path(`M0.23 0.09 L${0.23 + 0.58 * fold} ${0.09 - 0.05 * (1 - Math.abs(fold))} L${0.23 + 0.58 * fold} ` +
                `${0.89 - 0.05 * (1 - Math.abs(fold))} L0.23 0.89 Z`, '#fff6e2',
                {alpha: Math.max(0, fold) * Math.min(1, far * 6) * 0.95});
        }
        for (let i = 0; i < 6; i++)
            p.line([[0.09, 0.17 + i * 0.132], [0.23, 0.17 + i * 0.132]], 0.04, '#c9d0dc');
        const loose = 0.02 * p.sway(1.4);
        p.path(`M0.56 0.9 L${0.56 + loose} 0.99 L${0.61 + loose} 0.95 L${0.66 + loose} 0.99 L0.66 0.9 Z`, '#ffd15c');
    },
    pencil(p) {
        if (p.time)
            p.line(Array.from({length: 14}, (_v, i) => [0.05 + i * 0.022, 0.95 - 0.02 * Math.sin(i * 1.3)]).slice(0,
                2 + Math.floor(p.goes(1.8) * 13)),
                0.025, '#8fa3bf');
        p.at(0.5 + 0.03 * p.sway(0.45), 0.5 + 0.02 * p.sway(0.3),
            {turn: 0.125 + 0.008 * p.sway(0.45), size: p.time ? 0.94 : 1}, () => {
                p.box(-0.13, -0.56, 0.26, 0.16, 0.06, '#ff8fa3');
                p.box(-0.13, -0.44, 0.26, 0.1, 0, '#c9d0dc');
                p.box(-0.13, -0.35, 0.26, 0.6, 0, '#ffc93d');
                p.box(-0.13, -0.35, 0.08, 0.6, 0, '#ffe07a');
                p.box(0.06, -0.35, 0.07, 0.6, 0, '#e8a51e');
                p.shape([[-0.13, 0.25], [0.13, 0.25], [0, 0.56]], '#f7dcb4');
                p.shape([[-0.045, 0.45], [0.045, 0.45], [0, 0.56]], '#3a3f4b');
                p.at(0, -0.03, {turn: -0.125}, () => p.face(0, 0, 0.27, {blush: null}));
            });
    },
    corkboard(p) {
        p.box(0.03, 0.08, 0.94, 0.84, 0.06, ['#a8692f', '#7e4b1f']);
        p.box(0.09, 0.14, 0.82, 0.72, 0.02, '#dda763');
        for (const [x, y, c, turn] of [[0.29, 0.35, '#ffe97a', -0.015], [0.67, 0.33, '#8fe0ff', 0.02],
            [0.33, 0.66, '#ffb0c4', 0.018], [0.68, 0.66,
                '#b8f09a', -0.012]]) {
            p.at(x, y, {turn}, () => p.moving(0, -0.11, {turn: 0.03, seconds: 2.2, phase: x + y}, () => {
                p.box(-0.14, -0.13, 0.28, 0.26, 0.01, c);
                lines(p, -0.08, -0.01, 0.16, 2, 0.06, '#5b4a3a', 0.018);
            }));
            p.disc(x, y - 0.11, 0.032, '#e84a4a');
        }
    },
    scroll(p) {
        p.path('M0.2 0.14 L0.8 0.14 L0.76 0.5 L0.82 0.86 L0.22 0.86 L0.25 0.5 Z', ['#fff0c9', '#f0d294']);
        p.within(0.2, 0.2, 0.6, 0.62 * Math.max(0.02, p.fills(4)), 0,
            () => lines(p, 0.33, 0.32, 0.34, 4, 0.11, '#8a5a2b'));
        for (const y of [0.13, 0.87]) {
            p.box(0.1, y - 0.075, 0.8, 0.15, 0.075, ['#ffe9b8', '#d9ae66']);
            for (const x of [0.09, 0.91])
                p.disc(x, y, 0.05, '#b0483c');
        }
    },
    paperplane(p) {
        p.path('M0.05 0.9 Q0.2 0.94 0.3 0.8 Q0.36 0.7 0.28 0.68 Q0.2 0.7 0.3 0.8', '#8fd3ff',
            {line: 0.025, alpha: p.pulse(1.3, 0, 0.2)});
        p.stream(3, 1, (at, strong, i) =>
            p.line([[0.5 - at * 0.4, 0.86 - i * 0.24], [0.36 - at * 0.4, 0.92 - i * 0.24]], 0.018, '#8fd3ff',
                {alpha: strong * 0.8}));
        p.shape([[0.96, 0.08], [0.06, 0.44], [0.36, 0.56]], [WHITE, '#e6edf7']);
        p.shape([[0.96, 0.08], [0.36, 0.56], [0.42, 0.84]], '#a9bad3');
        p.shape([[0.96, 0.08], [0.46, 0.6], [0.76, 0.76]], [WHITE, '#d3deed']);
    },
    typewriter(p) {
        const at = p.goes(2.6) * 10, step = Math.floor(at); // eight letters, and back
        const over = p.time && 0.05 - 0.1 * (at < 8 ? step + Math.min(1, (at - step) * 3) : (10 - at) * 4) / 8;
        p.box(0.27 + over, 0.04, 0.46, 0.42, 0.02, WHITE);
        lines(p, 0.34 + over, 0.13, 0.32, 3, 0.08, '#8d99ab');
        p.box(0.08, 0.38, 0.84, 0.1, 0.05, '#2f3541');
        p.path('M0.18 0.46 L0.82 0.46 L0.94 0.9 L0.06 0.9 Z', ['#4fc3b5', '#2a8c81']);
        for (let row = 0; row < 3; row++) {
            for (let i = 0; i < 6; i++)
            {
                const isDown = p.time && (Math.floor(p.time / 0.3) * 7 + 3) % 18 === row * 6 + i;
                p.disc(0.27 - row * 0.03 + i * (0.092 + row * 0.012), 0.56 + row * 0.11 + (isDown ? 0.015 : 0), 0.032,
                    isDown ? '#ffb52e' : '#fff6e2');
            }
        }
    },
    cat(p) {
        p.path(`M0.66 0.9 Q0.96 0.92 ${0.9 + 0.05 * p.sway(1.5)} ${0.66 + 0.03 * p.sway(1.1)}`, '#5b5f73',
            {line: 0.07});
        for (const side of [-1, 1])
            p.shape([[0.5 + side * 0.27, 0.04], [0.5 + side * 0.29, 0.34], [0.5 + side * 0.06, 0.16]], '#5b5f73');
        p.oval(0.5, 0.36, 0.31, 0.25, ['#737892', '#555a70']);
        p.face(0.5, 0.34, 0.4, {ink: '#22232c'});
        p.box(0.2, 0.52, 0.6, 0.43, 0.02, ['#ffe97a', '#ffd23f']);
        lines(p, 0.3, 0.68, 0.4, 3, 0.09, '#a8790f');
        for (const x of [0.28, 0.72])
            p.oval(x, 0.54, 0.07, 0.05, '#737892');
    },
    lightbulb(p) {
        p.glow(0.5, 0.4, 0.48, '#ffe066', 0.7);
        p.path('M0.38 0.74 C0.38 0.6 0.2 0.58 0.2 0.36 C0.2 -0.04 0.8 -0.04 0.8 0.36 C0.8 0.58 0.62 0.6 0.62 0.74 Z',
            ['#fff6b8', '#ffd23f']);
        p.face(0.5, 0.38, 0.4);
        for (const [y, w] of [[0.76, 0.26], [0.83, 0.24], [0.9, 0.16]])
            p.box(0.5 - w / 2, y, w, 0.055, 0.027, '#8d99ab');
    },
    octopus(p) {
        for (const [x, dx] of [[0.2, -0.1], [0.35, -0.05], [0.5, 0], [0.65, 0.05], [0.8, 0.1]])
            p.path(`M${0.5 + (x - 0.5) * 0.7} 0.52 Q${x + 0.05 * p.sway(1.6, x)} 0.72 ${x + dx} 0.86`, '#e8608f',
                {line: 0.1});
        p.disc(0.5, 0.38, 0.32, ['#ff9bbd', '#ee6b98']);
        p.face(0.5, 0.4, 0.4);
        for (const [x, y, c, turn] of [[0.14, 0.8, '#ffe97a', -0.03], [0.5, 0.86, '#8fe0ff', 0.01],
            [0.86, 0.8, '#b8f09a', 0.03]])
            p.box(x - 0.11, y - 0.09, 0.22, 0.2, 0.01, c, {turn});
    },
    toast(p) {
        p.path('M0.16 0.9 L0.16 0.48 C-0.02 0.4 0.02 0.08 0.28 0.08 L0.72 0.08 C0.98 0.08 1.02 0.4 0.84 0.48 L0.84 0.9 Q0.5 0.96 0.16 0.9 Z',
            '#b8742f');
        p.path('M0.23 0.83 L0.23 0.45 C0.06 0.36 0.12 0.15 0.3 0.15 L0.7 0.15 C0.88 0.15 0.94 0.36 0.77 0.45 L0.77 0.83 Q0.5 0.88 0.23 0.83 Z',
            ['#ffe3ad', '#f2c57c']);
        lines(p, 0.33, 0.62, 0.34, 2, 0.1, '#b8742f', 0.03);
        p.face(0.5, 0.36, 0.42);
    },
};
