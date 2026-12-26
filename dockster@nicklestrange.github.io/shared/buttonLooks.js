// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the buttons for the notes, the clipboard, the passwords and screenshots look: a sign of what they are in one of a few
// styles, or a character of their own (noteLooks.js, clipboardLooks.js, passwordLooks.js, cameraLooks.js). 'classic' is made
// by the widgets themselves.

import {mix} from './colours.js';
import {CAMERAS} from './cameraLooks.js';
import {CLIPBOARDS} from './clipboardLooks.js';
import {NOTES} from './noteLooks.js';
import {PASSWORDS} from './passwordLooks.js';
import {Looks} from './pen.js';

const WHITE = '#ffffff';

/** Each drawn in lines so thick. */
export const SIGNS = {
    note(p, colour, line) {
        p.path('M0.26 0.2 L0.74 0.2 L0.74 0.6 L0.56 0.8 L0.26 0.8 Z', colour, {line});
        p.line([[0.74, 0.6], [0.56, 0.6], [0.56, 0.8]], line, colour);
        p.line([[0.37, 0.36], [0.63, 0.36]], line, colour);
        p.line([[0.37, 0.5], [0.52, 0.5]], line, colour);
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
};

/** Its sign in the middle, larger or smaller. */
const middle = (p, size, draw) => p.at(0.5 - size / 2, 0.5 - size / 2, {size}, draw);

/** sign: how to draw it; colour: of its own; usual: the colours of the classic one */
const styles = (sign, colour, usual) => {
    const light = mix(colour, [255, 255, 255], 0.35), dark = mix(colour, [0, 0, 0], 0.3), pale = mix(colour, [255, 255, 255], 0.82);
    return {
        classic(p) { // (in the settings window only)
            p.box(0, 0, 1, 1, 0.22, usual);
            sign(p, WHITE, 0.07);
        },
        line: (p, _d, ink) => middle(p, 1.3, () => sign(p, ink, 0.055)),
        soft(p) {
            p.box(0.05, 0.05, 0.9, 0.9, 0.24, pale);
            sign(p, dark, 0.06);
        },
        round(p) {
            p.disc(0.5, 0.5, 0.46, [light, colour]);
            sign(p, WHITE, 0.06);
        },
        glass(p, _d, ink) {
            p.box(0.05, 0.05, 0.9, 0.9, 0.24, ink, {alpha: 0.16});
            p.path('M0.05 0.45 L0.05 0.29 Q0.05 0.05 0.29 0.05 L0.71 0.05 Q0.95 0.05 0.95 0.29 Q0.5 0.32 0.05 0.45 Z', ink, {alpha: 0.12});
            p.box(0.06, 0.06, 0.88, 0.88, 0.23, ink, {alpha: 0.4, line: 0.02});
            sign(p, ink, 0.055);
        },
        neon(p) {
            p.box(0.05, 0.05, 0.9, 0.9, 0.22, '#160f26');
            p.glow(0.5, 0.5, 0.42, colour, 0.5);
            sign(p, dark, 0.12);
            sign(p, WHITE, 0.035);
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
            p.path('M0.07 0.94 C0.07 0.3 0.2 0.08 0.5 0.08 C0.8 0.08 0.93 0.3 0.93 0.94 Q0.5 1 0.07 0.94 Z', [light, colour], {alpha: 0.92});
            p.oval(0.3, 0.3, 0.05, 0.11, WHITE, {alpha: 0.7, turn: 0.07});
            p.at(0.21, 0.13, {size: 0.58}, () => sign(p, WHITE, 0.075));
            p.face(0.5, 0.76, 0.32);
        },
        gold(p) {
            p.box(0.05, 0.05, 0.9, 0.9, 0.24, ['#fff0b0', '#d9982b']);
            p.box(0.1, 0.1, 0.8, 0.8, 0.19, ['#d9982b', '#ffe38a']);
            sign(p, '#7a4b0c', 0.065);
        },
    };
};

/** By the first part of the setting's name. */
export const BUTTONS = {
    notes: new Looks({...styles(SIGNS.note, [245, 176, 30], ['#f6d32d', '#e5a50a']), ...NOTES}),
    clipboard: new Looks({...styles(SIGNS.clipboard, [53, 162, 150], ['#62a0ea', '#1a5fb4']), ...CLIPBOARDS}),
    passwords: new Looks({...styles(SIGNS.key, [124, 92, 220], ['#57c991', '#1f7a4d']), ...PASSWORDS}),
    screenshot: new Looks({...styles(SIGNS.camera, [236, 86, 110], ['#dc8add', '#813d9c']), ...CAMERAS}),
};
