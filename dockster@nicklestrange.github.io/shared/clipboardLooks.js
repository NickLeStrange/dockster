// SPDX-License-Identifier: GPL-2.0-or-later
//
// Characters for the button of the clipboard (buttonLooks.js).

const WHITE = '#ffffff';

/** A sheet with lines on it. */
function sheet(p, x, y, w, h, colour = WHITE, turn = 0) {
    p.at(x + w / 2, y + h / 2, {turn}, () => {
        p.box(-w / 2, -h / 2, w, h, w * 0.07, colour);
        for (let i = 0; i < 3; i++)
            p.line([[-w * 0.3, -h * 0.22 + i * h * 0.2], [w * (i === 2 ? 0.05 : 0.3), -h * 0.22 + i * h * 0.2]],
                w * 0.06, '#a3afc0');
    });
}

export const CLIPBOARDS = {
    happy(p) {
        p.box(0.14, 0.1, 0.72, 0.86, 0.09, ['#c98a4c', '#93592a']);
        p.box(0.21, 0.19, 0.58, 0.7, 0.03, WHITE);
        p.box(0.34, 0.05, 0.32, 0.17, 0.05, ['#dfe6f0', '#98a6bb']);
        p.face(0.5, 0.44, 0.44);
        for (const [y, own] of [[0.66, 0.36], [0.77, 0.22]]) {
            const w = own * Math.max(0.05, Math.min(1, p.fills(3) * 1.7 - (y - 0.66) * 6));
            p.line([[0.32, y], [0.32 + w, y]], 0.035, '#a9d6ff');
        }
    },
    scissors(p) {
        for (const [turn, side] of [[0.07, 1], [-0.07, -1]]) {
            p.at(0.5, 0.52, {turn: turn * (1 - 0.7 * Math.max(0, p.sway(0.9)))}, () => {
                p.path(`M${-0.05 * side} 0.06 L${-0.045 * side} -0.36 Q0 -0.52 ${0.05 * side} -0.4 L${0.05 * side} 0.06 Z`,
                    [WHITE, '#a3afc0']);
                p.line([[0, 0.04], [0, 0.18]], 0.08, '#ff5a7a');
                p.oval(side * 0.02, 0.29, 0.1, 0.125, '#ff5a7a', {line: 0.075});
            });
        }
        p.disc(0.5, 0.52, 0.035, '#5d6a7e');
        p.stream(3, 1.4,
            (at, strong, i) => p.box(0.3 + i * 0.2, 0.05 + at * 0.5, 0.05, 0.05, 0.005,
                ['#ffe97a', '#8fe0ff', '#ffb0c4'][i], {turn: at,
                    alpha: strong}));
    },
    glue(p) {
        p.path('M0.08 0.93 Q0.22 0.78 0.4 0.9 Q0.58 0.99 0.92 0.88 L0.92 0.95 L0.08 0.95 Z', '#e9f3ff');
        p.box(0.28, 0.32, 0.44, 0.6, 0.08, [WHITE, '#d5deea']);
        p.box(0.28, 0.46, 0.44, 0.33, 0, '#4a9dff');
        p.face(0.5, 0.6, 0.34, {ink: '#10274a'});
        p.shape([[0.33, 0.33], [0.67, 0.33], [0.56, 0.16], [0.44, 0.16]], '#ff8a3d');
        p.box(0.45, 0.04, 0.1, 0.14, 0.03, '#e86d1f');
        p.stream(2, 2, at => p.oval(0.62 + 0.02 * p.sway(1), 0.14 + at * 0.74, 0.025, 0.035, '#e9f3ff'));
    },
    paperclip(p) {
        p.at(0.5, 0.5, {turn: 0.06}, () => {
            p.path('M0.15 -0.18 L0.15 0.24 C0.15 0.44 -0.15 0.44 -0.15 0.24 L-0.15 -0.26 C-0.15 -0.5 0.25 -0.52 0.25 -0.26 L0.25 0.26',
                '#8fa3bf',
                {line: 0.075});
            p.path('M0.15 -0.18 L0.15 0.24 C0.15 0.44 -0.15 0.44 -0.15 0.24 L-0.15 -0.26 C-0.15 -0.5 0.25 -0.52 0.25 -0.26 L0.25 0.26',
                '#dbe5f2',
                {line: 0.03});
        });
        for (const x of [0.36, 0.6]) {
            p.disc(x, 0.36, 0.12, WHITE);
            p.disc(x, 0.36, 0.12, '#5d6a7e', {line: 0.018});
            p.disc(x + 0.03 + 0.04 * p.sway(2.6), 0.39 - 0.03 * Math.abs(p.sway(2.6)), p.now(3.1, 0.17) ? 0.01 : 0.055,
                '#23262e');
        }
        p.line([[0.25, 0.17], [0.42, 0.2]], 0.035, '#5d6a7e');
        p.line([[0.54, 0.18], [0.7, 0.13]], 0.035, '#5d6a7e');
    },
    /** On the line to dry. */
    peg(p) {
        p.path('M0 0.2 Q0.5 0.3 1 0.18', '#e8ecf3', {line: 0.022});
        p.moving(0.5, 0.22, {turn: 0.022, seconds: 2.2}, () => sheet(p, 0.18, 0.25, 0.64, 0.68));
        for (const x of [0.32, 0.68]) {
            p.box(x - 0.05, 0.1, 0.1, 0.26, 0.03, ['#f0c98a', '#c98f4a']);
            p.line([[x - 0.05, 0.21], [x + 0.05, 0.21]], 0.02, '#7e8898');
        }
    },
    stapler(p) {
        sheet(p, 0.24, 0.62, 0.6, 0.3);
        p.box(0.06, 0.76, 0.88, 0.1, 0.04, '#2f3541');
        p.at(0.86, 0.68, {turn: 0.045 - 0.045 * Math.max(0, p.sway(1.4)) ** 4}, () => {
            p.box(-0.76, -0.12, 0.78, 0.1, 0.03, '#a3afc0');
            p.path('M-0.8 -0.13 C-0.74 -0.34 -0.3 -0.4 0.05 -0.3 L0.05 -0.13 Z', ['#ff7d5c', '#e0463c']);
            p.face(-0.34, -0.23, 0.2, {blush: null});
        });
    },
    /** Snip, snip. */
    crab(p) {
        for (const side of [-1, 1]) {
            for (const y of [0.66, 0.76])
                p.line([[0.5 + side * 0.24, y], [0.5 + side * 0.4, y + 0.04], [0.5 + side * 0.42, y + 0.14]], 0.045,
                    '#d9483f');
            p.line([[0.5 + side * 0.27, 0.56], [0.5 + side * 0.36, 0.4]], 0.065, '#e8574c');
            p.at(0.5 + side * 0.37, 0.28 - 0.03 * p.sway(1.8, side / 4),
                {turn: side * (0.03 + 0.03 * p.sway(1.8))}, () => {
                    const open = 0.05 * Math.abs(p.sway(0.7));
                    p.disc(0, 0, 0.13, '#ff6f61');
                    p.shape([[-0.04 - open, -0.15], [0.06 + open, -0.15], [0, 0.02]], '#23262e', {alpha: 0.35});
                });
            p.line([[0.5 + side * 0.09, 0.5], [0.5 + side * 0.1, 0.36]], 0.035, '#e8574c');
            p.disc(0.5 + side * 0.1, 0.34, 0.06, WHITE);
            p.disc(0.5 + side * 0.09 + 0.02 * p.sway(2.4), 0.34, 0.03, '#23262e');
        }
        p.oval(0.5, 0.66, 0.31, 0.2, ['#ff8a7a', '#e8574c']);
        p.arc(0.5, 0.64, 0.09, 0.32, 0.68, 0.03, '#7a1f1a');
    },
    sandwich(p) {
        p.cr.save();
        p.cr.translate(0, -0.035 * Math.max(0, p.sway(1.6))); // the top hops
        p.path('M0.08 0.4 C0.06 0.06 0.94 0.06 0.92 0.4 Z', ['#f2c57c', '#c98a42']);
        for (const [x, y] of [[0.32, 0.23], [0.48, 0.18], [0.64, 0.22], [0.56, 0.29], [0.4, 0.3]])
            p.oval(x, y, 0.025, 0.014, '#fff3d6');
        p.cr.restore();
        p.path('M0.05 0.44 Q0.14 0.36 0.23 0.44 Q0.32 0.52 0.41 0.44 Q0.5 0.36 0.59 0.44 Q0.68 0.52 0.77 0.44 Q0.86 0.36 0.95 0.44 L0.95 0.5 L0.05 ' +
            '0.5 Z', '#6fd05c');
        p.box(0.08, 0.5, 0.84, 0.09, 0.03, WHITE);
        for (const x of [0.2, 0.42, 0.64])
            p.line([[x, 0.545], [x + 0.12, 0.545]], 0.018, '#a3afc0');
        p.box(0.08, 0.59, 0.84, 0.07, 0.03, '#e8574c');
        p.shape([[0.14, 0.66], [0.86, 0.66], [0.7, 0.75], [0.6, 0.67]], '#ffd15c');
        p.path('M0.08 0.7 L0.92 0.7 Q0.92 0.88 0.8 0.88 L0.2 0.88 Q0.08 0.88 0.08 0.7 Z', ['#e8b06a', '#b9772f']);
    },
    /** It keeps everything for later. */
    squirrel(p) {
        p.moving(0.66, 0.9, {turn: 0.02, seconds: 1.4}, () =>
            p.path('M0.66 0.92 C1.04 0.8 0.98 0.46 0.86 0.34 C0.98 0.1 0.6 0 0.6 0.26 C0.6 0.44 0.74 0.52 0.66 0.92 Z',
                ['#e8894a', '#b85c23']));
        p.oval(0.48, 0.72, 0.22, 0.23, ['#e08040', '#c4652a']);
        p.oval(0.42, 0.74, 0.13, 0.16, '#ffe3c0');
        for (const x of [0.28, 0.48])
            p.shape([[x - 0.05, 0.28], [x, 0.06], [x + 0.07, 0.26]], '#c4652a');
        p.oval(0.38, 0.38, 0.22, 0.19, ['#ee9455', '#d87434']);
        p.face(0.36, 0.37, 0.28);
        p.box(0.2, 0.6, 0.24, 0.24, 0.02, WHITE, {turn: -0.02});
        for (const y of [0.67, 0.74])
            p.line([[0.25, y], [0.38, y - 0.012]], 0.02, '#a3afc0');
        p.oval(0.22, 0.72, 0.05, 0.035, '#c4652a');
        p.oval(0.44, 0.7, 0.05, 0.035, '#c4652a');
    },
    copier(p) {
        sheet(p, 0.26, 0.03, 0.48, 0.32);
        p.box(0.1, 0.28, 0.8, 0.44, 0.06, ['#eef2f7', '#b4bfce']);
        p.box(0.1, 0.28, 0.8, 0.09, [0.06, 0.06, 0, 0], '#5d6a7e');
        for (const [x, c] of [[0.2, '#4fe08a'], [0.28, '#ffd15c'], [0.36, '#ff6b81']])
            p.disc(x, 0.44, 0.025, c, {alpha: p.pulse(1.2, -x * 3, 0.3)});
        p.box(0.58, 0.41, 0.24, 0.08, 0.02, '#7fd6ff');
        p.box(0.2, 0.57, 0.6, 0.05, 0.02, '#23262e');
        const at = p.time ? p.goes(3) : 0.7;
        const down = 0.36 * Math.min(1, at * 1.6) + 0.45 * Math.max(0, at * 6 - 5); // out it comes, and away
        p.within(0.24, 0.6, 0.52, 0.4, 0, () => sheet(p, 0.27, 0.2 + down, 0.46, 0.4));
        if (p.time) // the light under the lid
            p.box(0.14 + 0.6 * Math.abs(p.sway(2.6)), 0.355, 0.12, 0.025, 0.012, '#c9ffe0');
    },
    magnet(p) {
        for (const [x, y, turn] of [[0.2, 0.18, -0.06], [0.5, 0.1, 0.02], [0.8, 0.2, 0.07]])
            p.moving(x, y, {up: 0.05, turn: 0.03, seconds: 1.4, phase: x},
                () => sheet(p, x - 0.1, y - 0.1, 0.2, 0.24, WHITE, turn));
        p.stream(3, 1.2,
            (at, strong) => p.arc(0.5, 0.42, 0.45 - at * 0.3, -0.12, 0.12, 0.018, '#8fe0ff', {alpha: strong * 0.7}));
        p.path('M0.26 0.42 L0.26 0.58 C0.26 0.9 0.74 0.9 0.74 0.58 L0.74 0.42', '#e8464f', {line: 0.17});
        for (const x of [0.26, 0.74])
            p.box(x - 0.09, 0.33, 0.18, 0.14, 0.02, [WHITE, '#b4bfce']);
        p.face(0.5, 0.8, 0.22, {blush: null, ink: WHITE});
    },
};
