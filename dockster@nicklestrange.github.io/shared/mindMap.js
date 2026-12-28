// SPDX-License-Identifier: GPL-2.0-or-later
//
// A mind map: {id, layout, root, links, changed}. A topic is {id, text, children}, and maybe
//   colour: '#rrggbb', also for all that is under it; shape: one of SHAPES; sign: an emoji before its text;
//   done: false or true, if it has a checkbox; folded: what is under it is hidden;
//   note: the id of a sticky note. Without a text of its own the topic is that note.
// A link joins two topics that aren't under one another: [id, id].

import GLib from 'gi://GLib';

export const LAYOUTS = ['both', 'side', 'down', 'around', 'list'];
export const SHAPES = ['round', 'pill', 'square', 'line'];
export const BRANCH_COLOURS = ['#3584e4', '#2ec27e', '#e66100', '#9141ac', '#e01b24', '#2190a4', '#d56199', '#c88800'];

const MOST_TOPICS = 2000, DEEPEST = 60;
export const LONGEST = 1000; // letters of a topic
export const ID = /^[\w-]{1,64}$/;
const COLOUR = /^#[0-9a-f]{6}$/i;

export const newTopic = (text = '', more = {}) => ({id: GLib.uuid_string_random(), text, children: [], ...more});

export const newMap = (text = '') =>
    ({id: GLib.uuid_string_random(), layout: LAYOUTS[0], root: newTopic(text), links: [], changed: Date.now()});

/** Every topic from the first to the last, with where it is: {topic, parent, index, depth}. */
export function topicsOf(map) {
    const all = [];
    const add = (topic, parent, index, depth) => {
        all.push({topic, parent, index, depth});
        topic.children.forEach((child, i) => add(child, topic, i, depth + 1));
    };
    add(map.root, null, 0, 0);
    return all;
}

/** Where that topic is, as above, or null. */
export const findTopic = (map, id) => topicsOf(map).find(({topic}) => topic.id === id) ?? null;

const depthOf = topic => 1 + Math.max(0, ...topic.children.map(depthOf));

/** Whether another topic can go under that one, or this one with all it has. A file with more isn't read again. */
export function hasRoom(map, parentId, topic = null) {
    const {depth} = findTopic(map, parentId), isThere = topic && findTopic(map, topic.id);
    return depth + (topic ? depthOf(topic) : 1) <= DEEPEST && (isThere || topicsOf(map).length < MOST_TOPICS);
}

export const isUnder = (topic, id) => topic.id === id || topic.children.some(child => isUnder(child, id));

/** The colour for the next branch: the one that is there least. */
function nextColour(root) {
    const count = colour => root.children.filter(child => child.colour === colour).length;
    return BRANCH_COLOURS.reduce((best, colour) => count(colour) < count(best) ? colour : best);
}

/** Puts a topic under that one; index: before which, or at the end. */
export function addTopic(map, parent, topic, index = parent.children.length) {
    if (parent === map.root)
        topic.colour ??= nextColour(map.root);
    parent.children.splice(index, 0, topic);
    delete parent.folded;
    return topic;
}

/** With all that is under it, and their links. The middle one stays. */
export function removeTopic(map, id) {
    const {topic, parent, index} = findTopic(map, id);
    if (!parent)
        return;
    parent.children.splice(index, 1);
    map.links = map.links.filter(link => !link.some(end => isUnder(topic, end)));
}

/** To another topic, or another place there; index: among those that are there now. Says whether it could. */
export function moveTopic(map, id, parentId, index) {
    const {topic, parent, index: from} = findTopic(map, id), target = findTopic(map, parentId).topic;
    if (!parent || isUnder(topic, parentId) || !hasRoom(map, parentId, topic))
        return false;
    parent.children.splice(from, 1);
    const to = index === undefined ? target.children.length : index - (parent === target && from < index ? 1 : 0);
    if (target !== map.root && parent === map.root)
        delete topic.colour; // that of its new branch
    addTopic(map, target, topic, to);
    return true;
}

/** Joins two topics, or takes that away again. */
export function toggleLink(map, a, b) {
    const isSame = link => link.includes(a) && link.includes(b);
    if (a === b)
        return;
    map.links = map.links.some(isSame) ? map.links.filter(link => !isSame(link)) : [...map.links, [a, b]];
}

/** What was ticked elsewhere while this map was being changed. known: as it was before both; there: as it is there */
export function takeTicks(map, known, there) {
    const ticks = from => new Map(topicsOf(from).map(({topic}) => [topic.id, topic.done]));
    const before = ticks(known), now = ticks(there);
    for (const {topic} of topicsOf(map)) {
        const [was, is] = [before, now].map(all => all.get(topic.id));
        if (is !== undefined && is !== was && topic.done === was)
            topic.done = is;
    }
}

/** Whether they are the same but for what is ticked. */
export function isSameButTicks(a, b) {
    const text = map => JSON.stringify({...map, changed: 0}, (key, value) => key === 'done' ? undefined : value);
    return text(a) === text(b);
}

/** The name for a copy, not too long. withCopy(name): what it is called */
export function copyName(name, withCopy) {
    const room = LONGEST - [...withCopy('')].length;
    return withCopy([...name].slice(0, room).join(''));
}

function copyTopic(topic, ids = new Map()) {
    const id = GLib.uuid_string_random();
    ids.set(topic.id, id);
    return {...topic, id, children: topic.children.map(child => copyTopic(child, ids))};
}

/** The same with ids of its own, so that both can be there. */
export function copyMap(map) {
    const ids = new Map(), root = copyTopic(map.root, ids);
    return {...map, id: GLib.uuid_string_random(), root, links: map.links.map(link => link.map(id => ids.get(id))),
        changed: Date.now()};
}

/** What a file says, with only what a map can have; it may come from anywhere. Throws if it is none. */
export function readMap(text) {
    const {id, layout, root, links, changed} = JSON.parse(text), seen = new Set();
    const read = (from, depth) => {
        if (typeof from?.text !== 'string' || !ID.test(from.id) || seen.has(from.id) || seen.size >= MOST_TOPICS ||
            depth > DEEPEST)
            throw new Error('not a mind map');
        seen.add(from.id);
        const topic = {id: from.id, text: [...from.text].slice(0, LONGEST).join(''),
            children: (from.children ?? []).map(child => read(child, depth + 1))};
        const keep = (key, isRight) => isRight(from[key]) && (topic[key] = from[key]);
        keep('colour', value => COLOUR.test(value));
        keep('shape', value => SHAPES.includes(value));
        keep('sign', value => typeof value === 'string' && value && value.length <= 16);
        keep('done', value => typeof value === 'boolean');
        keep('folded', value => value === true);
        keep('note', value => typeof value === 'string' && ID.test(value));
        return topic;
    };
    const top = read(root, 0);
    return {
        id: ID.test(id) ? id : GLib.uuid_string_random(),
        layout: LAYOUTS.includes(layout) ? layout : LAYOUTS[0],
        root: top,
        links: (Array.isArray(links) ? links : [])
            .filter(link => link?.length === 2 && link[0] !== link[1] && link.every(end => seen.has(end))),
        changed: Number.isFinite(changed) ? changed : 0,
    };
}
