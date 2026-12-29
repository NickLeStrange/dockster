// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the pet does, step by step (pet.js carries the steps out). Each plan is a generator of steps; the pet can drop
// it at any step, for example when it is picked up.

import {groundAt, isSame, jump, landing, wall, walls, wayTo} from '../shared/petGround.js';
import {OVER, PICKS, SLEEPS} from '../shared/petPoses.js';
import {BALL, POST} from '../shared/petThings.js';

const {abs, floor, max, min, random, sign} = Math;
const FAR = 260, NEAR = 24; // px of the drawing
const [STEP, HIGH] = [24, 110]; // px of the drawing: from here on it slides down first, and thinks twice
const PAWS = 38; // px of the drawing its front paws are above its feet as it climbs: they hook over the edge
const REACH = 90; // it jumps for a pointer so high above it
const [BOWL, BESIDE_BOX] = [22, 52]; // px of the drawing: how far from those it stands
// From the box's middle: where it steps in, covers up, and steps out again; and how far behind it its behind is.
const [TO_BOX, AT_RIM, FROM_BOX, BEHIND] = [42, 35, 18, 4];
const [TO_TOY, HITS] = [17, 25]; // px of the drawing from it: where it stops, and as far as its paw gets
const [ICON, TAP] = [15, 0.6]; // px of the drawing its paw is before it; how often it taps on
const [AT_BALL, UNDER_BALL] = [20, 17]; // px of the drawing beside it, up on the tree and below
const SWINGS = 7; // how hard it taps that
const [AT_CARTON, OUT_OF] = [44, 25]; // px of the drawing from the cardboard box's middle; how high it has to jump
// What it does in there:
const AT_HOME = new Set(['sit', 'look', 'wash', 'sleep', 'enjoy', 'warn', 'swat', 'box', 'peep', 'rummage', 'unbox', 'drop', 'wake']);
const LOOKS_ROUND = 90; // px of the drawing it goes on a window to see what is there
const TO_WALL = 12; // and as it scratches one
const WASHES = ['washpaw', 'washside', 'washback'];
const about = seconds => seconds * (0.7 + random() * 0.6);
const oneOf = list => list[floor(random() * list.length)];

export const stay = (move, seconds) => ({kind: 'stay', move, seconds});
const [CALLED, WILD] = [1, 2]; // it hurries: it doesn't think twice, or doesn't think
const FASTER = 1.6; // wild, than it runs else

/** faster: than it walks or runs else */
export const walk = (x, isRunning = false, faster = 1) =>
    ({kind: 'walk', move: isRunning ? 'run' : 'walk', x, isRunning, faster});
/** high: px of the drawing, over the straight line there */
export const leap = (x, y, {high = 14, faster = 1} = {}) => ({kind: 'leap', move: 'up', x, y, high, faster});
const kick = faces => ({kind: 'kick', move: 'kick', faces});
const dive = (x, y) => ({kind: 'dive', move: 'dive', x, y});
const climb = (faces, y) => ({kind: 'climb', move: 'climb', faces, y});
/** Over the rim of its box; ground: y beside that */
const over = (x, ground, isOut) => ({kind: 'over', move: isOut ? 'stepout' : 'stepin', x, ground, isOut});
const fall = () => ({kind: 'fall', move: 'down'});
const once = move => ({kind: 'once', move});

/** All it can get to from there, windows first: [{to, jump, wall}] */
function ways(pet, on = pet.on) {
    const {surfaces, x, px, display} = pet;
    if (!on)
        return [];
    return surfaces.filter(to => to !== on)
        .map(to => ({to, jump: jump(on, to, x, px), wall: wall(on, to, display, px)}))
        .filter(way => way.jump || way.wall)
        .sort((a, b) => Boolean(b.to.rect) - Boolean(a.to.rect));
}

/** From where it is to x on that. It measures how far it is first, if it isn't in such a hurry. */
function* leapOver(pet, to, x, haste) {
    const deep = (to.y - pet.y) / pet.px;
    pet.turnTo(x);
    if (haste === WILD) {
        yield leap(x, to.y, {high: 20, faster: FASTER});
        return;
    }
    if (deep > -STEP / 2)
        yield once('measure');
    if (deep > HIGH && !haste) {
        yield once('hesitate');
        yield once('measure');
    }
    yield once(deep > STEP ? 'slide' : 'aim');
    if (!pet.surfaces.some(({y, left, right}) => y === to.y && x >= left && x <= right))
        return; // that went away
    yield deep > STEP ? dive(x, to.y) : leap(x, to.y);
    yield deep > STEP ? once('land') : stay('crouch', 0.2);
}

