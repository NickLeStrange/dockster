// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the pet can stand on: the floor of a display, the dock, and as much of the upper edges of windows as shows.
// Each is {y, left, right, rect}: rect is of the window (with its id), or null, and `sides` how far down its left and
// its right side show, before another window covers them, or what clings there; with a `part` it is a perch of the
// cat tree (petCare.js); the dock has isDock. All in px of the screen.

const NARROWEST = 30, HEADROOM = 40, HALF = 18; // px of the drawing
const NEAR = 3;
const [EDGE, OUT] = [7, 22]; // px of the drawing: from its middle to its paws at an edge, and to where it lands
const [BESIDE, ONTO] = [34, 8]; // px of the drawing: the room it takes as it climbs, off the window's side and on it
const [HIGH, WIDE] = [70, 100]; // as far as it can jump, in px of the drawing

/** Without what is hidden from `from` to `to`. */
const without = (parts, from, to) => parts.flatMap(([left, right]) =>
    [[left, Math.min(right, from)], [Math.max(left, to), right]].filter(([a, b]) => b > a));

/** How far down the sides of a window show, with those before it: [left, right], as y. */
function shownSides({x, y, width, height}, before, px) {
    return [[x - BESIDE * px, x + ONTO * px], [x + width - ONTO * px, x + width + BESIDE * px]].map(([from, to]) =>
        before.filter(over => over.x < to && over.x + over.width > from && over.y + over.height > y)
            .reduce((shown, over) => Math.min(shown, Math.max(y, over.y)), y + height));
}

/**
 * display: its {x, y, width, height}; floor: how far down it can be used; dock: the rectangle of one at the bottom, or
 * null, with {before, after}: px at its ends that something higher takes, and {beside}: that sticks out as far past it;
 * windows: their rectangles, the lowest first; px: of the screen for one of the drawing
 */
export function surfacesOf({display, floor, dock = null, windows = [], px}) {
    const {y: top} = display, out = [], half = HALF * px;
    const left = display.x + half, right = display.x + display.width - half; // all of it stays on the screen
    const add = (y, parts, rect = null, more = {}) => parts.filter(([a, b]) => b - a >= NARROWEST * px)
        .forEach(([a, b]) => out.push({y, left: a, right: b, rect, ...more}));
    if (dock) {
        const {before = 0, after = 0, beside = [0, 0]} = dock, clear = taken => taken && taken + half;
        const [from, to] = [dock.x, dock.x + dock.width];
        add(dock.y, [[Math.max(left, from + clear(before)), Math.min(right, to - clear(after))]], null,
            {isDock: true, taken: dock.beside ? null : [before, after]});
        add(floor, without([[left, right]], from - beside[0] - half, to + beside[1] + half));
    } else {
        add(floor, [[left, right]]);
    }
    windows.forEach((rect, i) => {
        const {x, y} = rect;
        if (y - HEADROOM * px < top || y > (dock ? dock.y : floor) - NEAR)
            return;
        const before = windows.slice(i + 1), parts = before.filter(over => over.y < y && over.y + over.height > y)
            .reduce((shown, over) => without(shown, over.x, over.x + over.width),
                [[Math.max(left, x), Math.min(right, x + rect.width)]]);
        add(y, parts, rect, {sides: shownSides(rect, before, px)});
    });
    return out;
}

const isOver = ({left, right}, x) => x >= left && x <= right;

/** What it stands on there, or null. */
export const standingOn = (surfaces, x, y) =>
    surfaces.find(s => isOver(s, x) && Math.abs(s.y - y) <= NEAR) ?? null;

/** Where it lands from there: the first below it. With none there, the nearest over it, or else the lowest there is. */
export function landing(surfaces, x, y) {
    const here = surfaces.filter(s => isOver(s, x)).sort((a, b) => a.y - b.y);
    return here.find(s => s.y >= y - NEAR) ?? here.at(-1) ?? [...surfaces].sort((a, b) => b.y - a.y)[0];
}

/** The ground there: the dock, or the bottom of the display. */
export const groundAt = (surfaces, x) =>
    landing(surfaces.filter(({rect, part}) => !rect && !part), x, -Infinity) ?? null;

export const isSame = (a, b) => a.y === b.y && a.left === b.left && a.right === b.right;

