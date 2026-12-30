// SPDX-License-Identifier: GPL-2.0-or-later
//
// Looks for what is playing, on the dock. A look is drawn in parts, one over the other: `draw`, what is behind the
// cover; the cover itself, which the widget puts at `cover` [x, y, size]; `sound`, if the user wants to see that; and
// `front`, with the words. On a dock with no room for words a look is only as wide as it is high: `art` gets how wide.
//
// They show {title, artist, playing, levels: of the sound, or null, sound: how to draw that}.

import {Looks} from './pen.js';
import {ALL_SOUNDS, drawGlow, GLOW, sampleLevels} from './soundLooks.js';

const WHITE = '#ffffff', DARK = '#1b1d26';
export const WIDE = 3.6;

/** What fits, as text of that height is about so wide. */
const cut = (text, w, h) => {
    const most = Math.max(4, Math.floor(w / (h * 0.46))), letters = [...text];
    return letters.length > most ? `${letters.slice(0, most - 1).join('').trimEnd()}…` : text;
};

/** The title above the artist. middle: neither is at the left */
export function songWords(p, {title, artist}, [x, y, w, h], ink, {middle = false, second = ink, ...options} = {}) {
    const line = (text, top, high, colour, more) => p.text(cut(text, w, high), x, y + top, w, high, colour,
        {left: !middle, like: 'Áy', ...options, ...more});
    if (!artist) {
        line(title, h * 0.24, h * 0.52, ink);
        return;
    }
    line(title, 0, h * 0.54, ink);
    line(artist, h * 0.6, h * 0.4, second, {weight: 500, alpha: 0.82});
}

/** Whether it goes behind the cover. */
export const isBehind = d => d.sound === GLOW;

/** For a look that is about the sound: that is always there, drawn its own way. */
export const withSound = ({hears}, d) => hears ? {...d, sound: hears, levels: d.levels ?? sampleLevels()} : d;

/** The sound in its box, or behind the cover. */
export function drawSound(p, d, box, colour, [x, y, size, isRound], options) {
    if (isBehind(d))
        drawGlow(p, d.levels, [x, y, size], isRound, colour);
    else
        (ALL_SOUNDS[d.sound] ?? ALL_SOUNDS.bars)(p, d.levels, box, colour, options);
}

/**
 * art(p, w, d, ink): what is behind it; over(p, w, d, ink): what is before it; ink, accent: of the words and the
 * sound, or null: as on the dock; left, right: how far from the edges the words are
 * hears: how the sound is drawn, for a look that is about that; soundAt: [x, y, w, h] for it beside the words, with
 * minus x: from the right
 */
export function player({art, over, cover = [0.09, 0.09, 0.82], isRound = false, ink = null, accent = null,
    second = undefined, left = 1.06, right = 0.18, top = 0.17, bottom = top, options = {}, soundAt = null, ...more}) {
    const [x, y, size] = cover;
    return {
        aspect: WIDE, cover, isRound, colour: ink, ...more,
        draw: (p, d, dockInk) => art?.(p, p.width, d, dockInk),
        sound(p, d, dockInk) {
            const colour = accent ?? ink ?? dockInk;
            const isWide = p.width > 1.5, high = 1 - top - bottom;
            if (soundAt && (isWide || more.hears === 'ring')) {
                const [from, ...rest] = soundAt;
                drawSound(p, d, [from < 0 ? p.width + from : from, ...rest], colour, [x, y, size, isRound]);
                return;
            }
            if (more.hears)
                p.box(x, y, size, size, size * 0.1, DARK, {alpha: 0.6}); // (the cover is behind it)
            const box = isWide
                ? [left, top + high * 0.7, p.width - left - right, high * 0.3]
                : more.hears ? [x + size * 0.1, y + size * 0.14, size * 0.8, size * 0.72]
                    : [x + size * 0.12, y + size * 0.55, size * 0.76, size * 0.36];
            drawSound(p, d, box, isWide || isBehind(d) ? colour : WHITE, [x, y, size, isRound]);
        },
        front(p, d, dockInk) {
            over?.(p, p.width, d, dockInk);
            if (p.width < 1.5)
                return;
            const makesRoom = d.levels && !soundAt && !isBehind(d); // for the sound under them
            const high = (1 - top - bottom) * (makesRoom ? 0.62 : 1);
            songWords(p, d, [left, top, p.width - left - right, high],
                ink ?? dockInk,
                {second, ...options});
        },
    };
}