function* go(pet, {to, jump: over, wall: up}, haste = 0) {
    if (over) {
        yield walk(over.from, haste > 0, haste === WILD ? FASTER : 1);
        yield* leapOver(pet, to, over.to, haste);
        return;
    }
    yield walk(up.x);
    yield stay('crouch', 0.3);
    const foot = up.bottom - 6 * pet.px, edge = to.y + PAWS * pet.px;
    yield leap(up.x, foot);
    if (foot > edge)
        yield climb(up.faces, edge);
    yield leap(up.x + up.faces * 18 * pet.px, to.y);
}

/** For a while, one way or another; on its back only where it feels loved. */
function* asleep(pet) {
    if (isInBox(pet)) {
        yield stay('doze', about(50));
        return;
    }
    yield stay(oneOf(SLEEPS.filter(move => move !== 'back' || pet.mind.love > 0.4)), about(50));
    yield stay('rest', 1.2);
}

/** Parkour: up against a wall, and off it the other way. */
function* offWall(pet, {x, faces, bottom}) {
    const {px, on} = pet, {y, left, right} = on, back = far => min(right, max(left, x - faces * far * px));
    yield walk(back(46), true, FASTER);
    yield leap(x, min(bottom - 6 * px, y - (16 + random() * 14) * px), {high: 3, faster: 2});
    yield kick(faces);
    yield leap(back(75 + random() * 35), y, {high: 16, faster: FASTER});
}

// ---- To its bowls and its litter box ----

/** To x on the ground, or on what find(surfaces) says; it ends with whether it got there. */
function* reach(pet, x, find = surfaces => groundAt(surfaces, x), haste = 0) {
    for (let i = 0; i < 12 && pet.on; i++) {
        const goal = find(pet.surfaces), {on} = pet;
        if (!goal)
            return false;
        if (isSame(on, goal)) {
            yield walk(min(goal.right, max(goal.left, x)), haste > 0);
            return abs(pet.x - x) < 2;
        }
        const way = wayTo(on, goal, from => ways(pet, from));
        if (!way)
            return false;
        yield* go(pet, way, haste);
    }
    return false;
}

// ---- Curiosity ----

/** The other windows it can get to; each once, those it knows least first, and then the nearest. */
function others(pet) {
    const {on} = pet;
    if (!on)
        return [];
    const ids = new Set([on.rect?.id]), far = ({left, right}) => max(0, left - pet.x, pet.x - right);
    return pet.surfaces.filter(({rect}) => rect && !ids.has(rect.id) && ids.add(rect.id))
        .filter(to => wayTo(on, to, from => ways(pet, from)))
        .sort((a, b) => pet.rankOf(a) - pet.rankOf(b) || far(a) - far(b));
}

/** Whether there is a window it hasn't seen of late. */
export const isCurious = pet => pet.canMove && others(pet).some(one => !pet.knows(one));

/** On a window: it sniffs about, and looks down over its end if that isn't far. */
function* inspect(pet) {
    pet.note(pet.on);
    yield once('snoop');
    if (!pet.on)
        return;
    const {left, right} = pet.on, inside = 8 * pet.px, isLeft = pet.x - left < right - pet.x;
    const end = isLeft ? left + inside : right - inside, isNear = abs(end - pet.x) < LOOKS_ROUND * pet.px;
    yield walk(isNear ? end : pet.x + sign(end - pet.x) * LOOKS_ROUND * pet.px * (0.4 + random() * 0.6));
    pet.turnTo(isLeft ? left - inside : right + inside);
    yield once(isNear ? 'measure' : 'snoop');
    if (random() < 0.5)
        yield once('look');
}

