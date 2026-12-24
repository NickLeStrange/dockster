// SPDX-License-Identifier: GPL-2.0-or-later
//
// Finding the video in pictures of a window (shared/motion.js). gjs -m tests/motion-test.js
import System from 'system';

import {Motion, union} from '../dockster@nicklestrange.github.io/shared/motion.js';

const [W, H] = [256, 160];
let bad = 0;
const check = (name, ok, detail = '') => {
    print(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -- ${detail}`}`);
    bad += ok ? 0 : 1;
};
/** colourAt(x, y, time) -> grey */
function look(colourAt, times = 7) {
    const motion = new Motion(W, H), stride = W * 4 + 8;
    for (let t = 0; t < times; t++) {
        const pixels = new Uint8Array(stride * H);
        for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++)
                pixels.fill(colourAt(x, y, t), y * stride + x * 4, y * stride + x * 4 + 3);
        }
        motion.add(pixels, stride, 4);
    }
    const box = motion.box();
    return box && [box.x * W, box.y * H, (box.x + box.width) * W, (box.y + box.height) * H].map(Math.round);
}
const inside = (x, y, [x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1;
const near = (a, b, by = 1) => a && a.every((v, i) => Math.abs(v - b[i]) <= by);
const video = [40, 30, 200, 120], noise = (x, y, t) => 80 + (x * 31 + y * 17 + t * 53) % 120;

let box = look((x, y, t) => inside(x, y, video) ? noise(x, y, t) : 240);
check('a video on a page', near(box, video), box);
box = look((x, y, t) => inside(x, y, video) ? Math.hypot(x - 120, y - 88) < 28 ? noise(x, y, t) : 90 : 240);
check('somebody who talks in front of a still wall: the whole picture', near(box, video), box);
box = look((x, y, t) => inside(x, y, video) ? noise(x, y, t) : inside(x, y, [230, 5, 236, 11]) && t % 2 ? 0 : 240);
check('something small that blinks elsewhere is left out', near(box, video), box);
box = look((x, y, t) => inside(x, y, video) ? noise(x, y, t) : 20 + y % 2);
check('without an edge near it, only what moves', near(box, video), box);
box = look(() => 128);
check('nothing moves: nothing is found', box === null, box);
box = look((x, y, t) => inside(x, y, [10, 10, 14, 24]) && t % 2 ? 0 : 240);
check('nor is what is too small, like a cursor that blinks', box === null, box);
const both = union({x: 0.1, y: 0.2, width: 0.3, height: 0.3}, {x: 0.3, y: 0.1, width: 0.4, height: 0.2});
check('the box round two', Math.abs(both.width - 0.6) < 1e-9 && Math.abs(both.height - 0.4) < 1e-9 && both.x === 0.1 && both.y === 0.1);
System.exit(bad ? 1 : 0);
