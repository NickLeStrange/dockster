// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pet without a screen: its pictures, what goes on in its head, and what it can stand on.

import {isStill, move} from '../dockster@nicklestrange.github.io/shared/petToy.js';
import {BALL, drawBall, drawFront, drawFumes, drawMarks, drawThing, drawToy, RIM, FULL, FUME_FRAMES} from '../dockster@nicklestrange.github.io/shared/petThings.js';
import System from 'system';

import {COATS} from '../dockster@nicklestrange.github.io/shared/petCoats.js';
import {canCling, jump, landing, standingOn, surfacesOf, wall, walls} from '../dockster@nicklestrange.github.io/shared/petGround.js';
import {PetMind} from '../dockster@nicklestrange.github.io/shared/petMind.js';
import {drawPet, FEET, HEIGHT, WIDTH} from '../dockster@nicklestrange.github.io/shared/petModel.js';
import {between, climbed, MOVES, RUNS, SLEEPS, turning, WALKS, highOver, OVER} from '../dockster@nicklestrange.github.io/shared/petPoses.js';
import {drawSign, SIGNS} from '../dockster@nicklestrange.github.io/shared/petSigns.js';

let failed = 0;
function check(name, ok, seen = '') {
    failed += !ok;
    print(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(seen));
}

// ---- Its pictures ----
const cut = [], small = [], sunk = [];
const IN_AIR = ['hesitate', 'slide', 'dive', 'held', 'tap']; // the edge of a window, or in the air
for (const [move, [, poses]] of Object.entries(MOVES)) {
    poses.forEach((pose, i) => {
        const bytes = drawPet(COATS.ginger, pose), on = (x, y) => bytes[(y * WIDTH + x) * 4 + 3] > 0;
        const rows = [...Array(HEIGHT).keys()], columns = [...Array(WIDTH).keys()];
        if (columns.some(x => on(x, 0) || on(x, HEIGHT - 1)) || rows.some(y => on(0, y) || on(WIDTH - 1, y)))
            cut.push(`${move} ${i}`);
        if (!IN_AIR.includes(move) && rows.some(y => y >= FEET + 5 && columns.some(x => on(x, y))))
            sunk.push(`${move} ${i}`);
        if (!pose.isCut && columns.reduce((sum, x) => sum + rows.filter(y => on(x, y)).length, 0) < 480)
            small.push(`${move} ${i}`);
    });
}
check('no picture is cut off', !cut.length, cut);
check('none sinks into what it is on', !sunk.length, sunk);
check('and each has a whole cat', !small.length, small);
const seen = Object.values(COATS).map(coat => drawPet(coat, MOVES.sit[1][0]).join());
check('every coat looks different', new Set(seen).size === seen.length);
const one = drawPet(COATS.tuxedo, MOVES.walk[1][2]), other = drawPet(COATS.tuxedo, MOVES.walk[1][2], true);
check('it can face both ways', one.join() !== other.join());
check('the signs have as many pixels as they say', Object.keys(SIGNS).every(name => {
    const {width, height, bytes} = drawSign(name);
    return bytes.length === width * height * 4;
}));

const [climbMs, climbs] = MOVES.climb, paws = climbs.map(({legs}, i) =>
    legs.map(({to: [x, y]}) => ({holds: x > -2.2, y: y + climbed((i + 0.5) * climbMs / 1000)})));
const slips = paws.slice(1).flatMap((now, i) => now.filter((paw, k) => paw.holds && paws[i][k].holds &&
    Math.abs(paw.y - paws[i][k].y) > 0.6));
check('climbing, a paw that holds on stays where it is', !slips.length, slips);
check('and at least two always do', paws.every(four => four.filter(paw => paw.holds).length > 1));

const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b), last = move => MOVES[move][1].at(-1);
check('it jumps from where it slid to, and lands as it fell', alike(last('slide'), MOVES.dive[1][0]) && alike(last('dive'), MOVES.land[1][0]));
check('it sleeps in three ways', SLEEPS.length === 3 && SLEEPS.every(move => MOVES[move]));

const bubbles = move => MOVES[move][1].map(({bubble}) => bubble).filter(Boolean);
check('a bubble at its nose, but not when that is tucked in', !bubbles('curl').length && bubbles('back').length &&
    bubbles('loaf').some(({hasPopped}) => hasPopped));