/** Beside one of its things, turned to it; far: px of the drawing. It ends with whether it is there. */
function* goTo(pet, kind, far) {
    const {x} = pet.care.spot(kind), {left, right} = groundAt(pet.surfaces, x) ?? {left: x, right: x};
    const room = at => abs(at - x) < far * pet.px - 1 ? far * pet.px - abs(at - x) : 0; // that it lacks there
    const [side] = [x - far * pet.px, x + far * pet.px].map(at => Math.min(right, Math.max(left, at)))
        .sort((a, b) => room(a) - room(b) || abs(a - pet.x) - abs(b - pet.x));
    pet.care.raise(kind);
    if (!(yield* reach(pet, side)) || pet.care.spot(kind).x !== x)
        return false;
    pet.turnTo(x);
    return true;
}

/** Up its tree, on that perch (petThings.js). */
function* ontoTree(pet, part) {
    pet.care.raise('tree');
    const perch = surfaces => surfaces.find(one => one.part === part), {left, right} = perch(pet.surfaces) ?? {};
    return left !== undefined && (yield* reach(pet, (left + right) / 2, perch));
}

// ---- The cardboard box ----

const isInBox = pet => Boolean(pet.care?.isInBox());

/** In it goes, unless it is; it ends with whether it is in there. */
function* intoBox(pet) {
    if (isInBox(pet))
        return true;
    if (!pet.care?.has('box') || !(yield* goTo(pet, 'box', AT_CARTON)))
        return false;
    yield once('snoop');
    yield once('aim');
    const {x, y} = pet.care.spot('box');
    yield leap(x, y, {high: OUT_OF});
    pet.care.shake();
    yield stay('sit', about(1));
    return isInBox(pet);
}

/** And out, where there is most room. */
function* outOfBox(pet) {
    const {x, y} = pet.care.spot('box'), {left, right} = groundAt(pet.surfaces, x) ?? {left: x, right: x};
    const side = right - x > x - left ? 1 : -1;
    yield leap(min(right, max(left, x + side * AT_CARTON * pet.px)), y, {high: OUT_OF});
    yield stay('crouch', 0.2);
}

const hasTree = pet => Boolean(pet.care?.has('tree'));
const isOnTree = pet => Boolean(pet.on?.part);

// ---- Toys and scratching ----

const isLying = (pet, {x, y}) => abs(landing(pet.surfaces, x, y).y - y) < 4 * pet.px;

/** Up to a toy, wherever that rolls; it ends with whether it can hit it. */
function* after(pet, toy) {
    for (let i = 0; i < 40 && pet.on && !toy.isHeld; i++) {
        const {px, on} = pet, under = landing(pet.surfaces, toy.x, toy.y), side = sign(pet.x - toy.x) || 1;
        if (!isLying(pet, toy)) {
            pet.turnTo(toy.x);
            yield stay('crouch', 0.15); // it is in the air
        } else if (isSame(on, under) || !under.rect && !under.part && on.y === under.y &&
            toy.x > on.left - TO_WALL * 2 * px && toy.x < on.right + TO_WALL * 2 * px) {
            const goal = min(on.right, max(on.left, toy.x + side * TO_TOY * px)), left = goal - pet.x;
            if (abs(left) < 2 * px || abs(toy.x - pet.x) < HITS * px && abs(goal - toy.x) < TO_TOY * px - 1)
                return true;
            yield walk(pet.x + sign(left) * min(abs(left), 55 * px), true);
        } else {
            const way = wayTo(on, under, from => ways(pet, from));
            if (!way)
                return false;
            yield* go(pet, way, CALLED);
        }
    }
    return false;
}

const canReach = (pet, toy) => {
    const under = landing(pet.surfaces, toy.x, toy.y);
    return isSame(pet.on, under) || Boolean(wayTo(pet.on, under, from => ways(pet, from)));
};

/** Whether there is a toy it can get to. */
export const canPlay = pet => Boolean(pet.on && pet.toys?.near.some(toy => canReach(pet, toy)));

/** The one that was thrown, or any that it can get to. */
function toyFor(pet) {
    const near = pet.on ? pet.toys?.near.filter(toy => canReach(pet, toy)) ?? [] : [], {thrown} = pet;
    pet.thrown = null;
    return thrown ?? oneOf(near);
}

/** From now on it is drawn with it: moves that end in the toy's kind. */
function hold(pet, toy) {
    pet.toys.take(toy);
    pet.toy = toy;
}

