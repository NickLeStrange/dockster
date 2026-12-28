// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where each topic of a mind map goes, in one of five ways: to both sides of the middle, to one side, from the top
// down, all around, or as a list. No two topics are ever on top of each other.

const ACROSS = 56; // px from a topic to those under it
const BETWEEN = 14; // px between two under the same topic
const APART = 10; // px more between two branches
const LEVEL = 52; // px from one row to the next, from the top down
const INDENT = 34, LINE = 10; // px, in the list
const CLOSEST = 0.4; // of how far apart the rings are to be on the safe side
const SPREAD = 26; // px between two rings, and between what is on them

const sum = numbers => numbers.reduce((total, n) => total + n, 0);

/** One topic with all that is under it: what it takes of the side they are stacked along. */
function measured(topic, sizeOf, depth, colour, parent) {
    const [w, h] = sizeOf(topic, depth);
    const place = {topic, depth, colour: topic.colour ?? colour, parent, w, h, x: 0, y: 0, side: 1};
    place.under = topic.folded ? [] : topic.children.map(child =>
        measured(child, sizeOf, depth + 1, place.colour, place));
    return place;
}

const flat = place => [place, ...place.under.flatMap(flat)];

/** How much room it needs along that side ('h' or 'w'), with all under it. */
function roomOf(place, along) {
    place.room = Math.max(place[along], stackOf(place.under, along));
    return place.room;
}

const gapOf = places => BETWEEN + (places.some(place => place.under.length) ? APART : 0);

const stackOf = (places, along) => sum(places.map(place => roomOf(place, along))) +
    Math.max(0, places.length - 1) * gapOf(places);

/** Those under a topic beside it, one below the other. side: 1 to the right, -1 to the left */
function beside(place, under, side) {
    let y = place.y - stackOf(under, 'h') / 2;
    for (const child of under) {
        child.side = side;
        child.x = place.x + side * (place.w / 2 + ACROSS + child.w / 2);
        child.y = y + child.room / 2;
        y += child.room + gapOf(under);
        beside(child, child.under, side);
    }
}

/** The first ones to the right, and the others to the left, about as high. */
function both(root) {
    const all = stackOf(root.under, 'h');
    let count = 0;
    for (let high = 0; count < root.under.length && high + root.under[count].room / 2 <= all / 2; count++)
        high += root.under[count].room + gapOf(root.under);
    beside(root, root.under.slice(0, count), 1);
    beside(root, root.under.slice(count), -1);
}

function down(root) {
    const all = flat(root), tops = [0];
    for (let depth = 0; depth <= Math.max(...all.map(place => place.depth)); depth++)
        tops.push(tops[depth] + Math.max(...all.filter(p => p.depth === depth).map(p => p.h)) + LEVEL);
    const put = place => {
        place.y = tops[place.depth] + place.h / 2;
        let x = place.x - stackOf(place.under, 'w') / 2;
        for (const child of place.under) {
            child.x = x + child.room / 2;
            x += child.room + gapOf(place.under);
            put(child);
        }
    };
    roomOf(root, 'w');
    put(root);
}

/** Whether two are on top of each other, or nearly. */
function anyMeet(places) {
    const inOrder = places.toSorted((a, b) => a.x - a.w / 2 - (b.x - b.w / 2));
    return inOrder.some((a, i) => {
        for (let j = i + 1; j < inOrder.length; j++) {
            const b = inOrder[j];
            if (b.x - b.w / 2 > a.x + a.w / 2 + SPREAD)
                return false;
            if (Math.abs(a.y - b.y) < (a.h + b.h) / 2 + BETWEEN)
                return true;
        }
        return false;
    });
}

/**
 * On rings around the middle. Each branch has a slice of the circle to itself, wide enough for the circle around every
 * topic in it, so they can't meet.
 */
function around(root) {
    const all = flat(root), across = place => Math.hypot(place.w, place.h) + SPREAD;
    const depths = Math.max(...all.map(place => place.depth));
    const largest = Array.from({length: depths + 1}, (_v, d) =>
        Math.max(...all.filter(p => p.depth === d).map(across)));
    const radii = [0];
    for (let depth = 1; depth <= depths; depth++)
        radii.push(radii[depth - 1] + (largest[depth - 1] + largest[depth]) / 2);
    const slice = place => {
        const own = place.depth ? 2 * Math.asin(Math.min(1, across(place) / 2 / radii[place.depth])) : 0;
        place.slice = Math.max(own, sum(place.under.map(slice)));
        return place.slice;
    };
    while (depths && slice(root) > 2 * Math.PI)
        radii.forEach((radius, i) => (radii[i] = radius * 1.08));
    let part = CLOSEST; // of those radii: most maps have room to spare
    const put = (place, from, width) => {
        const angle = from + width / 2 - Math.PI / 2;
        place.x = part * radii[place.depth] * Math.cos(angle);
        place.y = part * radii[place.depth] * Math.sin(angle);
        place.side = place.x < 0 ? -1 : 1;
        const share = width / sum(place.under.map(child => child.slice));
        for (const child of place.under) {
            put(child, from, child.slice * share);
            from += child.slice * share;
        }
    };
    for (; ; part = Math.min(1, part * 1.12)) {
        put(root, 0, 2 * Math.PI);
        if (part === 1 || !anyMeet(all))
            break;
    }
}

function list(root) {
    let y = 0;
    for (const place of flat(root)) {
        place.x = place.depth * INDENT + place.w / 2;
        place.y = y + place.h / 2;
        y += place.h + LINE;
    }
}

const WAYS = {both, side: root => beside(root, root.under, 1), down, around, list};

/**
 * All that show: {places, box}. A place is {topic, depth, colour, parent, side, x, y, w, h}, with the middle of it at
 * (x, y); box: {x, y, w, h} around all, from its corner. sizeOf(topic, depth): [width, height]; isMirrored: for
 * languages from right to left
 */
export function layOut(map, sizeOf, isMirrored = false) {
    const root = measured(map.root, sizeOf, 0, null, null);
    roomOf(root, 'h');
    WAYS[map.layout](root);
    const places = flat(root);
    if (isMirrored) {
        for (const place of places) {
            place.x = -place.x;
            place.side = -place.side;
        }
    }
    const edge = (way, at, size) => Math[way](...places.map(p => p[at] + (way === 'min' ? -1 : 1) * p[size] / 2));
    const [x, y] = [edge('min', 'x', 'w'), edge('min', 'y', 'h')];
    return {places, box: {x, y, w: edge('max', 'x', 'w') - x, h: edge('max', 'y', 'h') - y}};
}
