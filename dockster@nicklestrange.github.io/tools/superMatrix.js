// SPDX-License-Identifier: GPL-2.0-or-later
//
// Moving, turning and resizing what tools/superPainter.js draws, and where the copies of a <repeat> go.

import {chance} from '../shared/superPattern.js';

const RAD = Math.PI / 180;
const MOST = 400; // times something is repeated
const LEAST = 0.05; // times as large as it is

/** [a, b, c, d, e, f], as SVG has them: first `n`, then `m` */
const times = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const moved = (m, x, y) => times(m, [1, 0, 0, 1, x, y]);
export const scaled = (m, x, y = x) => times(m, [x, 0, 0, y, 0, 0]);
export const turned = (m, a) => times(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]);

/** Where a thing is, for turning and resizing it there; a path is drawn round (0, 0). */
function placeOf(e, number) {
    if (!e || e.has('d'))
        return [0, 0];
    if (e.has('cx'))
        return [number(e, 'cx', 0), number(e, 'cy', 0)];
    const isBox = e.has('w') && e.has('h');
    return ['x', 'y'].map((key, i) => number(e, key, 0) + (isBox ? number(e, i ? 'h' : 'w') / 2 : 0));
}

/**
 * The copies of a <repeat>: [{matrix, children: what is in this one, luck}]. number(e, key, usual): what one says;
 * luck: of the copy this is in, so that those in it differ as well. The same luck gives the same copies.
 */
export function copiesOf(e, matrix, number, w, luck) {
    const n = (key, usual) => number(e, key, usual);
    const every = n('every', 0), from = n('from', 0), cx = n('cx', 0), cy = n('cy', 0), all = [];
    const count = Math.min(MOST, every > 0 ? Math.floor((n('to', w) - from) / every) + 1 : n('count', 1));
    const seed = n('seed', 0), likely = n('chance', 1), take = e.get('take');
    const [byX, byY, byTurn, byScale] = ['x', 'y', 'turn', 'scale'].map(key => n(`vary-${key}`, 0));
    for (let i = 0; i < count; i++) {
        const draw = what => chance(luck, seed, i, what), vary = (by, what) => by * (2 * draw(what) - 1);
        if (likely < 1 && draw(0) >= likely)
            continue;
        let own = moved(turned(moved(matrix, cx, cy), n('turn', 0) * RAD * i),
            from - cx + (every || n('x-step', 0)) * i, n('y-step', 0) * i - cy);
        if (byX || byY)
            own = moved(own, vary(byX, 1), vary(byY, 2));
        const {length} = e.children, one = take === 'any' ? Math.floor(draw(5) * length) : i % length;
        const children = take ? e.children.slice(one, one + 1) : e.children;
        if (byTurn || byScale) {
            const [x, y] = e.has('cx') ? [cx, cy] : placeOf(children[0], number);
            own = turned(moved(own, x, y), vary(byTurn, 3) * RAD);
            own = moved(scaled(own, Math.max(LEAST, 1 + vary(byScale, 4))), -x, -y);
        }
        all.push({matrix: own, children, luck: Math.floor(draw(6) * 1e9)});
    }
    return all;
}
