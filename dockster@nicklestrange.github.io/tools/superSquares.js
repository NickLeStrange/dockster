// SPDX-License-Identifier: GPL-2.0-or-later
//
// Shapes of large squares, as on an old screen, for tools/superPainter.js.

/**
 * A shape {alpha, x, y, w, h}, as squares of `size` px that start at (left, top). `small` is the same with one px for
 * each square, and a row of nothing round it.
 */
export function inSquares({alpha, x, y, w, h}, size, left, top) {
    const across = Math.floor((x - left) / size) - 1, down = Math.floor((y - top) / size) - 1;
    const wide = Math.ceil((x + w - left) / size) + 1 - across, high = Math.ceil((y + h - top) / size) + 1 - down;
    const small = new Uint8Array(wide * high), sums = new Uint32Array(wide * high);
    const [dx, dy] = [x - left - across * size, y - top - down * size];
    for (let j = 0, i = 0; j < h; j++) {
        const row = Math.floor((j + dy) / size) * wide;
        for (let k = 0; k < w; k++, i++)
            sums[row + Math.floor((k + dx) / size)] += alpha[i];
    }
    sums.forEach((sum, i) => (small[i] = sum >= 128 * size * size ? 255 : 0));
    return {x: left + across * size, y: top + down * size, w: wide * size, h: high * size,
        alpha: enlarged(small, wide, size, 1), small: {alpha: small, x: across, y: down, w: wide, h: high}};
}

/** Each px of a picture as a square; bytes: of a px */
export function enlarged(px, w, size, bytes) {
    const wide = w * size, out = new Uint8Array(px.length * size * size);
    for (let o = 0; o < out.length; o++) {
        const i = Math.floor(o / bytes), row = Math.floor(Math.floor(i / wide) / size);
        out[o] = px[(row * w + Math.floor(i % wide / size)) * bytes + o % bytes];
    }
    return out;
}
