// SPDX-License-Identifier: GPL-2.0-or-later
//
// Characters for the button that makes the screen larger (buttonLooks.js).

const WHITE = '#ffffff', DARK = '#2b303a';

/** A magnifying glass with its middle at (x, y); inside(): what is seen through it */
function glass(p, x, y, r, {rim = ['#e9edf3', '#98a2b3'], handle = ['#8a5a34', '#5e3a1c'], inside, far = 1} = {}) {
    p.line([[x + r * 0.78, y + r * 0.78], [x + r * (0.9 + 0.75 * far), y + r * (0.9 + 0.75 * far)]], r * 0.34, handle);
    p.disc(x, y, r, ['#dff3ff', '#a9d8f7']);
    if (inside)
        p.within(x - r, y - r, 2 * r, 2 * r, r, inside);
    p.disc(x, y, r, rim, {line: r * 0.2});
    p.arc(x, y, r * 0.68, -0.2, -0.06, r * 0.1, WHITE, {alpha: 0.9});
}

const eye = (p, x, y, r, colour = '#3f7fd9') => {
    p.disc(x, y, r, WHITE);
    p.disc(x + r * 0.3 * p.sway(3.1), y, r * 0.58, colour);
    p.disc(x + r * 0.3 * p.sway(3.1), y, r * 0.3, '#10131f');
    p.disc(x + r * 0.3 * p.sway(3.1) + r * 0.14, y - r * 0.16, r * 0.11, WHITE);
};

