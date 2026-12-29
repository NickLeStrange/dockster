// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the pet has around it, drawn in the same pixels: a bowl of food, one of water, a litter box,
// a cat tree with a ball on it, a cardboard box and toys.

export const FULL = 3; // a bowl holds so many meals, and the box is dirty after so many visits
export const FUME_FRAMES = 16;
const INK = [38, 26, 40];

/** Draws in rows and columns of pixels. */
class Picture {
    constructor(width, height) {
        Object.assign(this, {width, height, bytes: new Uint8Array(width * height * 4)});
    }

    dot(x, y, colour, opacity = 1) {
        if (x >= 0 && y >= 0 && x < this.width && y < this.height)
            this.bytes.set([...colour, Math.round(255 * opacity)], (y * this.width + x) * 4);
    }

    row(y, from, to, colour) {
        for (let x = from; x <= to; x++)
            this.dot(x, y, typeof colour === 'function' ? colour(x) : colour);
    }

    /** What there is of it, on top of that one, which is as large. */
    over({bytes}) {
        for (let i = 0; i < bytes.length; i += 4) {
            if (this.bytes[i + 3])
                bytes.set(this.bytes.subarray(i, i + 4), i);
        }
    }

    /** A dark line around all of it. */
    outlined() {
        const {width, height} = this, isOn = (x, y) => x >= 0 && y >= 0 && x < width && y < height &&
            this.bytes[(y * width + x) * 4 + 3] > 0;
        const edge = [];
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (!isOn(x, y) && (isOn(x - 1, y) || isOn(x + 1, y) || isOn(x, y - 1) || isOn(x, y + 1)))
                    edge.push([x, y]);
            }
        }
        edge.forEach(([x, y]) => this.dot(x, y, INK));
        return this;
    }
}

/** Light at the left, dark at the right. shades: from dark to light */
const across = (shades, from, to) => x => shades[Math.max(0, shades.length - 1 -
    Math.floor((x - from) / (to - from + 1) * shades.length))];

function bowl(shades, fill) {
    const picture = new Picture(24, 14);
    picture.row(5, 4, 19, shades[2]);
    picture.row(6, 2, 21, shades[2]);
    picture.row(7, 3, 20, shades[0]); // inside
    fill(picture);
    [[8, 2, 21], [9, 3, 20], [10, 3, 20], [11, 4, 19], [12, 4, 19]].forEach(([y, from, to]) =>
        picture.row(y, from, to, across(shades, from, to)));
    return picture;
}

const FOOD = [[122, 66, 38], [158, 92, 52], [188, 118, 70]], WATER = [[86, 158, 224], [156, 208, 248]];
const [RED, BLUE] = [[[142, 38, 56], [196, 58, 70], [232, 96, 92]], [[40, 74, 140], [62, 110, 190], [112, 160, 226]]];
const BOX = [[58, 92, 104], [84, 130, 142], [122, 172, 180]];
const LITTER = [[206, 194, 172], [226, 216, 196], [186, 172, 150]];
const HILL = [240, 232, 214];
const POOP = [[88, 56, 42], [122, 80, 54], [156, 108, 74]];

// ---- The litter box: a back with what is in it, and a front, so that the pet can be in between ----

const [BOX_WIDTH, BOX_HEIGHT] = [66, 23];
export const SPOTS = [11, -11, 0]; // px from its middle: where it is dirty, if nothing else is known
export const LITTER_UP = 17; // px over its lowest row: where the fumes start
const upIn = picture => (up, from, to, colour) => picture.row(picture.height - 2 - up, from, to, colour);
const grain = (x, y) => LITTER[(x * 5 + y * 11 + (x * y >> 2)) % 7 > 4 ? 2 : (x + y) % 3 ? 0 : 1];

/** A swirl, with less of it to see as litter gets on it; and in the end a small mound. */
function drawPoop(row, x, up, covered) {
    const swirl = [[-4, 4, 0], [-4, 4, 1], [-3, 3, 0], [-3, 2, 1], [-1, 2, 0], [-1, 1, 1], [0, 0, 1]];
    swirl.forEach(([from, to, shade], i) => row(up + i, x + from, x + to, at => POOP[at < x + from + 2 ? 2 : shade]));
    if (!covered)
        return;
    const mound = [[-7, 7], [-6, 6], [-5, 5], [-4, 4], [-2, 2]], high = Math.ceil(covered * mound.length);
    if (covered === 1) // nothing sticks out of it
        swirl.forEach(([from, to], i) => row(up + i, x + from, x + to, at => grain(at, up + i)));
    mound.slice(0, high).forEach(([from, to], i) => row(up - 1 + i, x + from, x + to, at =>
        at > x + to - 2 ? LITTER[2] : at < x + from + 3 || i === high - 1 ? HILL : grain(at, i + 1)));
}

