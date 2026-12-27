// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is written in a sticky note, as notes.json has it: `lines`, each {kind, text, marks}, a checkbox also with its
// `look` and whether it is `done`. A mark is [from, to, style], counted in letters. A table is a line as well, with
// `rows` of cells, each {text, marks}. Notes from before there was formatting have only a `text`.
//
// A style: {b, i, u, s} (bold, italic, underlined, struck through), c: a colour, f: a font, z: a size.

export const TEXT_COLOURS = [
    ['Red', '#c01c28'], ['Orange', '#b5500a'], ['Brown', '#7a4a21'], ['Green', '#1f7a3d'], ['Teal', '#0b6e75'],
    ['Blue', '#1a5fb4'], ['Purple', '#813d9c'], ['Pink', '#c2185b'],
]; // that can be read on every paper (noteColours.js)

/** [name, how large for the usual size] */
export const TEXT_SIZES = [['Small', 0.8], ['Normal', 1], ['Large', 1.35], ['Huge', 1.8]];

export const PLAIN = {kind: 'plain', text: '', marks: []};

export const letters = text => Array.from(text);

const same = (a, b) => a === b || ['b', 'i', 'u', 's', 'c', 'f', 'z'].every(key => a[key] === b[key]);

/** With the change made; what is undefined in it goes. */
export function restyled(style, change) {
    return Object.fromEntries(Object.entries({...style, ...change}).filter(([, value]) => value !== undefined));
}

/** The style of each letter. */
export function stylesOf({text, marks = []}) {
    const styles = letters(text).map(() => ({}));
    for (const [from, to, style] of marks)
        styles.fill(style, from, to);
    return styles;
}

/** The marks for these styles of letters: as few as there can be. */
export function marksOf(styles) {
    const marks = [];
    styles.forEach((style, i) => {
        const last = marks.at(-1);
        if (last?.[1] === i && same(last[2], style))
            last[1]++;
        else if (Object.keys(style).length)
            marks.push([i, i + 1, style]);
    });
    return marks;
}

/**
 * What changed between two texts: [from, letters gone, letters new]. `after`: letters behind the cursor now, which are
 * as they were.
 */
export function changeBetween(old, now, after) {
    const most = Math.min(old.length, now.length);
    let tail = 0, head = 0;
    while (tail < Math.min(most, after) && old.at(-1 - tail) === now.at(-1 - tail))
        tail++;
    while (head < most - tail && old[head] === now[head])
        head++;
    return [head, old.length - tail - head, now.length - tail - head];
}

export const plainLines = text => text.split(/\r?\n/).map(line => ({...PLAIN, text: line}));

export const linesOf = note => note.lines ?? plainLines(note.text ?? '');

/** Without its formatting, for other programs. */
export function plainText(lines) {
    let number = 0;
    return lines.map(line => {
        number = line.kind === 'number' ? number + 1 : 0;
        switch (line.kind) {
        case 'table': return line.rows.map(row => row.map(cell => cell.text).join('\t')).join('\n');
        case 'check': return `${line.done ? '☑' : '☐'} ${line.text}`;
        case 'bullet': return `• ${line.text}`;
        case 'number': return `${number}. ${line.text}`;
        default: return line.text;
        }
    }).join('\n');
}