export const MAGNIFIERS = {
    happy(p) {
        glass(p, 0.42, 0.42, 0.31, {rim: ['#ffb8d2', '#f0639a'], handle: ['#a56bff', '#6b34c4']});
        p.face(0.42, 0.42, 0.34);
    },
    /** On the trail. */
    detective(p) {
        p.path('M0.12 0.98 C0.12 0.68 0.7 0.68 0.7 0.98 Z', ['#b08a5a', '#7d5c35']);
        p.disc(0.41, 0.5, 0.23, ['#ffe3c4', '#ffcfa3']);
        p.face(0.41, 0.53, 0.3);
        p.oval(0.41, 0.33, 0.33, 0.06, '#7d5c35');
        p.path('M0.2 0.33 C0.2 0.06 0.62 0.06 0.62 0.33 Z', ['#b08a5a', '#8f6a3f']);
        p.box(0.2, 0.26, 0.42, 0.055, 0.01, DARK);
        p.moving(0.7, 0.62, {over: 0.03, up: 0.02, seconds: 2.4}, () => glass(p, 0.69, 0.6, 0.17));
    },
    spectacles(p) {
        p.path('M0.06 0.42 Q0.02 0.3 0.12 0.26', DARK, {line: 0.045});
        p.path('M0.94 0.42 Q0.98 0.3 0.88 0.26', DARK, {line: 0.045});
        p.path('M0.42 0.5 Q0.5 0.42 0.58 0.5', DARK, {line: 0.05});
        for (const x of [0.26, 0.74]) {
            p.disc(x, 0.52, 0.2, ['#dff3ff', '#a9d8f7']);
            if (p.now(3.7, 0.17, 0.4))
                p.arc(x, 0.48, 0.08, 0.3, 0.7, 0.035, DARK);
            else
                eye(p, x, 0.52, 0.11, '#7a4bd0');
            p.disc(x, 0.52, 0.2, '#e8464f', {line: 0.055});
        }
    },
    owl(p) {
        for (const way of [-1, 1])
            p.shape([[0.5 + way * 0.36, 0.06], [0.5 + way * 0.34, 0.4], [0.5 + way * 0.08, 0.2]], '#8a5a34');
        p.path('M0.12 0.5 C0.12 0.04 0.88 0.04 0.88 0.5 C0.88 1.08 0.12 1.08 0.12 0.5 Z', ['#a8743f', '#7a4f2a']);
        p.path('M0.28 0.72 C0.28 0.54 0.72 0.54 0.72 0.72 C0.72 0.98 0.28 0.98 0.28 0.72 Z', '#f0d9b0');
        for (const x of [0.32, 0.68]) {
            p.disc(x, 0.4, 0.17, '#f0d9b0');
            eye(p, x, 0.4, 0.13, '#ffb52e');
        }
        p.shape([[0.45, 0.5], [0.55, 0.5], [0.5, 0.6]], '#ff9a3d');
    },
    /** At the stars. */
    telescope(p) {
        p.box(0.03, 0.03, 0.94, 0.94, 0.24, ['#1b2350', '#3a2f7a']);
        p.twinkle([[0.2, 0.62], [0.36, 0.16], [0.86, 0.46], [0.14, 0.3]], 0.08, '#ffe9a0');
        p.star(0.78, 0.2, 0.08, '#ffe066');
        for (const x of [0.32, 0.5, 0.68])
            p.line([[0.5, 0.62], [x, 0.9]], 0.035, '#d9a868');
        p.at(0.5, 0.56, {turn: -0.1 + 0.012 * p.sway(4)}, () => {
            p.box(-0.32, -0.065, 0.2, 0.13, 0.02, '#c98a2b');
            p.box(-0.14, -0.085, 0.24, 0.17, 0.02, ['#ffe0a0', '#d9982b']);
            p.box(0.08, -0.11, 0.26, 0.22, 0.03, ['#ffe9ae', '#c98a2b']);
            p.box(0.31, -0.125, 0.05, 0.25, 0.015, '#a8701a');
        });
    },
    microscope(p) {
        p.box(0.14, 0.84, 0.72, 0.1, 0.04, ['#5a6cc9', '#3a478f']);
        p.path('M0.52 0.24 C0.9 0.3 0.9 0.76 0.6 0.86', '#5a6cc9', {line: 0.1});
        p.at(0.44, 0.38, {turn: 0.045}, () => {
            p.box(-0.055, -0.33, 0.11, 0.1, 0.02, DARK);
            p.box(-0.085, -0.25, 0.17, 0.36, 0.04, [WHITE, '#b9c3d6']);
            p.box(-0.05, 0.1, 0.1, 0.1, 0.02, '#8d99ab');
        });
        p.box(0.2, 0.68, 0.44, 0.05, 0.02, '#8d99ab');
        p.oval(0.38, 0.665, 0.07 + 0.012 * p.sway(1.6), 0.022, '#5fe08a');
        p.disc(0.72, 0.5, 0.06, '#ffd15c');
    },
    /** Small, but not from here. */
    ant(p) {
        glass(p, 0.44, 0.42, 0.34, {far: 0.75, inside: () => p.moving(0.44, 0.44, {over: 0.03, seconds: 1.6}, () => {
            for (const [i, x] of [0.34, 0.43, 0.52].entries()) {
                const step = 0.025 * p.sway(0.5, i / 3);
                p.line([[x, 0.48], [x - 0.05 + step, 0.6]], 0.018, '#7a2f1d');
                p.line([[x, 0.48], [x + 0.05 - step, 0.61]], 0.018, '#7a2f1d');
            }
            p.oval(0.28, 0.44, 0.1, 0.075, ['#d9542b', '#8f2f1a']);
            p.oval(0.43, 0.45, 0.07, 0.055, ['#d9542b', '#8f2f1a']);
            p.disc(0.57, 0.4, 0.08, ['#d9542b', '#8f2f1a']);
            p.line([[0.6, 0.34], [0.66, 0.25 + 0.01 * p.sway(0.7)]], 0.014, '#7a2f1d');
            p.line([[0.56, 0.33], [0.57, 0.23 + 0.01 * p.sway(0.7, 0.4)]], 0.014, '#7a2f1d');
            p.disc(0.6, 0.39, 0.02, WHITE);
        })});
    },
    snail(p) {
        p.path('M0.08 0.86 Q0.5 0.72 0.74 0.8 Q0.72 0.6 0.76 0.44 L0.88 0.46 Q0.9 0.8 0.86 0.9 Z',
            ['#ffd9a0', '#eeb36a']);
        for (const [x, way] of [[0.77, -1], [0.87, 1]]) {
            const to = [x + way * 0.045, 0.28 + 0.02 * p.sway(2, way / 4)];
            p.line([[x, 0.46], to], 0.03, '#eeb36a');
            p.disc(...to, 0.035, DARK);
        }
        p.arc(0.83, 0.56, 0.04, 0.32, 0.68, 0.02, '#8a4a2a');
        p.disc(0.4, 0.52, 0.33, ['#dff3ff', '#8fcdf5']);
        for (const [r, turn] of [[0.25, 0], [0.16, 0.4], [0.08, 0.75]])
            p.arc(0.4, 0.52, r, turn + p.goes(9), turn + p.goes(9) + 0.7, 0.045, '#5a9ad9');
        p.disc(0.4, 0.52, 0.33, '#e08a3c', {line: 0.06});
    },
    /** How very interesting. */
    monocle(p) {
        p.disc(0.5, 0.56, 0.38, ['#ffe08a', '#f5b83d']);
        p.box(0.3, 0.03, 0.4, 0.22, 0.02, DARK);
        p.box(0.3, 0.17, 0.4, 0.05, 0, '#e8464f');
        p.box(0.2, 0.22, 0.6, 0.05, 0.02, DARK);
        p.disc(0.35, 0.5, 0.04, DARK);
        p.path(`M0.79 0.52 Q0.96 0.66 ${0.86 + 0.02 * p.sway(2.2)} 0.9`, '#a8701a', {line: 0.018});
        eye(p, 0.64, 0.5, 0.11, '#6b4a34');
        p.disc(0.64, 0.5, 0.15, '#c98a2b', {line: 0.04});
        for (const way of [-1, 1])
            p.path(`M0.5 0.7 Q${0.5 + way * 0.13} 0.62 ${0.5 + way * 0.22} 0.71 Q${0.5 + way * 0.12} 0.78 0.5 0.72 Z`,
                '#5e3a1c');
    },
    /** The bowl makes it look so large. */
    fishbowl(p) {
        p.path('M0.3 0.14 C-0.08 0.34 0.06 0.94 0.34 0.94 L0.66 0.94 C0.94 0.94 1.08 0.34 0.7 0.14 Z',
            ['#dff3ff', '#8fd0f7']);
        p.path('M0.12 0.4 Q0.5 0.34 0.88 0.4 C0.94 0.7 0.82 0.93 0.66 0.93 L0.34 0.93 C0.18 0.93 0.06 0.7 0.12 0.4 Z',
            ['#5cbcf0', '#2f86d0']);
        p.moving(0.5, 0.64, {over: 0.05, turn: 0.012, seconds: 2.6}, () => {
            p.shape([[0.3, 0.64], [0.16, 0.53 + 0.02 * p.sway(0.6)], [0.16, 0.77 - 0.02 * p.sway(0.6)]], '#ff8a2b');
            p.oval(0.5, 0.64, 0.23, 0.18, ['#ffb454', '#ff7a2b']);
            eye(p, 0.6, 0.59, 0.075, DARK);
            p.arc(0.66, 0.68, 0.04, 0.3, 0.6, 0.02, '#a8431f');
        });
        p.stream(3, 2.6, (at, strong, i) => p.disc(0.72 + i * 0.03, 0.56 - at * 0.16, 0.018 + i * 0.006, WHITE,
            {alpha: strong * 0.8}));
        p.box(0.26, 0.1, 0.48, 0.06, 0.03, WHITE, {alpha: 0.85});
        p.path('M0.17 0.48 Q0.14 0.64 0.22 0.78', WHITE, {line: 0.03, alpha: 0.7});
    },
    flower(p) {
        glass(p, 0.44, 0.42, 0.34, {far: 0.75, handle: ['#4fae64', '#2f7a42'], inside: () => {
            p.line([[0.44, 0.44], [0.46, 0.8]], 0.035, '#4fae64');
            p.moving(0.44, 0.42, {turn: 0.03, size: 0.06, seconds: 2.6}, () => {
                for (const [dx, dy] of p.round(6, 0.13))
                    p.disc(0.44 + dx, 0.42 + dy, 0.085, ['#ff9fd2', '#f0639a']);
                p.disc(0.44, 0.42, 0.085, '#ffd15c');
            });
        }});
    },
};
