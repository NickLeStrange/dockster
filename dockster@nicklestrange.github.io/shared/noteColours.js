// SPDX-License-Identifier: GPL-2.0-or-later
//
// The colours of sticky notes: [name, paper, ink], from GNOME's palette, light enough to read on.

export const NOTE_COLOURS = [
    ['yellow', '#f9e79a', '#3d3206'],
    ['orange', '#ffcf9f', '#46260a'],
    ['pink', '#f9bfcf', '#4a1424'],
    ['purple', '#dcc5ee', '#33184a'],
    ['blue', '#b5d6f7', '#0d2f52'],
    ['teal', '#b0e3df', '#0b3835'],
    ['green', '#c4ebbd', '#163a10'],
    ['grey', '#deddda', '#2a2a2a'],
];

export const colourNamed = name => NOTE_COLOURS.find(([n]) => n === name) ?? NOTE_COLOURS[0];

/** Any of them but the last note's, so that two in a row can be told apart. */
export function randomColour(last) {
    const others = NOTE_COLOURS.filter(([name]) => name !== last);
    return others[Math.floor(Math.random() * others.length)][0];
}
