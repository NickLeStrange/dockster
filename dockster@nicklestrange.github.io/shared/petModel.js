// SPDX-License-Identifier: GPL-2.0-or-later
//
// Draws the pet in pixels. It is a small figure of balls and limbs in space (petPoses.js says how they are held), lit
// from above, and coloured in the few shades that pixel art has. So any pose can be drawn, in any coat (petCoats.js),
// without a picture of each.
//
// Places are in px of the drawing: x forward, y up from the ground, z towards the viewer.

import {drawToy} from './petThings.js';

export const WIDTH = 84;
export const HEIGHT = 80;
export const MIDDLE = 42; // the pet's own, across
export const FEET = 62; // where they are, down
const STEP = 0.6; // px between the balls that a limb is made of
const LIGHT = unit([-0.35, 0.8, 0.5]);
const SHADES = [0.2, 0.5, 0.86]; // how bright each next shade begins
const [CREASE, OUTLINE] = [2.2, 0.3]; // px of depth that show as a line; how dark the line around it is
const INK = [38, 26, 40], CLAW = [250, 246, 236], TONGUE = [226, 110, 126], GRAIN = [214, 202, 180];
const BUBBLE = {edge: [104, 158, 204], inside: [206, 236, 252]};

function unit(v) {
    const length = Math.hypot(...v) || 1;
    return v.map(n => n / length);
}

const add = (a, b) => a.map((n, i) => n + b[i]);
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);
const apply = (m, [x, y, z]) => m.map(([a, b, c]) => a * x + b * y + c * z);
const undo = (m, v) => [0, 1, 2].map(i => m[0][i] * v[0] + m[1][i] * v[1] + m[2][i] * v[2]);
const times = (a, b) => a.map(row => [0, 1, 2].map(i => row[0] * b[0][i] + row[1] * b[1][i] + row[2] * b[2][i]));

/** Turned towards the viewer (yaw), up (pitch) and sideways (roll); in radians. */
export function turned(yaw = 0, pitch = 0, roll = 0) {
    const [a, b, c] = [Math.cos(yaw), Math.cos(pitch), Math.cos(roll)];
    const [d, e, f] = [Math.sin(yaw), Math.sin(pitch), Math.sin(roll)];
    return times(times([[a, 0, -d], [0, 1, 0], [d, 0, a]], [[b, -e, 0], [e, b, 0], [0, 0, 1]]),
        [[1, 0, 0], [0, c, -f], [0, f, c]]);
}

class Canvas {
    constructor(view, isMirrored) {
        this._view = view;
        this._side = isMirrored ? -1 : 1;
        this.depth = new Float32Array(WIDTH * HEIGHT).fill(-Infinity);
        this.colour = new Array(WIDTH * HEIGHT).fill(null); // [shades, which]
        this.group = new Int8Array(WIDTH * HEIGHT);
    }

    /** Where a place is in the drawing: [across, down, how near]. */
    place(at) {
        const [x, y, z] = apply(this._view, at);
        return [MIDDLE + x * this._side, FEET - y, z];
    }

    /** colourAt(normal, along): the shades there, normal: in the part's own directions */
    ball(at, r, {group, axes, colourAt}, along) {
        const [cx, cy, cz] = this.place(at);
        for (let y = Math.max(0, Math.ceil(cy - r - 0.5)); y <= Math.min(HEIGHT - 1, cy + r); y++) {
            for (let x = Math.max(0, Math.ceil(cx - r - 0.5)); x <= Math.min(WIDTH - 1, cx + r); x++) {
                const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r, rest = 1 - dx * dx - dy * dy;
                if (rest <= 0)
                    continue;
                const i = y * WIDTH + x, dz = Math.sqrt(rest), depth = cz + dz * r;
                if (depth <= this.depth[i])
                    continue;
                const light = -dx * -LIGHT[0] + -dy * LIGHT[1] + dz * LIGHT[2];
                const normal = undo(axes, undo(this._view, [dx * this._side, -dy, dz]));
                this.depth[i] = depth;
                this.group[i] = group;
                this.colour[i] = [colourAt(normal, along), SHADES.filter(from => light > from).length];
            }
        }
    }