/** The first jump or climb on the shortest way from one to another, as ways() has them (petPlans.js); or null */
export function wayTo(on, goal, waysFrom) {
    if (!goal)
        return null;
    const seen = new Set([on]);
    let paths = waysFrom(on).map(way => ({way, at: way.to}));
    while (paths.length) {
        const there = paths.find(({at}) => isSame(at, goal));
        if (there)
            return there.way;
        paths.forEach(({at}) => seen.add(at));
        paths = paths.flatMap(({way, at}) => waysFrom(at).filter(({to}) => !seen.has(to) && seen.add(to))
            .map(({to}) => ({way, at: to})));
    }
    return null;
}

/**
 * What it can kick itself off from there as it races about: the sides of windows, and of the display.
 * [{x, faces, bottom}], faces: the way it runs to get there, 1 or -1; bottom: how far down that side goes
 */
export function walls(on, surfaces, display, px) {
    const [tall, low, room, half] = [90, 45, 70, HALF * px].map((n, i) => i < 3 ? n * px : n), out = [];
    if (on.left <= display.x + half)
        out.push({x: display.x + 1, faces: -1, bottom: on.y});
    if (on.right >= display.x + display.width - half)
        out.push({x: display.x + display.width - 1, faces: 1, bottom: on.y});
    for (const {rect, sides, y, left, right} of surfaces) {
        if (!rect || rect === on.rect || on.y - y < tall)
            continue;
        const [toLeft, toRight] = sides.map(shown => Math.min(on.y, shown));
        if (left === rect.x && on.y - toLeft <= low)
            out.push({x: left, faces: 1, bottom: toLeft});
        if (right === rect.x + rect.width && on.y - toRight <= low)
            out.push({x: right, faces: -1, bottom: toRight});
    }
    return out.filter(({x, faces}) => (faces > 0 ? x - on.left : on.right - x) >= room);
}

/** From where to where it jumps to get from one to the other: {from, to}, both x; or null: too far. */
export function jump(on, to, x, px) {
    if (on.y - to.y > HIGH * px || to.y === on.y && to.left <= on.right && on.left <= to.right)
        return null;
    const inside = 14 * px, edge = EDGE * px;
    if (to.left > on.right || to.right < on.left) {
        const isRight = to.left > on.right, gap = isRight ? to.left - on.right : on.left - to.right;
        return gap > WIDE * px ? null
            : {from: isRight ? on.right - edge : on.left + edge, to: isRight ? to.left + inside : to.right - inside};
    }
    const [low, high] = [Math.max(on.left, to.left + inside), Math.min(on.right, to.right - inside)];
    const between = Math.min(high, Math.max(low, x)), straight = low > high ? null : {from: between, to: between};
    if (to.y < on.y) // up, from right under it
        return straight;
    // Down, over an end of what it is on; or onto a window that is before that one.
    return [[on.left + edge, on.left - OUT * px], [on.right - edge, on.right + OUT * px]]
        .filter(([, land]) => isOver(to, land)).map(([from, land]) => ({from, to: land}))
        .sort((a, b) => Math.abs(a.from - x) - Math.abs(b.from - x))[0] ?? (to.rect ? straight : null);
}

/** Whether there is the side of a window to hold on to, and nothing before it. */
export const canCling = (surfaces, x, y) => surfaces.some(({rect, sides}) => rect &&
    (rect.x === x && y <= sides[0] || rect.x + rect.width === x && y <= sides[1]));

/** The side of a window it can climb from where it is: {x, faces: 1 or -1, bottom}, or null. */
export function wall(on, to, display, px) {
    const {rect, sides} = to, room = BESIDE * px;
    if (!rect || to.y >= on.y)
        return null;
    return [{x: rect.x, faces: 1, at: to.left}, {x: rect.x + rect.width, faces: -1, at: to.right}]
        .map((side, i) => ({...side, bottom: Math.min(on.y, sides[i])}))
        .filter(({x, faces, at, bottom}) => at === x && isOver(on, x) && bottom > to.y && on.y - bottom <= HIGH * px &&
            (faces > 0 ? x - display.x : display.x + display.width - x) >= room)
        .map(({x, faces, bottom}) => ({x, faces, bottom}))[0] ?? null;
}