/** A note, s high, its head at (x, y). */
export function note(p, x, y, s, colour, options) {
    p.oval(x, y, s * 0.2, s * 0.15, colour, {turn: -0.06, ...options});
    p.line([[x + s * 0.17, y - s * 0.03], [x + s * 0.17, y - s * 0.75]], s * 0.07, colour, options);
    p.path(`M${x + s * 0.17} ${y - s * 0.78} Q${x + s * 0.5} ${y - s * 0.6} ${x + s * 0.36} ${y - s * 0.32}`, colour,
        {line: s * 0.08, ...options});
}

/** Notes that rise from there. */
export const rising = (p, x, y, wide, high, s, colour, count = 3) => p.stream(count, 3.4, (at, strong, i) =>
    note(p, x + wide * (i + 0.5) / count + s * 0.2 * p.sway(1.7, i / 3), y - at * high, s, colour, {alpha: strong}));

/** A record with a middle left free for the cover; it turns. */
export function record(p, x, y, r, free) {
    p.disc(x, y, r, ['#2c2e36', '#0c0d11']);
    for (let far = free + (r - free) * 0.2; far < r * 0.98; far += (r - free) * 0.2)
        p.disc(x, y, far, WHITE, {line: r * 0.012, alpha: 0.12});
    p.turning(x, y, 3.2, () => {
        for (const at of [0.06, 0.56])
            p.arc(x, y, (r + free) / 2, at, at + 0.12, (r - free) * 0.7, WHITE, {alpha: 0.13});
    });
}

/** A loudspeaker that thumps. */
export function speaker(p, x, y, r, {rim = '#8d93a3', cone = ['#3b3f4c', '#15171d'], phase = 0} = {}) {
    p.disc(x, y, r, rim);
    p.disc(x, y, r * 0.86, cone);
    p.moving(x, y, {size: 0.07, seconds: 0.55, phase}, () => {
        p.disc(x, y, r * 0.6, WHITE, {line: r * 0.06, alpha: 0.18});
        p.disc(x, y, r * 0.3, ['#7b8294', '#2f333e']);
    });
}

const panel = (p, w, r, colour, options) => p.box(0.02, 0.02, w - 0.04, 0.96, r, colour, options);
const inside = (p, w, r, draw) => p.within(0.02, 0.02, w - 0.04, 0.96, r, draw);
const sheen = (p, w, r, colour = WHITE, alpha = 0.22) => inside(p, w, r, () =>
    p.time && p.box(p.goes(4.2) * (w + 1.4) - 0.8, -0.3, 0.26, 1.6, 0, colour, {turn: 0.06, alpha}));

