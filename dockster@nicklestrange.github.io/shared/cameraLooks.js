// SPDX-License-Identifier: GPL-2.0-or-later
//
// Characters for the button that takes screenshots (buttonLooks.js).

const WHITE = '#ffffff';

/** The light goes off now and then. */
function flash(p, x, y, r) {
    const since = p.goes(3.2) * 3.2;
    if (p.time && since < 0.35) {
        p.disc(x, y, r * 2, WHITE, {alpha: 0.4 * (1 - since / 0.35)});
        p.star(x, y, r * 3, WHITE, {points: 8, inner: 0.3, alpha: 1 - since / 0.35});
    }
}

/** A lens with the light in it. */
function lens(p, x, y, r, rim = '#e6ebf2') {
    p.disc(x, y, r, rim);
    p.disc(x, y, r * 0.8, '#1b2030');
    p.disc(x, y, r * 0.6, ['#4a6dff', '#7a2fbf']);
    if (p.time) // it turns to be sharp
        p.arc(x, y, r * 0.9, p.goes(4), p.goes(4) + 0.2, r * 0.13, '#ffffff', {alpha: 0.7});
    p.disc(x, y, r * (0.28 + 0.1 * p.sway(2.4)), '#10131f');
    p.oval(x - r * 0.25, y - r * 0.28, r * 0.17, r * 0.12, WHITE, {alpha: 0.85, turn: -0.1});
}

