// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a material of a super theme is laid of: bricks, planks, tiles. A pattern says for a place which piece is there
// and how far its edge is; shared/superLight.js makes joints and light of that.

/** 0..1, and always the same for the same numbers */
export function chance(...numbers) {
    let s = 1337;
    for (const n of numbers) {
        s = Math.imul(s ^ s >>> 15 ^ Math.round(n), 0x2c1b3c6d);
        s = Math.imul(s ^ s >>> 12, 0x297a2d39) + 0x9e3779b | 0;
    }
    return ((s ^ s >>> 15) >>> 0) / 4294967296;
}

const inBox = (x, y, w, h) => Math.min(x, w - x, y, h - y);

/** In rows; shift(row): how far each is moved along, in pieces */
const rows = shift => (x, y, w, h) => {
    const row = Math.floor(y / h), along = x / w + shift(row), column = Math.floor(along);
    return [inBox((along - column) * w, y - row * h, w, h), column, row];
};

/** The upper ones lie on those below. */
function scales(x, y, w, h) {
    const row = Math.floor(y / h), down = y / h - row, shift = row % 2 ? 0.5 : 0;
    const column = Math.floor(x / w + shift), across = (x / w + shift - column) * 2 - 1;
    const out = Math.hypot(across, down), edge = Math.abs(1 - out) * Math.min(w / 2, h);
    if (out < 1)
        return [edge, column, row];
    return [edge, Math.floor(x / w + 0.5 - shift), row + 1];
}

/** Bands across and down by turns; each dips where it goes under another. */
function weave(x, y, w, h) {
    const column = Math.floor(x / w), row = Math.floor(y / h), dx = x - column * w, dy = y - row * h;
    const isAcross = (column + row) % 2 === 0, along = isAcross ? dx / w : dy / h;
    return [isAcross ? Math.min(dy, h - dy) : Math.min(dx, w - dx), isAcross ? 0 : column + 1, isAcross ? row + 1 : 0,
        Math.sin(along * Math.PI)];
}

function hexagons(x, y, w, h) {
    const high = h * Math.sqrt(3), half = [w / 2, high / 2]; // two grids of boxes: the nearer middle has it
    const middle = (v, size, by) => (Math.floor(v / size + by) + 0.5 - by) * size;
    const middles = [0, 0.5].map(by => [middle(x, w, by), middle(y, high, by)]);
    const [[cx, cy], [dx, dy]] = middles.map(([a, b]) => [Math.abs(x - a) / w, Math.abs(y - b) / h]);
    const isFirst = cx * cx + cy * cy < dx * dx + dy * dy, [a, b] = isFirst ? [cx, cy] : [dx, dy];
    const [mx, my] = middles[isFirst ? 0 : 1];
    return [(0.5 - Math.max(a, a / 2 + b * Math.sqrt(3) / 2)) * Math.min(w, h), mx / half[0], my / half[1]];
}

/** Round stones, none like the other. */
function cobbles(x, y, w, h) {
    const column = Math.floor(x / w), row = Math.floor(y / h);
    let near = [9, 0, 0], next = 9;
    for (let j = row - 1; j <= row + 1; j++) {
        for (let i = column - 1; i <= column + 1; i++) {
            const away = Math.hypot(i + 0.2 + chance(i, j, 1) * 0.6 - x / w, j + 0.2 + chance(i, j, 2) * 0.6 - y / h);
            if (away < near[0]) {
                next = near[0];
                near = [away, i, j];
            } else {
                next = Math.min(next, away);
            }
        }
    }
    return [(next - near[0]) / 2 * Math.min(w, h), near[1], near[2]];
}

/** name -> {at(x, y, w, h): [how far in from the edge of its piece, column, row, 0..1: how high], w, h, joint} */
export const PATTERNS = {
    bricks: {at: rows(row => row % 2 ? 0.5 : 0), w: 32, h: 16, joint: 2},
    planks: {at: rows(row => chance(row)), w: 120, h: 20, joint: 1.5},
    tiles: {at: rows(() => 0), w: 24, h: 24, joint: 2},
    squares: {at: rows(() => 0), w: 8, h: 8, joint: 0},
    scales: {at: scales, w: 20, h: 10, joint: 1},
    weave: {at: weave, w: 12, h: 12, joint: 1.5},
    hexagons: {at: hexagons, w: 24, h: 24, joint: 2},
    cobbles: {at: cobbles, w: 24, h: 24, joint: 3},
};
