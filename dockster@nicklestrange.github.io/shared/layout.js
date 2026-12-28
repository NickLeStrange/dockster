// SPDX-License-Identifier: GPL-2.0-or-later
//
// The order of what is on the dock, and where each thing shows, as data: only lists here, so the tests can check it on
// its own.
//
// Everything has a key: an app's id, `group:…` for an app folder, `folder:…`, `drive:…`, `widget:…`, `separator:…` for
// a line the user has added, 'show-apps'; and RUNNING, for all running apps that aren't pinned, which stay together. The
// usual order is pinned apps, running apps, folders, drives, widgets, Show Apps; a taskbar also has SHOW_DESKTOP, last.
// Once something is dragged elsewhere the `dock-order` setting has the keys in the user's own order. Pinned apps keep
// GNOME's order among themselves: the setting only says which places are theirs.
//
// As a taskbar the dock has an order of its own (`taskbar-order`), and three areas: left, centre and right (from top to
// bottom on a side of the screen). `taskbar-places` has the area of what isn't where it usually is, or that a widget is
// in the fly-out. A dock has a fly-out too: `dock-fly-out` has the widgets in it.

export const RUNNING = 'running';
export const SHOW_APPS = 'show-apps';
export const FLY_OUT = 'fly-out'; // the arrow, with the widgets kept behind it
export const SHOW_DESKTOP = 'show-desktop'; // the thin button at the end of a taskbar

export const folderKey = uri => `folder:${uri}`;
export const driveKey = uri => `drive:${uri}`;
export const widgetKey = name => `widget:${name}`;

/** For a new line of the user's own; id: any that isn't there yet */
export const separatorKey = id => `separator:${id}`;
export const isSeparatorKey = key => key.startsWith('separator:');

/** Whether a widget (its setting) is on the dock, in the radial one or on the desktop. */
export const widgetInUse = (settings, name) =>
    settings.get_boolean(name) || settings.get_strv('radial-widgets').includes(name) ||
        settings.get_value('desktop-items').deepUnpack().some(([key]) => key === widgetKey(name));

/** Whether what has this key is a pinned app or app folder. */
export function isPinnedKey(key) {
    return ![RUNNING, SHOW_APPS, FLY_OUT, SHOW_DESKTOP].includes(key) && !/^(folder|drive|widget|separator):/.test(key);
}

/** A drive is only on the dock while it is connected. */
export const isDriveKey = key => key.startsWith('drive:');

/**
 * The keys (in their usual order) in the user's. What the user's order doesn't know goes after what it usually follows.
 */
export function arrange(usual, order) {
    if (!order.length)
        return usual;
    const there = new Set(usual), pinned = usual.filter(isPinnedKey);
    const result = [];
    for (const key of new Set(order)) {
        if (!there.has(key))
            continue;
        result.push(isPinnedKey(key) ? pinned.shift() : key);
    }
    usual.forEach((key, i) => {
        if (result.includes(key))
            return;
        const before = usual.slice(0, i).findLast(other => result.includes(other));
        result.splice(before === undefined ? 0 : result.indexOf(before) + 1, 0, key);
    });
    return result;
}

/** The keys with this one moved to before another (null: to the end). */
export function move(keys, key, before) {
    if (key === before)
        return keys;
    const rest = keys.filter(k => k !== key), at = rest.indexOf(before);
    return at < 0 ? [...rest, key] : rest.toSpliced(at, 0, key);
}

// ---- The taskbar ----

export const AREAS = ['left', 'centre', 'right'];
export const IN_FLY_OUT = 'fly-out'; // instead of an area

const START = widgetKey('show-start-menu');
/** By the clock, in this order; other widgets come before them. */
const BY_THE_CLOCK = [...['show-workspaces'].map(widgetKey), FLY_OUT,
    ...['show-background-apps', 'show-notifications', 'show-tray', 'show-weather', 'show-digital-clock',
        'show-analog-clock', 'show-calendar'].map(widgetKey),
    SHOW_DESKTOP];

/** What opens the list of apps, which has a setting for its area. */
export const isStart = key => key === START || key === SHOW_APPS;