    limb({from, to, r, ...part}) {
        const [r0, r1] = Array.isArray(r) ? r : [r, r];
        const steps = Math.ceil(Math.hypot(...add(to, from.map(n => -n))) / STEP);
        for (let i = 0; i <= steps; i++) {
            const t = steps ? i / steps : 0;
            this.ball(mix(from, to, t), r0 + (r1 - r0) * t, part, t);
        }
    }

    /** A flat picture, its middle there. */
    stamp({width, height, bytes}, at) {
        const [cx, cy, depth] = this.place(at), [left, top] = [Math.round(cx - width / 2), Math.round(cy - height / 2)];
        for (let i = 0; i < width * height; i++) {
            const x = left + i % width, y = top + Math.floor(i / width), to = y * WIDTH + x;
            if (!bytes[i * 4 + 3] || x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT || depth <= this.depth[to])
                continue;
            this.depth[to] = depth;
            this.colour[to] = [...bytes.subarray(i * 4, i * 4 + 3)];
        }
    }

    /** A pixel of the face; it stays on the head's surface. */
    dot(x, y, colour) {
        if (x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT)
            this.colour[y * WIDTH + x] = colour;
    }

    /** The pixels, four bytes each. */
    get bytes() {
        const out = new Uint8Array(WIDTH * HEIGHT * 4);
        const put = (i, colour) => out.set([...colour.map(Math.round), 255], i * 4);
        const around = i => [i % WIDTH ? i - 1 : -1, (i + 1) % WIDTH ? i + 1 : -1, i - WIDTH, i + WIDTH]
            .filter(j => j >= 0 && j < WIDTH * HEIGHT);
        for (let i = 0; i < this.colour.length; i++) {
            const here = this.colour[i];
            if (!here) {
                const beside = around(i).map(j => this.colour[j]).find(one => one && one.length === 2);
                if (beside)
                    put(i, mix(INK, beside[0][0], OUTLINE));
            } else if (here.length === 3) {
                put(i, here);
            } else {
                const isBehind = around(i).some(j => this.group[j] !== this.group[i] &&
                    this.depth[j] - this.depth[i] > CREASE);
                put(i, isBehind ? mix(INK, here[0][0], 0.6) : here[0][here[1]]);
            }
        }
        return out;
    }
}

/** The four shades of a colour, from dark to light: the dark ones towards violet, the light ones towards yellow. */
export function shadesOf([r, g, b]) {
    return [mix([r, g, b], [58, 30, 84], 0.42), mix([r, g, b], [84, 44, 110], 0.2), [r, g, b],
        mix([r, g, b], [255, 246, 214], 0.36)];
}

/**
 * coat: petCoats.js; pose: petPoses.js. Its pixels, WIDTH by HEIGHT, four bytes (red, green, blue, opacity) each.
 */