for (const [move, speed] of [['walk', WALKS], ['run', RUNS]]) {
    const [ms, poses] = MOVES[move], feet = poses.map(({legs}) => legs.map(({to}) => to)), wrong = [];
    feet.forEach((now, i) => now.forEach(([x, y], k) => {
        const [nextX, nextY] = feet[(i + 1) % feet.length][k];
        if (y < 2.3 && nextY < 2.3 && Math.abs(x - nextX - speed * ms / 1000) > 0.1 || y > 4 && nextY > 4 && nextX <= x)
            wrong.push(`${i} ${k}`);
    }));
    check(`${move}: a paw on the ground stays there, and one in the air goes forward`, !wrong.length, wrong);
}
const all = Object.entries(MOVES).map(([move, [, [pose]]]) => [move, pose]), odd = [];
const isRight = value => typeof value === 'object' && value ? Object.values(value).every(isRight) : value !== undefined && !Number.isNaN(value);
all.forEach(([a, from]) => all.forEach(([b, to]) => {
    if (![between(from, to, 0.5), turning(from, to, 0.4).pose].every(isRight))
        odd.push(`${a} ${b}`);
}));
check('from every move it gets into every other', !odd.length, odd);

// ---- Its head ----
const always = n => () => n, mind = (nature, random = 0.5) => Object.assign(new PetMind(always(random)), {nature});
const strokes = (pet, where, most = 60) => {
    const answers = [];
    while (answers.length < most && !['zoomies', 'angry'].includes(answers.at(-1)))
        answers.push(pet.pet(where));
    return answers;
};
const playful = strokes(mind('playful'), 'ears'), grumpy = strokes(mind('grumpy'), 'ears');
check('petting: it enjoys that, then warns, and then has the zoomies', playful[0] === 'enjoy' && playful.at(-2) === 'warn' && playful.at(-1) === 'zoomies', playful);
check('a grumpy one gets angry, and sooner', grumpy.at(-1) === 'angry' && grumpy.length < playful.length, grumpy);
check('a calm one can be petted for longer', strokes(mind('calm'), 'ears').length > playful.length);
check('it likes its ears more than pats on its behind', strokes(mind('playful'), 'rump').length < playful.length);
const cross = mind('grumpy');
strokes(cross, 'back');
check('angry, it swats', cross.mood === 'angry' && cross.pet('ears') === 'swat');
const angrier = mind('grumpy');
strokes(angrier, 'back');
const after = [1, 2, 3, 4].map(() => angrier.pet('back'));
check('petted on and on it swats three times, and then it has the zoomies', after.join() === 'swat,swat,swat,zoomies' &&
    angrier.mood === 'zoomies', after);
cross.live(60);
check('but not for ever', cross.mood !== 'angry', cross.mood);
const slow = mind('playful');
const answers = [...Array(40)].map(() => {
    slow.live(8);
    return slow.pet('ears');
});
check('now and then a stroke is always welcome', answers.every(answer => answer === 'enjoy'), answers);
const left = Object.assign(mind('playful'), {hasNeeds: false});
left.live(12 * 60);
check('left alone it is bored', left.mood === 'bored', left.mood);
left.fun = 0.9;
left.live(25 * 60);
check('and later sad or sleepy', ['sad', 'sleepy'].includes(left.mood), left.mood);
left.live(8 * 60, {isAsleep: true});
check('sleep helps', left.energy > 0.95, left.energy);
const can = ['sit', 'look', 'sleep', 'hunt', 'zoomies', 'stroll'];
const chosen = pet => [...Array(200).keys()].map(i => Object.assign(pet, {_random: always(i / 200)}).choose(can));
const count = (pet, what) => chosen(pet).filter(name => name === what).length;
check('tired, it mostly sleeps', count(Object.assign(mind('playful'), {energy: 0.05}), 'sleep') > 150);
check('bored, it hunts more', count(Object.assign(mind('playful'), {fun: 0.1}), 'hunt') > count(Object.assign(mind('playful'), {fun: 0.9}), 'hunt'));
check('it only does what it can', chosen(mind('calm')).every(name => can.includes(name)));

// ---- What it needs ----
const kept = (values, supplies = {}) => {
    const pet = Object.assign(mind('playful'), {fun: 0.9, love: 0.9, energy: 0.9, relief: 0.9, food: 0.9, water: 0.9, ...values});
    Object.assign(pet.supplies, supplies);
    return pet;
};
check('hungry, hangry, thirsty, and in need of a clean box', [{food: 0.2}, {food: 0.05}, {water: 0.2}, {relief: 0.2}]
    .map(values => kept(values).mood).join() === 'hungry,hangry,thirsty,desperate');