/** poops: [{x, covered: 0 to 1}], x: from its middle */
function litterBack(poops) {
    const picture = new Picture(BOX_WIDTH, BOX_HEIGHT), row = upIn(picture), last = BOX_WIDTH - 1;
    row(20, 6, last - 6, BOX[2]);
    row(19, 5, last - 5, BOX[2]);
    for (let up = 8; up < 19; up++) {
        const out = 4 - Math.floor((18 - up) / 4), inside = out + 3;
        row(up, out, last - out, BOX[1]); // the rim at the sides
        row(up, inside, last - inside, up > 16 ? BOX[0] : x => grain(x, up));
    }
    row(17, 8, last - 8, BOX[0]);
    [...poops].map(({x, covered}, i) => [Math.round(BOX_WIDTH / 2 + x), [11, 10, 11][i % 3], covered])
        .forEach(([x, up, covered]) => drawPoop(row, x, up, covered));
    return picture;
}

function litterFront() {
    const picture = new Picture(BOX_WIDTH, BOX_HEIGHT), row = upIn(picture), last = BOX_WIDTH - 1;
    row(9, 2, last - 2, BOX[2]);
    row(8, 1, last - 1, BOX[2]);
    row(7, 2, last - 2, BOX[0]);
    for (let up = 0; up < 7; up++) {
        const out = 3 + (6 - up >> 2);
        row(up, out, last - out, across(BOX, 3, last - 3));
    }
    // A paw on it
    [[2, 0, 2], [3, 0, 2], [4, 1, 1], [4, -1, -1], [5, 0, 0], [5, 2, 2], [4, 3, 3]].forEach(([up, from, to]) =>
        row(up, 31 + from, 31 + to, [226, 240, 240]));
    return picture;
}

// ---- A cardboard box: a back and a front as well ----

const [CARTON_WIDTH, CARTON_HEIGHT] = [60, 32];
export const RIM = 17; // px over the ground: how high its front is
const CARTON = [[142, 98, 58], [182, 134, 84], [212, 168, 114], [230, 194, 146]];
const INSIDE = [[84, 56, 36], [108, 74, 46]];
/** GNOME's foot. */
const LOGO = ['.....#..##', '..#.##.###', '..#.##.##.', '#..#......', '#..#####..', '..#######.', '.######...',
    '.#####....', '..###..#..', '..####.##.', '...#####..'];

function cartonBack() {
    const picture = new Picture(CARTON_WIDTH, CARTON_HEIGHT), row = upIn(picture), last = CARTON_WIDTH - 1;
    for (let up = 23; up < 29; up++) // the flap at the back
        row(up, 9 + (up - 23 >> 1), last - 9 - (up - 23 >> 1), CARTON[up > 27 ? 3 : 2]);
    for (let up = RIM - 1; up < 23; up++)
        row(up, 8, last - 8, up > 21 ? CARTON[1] : INSIDE[up > 18 ? 1 : 0]);
    return picture;
}

function cartonFront() {
    const picture = new Picture(CARTON_WIDTH, CARTON_HEIGHT), row = upIn(picture), last = CARTON_WIDTH - 1;
    for (let up = 0; up < RIM; up++)
        row(up, 7, last - 7, x => CARTON[up > RIM - 3 ? 3 : x < 12 ? 2 : x > last - 13 ? 0 : 1]);
    for (let i = 0; i < 7; i++) { // the flaps at the sides, down
        [i, i + 1].forEach(at => {
            picture.row(CARTON_HEIGHT - 2 - RIM + 1 + at, 6 - i, 6 - i, CARTON[3]);
            picture.row(CARTON_HEIGHT - 2 - RIM + 1 + at, last - 6 + i, last - 6 + i, CARTON[2]);
        });
        picture.row(CARTON_HEIGHT - 2 - RIM + 3 + i, 6 - i, 6 - i, CARTON[1]);
        picture.row(CARTON_HEIGHT - 2 - RIM + 3 + i, last - 6 + i, last - 6 + i, CARTON[0]);
    }
    LOGO.forEach((line, y) => [...line].forEach((key, x) => key === '#' && picture.dot(25 + x, 19 + y, INSIDE[0])));
    return picture;
}

const FRONTS = {litter: litterFront, box: cartonFront};

