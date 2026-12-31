// SPDX-License-Identifier: GPL-2.0-or-later
//
// Mind maps: changing them, what a file may say, and that no two topics are ever on top of each other.

import GLib from 'gi://GLib';
import System from 'system';

const load = name => import(`file://${GLib.get_current_dir()}/dockster@nicklestrange.github.io/shared/${name}.js`);
const M = await load('mindMap');
const {layOut} = await load('mindLayout');
let failed = 0;
const check = (what, is, wanted = true) => {
    const ok = JSON.stringify(is) === JSON.stringify(wanted);
    failed += !ok;
    print(ok ? `ok   ${what}` : `FAIL ${what}: ${JSON.stringify(is)}, not ${JSON.stringify(wanted)}`);
};
const shape = topic => topic.children.length ? `${topic.text}(${topic.children.map(shape).join(' ')})` : topic.text;

const map = M.newMap('trip'), {root} = map;
const [food, route] = ['food', 'route'].map(text => M.addTopic(map, root, M.newTopic(text)));
const [bread, tea] = ['bread', 'tea'].map(text => M.addTopic(map, food, M.newTopic(text)));
const ship = M.addTopic(map, route, M.newTopic('ship'));
check('topics under topics', shape(root), 'trip(food(bread tea) route(ship))');
check('each branch has a colour of its own', food.colour !== route.colour && !bread.colour);
check('one in between', shape(M.addTopic(map, food, M.newTopic('jam'), 1) && root), 'trip(food(bread jam tea) route(ship))');
check('not under itself', [M.moveTopic(map, food.id, bread.id), M.moveTopic(map, root.id, food.id), M.moveTopic(map, food.id, food.id)], [false, false, false]);
M.moveTopic(map, tea.id, food.id, 0);
check('up among the others', shape(root), 'trip(food(tea bread jam) route(ship))');
M.moveTopic(map, tea.id, food.id, 2);
check('and down', shape(root), 'trip(food(bread tea jam) route(ship))');
M.moveTopic(map, tea.id, root.id, 0);
check('a new branch gets a colour', [shape(root), Boolean(tea.colour)], ['trip(tea food(bread jam) route(ship))', true]);
M.moveTopic(map, tea.id, route.id);
check('and loses it with another', [shape(root), tea.colour], ['trip(food(bread jam) route(ship tea))', undefined]);
M.toggleLink(map, bread.id, ship.id);
M.toggleLink(map, bread.id, bread.id);
check('a link', map.links, [[bread.id, ship.id]]);
const copy = M.copyMap(map), ids = M.topicsOf(copy).map(({topic}) => topic.id);
check('a copy has its own ids, and its link', [shape(copy.root) === shape(root), ids.includes(bread.id), copy.links[0].every(id => ids.includes(id))], [true, false, true]);
M.toggleLink(map, ship.id, bread.id);
check('the link gone, whichever way round', map.links, []);
M.toggleLink(map, bread.id, ship.id);
M.removeTopic(map, food.id);
check('removed with all under it, and their links', [shape(root), map.links], ['trip(route(ship tea))', []]);
M.removeTopic(map, root.id);
check('the middle one stays', shape(root), 'trip(route(ship tea))');

check('a file says the same again', M.readMap(JSON.stringify(copy)), copy);
const refused = text => {
    try {
        M.readMap(text);
        return false;
    } catch {
        return true;
    }
};
let deep = {id: 'end', text: ''};
for (let i = 0; i < 100; i++)
    deep = {id: `d${i}`, text: '', children: [deep]};
check('what is no map is refused', ['', '[]', '{}', 'null', '{"root":{"id":"../x","text":""}}', '{"root":{"id":"a","text":"","children":[{"id":"a","text":""}]}}', '{"root":{"id":"a","text":"","children":5}}',
    JSON.stringify({root: deep})].map(refused), Array(8).fill(true));
check('and what doesn’t belong in one is left out', M.readMap('{"id":"../../x","layout":"odd","root":{"id":"a","text":"t","colour":"red;","shape":1,"sign":5,"done":"x","note":"../n","evil":1},"links":[["a","b"],5,["a","a"]]}').root,
    {id: 'a', text: 't', children: []});
const large = M.newMap('large');
let last = large.root;
while (M.hasRoom(large, last.id))
    last = M.addTopic(large, last, M.newTopic('x'));
check('as deep as it can be, it can be read again', M.topicsOf(M.readMap(JSON.stringify(large))).length, 61);
const branch = M.addTopic(large, large.root, M.newTopic('branch', {children: [M.newTopic('twig')]}));
check('nothing is moved to where it couldn’t be read', M.moveTopic(large, branch.id, M.topicsOf(large).find(({depth}) => depth === 59).topic.id), false);
while (M.hasRoom(large, large.root.id))
    M.addTopic(large, large.root, M.newTopic('x'));