check('what is worst comes first', kept({food: 0.2, water: 0.1}).mood === 'thirsty');
check('without needs none of that', Object.assign(kept({food: 0}), {hasNeeds: false}).mood !== 'hangry');
const hangry = strokes(kept({food: 0.05}), 'ears');
check('hangry it has enough sooner, and gets angry', hangry.at(-1) === 'angry' && hangry.length < playful.length, hangry);
const eats = kept({food: 0.2, relief: 0.6});
check('it wants its bowl, not one that is empty', eats.wants('food') && !eats.wants('water') && !kept({food: 0.2}, {food: 0}).wants('food'));
eats.use('food');
check('a meal: less in the bowl, more in the cat, and that has to go somewhere', eats.supplies.food === FULL - 1 && eats.food > 0.75 &&
    eats.relief < 0.25 && eats.wants('litter') && eats.mood === 'happy', eats.state);
eats.use('litter');
check('and it did', eats.supplies.litter === 1 && eats.relief === 1 && eats.needsTending('litter'));
check('it asks for what is empty or dirty', kept({food: 0.2}, {food: 0}).missing === 'food' && kept({relief: 0.1}, {litter: FULL}).missing === 'litter' &&
    kept({food: 0.2}).missing === null);
eats.tend('litter');
eats.tend('food');
check('filled and cleaned', eats.supplies.litter === 0 && eats.supplies.food === FULL);
const again = mind('calm');
again.state = JSON.parse(JSON.stringify(eats.state));
check('it is all kept', JSON.stringify(again.state) === JSON.stringify(eats.state));
again.state = {food: 7, bowl: -3, drink: 1.4, dirt: NaN};
check('and never more than there can be', again.food === 1 && again.supplies.food === 0 && again.supplies.water === 1 && again.supplies.litter === 0);
const day = kept({});
day.live(3 * 3600, {isStuck: true});
check('where it can’t walk it does without', day.food === 0.9 && day.mood !== 'hangry');
day.live(3 * 3600);
check('after three hours it is hangry', day.food === 0 && ['hangry', 'thirsty'].includes(day.mood), day.mood);
const drawn = ['food', 'water', 'litter'].map(kind => [0, 1, 2, 3].map(level => drawThing(kind, level).bytes.join()));
check('a bowl and the box look different for how full they are', drawn.every(levels => new Set(levels).size === 4));
const smells = level => [...Array(FUME_FRAMES).keys()].map(i => drawFumes([11, -11, 0].slice(0, level), i).bytes);
check('only a dirty box has fumes, and they move', smells(0)[0].every(v => !v) && new Set(smells(1).map(b => b.join())).size > FUME_FRAMES / 2);
const brown = covered => {
    const {bytes} = drawThing('litter', 1, [{x: 11, covered}]), clean = drawThing('litter', 0).bytes;
    return clean.filter((v, i) => i % 4 === 0 && bytes[i] < 165 && bytes[i] !== v).length;
};
const hidden = [0, 0.25, 0.5, 0.75, 1].map(brown);
check('litter covers it bit by bit', hidden[0] > 30 && hidden.every((n, i) => !i || n < hidden[i - 1]) && hidden[4] === 0, hidden);
for (const [move, isOut] of [['stepin', false], ['stepout', true]]) {
    const poses = MOVES[move][1], world = poses.map(({legs}, i) => legs.map(({to: [x, y]}) =>
        [x + OVER.far * i / poses.length, y + highOver(i / poses.length, isOut)])), through = [], slides = [];
    world.forEach((feet, i) => feet.forEach(([x, y], k) => {
        if (Math.abs(x - OVER.rim) < 1.5 && y < 12)
            through.push([i, k, x, y]);
        const [nextX, nextY] = world[i + 1]?.[k] ?? [x, y];
        if (y < 2 && nextY < 2 && Math.abs(nextX - x) > 0.6)
            slides.push([i, k, x, nextX]);
    }));
    check(`${move}: every foot goes over the rim, not through it, and none slides`, !through.length && !slides.length,
        [through.slice(0, 4), slides.slice(0, 4)]);
}
for (const kind of ['litter', 'box']) {
    const front = drawFront(kind), whole = drawThing(kind, 0);
    check(`the front of the ${kind} lies exactly over it`, front.width === whole.width && front.height === whole.height &&
        front.bytes.every((v, i) => !front.bytes[i - i % 4 + 3] || v === whole.bytes[i]));
}
const reddest = angle => { // where the ball is: [x, y]
    const {width, bytes} = drawBall(angle), spots = [];
    for (let i = 0; i < bytes.length; i += 4) {
        if (bytes[i] > 130 && bytes[i + 1] < 100)
            spots.push([i / 4 % width - (width - 1) / 2, Math.floor(i / 4 / width)]);
    }
    return [0, 1].map(k => spots.reduce((sum, one) => sum + one[k], 0) / spots.length);
};
check('the ball hangs, and swings to both sides', Math.abs(reddest(0)[0]) < 1 && Math.abs(reddest(0)[1] - BALL.string) < 1 &&
    reddest(1)[0] > 7 && reddest(-1)[0] < -7 && reddest(1)[1] < 9, [reddest(0), reddest(1), reddest(-1)]);
