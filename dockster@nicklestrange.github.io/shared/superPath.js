// SPDX-License-Identifier: GPL-2.0-or-later
//
// Draws the paths of super themes with Cairo. They are written as in SVG: M L H V C S Q T Z, and the same in small
// letters for steps from where the pen is. Arcs (A) aren't there: C does the same.

import {ThemeError} from './superXml.js';

const COUNTS = {M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0};

export function tracePath(cr, d, line) {
    const tokens = d.match(/[A-Za-z]|-?(?:\d*\.\d+|\d+\.?)(?:e-?\d+)?/g) ?? [];
    let x = 0, y = 0, startX = 0, startY = 0, bendX = 0, bendY = 0, last = '', command = '', i = 0;
    while (i < tokens.length) {
        if (/[A-Za-z]/.test(tokens[i]))
            command = tokens[i++];
        const kind = command.toUpperCase(), count = COUNTS[kind];
        if (count === undefined)
            throw new ThemeError(command ? `“${command}” isn’t known in a path` : 'A path starts with M', line);
        const n = tokens.slice(i, i += count).map(Number);
        if (n.length < count || n.some(Number.isNaN))
            throw new ThemeError(`A number is missing after “${command}” in a path`, line);
        const by = command !== kind, at = n.map((v, k) => by ? v + (k % 2 ? y : x) : v);
        const goesOn = ['CS', 'QT'].some(kinds => kinds.includes(kind) && kinds.includes(last));
        const [mx, my] = goesOn && last ? [2 * x - bendX, 2 * y - bendY] : [x, y]; // the last bend, mirrored
        const quad = (qx, qy, ex, ey) => {
            const near = (from, bend) => from + (bend - from) * 2 / 3;
            cr.curveTo(near(x, qx), near(y, qy), near(ex, qx), near(ey, qy), ex, ey);
            [bendX, bendY, x, y] = [qx, qy, ex, ey];
        };
        const curve = (ax, ay, bx, by_, ex, ey) => {
            cr.curveTo(ax, ay, bx, by_, ex, ey);
            [bendX, bendY, x, y] = [bx, by_, ex, ey];
        };
        const to = (ex, ey) => {
            [x, y] = [ex, ey];
            cr.lineTo(x, y);
        };
        switch (kind) {
        case 'M':
            [x, y] = [startX, startY] = at;
            cr.moveTo(x, y);
            command = by ? 'l' : 'L'; // more numbers are lines
            break;
        case 'L': to(...at); break;
        case 'H': to(at[0], y); break;
        case 'V': to(x, by ? n[0] + y : n[0]); break;
        case 'C': curve(...at); break;
        case 'S': curve(mx, my, ...at); break;
        case 'Q': quad(...at); break;
        case 'T': quad(mx, my, ...at); break;
        default:
            cr.closePath();
            [x, y] = [startX, startY];
            command = '';
        }
        last = kind;
    }
}