export const CAMERAS = {
    happy(p) {
        p.box(0.34, 0.12, 0.32, 0.2, 0.06, '#e85b78');
        p.box(0.05, 0.22, 0.9, 0.66, 0.15, ['#ff94aa', '#ec5f7c']);
        p.box(0.05, 0.42, 0.9, 0.26, 0, '#fff3e0');
        lens(p, 0.5, 0.55, 0.21);
        for (const x of [0.17, 0.83]) {
            p.disc(x, 0.5, 0.035, '#3a2a2a');
            p.oval(x, 0.59, 0.045, 0.025, '#ff8fa3', {alpha: 0.7});
        }
        p.disc(0.8, 0.31, 0.04, '#ffe08a');
        flash(p, 0.8, 0.31, 0.06);
    },
    instant(p) {
        const at = p.goes(3.2);
        const up = p.time && 0.3 * (1 - Math.min(1, at * 1.8));
        const alpha = p.time ? Math.min(1, (1 - at) * 6) : 1; // the picture comes out
        p.box(0.24, 0.62 - up, 0.52, 0.35, 0.02, WHITE, {alpha});
        p.box(0.29, 0.62 - up, 0.42, 0.26, 0, ['#77c7ff', '#ffe3b0'], {alpha});
        p.box(0.06, 0.08, 0.88, 0.6, 0.12, [WHITE, '#dbe3ee']);
        for (const [i, c] of ['#ff5a5f', '#ffb52e', '#ffe066', '#35c98a', '#4a9dff'].entries())
            p.box(0.46 + i * 0.016, 0.5, 0.017, 0.18, 0, c);
        lens(p, 0.5, 0.35, 0.18, '#3a3f4b');
        p.box(0.14, 0.17, 0.16, 0.1, 0.03, '#2f3541');
        p.disc(0.82, 0.22, 0.045, '#ff5a5f');
        flash(p, 0.22, 0.22, 0.05);
        p.box(0.16, 0.6, 0.68, 0.04, 0.02, '#3a3f4b');
    },
    lens(p) {
        p.disc(0.5, 0.5, 0.46, '#23262e');
        for (const [dx, dy] of p.round(24, 0.43))
            p.disc(0.5 + dx, 0.5 + dy, 0.016, '#8d99ab');
        p.disc(0.5, 0.5, 0.37, '#0f1118');
        ['#ff5a7a', '#ffb52e', '#4fe08a', '#4ad0ff', '#7a6bff', '#d06bff'].forEach((c, i) => p.at(0.5, 0.5,
            {turn: i / 6 + 0.08 * p.sway(2.6), size: 1 + 0.06 * p.sway(2.6)}, () =>
            p.shape([[-0.075, -0.13], [0.15, 0], [0.31, -0.13], [0.09, -0.32]], c, {alpha: 0.9})));
        p.disc(0.5, 0.5, 0.125 + 0.02 * p.sway(2.6), '#10131f');
        p.oval(0.36, 0.33, 0.08, 0.05, WHITE, {alpha: 0.6, turn: -0.12});
    },
    film(p) {
        p.box(0.4, 0.26, 0.56, 0.52, 0.02, '#3a2a22');
        for (let i = 0; i < 5; i++) {
            for (const y of [0.3, 0.68])
                p.box(0.5 + (i + p.goes(0.8)) * 0.09, y, 0.05, 0.055, 0.01, '#ffe9c4',
                    {alpha: i === 4 ? 1 - p.goes(0.8) : 1});
        }
        p.box(0.52, 0.4, 0.17, 0.23, 0.01, ['#ffb06b', '#e8574c']);
        p.box(0.73, 0.4, 0.17, 0.23, 0.01, ['#7fd6ff', '#4a7dff']);
        p.box(0.08, 0.18, 0.42, 0.68, 0.05, ['#ffd23f', '#f2a71e']);
        p.box(0.08, 0.44, 0.42, 0.2, 0, '#e8464f');
        p.text('36', 0.15, 0.47, 0.28, 0.14, WHITE);
        for (const y of [0.13, 0.84])
            p.box(0.05, y, 0.48, 0.07, 0.03, '#4d5563');
        p.box(0.23, 0.05, 0.12, 0.09, 0.02, '#4d5563');
    },
    photo(p) {
        p.box(0.2, 0.14, 0.66, 0.7, 0.03, '#d5dce6', {turn: 0.035});
        p.at(0.47, 0.52, {turn: -0.02}, () => {
            p.box(-0.36, -0.4, 0.72, 0.8, 0.03, WHITE);
            p.within(-0.3, -0.34, 0.6, 0.54, 0.01, () => {
                p.box(-0.3, -0.34, 0.6, 0.54, 0, ['#6ec6ff', '#cfeeff']);
                p.disc(0.14, -0.2 + 0.03 * p.sway(4), 0.08, '#ffd93d');
                p.stream(2, 5,
                    (at, strong, i) => p.oval(-0.35 + at * 0.7, -0.24 + i * 0.1, 0.08, 0.025, WHITE,
                        {alpha: strong * 0.9}));
                p.shape([[-0.32, 0.21], [-0.1, -0.1], [0.08, 0.12], [0.18, 0.02], [0.34, 0.21]], '#3fa96c');
            });
            p.heart(0, 0.3, 0.1 + 0.018 * p.sway(1), '#ff6b81');
        });
    },
    eye(p) {
        for (const [dx, dy] of p.round(16, 0.45).filter(([, y]) => y < -0.12))
            p.line([[0.5 + dx * 0.72, 0.55 + dy * 0.72], [0.5 + dx, 0.55 + dy]], 0.035, '#3a3f5c');
        p.path('M0.03 0.55 C0.24 0.16 0.76 0.16 0.97 0.55 C0.76 0.94 0.24 0.94 0.03 0.55 Z', WHITE);
        const x = 0.5 + 0.11 * p.sway(3.4);
        p.disc(x, 0.55, 0.23, ['#4fd0c0', '#2378c9']);
        for (let i = 0; i < 12; i++)
            p.at(x, 0.55, {turn: i / 12}, () => p.line([[0, -0.13], [0, -0.2]], 0.014, '#bdf5ee', {alpha: 0.7}));
        p.disc(x, 0.55, 0.11 + 0.02 * p.sway(1.9), '#10131f');
        p.disc(x + 0.07, 0.47, 0.05, WHITE);
        if (p.now(3.1, 0.18))
            p.path('M0.03 0.55 C0.24 0.16 0.76 0.16 0.97 0.55 C0.76 0.94 0.24 0.94 0.03 0.55 Z', '#ffdcb8');
        p.path('M0.03 0.55 C0.24 0.16 0.76 0.16 0.97 0.55', '#3a3f5c', {line: 0.045});
    },
    movie(p) {
        for (const [x, r] of [[0.26, 0.19], [0.6, 0.16]]) {
            p.disc(x, 0.25, r, ['#4d5563', '#23262e']);
            p.turning(x, 0.25, 2.8,
                () => p.round(5, r * 0.58).forEach(([dx, dy]) => p.disc(x + dx, 0.25 + dy, r * 0.2, '#c9d4e2')));
        }
        p.box(0.1, 0.42, 0.62, 0.42, 0.06, ['#6c7a90', '#3a4250']);
        p.shape([[0.72, 0.57], [0.95, 0.44], [0.95, 0.82], [0.72, 0.69]], '#8d99ab');
        p.disc(0.22, 0.54, 0.035, '#ff5a5f', {alpha: p.pulse(1.1, 0, 0.15)});
        p.box(0.32, 0.51, 0.3, 0.22, 0.03, '#a9e8ff');
        p.line([[0.4, 0.84], [0.28, 0.97]], 0.035, '#23262e');
        p.line([[0.4, 0.84], [0.54, 0.97]], 0.035, '#23262e');
    },
    binoculars(p) {
        for (const x of [0.28, 0.72]) {
            p.path(`M${x - 0.11} 0.16 L${x + 0.11} 0.16 L${x + 0.21} 0.72 L${x - 0.21} 0.72 Z`, ['#5d6a7e', '#2b303a']);
            p.box(x - 0.14, 0.09, 0.28, 0.1, 0.04, '#23262e');
            lens(p, x, 0.7, 0.215, '#8d99ab');
        }
        p.box(0.4, 0.3, 0.2, 0.22, 0.04, '#3a4250');
        p.disc(0.5, 0.3, 0.055, '#ffd15c');
    },
    periscope(p) {
        p.disc(0.5, 0.5, 0.46, ['#bfe9ff', '#6fc0f0']);
        p.at(0, 0.06 * p.sway(3), {}, () => {
            p.path('M0.42 0.72 L0.42 0.3 C0.42 0.1 0.78 0.08 0.78 0.22 L0.78 0.42 L0.62 0.42 L0.62 0.72 Z',
                ['#ffd968', '#e89a1e']);
            lens(p, 0.75, 0.32, 0.13, '#c97a12');
        });
        p.within(0.04, 0.04, 0.92, 0.92, 0.46, () => {
            p.at(-0.5 * p.goes(2.2), 0, {},
                () => p.path('M0 0.68 Q0.12 0.6 0.25 0.68 Q0.38 0.76 0.5 0.68 Q0.62 0.6 0.75 0.68 Q0.88 0.76 1 0.68 ' +
                    `${p.time ? 'Q1.12 0.6 1.25 0.68 Q1.38 0.76 1.5 0.68 L1.5 1' : 'L1 1'} L0 1 Z`,
                    ['#3f9ae0', '#1f5fae']));
            p.at(p.time && p.goes(4.5) * 1.1 - 0.3, 0, {}, () => {
                p.oval(0.26, 0.85, 0.09, 0.05, '#ff9a4d');
                p.shape([[0.18, 0.85], [0.1, 0.8], [0.1, 0.9]], '#ff9a4d');
            });
        });
    },
    /** Its eye sees everything. */
    chameleon(p) {
        p.path('M0.84 0.62 C1.02 0.62 1 0.9 0.82 0.88 C0.7 0.86 0.74 0.72 0.83 0.76', '#3fa96c', {line: 0.07});
        const colours = p.time
            ? [0, 0.15, 0.3].map(k => [1, 2, 3].map(c => 150 + 80 * p.sway(6, k + c / 3)))
            : ['#ffd15c', '#5cc46f', '#2f8fb5'];
        p.path('M0.06 0.52 C0.14 0.3 0.3 0.12 0.44 0.16 C0.7 0.18 0.9 0.4 0.88 0.68 C0.6 0.8 0.3 0.76 0.06 0.52 Z',
            colours);
        for (let i = 0; i < 4; i++)
            p.disc(0.6 + i * 0.07, 0.36 + i * 0.075, 0.035, '#ff8a5c', {alpha: 0.8});
        p.path('M0.09 0.54 Q0.22 0.62 0.38 0.58', '#1f6b4e', {line: 0.03});
        p.disc(0.34, 0.36, 0.15, '#e8f7c8');
        lens(p, 0.34 + 0.03 * p.sway(1.7), 0.36 + 0.02 * p.sway(1.1), 0.115, '#ffb52e');
        for (const x of [0.4, 0.66])
            p.line([[x, 0.72], [x - 0.03, 0.86]], 0.06, '#3fa96c');
        p.line([[0.05, 0.89], [0.95, 0.89]], 0.055, '#8a5a34');
    },
    /** Watch the birdie. */
    birdie(p) {
        p.box(0.06, 0.4, 0.88, 0.54, 0.09, ['#8a5a34', '#5e3a1c']);
        p.box(0.06, 0.52, 0.88, 0.05, 0, '#ffd15c');
        lens(p, 0.5, 0.72, 0.19, '#ffd15c');
        flash(p, 0.14, 0.46, 0.05);
        p.line([[0.5, 0.42], [0.5, 0.34]], 0.04, '#c9d4e2');
        p.cr.save();
        p.cr.translate(0.02 * p.sway(1.1), 0.035 * Math.abs(p.sway(1.1)));
        p.oval(0.5, 0.22, 0.19, 0.155, ['#ffe25e', '#fcc02b']);
        p.shape([[0.66, 0.2], [0.8, 0.24], [0.66, 0.28]], '#ff8a2b');
        p.disc(0.58, 0.18, 0.03, '#2f2410');
        p.path(`M0.3 ${0.2 - 0.08 * Math.max(0, p.sway(0.45))} Q0.42 0.14 0.48 0.24 Q0.4 0.32 0.3 0.2 Z`, '#e89a1e');
        p.path('M0.46 0.08 Q0.44 0.02 0.52 0.01', '#fcc02b', {line: 0.03});
        p.cr.restore();
    },
};
