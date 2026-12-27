// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pinned part of the dock, as data: apps, and app folders with apps in them. Only lists here (no actors), so the
// tests can check it on its own.
//
// Every pinned app, in a folder or not, is one of GNOME's favourites, so nothing is lost with the dock turned off. The
// `app-groups` setting only says which of them are together: (id, name, [apps]). A folder is where the first of its
// apps is in the favourites. With fewer than two pinned apps it isn't one any more, and its app is shown by itself.
//
// An entry is {key, app: id} or {key, group: {id, name, apps: [ids]}}. The key is what the dock's icon goes by.

import {_, N_} from '../shared/language.js';

export const groupKey = id => `group:${id}`;

/** The entries, in order, from the favourites (ids) and the setting. */
export function toEntries(favourites, groups) {
    const pinned = new Set(favourites);
    const groupOf = new Map(); // app id -> its group
    for (const {id, name, apps} of groups) {
        const members = apps.filter(app => pinned.has(app) && !groupOf.has(app));
        if (members.length > 1)
            members.forEach(app => groupOf.set(app, {id, name, apps: members}));
    }
    const entries = [];
    const shown = new Set();
    for (const app of pinned) {
        const group = groupOf.get(app);
        if (!group) {
            entries.push({key: app, app});
        } else if (!shown.has(group.id)) {
            shown.add(group.id);
            entries.push({key: groupKey(group.id), group});
        }
    }
    return entries;
}

/** And back: {favourites, groups}, each folder's apps next to each other. */
export function fromEntries(entries) {
    return {
        favourites: entries.flatMap(e => e.group ? e.group.apps : [e.app]),
        groups: entries.filter(e => e.group).map(e => e.group),
    };
}

/** Without this app, wherever it is; a folder it leaves with one app becomes that app. */
function withoutApp(entries, app) {
    return entries.filter(e => e.app !== app).map(e => {
        if (!e.group?.apps.includes(app))
            return e;
        const apps = e.group.apps.filter(a => a !== app);
        return apps.length > 1 ? {key: e.key, group: {...e.group, apps}} : {key: apps[0], app: apps[0]};
    });
}

/** Without an app or an app folder, all of its apps with it. */
export function remove(entries, key) {
    return withoutApp(entries.filter(e => e.key !== key), key);
}

/** An app folder at the end; its apps are nowhere else. */
export function addGroup(entries, group) {
    const rest = group.apps.reduce((all, app) => withoutApp(all, app), entries);
    return [...rest.filter(e => e.key !== groupKey(group.id)), {key: groupKey(group.id), group}];
}

/** With the entry put before the one with the key `before` (null: at the end). */
function insert(entries, entry, before) {
    const at = entries.findIndex(e => e.key === before);
    return at < 0 ? [...entries, entry] : entries.toSpliced(at, 0, entry);
}

/** An app pinned, moved or taken out of its folder, to before the entry `before` (null: the end). */
export function placeApp(entries, app, before) {
    return insert(withoutApp(entries, app), {key: app, app}, before);
}

/** A folder moved to before the entry `before` (null: the end). */
export function placeGroup(entries, key, before) {
    const entry = entries.find(e => e.key === key);
    return entry ? insert(entries.filter(e => e !== entry), entry, before) : entries;
}

/** An app put together with what has the key `target`: into that folder, or into a new one with that app. */
export function combine(entries, app, target, {id, name}) {
    const there = entries.find(e => e.key === target);
    if (target === app || there?.group?.apps.includes(app))
        return entries;
    const rest = withoutApp(there ? entries : [...entries, {key: target, app: target}], app);
    return rest.map(e => {
        if (e.key !== target)
            return e;
        return e.group ? {key: e.key, group: {...e.group, apps: [...e.group.apps, app]}}
            : {key: groupKey(id), group: {id, name, apps: [e.app, app]}};
    });
}

export function rename(entries, key, name) {
    return entries.map(e => e.key === key && e.group ? {key, group: {...e.group, name}} : e);
}

/** The folder's apps by themselves again, where it was. */
export function separate(entries, key) {
    return entries.flatMap(e => e.key === key && e.group ? e.group.apps.map(app => ({key: app, app})) : [e]);
}

const KINDS = [
    ['Game', N_('Games')], ['Development', N_('Development')], ['Graphics', N_('Graphics')],
    ['AudioVideo', N_('Music and Video')],
    ['Audio', N_('Music')], ['Video', N_('Video')], ['Office', N_('Office')], ['Education', N_('Education')],
    ['Science', N_('Science')],
    ['Network', N_('Internet')], ['Settings', N_('Settings')], ['System', N_('System')], ['Utility', N_('Utilities')],
];

/** A name for a new folder: the kind of app they both are ("Games"), from their desktop files' categories. */
export function nameFor(...categories) {
    const lists = categories.map(c => (c ?? '').split(';'));
    return _(KINDS.find(([kind]) => lists.every(l => l.includes(kind)))?.[1] ?? N_('Folder'));
}
