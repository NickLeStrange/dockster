// SPDX-License-Identifier: GPL-2.0-or-later
//
// The order of what is on the dock, and where each thing shows, as data: only lists here, so the tests can check it on
// its own.
//
// Everything has a key: an app's id, `group:…` for an app folder, `folder:…`, `widget:…`, 'show-apps'; and RUNNING, for
// all running apps that aren't pinned, which stay together. The usual order is pinned apps, running apps, folders,
// widgets, Show Apps. Once something is dragged elsewhere the `dock-order` setting has the keys in the user's own order.
// Pinned apps keep GNOME's order among themselves: the setting only says which places are theirs.

export const RUNNING = 'running';
export const SHOW_APPS = 'show-apps';

export const folderKey = uri => `folder:${uri}`;
export const widgetKey = name => `widget:${name}`;

/** Whether a widget (its setting) is on the dock or on the desktop. */
export const widgetInUse = (settings, name) => settings.get_boolean(name) ||
    settings.get_value('desktop-items').deepUnpack().some(([key]) => key === widgetKey(name));

/** Whether what has this key is a pinned app or app folder. */
export function isPinnedKey(key) {
    return key !== RUNNING && key !== SHOW_APPS && !key.startsWith('folder:') && !key.startsWith('widget:');
}

/** The keys (in their usual order) in the user's. What the user's order doesn't know goes after what it usually follows. */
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