function letGo(pet, far, vx = 0) {
    pet.toys?.release(pet.toy, pet.x + pet.faces * far * pet.px, pet.y, vx);
    pet.toy = null;
}

/** The sides of windows that come down to where it is. */
const sidesOf = pet => walls(pet.on, pet.surfaces, pet.display, pet.px)
    .filter(({x, bottom}) => pet.on.y - bottom < 20 * pet.px && pet.surfaces.some(({rect}) =>
        rect && (rect.x === x || rect.x + rect.width === x)));

const canScratch = pet => Boolean(pet.on && (pet.on.rect || hasTree(pet) || sidesOf(pet).length));

/** The post of its tree, from the side where there is room; it ends with whether it did. */
function* atPost(pet) {
    pet.care.raise('tree');
    const post = pet.care.spot('tree').x + POST.x * pet.px;
    if (!(yield* reach(pet, post + (POST.half + TO_WALL) * pet.px)))
        return false;
    pet.turnTo(post);
    for (let i = 0; i < 4; i++)
        yield once('scratch');
    return true;
}

function* atBowl(pet, kind, steps) {
    if (!(yield* goTo(pet, kind, BOWL)) || !pet.mind.canUse(kind))
        return;
    yield* steps;
    pet.mind.use(kind);
    pet.care.sync();
    pet.tell();
    yield stay('sit', about(1.5));
    if (random() < 0.5)
        yield once('washpaw');
}