check('it can hide in its box', drawPet(COATS.calico, MOVES.peep[1][12], false).filter((v, i) => i % 4 === 3 && v && i / 4 < (FEET - RIM - 4) * WIDTH).length === 0);
const lit = b => b.filter((v, i) => i % 4 === 3 && v).length;
check('the dirtier the more', lit(smells(1)[0]) < lit(smells(2)[0]) && lit(smells(2)[0]) < lit(smells(3)[0]));

// ---- Its toys ----
{
    const view = {x: 0, y: 0, width: 1600, height: 1000}, window = {x: 400, y: 500, width: 400, height: 300};
    const list = surfacesOf({display: view, floor: 1000, dock: {x: 600, y: 930, width: 400}, windows: [window], px: 2});
    const toy = values => ({x: 100, y: 1000, vx: 0, vy: 0, half: 6, angle: 0, ...values});
    const roll = (one, seconds = 12) => {
        const path = [];
        for (let i = 0; i < seconds * 60 && !isStill(one, list, 2); i++) {
            move(one, 1 / 60, list, view, 2);
            path.push([one.x, one.y]);
        }
        return path;
    };
    const falls = toy({x: 200, y: 300}), path = roll(falls);
    const ups = path.filter(([, y], i) => i > 1 && y > path[i - 1][1] - 0.001 === false && path[i - 1][1] >= path[i - 2][1]).length;
    check('a toy falls, bounces a few times and lies still', falls.y === 1000 && isStill(falls, list, 2) && ups > 1 && ups < 12, [falls, ups]);
    const rolls = toy({vx: 200});
    roll(rolls);
    check('pushed, it rolls, turns and comes to rest', rolls.x > 160 && rolls.x < 340 && rolls.angle > 3 && !rolls.vx, rolls);
    const hits = toy({x: 480, vx: 600}), there = roll(hits);
    check('it bounces back off the dock’s side', Math.max(...there.map(([x]) => x)) <= 600 && hits.x < 590 && hits.y === 1000, hits);
    const left = toy({x: 60, vx: -900});
    check('and off the screen’s', Math.min(...roll(left).map(([x]) => x)) >= 12 && left.x > 12, left);
    const off = toy({x: 700, y: 500, vx: 250}), way = roll(off);
    check('it rolls off a window, onto the dock', way.some(([x, y]) => y === 930 && x > 800) && way.some(([, y]) => y > 600 && y < 900), off);
    const lost = [];
    for (let i = 0; i < 300; i++) {
        const any = toy({x: 12 + i * 5.2, y: 50 + (i * 97) % 950, vx: Math.sin(i) * 3000, vy: Math.cos(i * 7) * 3000});
        const all = roll(any, 25);
        if (!isStill(any, list, 2) || all.some(([x, y]) => !(x >= 12 && x <= 1588 && y <= 1000)))
            lost.push([i, any]);
    }
    check('however it is thrown it stays on the screen, and comes to rest', !lost.length, lost.slice(0, 3));
    const same = [0, 1].map(turn => drawToy('yarn', turn, 1).bytes.join());
    check('the ball looks different as it rolls, the mouse as it turns', same[0] !== same[1] && drawToy('mouse', 0, 1).bytes.join() !== drawToy('mouse', 0, -1).bytes.join());
    check('all of what it scratches shows', drawMarks().bytes.some(v => v) && drawThing('tree', 0).bytes.some(v => v));
}
const keen = nature => Object.assign(mind(nature, 0.5), {fun: 0.5, food: 0.9, water: 0.9, relief: 0.9});
check('a playful one goes after a toy, a grumpy one doesn’t feel like it', keen('playful').wouldPlay() && !keen('grumpy').wouldPlay());