const THINGS = {
    tree: drawTree,
    box: () => {
        const box = cartonBack();
        cartonFront().over(box);
        return box;
    },
    food: level => {
        const picture = bowl(RED, on => {
            [[7, 4, 19], [6, 5, 18], [5, 6, 17], [4, 7, 16], [3, 9, 14]].slice(0, level && level + 2)
                .forEach(([y, from, to]) => on.row(y, from, to, x => FOOD[(x * 7 + y * 5) % 3]));
        });
        // A fish on it
        [[10, 9], [10, 10], [10, 11], [10, 12], [9, 10], [9, 11], [11, 10], [11, 11], [9, 14], [10, 13], [11, 14]]
            .forEach(([y, x]) => picture.dot(x, y, [250, 226, 214]));
        return picture;
    },
    water: level => {
        const picture = bowl(BLUE, on => {
            if (level)
                on.row(7, 4, 19, x => WATER[(x + level) % 5 === 0 ? 1 : 0]);
            if (level > 1)
                on.row(6, 4, 19, x => WATER[x > 6 && x < 11 ? 1 : 0]);
            if (level > 2)
                on.row(5, 6, 17, WATER[1]);
        });
        [[9, 11], [10, 11], [10, 12], [11, 10], [11, 11], [11, 12]].forEach(([y, x]) => picture.dot(x, y, WATER[1]));
        return picture;
    },
    litter: (level, poops = SPOTS.slice(0, level).map(x => ({x, covered: 1}))) => {
        const box = litterBack(poops);
        litterFront().over(box);
        return box;
    },
};

/** {width, height, bytes: red, green, blue and opacity of each pixel}; its lowest row is on the ground */
export const drawThing = (kind, level, poops) => THINGS[kind](Math.min(FULL, Math.max(0, level)), poops).outlined();
/** What hides the pet's feet while it is in that; it lies exactly over it. Not everything has one. */
export const drawFront = kind => FRONTS[kind]?.() ?? null;

// ---- The cat tree ----

const TREE = 60; // px wide
/** Where it can be on the tree: at which height, and how far its middle is from the tree's. */
export const PERCHES = {middle: {high: 27, x: -7}, top: {high: 56, x: 7}};
export const PERCH_HALF = 15; // px that the pet's middle can be to either side there
export const POST = {x: 11, half: 4}; // the one it scratches
const PLUSH = [[148, 122, 160], [190, 164, 200], [222, 202, 228]];
const ROPE = [[158, 118, 74], [192, 152, 100], [218, 184, 132]];

function drawTree() {
    const picture = new Picture(TREE, 68), {height} = picture, middle = TREE / 2;
    /** up: rows over the picture's lowest one but one */
    const row = (up, from, to, colour) => picture.row(height - 2 - up, from, to, colour);
    const post = (x, half, from, to) => {
        for (let up = from; up < to; up++)
            row(up, x - half, x + half - 1, at =>
                ROPE[2 - Math.min(2, Math.floor((at - x + half + (up % 3 === 0)) * 3 / half / 2))]);
    };
    const board = (x, half, up) => {
        for (let i = 0; i < 4; i++) // its front
            row(up - 5 + i, x - half + (i === 0), x + half - (i === 0), across(PLUSH, x - half, x + half));
        for (let i = 0; i < 6; i++) { // and its top
            const less = [0, 0, 0, 1, 2, 4][i];
            row(up - 1 + i, x - half + less, x + half - less, at => PLUSH[(at * 5 + i * 3) % 11 ? 2 : 1]);
        }
    };
    board(middle, 28, 5);
    post(middle - 19, 3, 8, PERCHES.middle.high - 4);
    post(middle + POST.x, POST.half, 8, PERCHES.top.high - 4);
    board(middle + PERCHES.middle.x, 21, PERCHES.middle.high);
    board(middle + PERCHES.top.x, 21, PERCHES.top.high);
    return picture;
}

/** The ball on a string that hangs from its top. x: how far from the tree's middle; high: where it hangs; string: px */
export const BALL = {x: -12, high: 39, string: 12};
const BALL_WIDTH = 32;

/** angle: how far it swings out, in radians. The string hangs from the middle of its top row. */
export function drawBall(angle) {
    const picture = new Picture(BALL_WIDTH + 1, BALL.string + 6), middle = BALL_WIDTH / 2;
    const at = far => [Math.round(middle + far * Math.sin(angle)), Math.round(far * Math.cos(angle))];
    const [x, y] = at(BALL.string);
    [[-2, -1, 1], [-1, -2, 2], [0, -2, 2], [1, -2, 2], [2, -1, 1]].forEach(([down, from, to]) =>
        picture.row(y + down, x + from, x + to, one => RED[one - x + down < -1 ? 2 : one - x + down > 1 ? 0 : 1]));
    picture.outlined();
    for (let far = 0; far < BALL.string - 2; far++)
        picture.dot(...at(far), ROPE[0]);
    return picture;
}