const PLANS = {
    * eat(pet) {
        yield* atBowl(pet, 'food', [once('eat'), once('eat'), once('eat')]);
    },
    * drink(pet) {
        yield* atBowl(pet, 'water', [stay('drink', 4.5)]);
    },
    /** In, a hole, and a moment of peace; out, and litter over it with one front paw, as cats do. */
    * toilet(pet) {
        const inside = step => ({...step, isInside: true});
        if (!(yield* goTo(pet, 'litter', TO_BOX)) || !pet.mind.canUse('litter'))
            return;
        const {care, px} = pet, {x, y} = care.spot('litter'), from = pet.x, side = sign(from - x) || 1;
        const spot = care.spotFor(side), floor = y - OVER.floor * px, hole = x + (spot - side * BEHIND) * px;
        const at = far => x + side * far * px, {left, right} = groundAt(pet.surfaces, from);
        const isFree = far => at(far) >= left - 1 && at(far) <= right + 1; // or there is no room to step or stand
        if (isFree(TO_BOX)) {
            yield over(at(TO_BOX - OVER.far), y, false);
            yield inside(walk(hole));
        } else {
            yield once('aim');
            yield leap(hole, floor);
        }
        pet.turnTo(at(-99)); // away from where it came in
        for (const move of ['sniff', 'dig', 'dig', 'dig', 'squat', 'squat'])
            yield inside(once(move));
        care.soil(spot);
        pet.tell();
        yield inside(stay('squat', 0.8));
        const canCover = isFree(AT_RIM);
        if (isFree(FROM_BOX + OVER.far)) {
            yield inside(walk(at(FROM_BOX)));
            yield over(at(FROM_BOX + OVER.far), y, true);
            yield walk(at(AT_RIM));
        } else if (canCover) {
            yield leap(at(AT_RIM), y);
        }
        if (canCover)
            pet.turnTo(x);
        for (const more of [0, 0.25, 0.25, 0.25, 0, 0.25, 0]) { // it has a sniff, and another when it seems done
            yield canCover ? once(more ? 'cover' : 'sniff') : inside(once('dig'));
            care.cover(more);
        }
        if (!canCover)
            yield leap(from, y);
        if (random() < 0.6) {
            pet.mind.goWild();
            pet.tell();
            pet.show('surprise');
            yield* PLANS.zoomies(pet);
        } else {
            yield stay('sit', about(2));
        }
    },
    /** After a toy, and bats it about. */
    * play(pet) {
        const toy = toyFor(pet);
        if (!toy)
            return;
        pet.turnTo(toy.x);
        yield stay('crouch', toy.isMoving ? 0.25 : about(1));
        for (let i = 0; i < 3 + floor(random() * 4); i++) {
            if (!(yield* after(pet, toy)))
                break;
            pet.turnTo(toy.x);
            yield once('batup');
            if (toy.isHeld || abs(toy.x - pet.x) > HITS * pet.px || !isLying(pet, toy))
                continue; // it rolled on
            pet.toys.push(toy, pet.faces * (90 + random() * 130) * pet.px, -(50 + random() * 130) * pet.px);
            yield once('bat');
            pet.mind.played(0.1);
        }
        pet.tell();
        yield stay('rest', about(2.5));
    },
    /** Onto a toy, over on its back with it, and both back feet at it. */
    * wrestle(pet) {
        const toy = toyFor(pet);
        if (!toy || !(yield* after(pet, toy)))
            return;
        pet.turnTo(toy.x);
        yield once('aim');
        if (toy.isHeld || !isLying(pet, toy) || abs(toy.x - pet.x) > 2 * HITS * pet.px)
            return; // it rolled away
        yield leap(min(pet.on.right, max(pet.on.left, toy.x)), pet.y, {high: 12});
        if (toy.isHeld)
            return;
        hold(pet, toy);
        for (let i = 0; i < 2 + floor(random() * 2); i++) {
            yield stay(`hug ${toy.kind}`, about(0.9));
            yield stay(`kick ${toy.kind}`, about(1.4));
        }
        yield stay(`hug ${toy.kind}`, about(1.6));
        letGo(pet, HITS, pet.faces * 60 * pet.px);
        pet.mind.played();
        pet.tell();
        yield stay('rest', about(2.5));
    },
    /** A toy, to where the pointer is: a present. */
    * bring(pet) {
        const toy = toyFor(pet);
        if (!toy || !(yield* after(pet, toy)) || toy.isHeld)
            return;
        yield walk(min(pet.on.right, max(pet.on.left, toy.x - sign(toy.x - pet.x) * PICKS * pet.px)));
        pet.turnTo(toy.x);
        if (toy.isHeld || !isLying(pet, toy) || abs(toy.x - pet.x) > 2 * HITS * pet.px)
            return;
        hold(pet, toy);
        yield once(`pick ${toy.kind}`);
        const [x] = pet.pointer, {left, right} = pet.on ?? {left: pet.x, right: pet.x}, room = PICKS * pet.px;
        const there = min(right - room, max(left + room, x - sign(x - pet.x) * room));
        if (right - left > 2 * room)
            yield {...walk(there), move: `carry ${toy.kind}`};
        pet.turnTo(x);
        yield once(`put ${toy.kind}`);
        letGo(pet, PICKS);
        pet.say('meow');
        yield once('meow');
        pet.show('heart');
        pet.mind.played();
        pet.tell();
        yield stay('sit', about(3));
    },
    /** Apps on the dock: it taps them, and they jiggle. Now and then it jumps on one. */
    * icons(pet) {
        const isDock = surfaces => surfaces.find(one => one.isDock);
        let last = null;
        for (let i = 0; i < 2 + floor(random() * 3); i++) {
            const {left, right} = isDock(pet.surfaces) ?? {left: 0, right: 0};
            const [icon] = pet.icons.filter(one => one.icon !== last && one.x > left && one.x < right)
                .sort((a, b) => abs(a.x - pet.x) - abs(b.x - pet.x)).slice(0, 3).sort(() => random() - 0.5);
            if (!icon)
                break;
            last = icon.icon;
            const far = ICON * pet.px, side = pet.x < icon.x && icon.x - far > left || icon.x + far > right ? -1 : 1;
            if (!(yield* reach(pet, icon.x + side * far, isDock)))
                break;
            pet.isBeforeDock = true;
            pet.turnTo(icon.x);
            yield stay('crouch', about(0.7));
            do {
                yield once('tapup');
                pet.jiggle(icon);
                yield once('tap');
            } while (random() < TAP);
            if (random() < 0.35) {
                yield once('aim');
                yield leap(icon.x, pet.y, {high: 20});
                pet.jiggle(icon);
                yield stay('crouch', about(0.8));
            }
            pet.mind.played(0.08);
        }
        pet.tell();
        yield stay('sit', about(2));
    },
    /** The ball on its tree: a sniff at it from up there, a tap; and then from below, with a jump. */
    * ball(pet) {
        if (!hasTree(pet))
            return;
        pet.care.raise('tree');
        const {x} = pet.care.spot('tree'), at = x + BALL.x * pet.px, {ball} = pet.care;
        const knock = (hard = 1) => ball.knock((sign(at - pet.x) || 1) * SWINGS * hard);
        if (!(yield* reach(pet, at + AT_BALL * pet.px, surfaces => surfaces.find(one => one.part === 'middle'))))
            return;
        pet.turnTo(at);
        yield once('snoop');
        knock(0.25); // with its nose
        yield stay('crouch', about(1));
        for (let i = 0; i < 1 + floor(random() * 3); i++) {
            yield once('batup');
            knock();
            yield once('bat');
        }
        pet.mind.played(0.1);
        const side = random() < 0.5 ? 1 : -1;
        if (random() < 0.8 && (yield* reach(pet, at + side * UNDER_BALL * pet.px))) {
            pet.turnTo(at);
            for (let i = 0; i < 2 + floor(random() * 3); i++) {
                yield stay('crouch', about(0.6));
                yield {...leap(pet.x, pet.y, {high: BALL.high - 27}), move: 'swipe', hits: knock};
            }
            pet.mind.played(0.2);
        }
        pet.tell();
        yield stay('sit', about(2.5)); // it still swings
    },
    /** Into its cardboard box, to play in there. */
    * box(pet) {
        const wasIn = isInBox(pet);
        if (!(yield* intoBox(pet)))
            return;
        if (wasIn || random() < 0.7)
            yield* PLANS.peep(pet);
        if (random() < 0.5)
            yield* PLANS.rummage(pet);
    },
    /** Peekaboo. */
    * peep(pet) {
        yield once('peep');
        pet.mind.played(0.05);
        yield stay('sit', about(1.5));
    },
    * rummage(pet) {
        for (let i = 0; i < 2; i++) {
            pet.care.shake();
            yield once('rummage');
        }
        pet.mind.played(0.05);
        yield stay('sit', about(1.5));
    },
    * unbox(pet) {
        yield* outOfBox(pet);
        yield once('stretch');
    },
    /** Up its tree, to look about from there. */
    * perch(pet) {
        if (!hasTree(pet) || !(yield* ontoTree(pet, random() < 0.7 ? 'top' : 'middle')))
            return;
        yield stay('sit', about(3));
        yield once('look');
        yield stay('rest', about(9));
    },
    /** Its post, the side of a window, or the window it is on. */
    * scratch(pet) {
        const sides = pet.on ? sidesOf(pet) : [];
        if (hasTree(pet) && random() < (sides.length || pet.on?.rect ? 0.4 : 1)) {
            yield* atPost(pet);
        } else if (sides.length) {
            const {x, faces} = oneOf(sides);
            yield walk(x - faces * TO_WALL * pet.px);
            pet.turnTo(x);
            for (let i = 0; i < 4; i++) {
                yield once('scratch');
                if (i % 2)
                    pet.mark(TO_WALL + 8, 28);
            }
        } else if (pet.on?.rect) {
            for (let i = 0; i < 4; i++) {
                yield once('claw');
                if (i % 2)
                    pet.mark(12, -10);
            }
        }
        yield stay('sit', about(1.5));
    },
    /** Beside what is empty, or dirty, until someone sees to it. */
    * ask(pet) {
        const {missing} = pet.mind;
        if (!missing)
            return;
        yield* goTo(pet, missing, missing === 'litter' ? BESIDE_BOX : BOWL);
        for (let i = 0; i < 4 && pet.mind.missing === missing; i++) {
            pet.show(missing);
            pet.say('plead');
            yield once(i ? 'ask' : 'meow');
        }
        yield stay('sit', about(2));
    },
    * sit() {
        for (let i = 0; i < 3; i++) {
            yield stay('sit', about(2.5));
            yield once('blink');
        }
    },
    * look() {
        yield once('look');
        yield stay('sit', about(1.5));
    },
    * wash() {
        yield stay('sit', 0.6);
        const first = floor(random() * WASHES.length);
        for (let i = 0; i < 2 + floor(random() * 2); i++) {
            const move = WASHES[(first + i) % WASHES.length];
            yield once(move);
            yield once(move);
            yield stay('sit', 0.4);
        }
        yield stay('sit', about(1.5));
    },
    * rest() {
        yield stay('rest', about(12));
    },
    * stretch() {
        yield once('stretch');
    },
    * sleep(pet) {
        if (pet.canMove && !isOnTree(pet) && !isInBox(pet)) {
            if (pet.care?.has('box') && random() < (hasTree(pet) ? 0.4 : 0.75))
                yield* intoBox(pet);
            else if (hasTree(pet) && random() < 0.75)
                yield* ontoTree(pet, 'top');
        }
        yield stay(isInBox(pet) ? 'sit' : 'rest', 2);
        while (pet.mind.energy < 0.95 && !pet.mind.isKeptAwake)
            yield* asleep(pet);
        if (isInBox(pet)) {
            yield once('blink');
            yield* outOfBox(pet);
        }
        yield once('stretch');
        if (pet.canMove && hasTree(pet) && random() < 0.6)
            yield* atPost(pet); // as cats do when they wake up
    },
    /** To somewhere else on what it is on, now and then over to what is beside it. */
    /** Something filled the screen meanwhile (pets.js). */
    * wake(pet) {
        yield stay(isInBox(pet) ? 'doze' : 'curl', about(1.5));
        yield once('blink');
        if (!isInBox(pet))
            yield once('stretch');
        yield stay('sit', about(2));
    },
    * stroll(pet) {
        const beside = ways(pet).filter(({to, jump: over}) => over && !to.part);
        if (beside.length && random() < 0.4)
            yield* go(pet, oneOf(beside));
        const {left, right} = pet.on ?? {left: pet.x, right: pet.x}, far = FAR * pet.px;
        const [from, to] = [max(left, pet.x - far), min(right, pet.x + far)];
        const there = from + random() * (to - from);
        yield walk(abs(there - pet.x) > NEAR * pet.px ? there : pet.x - from > to - pet.x ? from : to);
        yield stay('sit', about(1.5));
    },
    /** To another window, to see what it is like there; and on to the next. */
    * explore(pet) {
        if (pet.on?.rect)
            pet.note(pet.on);
        for (let i = 0; i < 4; i++) {
            const news = others(pet), [goal] = news;
            if (!goal || i && pet.knows(goal) && random() < 0.7)
                break;
            const {id} = goal.rect, inside = 16 * pet.px, onIt = pet.on?.rect;
            pet.turnTo((goal.left + goal.right) / 2);
            if (!pet.knows(goal))
                pet.say('trill');
            yield once(onIt ? 'snoop' : 'look');
            const x = min(goal.right - inside, max(goal.left + inside, pet.x + (random() - 0.5) * FAR * pet.px));
            yield* reach(pet, x, surfaces => surfaces.find(one => one.rect?.id === id), CALLED);
            if (pet.on?.rect?.id !== id) {
                pet.note(goal); // it can't get there after all
                break;
            }
            yield* inspect(pet);
        }
        yield stay('sit', about(3));
    },
    * down(pet) {
        const lower = ways(pet).filter(way => way.jump && way.to.y > pet.y);
        if (lower.length)
            yield* go(pet, oneOf(lower));
    },
    /** The pointer, that is. */
    * hunt(pet) {
        const [x] = pet.pointer;
        if (!pet.on || abs(x - pet.x) > 2 * FAR * pet.px) {
            yield* PLANS.look();
            return;
        }
        pet.turnTo(x);
        yield stay('crouch', about(1.2));
        yield walk(pet.pointer[0] - sign(pet.pointer[0] - pet.x) * NEAR * pet.px, true);
        const [nowX, nowY] = pet.pointer;
        if (pet.y - nowY < REACH * pet.px && pet.y > nowY && pet.on) {
            yield leap(min(pet.on.right, max(pet.on.left, nowX)), pet.y);
            pet.mind.played();
        }
        yield stay('sit', about(2));
    },
    * zoomies(pet) {
        let last = null, side = pet.on && pet.x - pet.on.left > pet.on.right - pet.x ? -1 : 1;
        for (let i = 0; i < 7 && pet.on; i++) {
            const far = 2 * FAR * pet.px, over = ways(pet).filter(way => way.jump && abs(way.jump.from - pet.x) < far);
            const near = walls(pet.on, pet.surfaces, pet.display, pet.px)
                .filter(({x}) => x !== last && abs(x - pet.x) < far);
            last = null;
            if (near.length && random() < 0.8) {
                const one = oneOf(near);
                yield* offWall(pet, one);
                [last, side] = [one.x, -one.faces];
            } else if (over.length && random() < 0.6) {
                yield* go(pet, oneOf(over), WILD);
            } else {
                yield walk(min(pet.on.right, max(pet.on.left, pet.x + side * FAR * pet.px)), true, FASTER);
                side = -side;
            }
        }
        pet.mind.played();
        yield stay('rest', about(3));
    },
    /** It was called: over whatever is on the way, and off a window's end if need be. */
    * come(pet) {
        const {x, width} = pet.display, edge = NEAR * pet.px;
        const aim = min(x + width - edge, max(x + edge, pet.pointer[0]));
        const left = to => max(0, to.left - aim, aim - to.right);
        pet.isCalled = true;
        for (let i = 0; i < 6 && pet.on && left(pet.on); i++) {
            const [way] = ways(pet).filter(({to, jump: over}) => over && left(to) < left(pet.on))
                .sort((a, b) => left(a.to) - left(b.to));
            if (way)
                yield* go(pet, way, CALLED);
            else if (pet.on.rect)
                yield walk(aim, true); // it drops, and comes on from there
            else
                break;
        }
        pet.isCalled = false;
        if (pet.on)
            yield walk(min(pet.on.right, max(pet.on.left, aim)), true);
        pet.say('mew', true);
        yield once('meow');
        yield stay('sit', 4);
    },
    /** Its own tail; until it has it, and falls over. */
    * chase(pet) {
        yield once('look');
        for (let i = 0; i < 3 + floor(random() * 4); i++)
            yield once('chase');
        yield once('flop');
        pet.mind.played();
        yield stay('chew', about(3.5));
        yield stay('rest', about(2));
    },
    /** What petting it leads to. */
    * enjoy() {
        yield stay('enjoy', 1.8);
        yield stay('sit', about(2));
    },
    * warn() {
        yield stay('warn', 1.8);
        yield stay('sit', 1);
    },
    * angry(pet) {
        pet.show('cross');
        yield stay('cross', 3);
        yield* PLANS.stroll(pet);
    },
    * swat(pet) {
        pet.show('cross');
        yield once('swat');
        yield stay('cross', 2.5);
    },
    * drop(pet) {
        yield fall();
        yield once('land');
        if (pet.isCalled)
            yield* planFor(pet, 'come');
        yield stay('sit', about(1.5));
    },
};

