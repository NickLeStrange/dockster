// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the buttons for the notes, the clipboard, the passwords, screenshots, the magnifier, the startup apps and the pet
// look: a sign of what they are in one of a few styles, or a character of their own (noteLooks.js, clipboardLooks.js,
// passwordLooks.js, cameraLooks.js, magnifierLooks.js, startupLooks.js, petLooks.js).
// 'classic' is made by the widgets themselves.

import {mix} from './colours.js';
import {CAMERAS} from './cameraLooks.js';
import {CLIPBOARDS} from './clipboardLooks.js';
import {MAGNIFIERS} from './magnifierLooks.js';
import {MINDMAPS} from './mindMapLooks.js';
import {NOTES} from './noteLooks.js';
import {PASSWORDS} from './passwordLooks.js';
import {Looks} from './pen.js';
import {PETS} from './petLooks.js';
import {STARTUPS} from './startupLooks.js';

const WHITE = '#ffffff';

/** Each drawn in lines so thick. */
export const SIGNS = {
    note(p, colour, line) {
        p.path('M0.26 0.2 L0.74 0.2 L0.74 0.6 L0.56 0.8 L0.26 0.8 Z', colour, {line});
        p.line([[0.74, 0.6], [0.56, 0.6], [0.56, 0.8]], line, colour);
        p.line([[0.37, 0.36], [0.63, 0.36]], line, colour);
        p.line([[0.37, 0.5], [0.52, 0.5]], line, colour);
    },
    map(p, colour, line) {
        p.box(0.16, 0.39, 0.25, 0.22, 0.08, colour, {line});
        p.path('M0.41 0.5 L0.64 0.5 M0.41 0.5 Q0.54 0.5 0.54 0.38 Q0.54 0.25 0.64 0.25 ' +
            'M0.41 0.5 Q0.54 0.5 0.54 0.62 Q0.54 0.75 0.64 0.75', colour, {line});
        for (const y of [0.25, 0.5, 0.75])
            p.disc(0.74, y, 0.075, colour, {line});
    },
    clipboard(p, colour, line) {
        p.line([[0.4, 0.25], [0.27, 0.25], [0.27, 0.82], [0.73, 0.82], [0.73, 0.25], [0.6, 0.25]], line, colour);
        p.box(0.4, 0.17, 0.2, 0.15, 0.04, colour, {line});
        p.line([[0.38, 0.5], [0.62, 0.5]], line, colour);
        p.line([[0.38, 0.65], [0.54, 0.65]], line, colour);
    },
    key(p, colour, line) {
        p.disc(0.36, 0.38, 0.145, colour, {line});
        p.line([[0.47, 0.49], [0.76, 0.78]], line, colour);
        p.line([[0.64, 0.66], [0.73, 0.57]], line, colour);
        p.line([[0.74, 0.76], [0.82, 0.68]], line, colour);
    },
    camera(p, colour, line) {
        p.path('M0.2 0.34 L0.36 0.34 L0.42 0.24 L0.58 0.24 L0.64 0.34 L0.8 0.34 L0.8 0.74 L0.2 0.74 Z', colour, {line});
        p.disc(0.5, 0.53, 0.12, colour, {line});
    },
    lens(p, colour, line) {
        p.disc(0.45, 0.45, 0.22, colour, {line});
        p.line([[0.61, 0.61], [0.79, 0.79]], line * 1.3, colour);
        p.line([[0.36, 0.45], [0.54, 0.45]], line, colour);
        p.line([[0.45, 0.36], [0.45, 0.54]], line, colour);
    },
    rocket(p, colour, line) {
        p.path('M0.5 0.15 C0.67 0.27 0.66 0.48 0.6 0.64 L0.4 0.64 C0.34 0.48 0.33 0.27 0.5 0.15 Z', colour, {line});
        p.line([[0.37, 0.48], [0.26, 0.6], [0.26, 0.72], [0.4, 0.64]], line, colour);
        p.line([[0.63, 0.48], [0.74, 0.6], [0.74, 0.72], [0.6, 0.64]], line, colour);
        p.disc(0.5, 0.39, 0.055, colour, {line});
        p.line([[0.5, 0.75], [0.5, 0.86]], line, colour);
    },
    paw(p, colour, line) {
        p.path('M0.5 0.5 C0.61 0.5 0.7 0.61 0.69 0.7 C0.68 0.79 0.58 0.75 0.5 0.75 C0.42 0.75 0.32 0.79 0.31 0.7 ' +
            'C0.3 0.61 0.39 0.5 0.5 0.5 Z', colour, {line});
        for (const [x, y] of [[0.25, 0.47], [0.41, 0.32], [0.59, 0.32], [0.75, 0.47]])
            p.disc(x, y, 0.055, colour, {line});
    },
};