// ---- Toys ----

const YARN = [[150, 60, 120], [202, 92, 156], [240, 150, 196]];
const MOUSE = [[104, 104, 122], [142, 142, 160], [184, 184, 198]];
const YARN_HALF = 6;

/** angle: how far it has rolled */
function drawYarn(angle) {
    const picture = new Picture(YARN_HALF * 2 + 3, YARN_HALF * 2 + 3), middle = YARN_HALF + 1;
    for (let y = -YARN_HALF; y <= YARN_HALF; y++) {
        for (let x = -YARN_HALF; x <= YARN_HALF; x++) {
            if (Math.hypot(x, y) > YARN_HALF + 0.3)
                continue;
            const [a, b] = [x * Math.cos(angle) + y * Math.sin(angle), y * Math.cos(angle) - x * Math.sin(angle)];
            const thread = a > 0 ? a + b * 0.6 : b - a * 0.35; // wound two ways
            const light = (x + y < -4) - (x + y > 4);
            const shade = (Math.abs(Math.round(thread)) % 3 === 0 ? 0 : 1) + light;
            picture.dot(x + middle, y + middle, YARN[Math.max(0, Math.min(2, shade))]);
        }
    }
    return picture;
}

/** faces: 1 or -1 */
function drawMouse(faces) {
    const picture = new Picture(20, 10), at = x => faces > 0 ? x : 19 - x;
    const dots = (y, from, to, colour) => {
        for (let x = from; x <= to; x++)
            picture.dot(at(x), y, colour);
    };
    [[3, 10, 13, 2], [4, 8, 15, 2], [5, 7, 16, 1], [6, 7, 17, 1], [7, 7, 17, 0], [8, 8, 16, 0]]
        .forEach(([y, from, to, shade]) => dots(y, from, to, MOUSE[shade]));
    [[1, 10, 12], [2, 10, 12], [3, 11, 11]].forEach(([y, from, to]) => dots(y, from, to, [240, 160, 176])); // its ear
    dots(5, 14, 14, INK);
    dots(6, 18, 18, [240, 120, 140]);
    [[7, 5, 6], [6, 3, 4], [7, 1, 2]].forEach(([y, from, to]) => dots(y, from, to, [226, 130, 150])); // its tail
    return picture;
}

/** Toys: how they look when they have rolled so far (angle), or go that way; half: from their middle to the ground. */
export const TOYS = {
    yarn: {half: YARN_HALF, draw: drawYarn, isRound: true},
    mouse: {half: 4, draw: (_angle, faces) => drawMouse(faces), isRound: false},
};
export const drawToy = (kind, angle, faces) => TOYS[kind].draw(angle, faces).outlined();

/** What its claws leave behind: four scratches. */
export function drawMarks() {
    const picture = new Picture(13, 12);
    for (let i = 0; i < 4; i++) {
        for (let y = i % 2; y < 11 - i % 3; y++) {
            picture.dot(i * 3 + (y >> 2), y, [250, 250, 250], 0.85);
            picture.dot(i * 3 + 1 + (y >> 2), y, INK, 0.6);
        }
    }
    return picture;
}

const FUMES = [[172, 170, 66], [104, 92, 34]], [FUME_WIDTH, FUME_HEIGHT] = [60, 26];

/**
 * Stripes that wiggle up out of a dirty box, and fade. places: px from its middle; frame: 0 to FUME_FRAMES - 1, round
 * and round
 */
export function drawFumes(places, frame) {
    const picture = new Picture(FUME_WIDTH, FUME_HEIGHT), t = frame / FUME_FRAMES;
    places.forEach((place, i) => {
        const middle = FUME_WIDTH / 2 + place;
        const tall = i % 2 ? 24 : 20;
        for (let up = 0; up < tall; up++) {
            const far = up / tall, gap = (up / 12 - t + i * 0.37 + 2) % 1; // it breaks up as it rises
            if (gap > 0.8 && far > 0.25)
                continue;
            const x = Math.round(middle + Math.sin((up / 11 - t + i * 0.3) * 2 * Math.PI) * (1 + far * 1.8));
            const opacity = Math.min(1, (1 - far) * 1.8);
            picture.dot(x, FUME_HEIGHT - 1 - up, FUMES[0], opacity);
            picture.dot(x + 1, FUME_HEIGHT - 1 - up, FUMES[0], opacity);
            picture.dot(x + 2, FUME_HEIGHT - 1 - up, FUMES[1], opacity);
        }
    });
    return picture;
}