check('nor is one too many', M.topicsOf(M.readMap(JSON.stringify(large))).length, 2000);
check('and no letter is cut in half', M.readMap(JSON.stringify(M.newMap('💡'.repeat(1200)))).root.text, '💡'.repeat(1000));

const list = M.newMap('list');
const [one, two, three] = [false, false, false].map(done => M.addTopic(list, list.root, M.newTopic('', {done})));
const copyOf = m => JSON.parse(JSON.stringify(m)), known = copyOf(list), ticked = copyOf(list);
[ticked.root.children[0], ticked.root.children[1]].forEach(topic => (topic.done = true));
delete two.done; // in the window, meanwhile
three.done = true;
one.text = 'changed';
M.takeTicks(list, known, ticked);
check('only ticks differ, or more than that', [M.isSameButTicks(known, ticked), M.isSameButTicks(known, list)], [true, false]);
check('a copy’s name isn’t too long', [M.copyName('Trip', name => `${name} (copy)`), [...M.copyName('💡'.repeat(1000), name => `${name} (copy)`)].length], ['Trip (copy)', 1000]);
check('what was ticked elsewhere meanwhile is taken over, but not over what was changed here', [one.done, one.text, two.done, three.done], [true, 'changed', undefined, true]);
check('nor a file name of its choosing', M.ID.test(M.readMap('{"id":"../../x","root":{"id":"a","text":"t"}}').id));

let seed = 7;
const random = most => (seed = (seed * 1103515245 + 12345) % 2147483648) % most;
const sizes = new Map(), sizeOf = topic => sizes.get(topic.id) ?? sizes.set(topic.id, [44 + random(260), 26 + random(90)]).get(topic.id);
const problems = [];
for (let round = 0; round < 60; round++) {
    const wild = M.newMap('m'), count = [0, 1, 2, 7, 30, 90][round % 6];
    for (let i = 0; i < count; i++) {
        const all = M.topicsOf(wild), {topic} = all[random(round % 4 ? all.length : 1)];
        M.addTopic(wild, topic, M.newTopic(`${i}`));
    }
    if (count > 5)
        wild.root.children[0].folded = true;
    for (const layout of M.LAYOUTS) {
        for (const mirrored of [false, true]) {
            const {places, box} = layOut({...wild, layout}, sizeOf, mirrored);
            const isOn = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.01 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 0.01;
            if (places.some((a, i) => places.slice(i + 1).some(b => isOn(a, b))))
                problems.push(`${layout} ${count}: on top of each other`);
            if (places.some(p => ![p.x, p.y].every(Number.isFinite) || p.x - p.w / 2 < box.x - 0.01 || p.y + p.h / 2 > box.y + box.h + 0.01))
                problems.push(`${layout} ${count}: outside`);
        }
    }
}
check('no two on top of each other, in any layout', [...new Set(problems)], []);

// The canvas without its window: a new topic that is still empty goes by itself, and nothing else with it.
{
    const {MindCanvas} = await import(`file://${GLib.get_current_dir()}/dockster@nicklestrange.github.io/window/mindCanvas.js`);
    const canvas = {_past: [], _future: [], _changed() {}, _keep: MindCanvas.prototype._keep, emit() {},
        _entry: {text: '', is_focus: () => false, get_focus_child: () => null}};
    for (const name of ['change', '_change', 'remove', 'set', 'stopEditing'])
        canvas[name] = MindCanvas.prototype[name];
    const plans = canvas.map = M.newMap('all'), branch = M.addTopic(plans, plans.root, M.newTopic('plans'));
    ['one', 'two'].forEach(text => M.addTopic(plans, branch, M.newTopic(text)));
    const add = () => {
        canvas.chosen = branch.id;
        canvas.change(all => M.addTopic(all, M.findTopic(all, branch.id).topic, M.newTopic()).id);
        canvas._writing = {id: canvas.chosen, isNew: true};
    };
    add();
    canvas.remove();
    check('deleting a new, empty topic takes only that', shape(canvas.map.root), 'all(plans(one two))');
    add();
    canvas.set('colour', 'red');
    check('and nothing else gets what was meant for it', [shape(canvas.map.root), M.findTopic(canvas.map, branch.id).topic.colour === 'red'],
        ['all(plans(one two))', false]);
    canvas.chosen = branch.id;
    canvas.remove();
    check('one that is there goes with all under it', shape(canvas.map.root), 'all');
}

// Linux lets a user's programs follow only so many files at once
const {watchFolder} = await load('watching');
const full = {get_path: () => 'maps', monitor_directory: () => {
    throw new Error('no more');
}};
check('all goes on if a folder can’t be followed', watchFolder(full, () => {})() === undefined);

print(failed ? `${failed} failed` : 'mind maps: all as it should be');
System.exit(failed ? 1 : 0);