/** Whether something can be kept in the fly-out: widgets, but for the start menu. */
export const canFlyOut = key => key.startsWith('widget:') && key !== START;

/**
 * The keys as a taskbar usually has them: start menu, Show Apps, apps, folders, widgets, and at the end those by the
 * clock and the show desktop button.
 */
export function taskbarKeys(keys) {
    const has = key => keys.includes(key);
    const rest = keys.filter(key => !isStart(key) && !BY_THE_CLOCK.includes(key));
    return [...[START, SHOW_APPS].filter(has), ...rest, ...BY_THE_CLOCK.filter(key => key === FLY_OUT || has(key))];
}

/** Where something usually is. usual: {apps, start}, the areas the settings have for them */
function usualArea(key, usual) {
    if (isStart(key))
        return usual.start;
    return key === FLY_OUT || key === SHOW_DESKTOP || key.startsWith('widget:') ? 'right' : usual.apps;
}

/** Where it is. places: [[key, area]], from the setting */
export function areaOf(key, places, usual) {
    const own = places.find(([k]) => k === key)?.[1];
    return AREAS.includes(own) || own === IN_FLY_OUT && canFlyOut(key) ? own : usualArea(key, usual);
}

/** The setting with something in another area. */
export function setArea(places, key, area, usual) {
    const rest = places.filter(([k]) => k !== key);
    return area === usualArea(key, usual) ? rest : [...rest, [key, area]];
}

/** The widgets that are in a fly-out and switched on. bar: of the taskbar, or of the dock */
export function flownOut(settings, bar) {
    const keys = bar ? settings.get_value('taskbar-places').deepUnpack().filter(([, area]) => area === IN_FLY_OUT)
        .map(([key]) => key)
        : settings.get_strv('dock-fly-out');
    return keys.filter(key => canFlyOut(key) && settings.get_boolean(key.slice(widgetKey('').length)));
}

/** Where something shows: [key, displays, workspaces], from the `item-places` setting; empty lists are everywhere. */
export function shownHere(place, {connector, connected, workspace}) {
    if (!place)
        return true;
    const [, displays, workspaces] = place;
    // Only on displays that aren't there: then on all, or it would be nowhere.
    const known = displays.filter(display => connected.includes(display));
    return (!known.length || known.includes(connector)) && (!workspaces.length || workspaces.includes(workspace));
}

/** The setting with one of its places (a display, or a workspace) switched for something. all: every one there is */
export function togglePlace(places, key, part, value, all) {
    const [, ...now] = places.find(([k]) => k === key) ?? [key, [], []];
    const chosen = now[part].length ? now[part] : all;
    let next = chosen.includes(value) ? chosen.filter(v => v !== value) : [...chosen, value];
    if (!next.length)
        return places; // it has to be somewhere
    if (all.every(v => next.includes(v)))
        next = [];
    const lists = now.with(part, next);
    const rest = places.filter(([k]) => k !== key);
    return lists.some(list => list.length) ? [...rest, [key, ...lists]] : rest;
}

/**
 * A list with one change to it undone, whatever else has changed since. before, after: that change; an item that is a
 * list itself goes by its first part, and only what the change did to it is undone
 */
export function undone(before, after, now) {
    const [was, came, is] = [before, after, now].map(list => list.map(item => JSON.stringify(item)));
    if (came.join() === is.join())
        return before;
    const name = item => Array.isArray(item) ? item[0] : item;
    const back = before.filter((_item, i) => !came.includes(was[i]));
    const list = now.filter((item, i) => (was.includes(is[i]) || !came.includes(is[i])) &&
        !back.some(old => name(old) === name(item)));
    const part = (old, changed, latest) => {
        if (Array.isArray(old))
            return undone(old, changed, latest);
        return changed === latest ? old : latest;
    };
    for (const item of back) {
        const [changed, latest] = [after, now].map(all =>
            Array.isArray(item) && all.find(other => name(other) === name(item)));
        const wanted = changed && latest ? item.map((old, i) => part(old, changed[i], latest[i])) : item;
        list.splice(before.indexOf(item), 0, wanted);
    }
    return list;
}
