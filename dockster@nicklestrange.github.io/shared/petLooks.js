// SPDX-License-Identifier: GPL-2.0-or-later
//
// Characters for the pet's button (buttonLooks.js).

const WHITE = '#ffffff', PINK = '#ff9aa8', DARK = '#3a2a3a';

/** A cat's head: ears, face and whiskers, around (x, y). */
function head(p, x, y, r, fur, {inner = PINK, eyes = DARK} = {}) {
    for (const side of [-1, 1]) {
        const at = (dx, dy) => [x + side * dx * r, y + dy * r];
        p.shape([at(0.95, -0.2), at(0.85, -1.35), at(0.2, -0.85)], fur);
        p.shape([at(0.78, -0.5), at(0.75, -1.08), at(0.42, -0.8)], inner);
    }
    p.oval(x, y, r * 1.08, r * 0.92, fur);
    for (const side of [-1, 1]) {
        p.oval(x + side * r * 0.42, y - r * 0.05, r * 0.13, r * 0.19, eyes);
        p.disc(x + side * r * 0.38, y - r * 0.12, r * 0.05, WHITE);
        for (const [from, to] of [[0.28, 0.2], [0.42, 0.5]])
            p.line([[x + side * r * 0.62, y + from * r], [x + side * r * 1.25, y + to * r]], 0.014, eyes, {alpha: 0.6});
    }
    p.shape([[x - r * 0.1, y + r * 0.2], [x + r * 0.1, y + r * 0.2], [x, y + r * 0.33]], '#e8647a');
    p.path(`M${x - r * 0.24} ${y + r * 0.42} Q${x - r * 0.1} ${y + r * 0.58} ${x} ${y + r * 0.36} ` +
        `Q${x + r * 0.1} ${y + r * 0.58} ${x + r * 0.24} ${y + r * 0.42}`, eyes, {line: 0.018});
}

const stripes = (p, x, y, r, colour) => [-0.28, 0, 0.28].forEach(dx =>
    p.line([[x + dx * r, y - r * 0.82], [x + dx * r * 0.8, y - r * 0.5]], 0.03, colour));