export const MUSIC = new Looks({
    /** Straight on the dock. */
    classic: player({cover: [0.05, 0.05, 0.9]}),
    card: player({
        ink: WHITE, accent: '#8ab4ff', cover: [0.12, 0.12, 0.76],
        art(p, w) {
            panel(p, w, 0.2, ['#343846', DARK]);
            sheen(p, w, 0.2, WHITE, 0.1);
        },
    }),
    light: player({
        ink: '#23262e', accent: '#3584e4', cover: [0.12, 0.12, 0.76],
        art(p, w) {
            panel(p, w, 0.2, [WHITE, '#e6eaf2']);
            sheen(p, w, 0.2, '#7aa8ff', 0.25);
        },
    }),
    glass: player({
        cover: [0.12, 0.12, 0.76],
        art(p, w, _d, ink) {
            panel(p, w, 0.24, ink, {alpha: 0.15});
            sheen(p, w, 0.24, ink, 0.2);
            p.box(0.03, 0.03, w - 0.06, 0.94, 0.23, ink, {alpha: 0.4, line: 0.02});
        },
    }),
    neon: player({
        ink: '#ffd9f4', accent: '#39e6ff', cover: [0.15, 0.15, 0.7],
        art(p, w) {
            panel(p, w, 0.22, '#150d26');
            for (const [line, alpha, colour] of [[0.09, 0.35, '#ff3ea5'], [0.025, 1, '#ffc4e6']]) {
                p.box(0.07, 0.07, w - 0.14, 0.86, 0.18, colour, {line, alpha: alpha * p.flicker()});
            }
        },
    }),
    record: player({
        cover: [0.29, 0.29, 0.42], isRound: true, spins: 3.2,
        art: p => record(p, 0.5, 0.5, 0.47, 0.2),
        over: p => p.disc(0.5, 0.5, 0.025, '#e9ebf0'),
    }),
    disc: player({
        cover: [0.06, 0.06, 0.88], isRound: true, spins: 5,
        over(p) {
            p.turning(0.5, 0.5, 5, () => ['#ff8ad1', '#8ad8ff', '#a6ff9e', '#ffe98a'].forEach((colour, i) =>
                p.slice(0.5, 0.5, 0.44, i / 4, i / 4 + 0.07, colour, {alpha: 0.35})));
            p.disc(0.5, 0.5, 0.13, '#dfe4ee', {alpha: 0.9});
            p.disc(0.5, 0.5, 0.055, DARK);
        },
    }),
    cassette: player({
        ink: '#3b2f2a', accent: '#d9542b', cover: [0.16, 0.13, 0.62], left: 0.98, right: 0.28, bottom: 0.35, top: 0.14,
        art(p, w) {
            panel(p, w, 0.12, ['#4d525f', '#2b2e38']);
            p.box(0.1, 0.09, w - 0.2, 0.7, 0.06, ['#fff4dc', '#f1dfb8']);
            p.box(0.1, 0.68, w - 0.2, 0.05, 0, '#d9542b');
            p.box(0.1, 0.74, w - 0.2, 0.05, 0, '#e89b2f');
            for (const x of w > 1.5 ? [w - 0.95, w - 0.4] : [0.3, 0.7]) {
                p.disc(x, 0.885, 0.065, WHITE);
                p.turning(x, 0.885, 2.4, () => p.star(x, 0.885, 0.05, DARK, {points: 6, inner: 0.5}));
            }
        },
    }),
    radio: player({
        ink: '#ffe9bf', accent: '#ffb347', cover: [0.17, 0.2, 0.62], right: 0.72, top: 0.24,
        art(p, w) {
            panel(p, w, 0.2, ['#a8663a', '#6b3a1d']);
            p.box(0.09, 0.12, w - 0.18, 0.76, 0.12, ['#5b3018', '#43210f']);
            if (w < 1.5)
                return;
            p.disc(w - 0.4, 0.5, 0.25, ['#ffe9bf', '#d9ab62']);
            p.at(w - 0.4, 0.5, {turn: 0.08 * p.sway(5)}, () => p.box(-0.012, -0.21, 0.024, 0.15, 0, '#a8321f'));
            p.disc(w - 0.4, 0.5, 0.05, '#6b3a1d');
        },
    }),
    boombox: player({
        ink: WHITE, accent: '#ffd93d', cover: [0.22, 0.27, 0.56], isRound: true, left: 0.98, right: 0.98, top: 0.24,
        art(p, w) {
            p.path(`M0.3 0.16 L0.3 0.05 L${w - 0.3} 0.05 L${w - 0.3} 0.16`, '#c7ccd8', {line: 0.05});
            p.box(0.02, 0.12, w - 0.04, 0.86, 0.12, ['#e8464f', '#a52733']);
            p.disc(0.5, 0.55, 0.36, '#c7ccd8');
            if (w > 1.5)
                speaker(p, w - 0.5, 0.55, 0.36);
        },
    }),
    pocketplayer: player({
        ink: '#23262e', accent: '#3584e4', cover: [0.13, 0.13, 0.74], right: 0.98, left: 1,
        art(p, w) {
            panel(p, w, 0.16, [WHITE, '#cfd6e2']);
            p.box(0.09, 0.09, Math.max(0.82, w - 1.06), 0.82, 0.05, '#dcebf5');
            if (w < 1.5)
                return;
            const [x, y] = [w - 0.5, 0.5];
            p.disc(x, y, 0.37, '#eef1f6');
            p.disc(x, y, 0.37, '#b5bdcb', {line: 0.015});
            p.arc(x, y, 0.255, p.goes(2.8), p.goes(2.8) + 0.12, 0.1, '#3584e4', {alpha: p.time ? 0.4 : 0});
            p.disc(x, y, 0.13, ['#cfd6e2', WHITE]);
            for (const way of [-1, 1])
                p.shape([[x + way * 0.29, y], [x + way * 0.22, y - 0.04], [x + way * 0.22, y + 0.04]], '#8a92a3');
        },
    }),
    headphones: player({
        cover: [0.2, 0.27, 0.6], isRound: true,
        art(p, w, {levels}, ink) {
            p.moving(0.5, 0.57, {turn: 0.012, seconds: 1.1}, () => {
                p.arc(0.5, 0.55, 0.42, -0.25, 0.25, 0.1, ['#8a5cf0', '#5b34c4']);
                for (const way of [-1, 1])
                    p.box(0.5 + way * 0.41 - 0.085, 0.45, 0.17, 0.36, 0.08, ['#ff7eb6', '#d9437f']);
            });
            if (w > 1.5 && !levels)
                rising(p, w - 0.7, 0.85, 0.5, 0.6, 0.24, ink, 2);
        },
    }),
    /** It hums along. */
    cat: player({
        ink: WHITE, accent: '#ffd1a1', cover: [0.27, 0.42, 0.46], isRound: true,
        art(p, w) {
            if (w > 1.5)
                p.box(0.5, 0.14, w - 0.52, 0.72, 0.34, ['#5a5f86', '#3b3f61']);
            for (const way of [-1, 1]) {
                const twitch = p.now(2.9, 0.2, way / 4) ? 0.03 : 0;
                p.shape([[0.5 + way * 0.4, 0.04 + twitch], [0.5 + way * 0.43, 0.42], [0.5 + way * 0.1, 0.24]],
                    '#f0a04b');
                p.shape([[0.5 + way * 0.35, 0.13 + twitch], [0.5 + way * 0.37, 0.34], [0.5 + way * 0.19, 0.25]],
                    '#ffc9cf');
            }
            p.oval(0.5, 0.58, 0.46, 0.4, ['#f7b264', '#ee9a42']);
            for (const way of [-1, 1]) {
                p.disc(0.5 + way * 0.2, 0.34, 0.045, DARK);
                p.disc(0.5 + way * 0.2 + 0.015, 0.325, 0.016, WHITE);
            }
        },
    }),
    robot: player({
        ink: '#0d2b33', accent: '#0a7f94', cover: [0.2, 0.32, 0.6],
        art(p, w) {
            p.line([[0.5, 0.2], [0.5, 0.08]], 0.035, '#7d8799');
            p.disc(0.5, 0.07, 0.055, p.now(1.2, 0.6) ? '#ff5a5f' : '#ffb3b5');
            p.box(0.04, 0.18, w - 0.08, 0.8, 0.14, ['#d5dee9', '#93a1b5']);
            for (const x of [0.02, w - 0.09])
                p.box(x, 0.45, 0.07, 0.24, 0.03, '#5d6b80');
            if (w > 1.5)
                p.box(0.98, 0.3, w - 1.2, 0.56, 0.08, '#8df0e8');
        },
        top: 0.36, bottom: 0.2, left: 1.08, right: 0.32,
    }),
    aurora: player({
        ink: WHITE, accent: '#a6ffdf', cover: [0.13, 0.13, 0.74],
        art(p, w) {
            panel(p, w, 0.22, ['#101a3a', '#0b1024']);
            inside(p, w, 0.22, () => ['#3df0a2', '#38b6ff', '#a56bff'].forEach((colour, i) => {
                const y = 0.3 + i * 0.16, sway = 0.12 * p.sway(5 + i, i / 3);
                p.path(`M-0.1 ${y} C${w * 0.3} ${y - 0.3 + sway} ${w * 0.6} ${y + 0.3 - sway} ${w + 0.1} ${y - 0.05} L${w + 0.1} ${y + 0.22} C${w * 0.6} ${y + 0.5 - sway} ${w * 0.3} ${y - 0.05 + sway} -0.1 ${y + 0.25} Z`,
                    colour, {alpha: 0.3});
            }));
        },
    }),
    /** On lines, as it is written. */
    sheet: player({
        ink: '#2a2320', accent: '#a8321f', cover: [0.12, 0.12, 0.76], right: 0.75,
        art(p, w) {
            panel(p, w, 0.06, ['#fffaf0', '#efe4cc']);
            const from = w > 1.5 ? 0.98 : 0.06;
            for (let i = 0; i < 5; i++)
                p.line([[from, 0.26 + i * 0.12], [w - 0.08, 0.26 + i * 0.12]], 0.008, '#8a7a63', {alpha: 0.4});
            if (w > 1.5)
                [[0.6, 0.62], [0.38, 0.5], [0.17, 0.74]].forEach(([x, y], i) =>
                    note(p, w - x - 0.03, y + 0.03 * p.sway(1.3, i / 3), 0.42, '#2a2320'));
        },
    }),
    piano: player({
        ink: WHITE, accent: '#ffd98a', cover: [0.12, 0.1, 0.6], bottom: 0.36, top: 0.12, left: 0.88,
        art(p, w) {
            panel(p, w, 0.12, ['#2c2f3a', '#101218']);
            const keys = Math.round((w - 0.12) / 0.14), each = (w - 0.12) / keys;
            for (let i = 0; i < keys; i++) {
                const down = p.time > 0 && Math.floor(p.time * 3) * 7 % keys === i;
                p.box(0.06 + i * each, 0.73, each * 0.92, 0.21, [0, 0, 0.02, 0.02], down ? '#ffd98a' : WHITE);
            }
            for (let i = 0; i < keys - 1; i++) {
                if (![2, 6].includes(i % 7))
                    p.box(0.06 + (i + 0.72) * each, 0.73, each * 0.5, 0.12, [0, 0, 0.015, 0.015], '#101218');
            }
        },
    }),
    stage: player({
        ink: WHITE, accent: '#ff7eb6', cover: [0.15, 0.12, 0.7],
        art(p, w) {
            panel(p, w, 0.14, ['#1a1030', '#3a1a55']);
            inside(p, w, 0.14, () => {
                ['#ff5fa8', '#5fd0ff', '#ffe05f', '#8dff7a'].slice(0, w > 1.5 ? 4 : 2).forEach((colour, i, all) => {
                    const x = (i + 0.5) / all.length * w;
                    const to = x + 0.35 * p.sway(2.6 + i * 0.4, i / 4);
                    p.shape([[x - 0.03, 0], [x + 0.03, 0], [to + 0.24, 1], [to - 0.24, 1]], colour, {alpha: 0.24});
                });
                for (let i = 0; i * 0.13 < w; i++)
                    p.disc(0.06 + i * 0.13, 0.99 - 0.025 * Math.abs(p.sway(0.9, i * 0.31)), 0.07, '#0c0716');
            });
        },
    }),
    bubblegum: player({
        ink: '#8a1c5a', accent: '#e0409a', cover: [0.14, 0.14, 0.72], isRound: true,
        art(p, w) {
            panel(p, w, 0.48, ['#ffd0ea', '#ff9fd2']);
            p.stream(5, 4, (at, strong, i) => p.disc((i * 0.618 + 0.2) % 1 * (w - 0.3) + 0.15, 0.9 - at * 0.8,
                0.03 + i % 3 * 0.02, WHITE, {alpha: strong * 0.6}));
            p.oval(w > 1.5 ? w * 0.6 : 0.5, 0.14, w > 1.5 ? 0.9 : 0.22, 0.05, WHITE, {alpha: 0.55});
        },
    }),
    terminal: player({
        ink: '#7dffb0', accent: '#7dffb0', cover: [0.15, 0.2, 0.66], options: {font: 'Monospace'},
        top: 0.24, bottom: 0.14,
        art(p, w) {
            panel(p, w, 0.1, '#0a120e');
            p.box(0.02, 0.02, w - 0.04, 0.13, [0.1, 0.1, 0, 0], '#26332b');
            ['#ff5f57', '#febc2e', '#28c840'].forEach((colour, i) => p.disc(0.11 + i * 0.09, 0.085, 0.028, colour));
            p.box(w - 0.2, 0.8, 0.09, 0.03, 0, '#7dffb0', {alpha: p.now(1.1, 0.55) ? 1 : 0.25});
        },
    }),
    // These are about the sound, which has a place of its own beside the words.
    equaliser: player({
        ink: WHITE, accent: ['#ffd93d', '#ff7a45'], cover: [0.12, 0.12, 0.76], aspect: 5.4, top: 0.1,
        hears: 'bars', soundAt: [-1.62, 0.14, 1.44, 0.72], right: 1.76,
        art: (p, w) => panel(p, w, 0.2, ['#343846', DARK]),
    }),
    soundwave: player({
        cover: [0.05, 0.05, 0.9], aspect: 5.4, top: 0.1,
        hears: 'mirror', soundAt: [-1.6, 0.06, 1.52, 0.88], right: 1.74,
    }),
    soundring: player({
        cover: [0.19, 0.19, 0.62], isRound: true, hears: 'ring', soundAt: [0, 0, 1, 1], left: 1.14, top: 0.1,
    }),
    ledmatrix: player({
        ink: '#d9ffe6', accent: '#3ddc84', cover: [0.12, 0.12, 0.76], aspect: 5.4, top: 0.1,
        hears: 'blocks', soundAt: [-1.62, 0.12, 1.46, 0.76], right: 1.76,
        art: (p, w) => panel(p, w, 0.1, ['#17201b', '#0a0f0c']),
    }),
}).rocking({classic: {turn: 0.004, size: 0.015, seconds: 2.4}});

/** The parts of a look, from the back to the front: part(name) for each, and cover(). */
export function inOrder(d, part, cover) {
    part('draw');
    if (d.levels && isBehind(d))
        part('sound');
    cover();
    if (d.levels && !isBehind(d))
        part('sound');
    part('front');
}
