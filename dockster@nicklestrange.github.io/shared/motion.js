// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which part of a picture moves, from several of them taken one after the other: where the video is in a window.

const STEP = 30; // how much a pixel's red, green and blue have to change, together
const OFTEN = 2; // times, or it was only something passing by
const REACH = 3; // px apart, it still belongs together
const LEAST = 0.02; // of the picture
const STRAIGHT = 0.6; // of a side has to change at once to be the edge of something

export class Motion {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this._heat = new Uint8Array(width * height);
        this._last = null;
    }

    /** One more picture. pixels: `channels` bytes for each, rows `stride` bytes long */
    add(pixels, stride, channels) {
        const {width, height, _heat: heat, _last: last} = this;
        const now = new Uint8Array(width * height * 3);
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const from = y * stride + x * channels, i = y * width + x, to = i * 3;
                for (let c = 0; c < 3; c++)
                    now[to + c] = pixels[from + c];
                if (last &&
                    Math.abs(now[to] - last[to]) + Math.abs(now[to + 1] - last[to + 1]) +
                        Math.abs(now[to + 2] - last[to + 2]) > STEP && heat[i] < 255)
                    heat[i]++;
            }
        }
        this._last = now;
    }

    /**
     * Whether what is on either side of this line differs, along most of it: down a column (across = 0) or along a row
     * (1).
     */
    _isEdge(across, at, from, to) {
        const {width, _last: last} = this;
        let count = 0;
        for (let i = from; i < to; i++) {
            const a = (across ? (at - 1) * width + i : i * width + at - 1) * 3;
            const b = a + (across ? width : 1) * 3;
            count += Math.abs(last[a] - last[b]) + Math.abs(last[a + 1] - last[b + 1]) +
                Math.abs(last[a + 2] - last[b + 2]) > STEP
                ? 1
                : 0;
        }
        return count > (to - from) * STRAIGHT;
    }

    /**
     * Part of a video may be still: a box goes out to the first straight edge beside it, if there is one not too far
     * away.
     */
    _toEdges(box) {
        const size = [this.width, this.height];
        const far = [box[2] - box[0], box[3] - box[1]];
        const grown = [...box];
        for (const side of [0, 1, 2, 3]) {
            const across = side % 2;
            const way = side < 2 ? -1 : 1;
            const [from, to] = [grown[1 - across], grown[3 - across]];
            // (it moves up to its own edge, give or take a pixel)
            for (let at = box[side] - way; at > 0 && at < size[across] &&
                Math.abs(at - box[side]) <= far[across]; at += way) {
                if (this._isEdge(across, at, from, to)) {
                    grown[side] = at;
                    break;
                }
            }
        }
        return grown;
    }

    /**
     * The box round the largest part that moves: {x, y, width, height}, each 0..1 of the picture; or null: nothing much
     * does.
     */
    box() {
        const {width, height, _heat: heat} = this, seen = new Uint8Array(width * height);
        let best = null;
        for (let start = 0; start < heat.length; start++) {
            if (heat[start] < OFTEN || seen[start])
                continue;
            let [x0, y0, x1, y1, count] = [width, height, 0, 0, 0];
            const todo = [start];
            seen[start] = 1;
            while (todo.length) {
                const i = todo.pop(), x = i % width, y = (i - x) / width;
                [x0, y0, x1, y1, count] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y),
                    count + 1];
                for (let ny = Math.max(0, y - REACH); ny <= Math.min(height - 1, y + REACH); ny++) {
                    for (let nx = Math.max(0, x - REACH); nx <= Math.min(width - 1, x + REACH); nx++) {
                        const n = ny * width + nx;
                        if (heat[n] >= OFTEN && !seen[n]) {
                            seen[n] = 1;
                            todo.push(n);
                        }
                    }
                }
            }
            if (!best || count > best.count)
                best = {x0, y0, x1: x1 + 1, y1: y1 + 1, count};
        }
        if (!best || (best.x1 - best.x0) * (best.y1 - best.y0) < LEAST * width * height)
            return null;
        const [x0, y0, x1, y1] = this._toEdges([best.x0, best.y0, best.x1, best.y1]);
        return {x: x0 / width, y: y0 / height, width: (x1 - x0) / width, height: (y1 - y0) / height};
    }
}

/** The box round both. */
export function union(a, b) {
    const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
    return {x, y, width: Math.max(a.x + a.width, b.x + b.width) - x,
        height: Math.max(a.y + a.height, b.y + b.height) - y};
}