/** Its sign in the middle, larger or smaller. */
const middle = (p, size, draw) => p.at(0.5 - size / 2, 0.5 - size / 2, {size}, draw);

/** sign: how to draw it; colour: of its own; usual: the colours of the classic one */
const styles = (sign, colour, usual) => {
    const light = mix(colour, [255, 255, 255], 0.35);
    const dark = mix(colour, [0, 0, 0], 0.3);
    const pale = mix(colour, [255, 255, 255], 0.82);
    return {
        classic(p) { // (in the settings window only)
            p.box(0, 0, 1, 1, 0.22, usual);
            sign(p, WHITE, 0.07);
        },
        line: (p, _d, ink) => p.moving(0.5, 0.5, {turn: 0.018, seconds: 1.8},
            () => p.glint(() => middle(p, 1.3, () => sign(p, ink, 0.055)),
                {colour, alpha: 0.95})),
        soft(p) {
            p.box(0.05, 0.05, 0.9, 0.9, 0.24, pale);
            p.moving(0.5, 0.5, {size: 0.09, seconds: 1.8}, () => sign(p, dark, 0.06));
        },
        round(p) {
            p.disc(0.5, 0.5, 0.46, [light, colour]);
            if (p.time)
                p.arc(0.5, 0.5, 0.42, p.goes(2.6), p.goes(2.6) + 0.22, 0.04, WHITE, {alpha: 0.75});
            sign(p, WHITE, 0.06);
        },
        glass(p, _d, ink) {
            p.box(0.05, 0.05, 0.9, 0.9, 0.24, ink, {alpha: 0.16});
            p.path('M0.05 0.45 L0.05 0.29 Q0.05 0.05 0.29 0.05 L0.71 0.05 Q0.95 0.05 0.95 0.29 Q0.5 0.32 0.05 0.45 Z',
                ink, {alpha: 0.12});
            p.within(0.05, 0.05, 0.9, 0.9, 0.24,
                () => p.time && p.box(p.goes(3.2) * 2.2 - 0.6, -0.2, 0.2, 1.4, 0, ink, {turn: 0.06, alpha: 0.3}));
            p.box(0.06, 0.06, 0.88, 0.88, 0.23, ink, {alpha: 0.4, line: 0.02});
            sign(p, ink, 0.055);
        },
        neon(p) {
            p.box(0.05, 0.05, 0.9, 0.9, 0.22, '#160f26');
            p.glow(0.5, 0.5, 0.42, colour, 0.5);
            sign(p, dark, 0.12);
            p.glint(() => sign(p, p.now(5.3, 0.1) ? dark : WHITE, 0.035), {colour, alpha: 1, seconds: 2.2});
        },
        /** Cut out of paper. */
        sticker(p) {
            p.at(0.5, 0.5, {turn: -0.02}, () => p.at(-0.54, -0.54, {size: 1.08}, () => {
                sign(p, '#c3c9d4', 0.32);
                p.at(-0.008, -0.012, {}, () => sign(p, WHITE, 0.3));
                sign(p, colour, 0.08);
            }));
        },
        jelly(p) {
            p.path('M0.07 0.94 C0.07 0.3 0.2 0.08 0.5 0.08 C0.8 0.08 0.93 0.3 0.93 0.94 Q0.5 1 0.07 0.94 Z',
                [light, colour], {alpha: 0.92});
            p.oval(0.3, 0.3, 0.05, 0.11, WHITE, {alpha: 0.7, turn: 0.07});
            p.at(0.21, 0.13, {size: 0.58}, () => sign(p, WHITE, 0.075));
            p.face(0.5, 0.76, 0.32);
        },
        gold(p) {
            p.box(0.05, 0.05, 0.9, 0.9, 0.24, ['#fff0b0', '#d9982b']);
            p.box(0.1, 0.1, 0.8, 0.8, 0.19, ['#d9982b', '#ffe38a']);
            sign(p, '#7a4b0c', 0.065);
            p.within(0.05, 0.05, 0.9, 0.9, 0.24,
                () => p.time && p.box(p.goes(3) * 2.4 - 0.6, -0.2, 0.18, 1.4, 0, WHITE, {turn: 0.06, alpha: 0.55}));
            p.twinkle([[0.17, 0.2], [0.84, 0.24], [0.76, 0.86]], 0.1);
        },
    };
};

/** How the shared ones rock when they move. */
const ROCKING = {classic: {size: 0.05, seconds: 2.2}, sticker: {turn: 0.018, seconds: 2},
    jelly: {y: 0.98, turn: 0.012, size: 0.02, seconds: 1.2}};
const looks = (sign, colour, usual, own, rocking) =>
    new Looks({...styles(sign, colour, usual), ...own}).rocking({...ROCKING, ...rocking});