export function drawPet(coat, pose, isMirrored = false) {
    const {yaw = 0.5, tilt = -0.2, roll = 0} = pose, spin = [[Math.cos(roll), -Math.sin(roll), 0],
        [Math.sin(roll), Math.cos(roll), 0], [0, 0, 1]];
    const view = times(spin, times([[1, 0, 0], [0, Math.cos(tilt), Math.sin(tilt)],
        [0, -Math.sin(tilt), Math.cos(tilt)]], turned(yaw)));
    const canvas = new Canvas(view, isMirrored), {chest, hips, head, legs, tail} = pose, lift = pose.lift ?? [0, 0, 0];
    const at = p => add(p, lift), plain = turned();
    /** which: of the legs, or of the ears */
    const part = (group, name, axes = plain, which = 0) => ({group, axes, colourAt: (normal, along) =>
        coat.shades[coat.colourOf(name, normal, along, which)]});

    // ---- Body, legs and tail ----
    const [behind, before] = [hips.r ?? 6.6, chest.r ?? 6], spine = part(1, 'body', turned(0, 0, pose.turn));
    const middle = pose.middle ?? mix(hips.at, chest.at, 0.5), waist = (behind + before) / 2;
    [[hips.at, middle, behind, waist], [middle, chest.at, waist, before]].forEach(([from, to, r0, r1], i) =>
        canvas.limb({from: at(from), to: at(to), r: [r0, r1], ...spine, colourAt: (normal, along) =>
            spine.colourAt(normal, (i + along) / 2)}));
    legs.forEach(({from, knee, to, paw, r = 2.5}, i) => {
        const own = part(2 + i, 'leg', plain, i);
        canvas.limb({from: at(from), to: at(knee), r: [r + 0.9, r], ...own, colourAt: normal =>
            own.colourAt(normal, 0)});
        canvas.limb({from: at(knee), to: at(to), r: [r, r - 0.3], ...own});
        if (paw) // bent at the wrist
            canvas.limb({from: at(to), to: at(paw), r: [r - 0.2, r - 0.1], ...own, colourAt: normal =>
                own.colourAt(normal, 1)});
        else
            canvas.ball(at(add(to, [0.7, 0, 0])), r + 0.1, own, 1);
    });
    tail.slice(1).forEach((to, i) => {
        const own = part(7, 'tail'), n = tail.length - 1;
        canvas.limb({from: at(tail[i]), to: at(to), r: 2.1, ...own, colourAt: (normal, t) =>
            own.colourAt(normal, (i + t) / n)});
    });

    // ---- The head ----
    const {yaw: turn = 0.45, pitch = 0, roll: lean = 0, r = 8.4, ears = 0} = head, axes = turned(turn, pitch, lean);
    const centre = at(head.at), on = (v, far = 1) => add(centre, apply(axes, v.map(n => n * r * far)));
    const face = part(8, 'head', axes);
    canvas.limb({from: at(chest.at), to: centre, r: [5, 5.2], ...part(1, 'neck')});
    canvas.ball(centre, r, face, 0);
    for (const side of [-1, 1]) {
        canvas.ball(on([0.42, -0.3, side * 0.42]), r * 0.56, face, 1); // cheeks
        const root = on([-0.05 - ears * 0.15, 0.62, side * 0.56]);
        const tip = on([0.02 - ears * 0.75, 1.5 - ears * 0.42, side * (0.78 + ears * 0.4)]);
        canvas.limb({from: root, to: tip, r: [r * 0.36, 0.5], ...part(9, 'ear', axes, side)});
        canvas.limb({from: add(root, apply(axes, [1.5, 0, 0])), to: add(mix(root, tip, 0.72), apply(axes, [0.9, 0, 0])),
            r: [r * 0.2, 0.4], ...part(9, 'inner', axes)});
    }
    canvas.ball(on([0.78, -0.3, 0]), r * 0.4, part(8, 'muzzle', axes), 1);
    drawFace(canvas, coat, on, head.eyes ?? 'open', head.mouth);
    if (pose.toy) // that it holds
        canvas.stamp(drawToy(pose.toy.kind, pose.toy.angle, isMirrored ? -1 : 1), at(pose.toy.at));
    for (const claw of pose.claws ?? []) { // out, in what it holds on to
        const [x, y] = canvas.place(at(claw)).map(Math.floor);
        [-1, 1].forEach(down => canvas.dot(x, y + down, CLAW));
    }
    for (const bit of pose.bits ?? []) { // of litter, in the air
        const [x, y] = canvas.place(at(bit)).map(Math.floor);
        [x, x + 1].forEach(across => canvas.dot(across, y, GRAIN));
    }
    const {bytes} = canvas;
    if (pose.bubble)
        drawBubble(bytes, canvas.place(on([1.16, -0.2, 0])), canvas.place(centre), pose.bubble);
    if (pose.isCut) // what is lower than the ground, as it ducks
        bytes.fill(0, FEET * WIDTH * 4);
    return bytes;
}