export const PETS = {
    pawprint(p) {
        p.box(0.04, 0.04, 0.92, 0.92, 0.26, ['#ffb86b', '#f0762e']);
        p.path('M0.5 0.48 C0.64 0.48 0.76 0.62 0.74 0.73 C0.72 0.84 0.6 0.79 0.5 0.79 C0.4 0.79 0.28 0.84 0.26 0.73 ' +
            'C0.24 0.62 0.36 0.48 0.5 0.48 Z', WHITE);
        for (const [x, y] of [[0.22, 0.46], [0.39, 0.29], [0.61, 0.29], [0.78, 0.46]])
            p.oval(x, y, 0.075, 0.1, WHITE);
    },
    gingercat(p) {
        head(p, 0.5, 0.58, 0.38, '#f2994a');
        stripes(p, 0.5, 0.58, 0.38, '#c9622a');
    },
    blackcat(p) {
        head(p, 0.5, 0.58, 0.38, '#3b3850', {eyes: '#ffd84d'});
    },
    siamese(p) {
        head(p, 0.5, 0.58, 0.38, '#f3e2c6', {inner: '#6d4f49', eyes: '#3f8fd8'});
        p.oval(0.5, 0.7, 0.17, 0.13, '#6d4f49', {alpha: 0.35});
    },
    boxcat(p) {
        head(p, 0.5, 0.42, 0.28, '#9aa0b4');
        p.box(0.1, 0.55, 0.8, 0.4, 0.03, ['#d9a566', '#b47d3e']);
        p.shape([[0.1, 0.55], [0.02, 0.68], [0.2, 0.68], [0.28, 0.55]], '#e6b87c');
        p.shape([[0.9, 0.55], [0.98, 0.68], [0.8, 0.68], [0.72, 0.55]], '#e6b87c');
        p.box(0.44, 0.55, 0.12, 0.4, 0, '#f0d3a4', {alpha: 0.7});
    },
    wool(p) {
        p.path('M0.68 0.82 Q0.86 0.98 0.97 0.84', '#d6408f', {line: 0.045});
        p.disc(0.48, 0.5, 0.41, ['#ff7fb8', '#d6408f']);
        for (const d of ['M0.14 0.36 Q0.5 0.2 0.8 0.42', 'M0.1 0.52 Q0.5 0.34 0.87 0.58', 'M0.16 0.7 Q0.46 0.5 0.8 0.74',
            'M0.34 0.14 Q0.2 0.5 0.36 0.88', 'M0.56 0.12 Q0.44 0.5 0.6 0.88'])
            p.path(d, '#ffc2de', {line: 0.03});
    },
    fish(p) {
        p.shape([[0.7, 0.5], [0.96, 0.26], [0.92, 0.5], [0.96, 0.74]], '#2f86c9');
        p.oval(0.42, 0.5, 0.37, 0.24, ['#7fd0f7', '#2f86c9']);
        p.path('M0.32 0.3 Q0.46 0.5 0.32 0.7', '#d8f2ff', {line: 0.03});
        p.disc(0.2, 0.45, 0.05, WHITE);
        p.disc(0.19, 0.45, 0.026, DARK);
        for (const x of [0.5, 0.62])
            p.path(`M${x} 0.42 Q${x + 0.06} 0.5 ${x} 0.58`, '#d8f2ff', {line: 0.02});
    },
    toymouse(p) {
        p.path('M0.8 0.7 Q1 0.68 0.92 0.46 Q0.86 0.3 0.96 0.2', '#e88a9a', {line: 0.035});
        p.path('M0.06 0.74 Q0.2 0.34 0.56 0.36 Q0.88 0.4 0.86 0.76 Z', ['#c4c9d8', '#8a90a6']);
        p.disc(0.42, 0.36, 0.13, '#8a90a6');
        p.disc(0.42, 0.36, 0.08, PINK);
        p.disc(0.24, 0.58, 0.035, DARK);
        p.disc(0.07, 0.72, 0.045, '#e8647a');
    },
    milk(p) {
        p.oval(0.5, 0.5, 0.43, 0.15, '#3f8fd8');
        p.oval(0.5, 0.49, 0.36, 0.1, WHITE);
        p.path('M0.07 0.5 Q0.12 0.86 0.3 0.88 L0.7 0.88 Q0.88 0.86 0.93 0.5 Q0.5 0.78 0.07 0.5 Z', ['#5fb0f2', '#2c6fb5']);
        p.at(0.4, 0.66, {size: 0.2}, () => PETS.fish(p));
        p.path('M0.4 0.3 Q0.34 0.22 0.4 0.14 M0.58 0.3 Q0.52 0.22 0.58 0.14', '#ffffff', {line: 0.03, alpha: 0.7});
    },
    loaf(p) {
        p.path('M0.08 0.9 C0.02 0.5 0.3 0.42 0.5 0.46 C0.8 0.4 1 0.56 0.92 0.9 Z', ['#a9aec0', '#7d8298']);
        head(p, 0.36, 0.45, 0.27, '#9aa0b4');
        stripes(p, 0.36, 0.45, 0.27, '#666b82');
        p.path('M0.9 0.86 Q0.7 0.98 0.46 0.88', '#7d8298', {line: 0.08});
    },
    collar(p) {
        p.oval(0.5, 0.36, 0.42, 0.24, '#d63a4a', {line: 0.1});
        for (const x of [0.2, 0.5, 0.8])
            p.disc(x, x === 0.5 ? 0.6 : 0.52, 0.025, '#ffe9a8');
        p.disc(0.5, 0.75, 0.17, ['#ffe27a', '#d99a1c']);
        p.line([[0.36, 0.76], [0.64, 0.76]], 0.03, '#a86f10');
        p.disc(0.5, 0.83, 0.032, '#7a4b0c');
    },
};