/** The steps of one of them. If that isn't for in its box, it first gets out. */
export function planFor(pet, name) {
    const plan = PLANS[name](pet);
    return !pet.canMove || !isInBox(pet) || AT_HOME.has(name) ? plan : (function* () {
        yield* outOfBox(pet);
        yield* plan;
    })();
}

/** What it could do now; on which it chooses (petMind.js). */
export function possible(pet) {
    const still = ['sit', 'look', 'wash', 'rest', 'sleep'];
    if (!pet.canMove)
        return still;
    const {mind, care} = pet, needs = !care || !mind.hasNeeds ? [] : [['eat', 'food'], ['drink', 'water'], ['toilet', 'litter']]
        .filter(([, kind]) => mind.wants(kind)).map(([plan]) => plan);
    if (care && mind.missing)
        needs.push('ask');
    if (isInBox(pet))
        return ['sit', 'look', 'wash', 'sleep', 'peep', 'rummage', 'unbox', ...needs];
    const all = ways(pet), moving = ['stretch', 'stroll', 'hunt', 'zoomies', 'chase'];
    if (others(pet).length)
        moving.push('explore');
    if (pet.icons.length && pet.surfaces.some(one => one.isDock))
        moving.push('icons');
    if (all.some(way => way.jump && way.to.y > pet.y))
        moving.push('down');
    if (canPlay(pet))
        moving.push('play', 'wrestle', 'bring');
    if (hasTree(pet))
        moving.push('ball', ...isOnTree(pet) ? [] : ['perch']);
    if (care?.has('box'))
        moving.push('box');
    if (canScratch(pet))
        moving.push('scratch');
    return [...still, ...moving, ...needs];
}