/** Out of its nose, as it sleeps. centre: the head's, from where it points away; hasPopped: only drops are left */
function drawBubble(bytes, [noseX, noseY], [centreX], {r, hasPopped = false}) {
    const [x, y] = [noseX + Math.sign(noseX - centreX) * (r + 0.5), noseY + r * 0.25];
    const blend = (i, colour, opacity) => { // over what is there, or over nothing
        const under = bytes[i + 3] / 255, all = opacity + under * (1 - opacity);
        colour.forEach((n, k) => (bytes[i + k] = (n * opacity + bytes[i + k] * under * (1 - opacity)) / all));
        bytes[i + 3] = all * 255;
    };
    for (let down = Math.floor(y - r - 3); down <= y + r + 3; down++) {
        for (let across = Math.floor(x - r - 3); across <= x + r + 3; across++) {
            const dx = across + 0.5 - x, dy = down + 0.5 - y, far = Math.hypot(dx, dy), i = (down * WIDTH + across) * 4;
            if (hasPopped) {
                if (Math.abs(far - r - 1) < 0.8 && Math.abs(Math.sin(Math.atan2(dy, dx) * 3)) < 0.35)
                    blend(i, BUBBLE.edge, 1);
            } else if (far <= r) {
                const isGlint = r > 2.5 && Math.hypot(dx + r * 0.35, dy + r * 0.4) < r * 0.24, isEdge = far > r - 1;
                blend(i, isGlint ? [255, 255, 255] : isEdge ? BUBBLE.edge : BUBBLE.inside, isGlint || isEdge ? 1 : 0.6);
            }
        }
    }
}

const EYES = { // rows of: o dark, i the iris, w a glint, . nothing
    open: ['.oo', 'owo', 'oio', '.i.'],
    wide: ['ooo', 'owo', 'ooo', 'oio'],
    half: ['...', 'ooo', 'oio', '...'],
    closed: ['...', '...', 'o.o', '.o.'],
    happy: ['...', '.o.', 'o.o', '...'],
    cross: ['o..', 'ooo', 'oio', '...'],
};

/** Flat on the head: features this small would be lost as balls. */
function drawFace(canvas, coat, on, eyes, mouth) {
    const dark = INK, colours = {o: dark, w: [255, 255, 255]};
    const spots = [-1, 1].map(side => canvas.place(on([0.86, 0.06, side * 0.47])));
    const [, , middle] = canvas.place(on([0, 0, 0]));
    const down = canvas.place(on([0, 1, 0]))[1] > canvas.place(on([0, -1, 0]))[1] ? -1 : 1; // -1: upside down
    const isTurned = spots[0][0] > spots[1][0];
    spots.forEach(([x, y, near], i) => {
        if (near < middle - 1)
            return;
        const isLeft = i === (isTurned ? 1 : 0);
        EYES[eyes].forEach((line, row) => [...line].forEach((key, across) => {
            const from = eyes === 'cross' && !isLeft ? 2 - across : across;
            if (key !== '.')
                canvas.dot(Math.round(x - 1.5) + from, Math.round(y - 2 * down) + row * down,
                    key === 'i' ? coat.eyes[i] : colours[key]);
        }));
    });
    const [x, y, near] = canvas.place(on([1.16, -0.2, 0])).map(Math.round);
    if (near < middle)
        return;
    canvas.dot(x, y, coat.nose);
    canvas.dot(x - 1, y, coat.nose);
    const put = (dx, dy, colour) => canvas.dot(x + dx, y + dy * down, colour);
    if (mouth === 'open' || mouth === 'lick') {
        const inside = mouth === 'open' ? [120, 30, 50] : TONGUE;
        [-1, 0].forEach(dx => put(dx, 2, inside));
        [-1, 0].forEach(dx => put(dx, 3, TONGUE));
        if (mouth === 'lick')
            [-1, 0].forEach(dx => put(dx, 4, TONGUE));
    } else {
        put(-2, 2, dark);
        put(1, 2, dark);
        put(0, 1, dark);
    }
}