// ---- What it stands on ----
const display = {x: 0, y: 0, width: 1600, height: 1000}, px = 2, floor = 1000;
const low = {x: 200, y: 600, width: 600, height: 400}, high = {x: 500, y: 300, width: 500, height: 500};
const dock = {x: 500, y: 930, width: 600, height: 60};
const at = (surfaces, rect) => surfaces.filter(s => s.rect === rect).map(s => [s.y, s.left, s.right]);
let ground = surfacesOf({display, floor, dock, windows: [low, high], px});
check('a window’s edge, as far as no other covers it', at(ground, low).join() === '600,200,500', at(ground, low));
check('the one in front all of it', at(ground, high).join() === '300,500,1000', at(ground, high));
check('the dock, and the floor beside it', at(ground, null).join(';') === '930,500,1100;1000,36,464;1000,1136,1564', at(ground, null));
const ended = {...dock, before: 50, after: 40, beside: [100, 60]};
check('not behind what stands at the ends of the dock', at(surfacesOf({display, floor, dock: ended, px}), null).join(';') ===
    '930,586,1024;1000,36,364;1000,1196,1564', at(surfacesOf({display, floor, dock: ended, px}), null));
check('nothing where its head would be off the screen', !at(surfacesOf({display, floor, windows: [{x: 0, y: 30, width: 900, height: 600}], px}), undefined).length &&
    surfacesOf({display, floor, windows: [{x: 0, y: 30, width: 900, height: 600}], px}).length === 1);
check('it falls on the first thing below', landing(ground, 600, 100).y === 300 && landing(ground, 600, 310).y === 930);
check('and on the dock when that comes up under it', landing(ground, 600, 1000).y === 930);
check('it stands where it is, not over an end', standingOn(ground, 250, 601)?.rect === low && !standingOn(ground, 190, 600));
ground = surfacesOf({display, floor, windows: [low, high], px});
const [base] = ground.filter(s => !s.rect), [onLow] = ground.filter(s => s.rect === low);
check('too high to jump: it climbs the side it can reach', !jump(base, onLow, 900, px) && wall(base, onLow, display, px)?.x === 200, wall(base, onLow, display, px));
const down = jump(onLow, base, 260, px);
check('down again, over the end', down?.from > 200 && down.from < 220 && down.to < 200, down);
const behind = {y: 400, left: 200, right: 1200, rect: {id: 1}}, before = {y: 600, left: 500, right: 800, rect: {id: 2}};
check('down onto a window that is before the one it is on', jump(behind, before, 600, px)?.to === 600 &&
    !jump(behind, {...before, rect: null}, 600, px), jump(behind, before, 600, px));
check('no climbing where there is no room beside a window', !wall(base, surfacesOf({display, floor, windows: [{x: 0, y: 500, width: 1600, height: 500}], px}).find(s => s.rect), display, px));

// Windows one behind another: `tall` shows over the one in front.
const tall = {x: 300, y: 200, width: 700, height: 700}, front = {x: 100, y: 500, width: 1200, height: 500};
const layered = surfacesOf({display, floor, windows: [tall, front], px}), ofWindow = rect => layered.find(s => s.rect === rect);
const [bottomOf] = layered.filter(s => !s.rect);
check('it doesn’t climb a side that is behind another window', ofWindow(tall) && !wall(bottomOf, ofWindow(tall), display, px) &&
    !walls(bottomOf, layered, display, px).some(({x}) => x === 300 || x === 1000), wall(bottomOf, ofWindow(tall), display, px));
const over = wall(ofWindow(front), ofWindow(tall), display, px);
check('but from the one in front up what shows of it', over?.x === 300 && over.bottom === 500, over);
check('it holds on only where the side shows', canCling(layered, 300, 400) && !canCling(layered, 300, 700) && !canCling(layered, 310, 400));
const beside = surfacesOf({display, floor, windows: [tall, {x: 0, y: 100, width: 299, height: 900}], px});
check('nor where it would hang over the window in front', beside.find(s => s.rect === tall).sides.join() === '200,900', beside.find(s => s.rect === tall));
const sides = walls(base, ground, display, px);
check('it can kick itself off the sides of a window and of the display', [display.x + 1, 200, display.x + display.width - 1]
    .every(x => sides.some(side => side.x === x)), sides);
System.exit(failed ? 1 : 0);