/** By the first part of the setting's name. */
export const BUTTONS = {
    notes: looks(SIGNS.note, [245, 176, 30], ['#f6d32d', '#e5a50a'], NOTES, {
        happy: {y: 0.05, turn: 0.012, seconds: 2.6}, notebook: {turn: 0.008, seconds: 2.4},
        lightbulb: {size: 0.02, seconds: 2.6}, octopus: {up: 0.025,
            seconds: 2}, scroll: {up: 0.015, seconds: 2.6},
        paperplane: {up: 0.04, over: 0.04, turn: 0.012, seconds: 2.6}, toast: {up: 0.035, seconds: 1.4},
        corkboard: {turn: 0.004, seconds: 3},
            cat: {turn: 0.006, seconds: 2.4},
    }),
    mindmaps: looks(SIGNS.map, [214, 86, 153], ['#e66ba8', '#9141ac'], MINDMAPS, {
        brain: {size: 0.03, seconds: 2.2}, tree: {y: 0.95, turn: 0.012, seconds: 2.8},
        spider: {up: 0.03, seconds: 2.4}, jellyfish: {up: 0.04, seconds: 2.6},
        dandelion: {y: 0.95, turn: 0.02, seconds: 3}, treasuremap: {turn: 0.008, seconds: 2.8},
        planets: {size: 0.02, seconds: 3}, compass: {turn: 0.01, seconds: 2.4},
        network: {size: 0.02, seconds: 2.6}, snowflake: {turn: 0.03, seconds: 4}, bubbles: {up: 0.02, seconds: 2.2},
    }),
    clipboard: looks(SIGNS.clipboard, [53, 162, 150], ['#62a0ea', '#1a5fb4'], CLIPBOARDS, {
        happy: {turn: 0.012, seconds: 2.2}, glue: {y: 0.92, turn: 0.012, seconds: 2},
        paperclip: {turn: 0.025, seconds: 2}, crab: {over: 0.035, seconds: 1.8},
            squirrel: {up: 0.012, seconds: 1.2},
        sandwich: {turn: 0.008, size: 0.02, seconds: 1.6}, copier: {turn: 0.003, seconds: 0.4},
    }),
    passwords: looks(SIGNS.key, [124, 92, 220], ['#57c991', '#1f7a4d'], PASSWORDS, {
        padlock: {turn: 0.014, seconds: 1.8}, goldkey: {turn: 0.03, seconds: 2.2}, shield: {size: 0.025, seconds: 2.4},
        spy: {over: 0.03, seconds: 3},
            dragon: {size: 0.02, seconds: 2.8}, dog: {turn: 0.014, seconds: 1.4},
    }),
    screenshot: looks(SIGNS.camera, [236, 86, 110], ['#dc8add', '#813d9c'], CAMERAS, {
        happy: {turn: 0.012, seconds: 2}, photo: {turn: 0.012, seconds: 2.8}, binoculars: {turn: 0.018, seconds: 3},
        film: {turn: 0.006, seconds: 2.4},
    }),
    magnifier: looks(SIGNS.lens, [58, 134, 224], ['#5bc8f5', '#1a73c9'], MAGNIFIERS, {
        happy: {turn: 0.014, seconds: 2}, detective: {over: 0.015, seconds: 2.8},
        spectacles: {turn: 0.008, seconds: 2.2}, owl: {turn: 0.012, seconds: 2.6},
        snail: {over: 0.02, seconds: 4}, monocle: {turn: 0.01, seconds: 2.4},
    }),
    startup: looks(SIGNS.rocket, [240, 112, 60], ['#ff9a4a', '#d9432f'], STARTUPS, {
        rocket: {up: 0.03, seconds: 1.6}, rooster: {y: 0.95, turn: 0.014, seconds: 1.6},
        coffee: {turn: 0.008, seconds: 2.6}, sprout: {y: 0.95, turn: 0.012, seconds: 2.8},
        racecar: {up: 0.01, seconds: 0.5}, sneaker: {y: 0.85, turn: 0.014, seconds: 1},
        popper: {x: 0.1, y: 0.9, turn: 0.01, seconds: 1.4}, robot: {turn: 0.008, seconds: 2.2},
    }),
    pet: looks(SIGNS.paw, [232, 128, 58], ['#ffb86b', '#e8702a'], PETS, {
        pawprint: {size: 0.03, seconds: 2.2}, milk: {turn: 0.008, seconds: 2.4},
        gingercat: {turn: 0.012, seconds: 2.2}, blackcat: {turn: 0.012, seconds: 2.6},
        siamese: {turn: 0.012, seconds: 2.4},
        boxcat: {turn: 0.006, seconds: 2}, wool: {turn: 0.03, seconds: 2.4}, fish: {over: 0.03, seconds: 2},
        toymouse: {over: 0.035, seconds: 1.4}, loaf: {size: 0.02, seconds: 3},
        collar: {y: 0.1, turn: 0.016, seconds: 1.8},
    }),
};
