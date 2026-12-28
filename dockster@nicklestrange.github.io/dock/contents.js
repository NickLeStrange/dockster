// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is on the dock, as the settings have it: taking something off, and putting it back on. Each thing goes by its
// key (shared/layout.js). Pinned apps are GNOME's favourites; app folders, folders and widgets have settings of their
// own.

import GLib from 'gi://GLib';

import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {_} from '../shared/language.js';
import {isPinnedKey, isSeparatorKey, SHOW_APPS, SHOW_DESKTOP, undone} from '../shared/layout.js';
import * as Pinned from './pinned.js';

const GROUPS_TYPE = 'a(ssas)';
const FOLDER = 'folder:', WIDGET = 'widget:', SEPARATORS = 'own-separators';
const CHANGED = [SEPARATORS, 'app-groups', 'folders', 'dock-order', 'taskbar-order', 'taskbar-places', 'dock-fly-out',
    'desktop-items', 'desktop-groups',
    'hidden-icons']; // by what can be undone

/** A setting's app folders: [{id, name, apps}] */
export const readGroups = (settings, key) => settings.get_value(key).deepUnpack().map(([id, name, apps]) => ({
    id,
    name,
    apps,
}));

export const writeGroups = (settings, key, groups) =>
    settings.set_value(key, new GLib.Variant(GROUPS_TYPE, groups.map(g => [g.id, g.name, g.apps])));

/** What is pinned, as pinned.js has it: also apps that aren't installed at the moment. */
export const readPinned = settings =>
    Pinned.toEntries(global.settings.get_strv('favorite-apps'), readGroups(settings, 'app-groups'));

export function writePinned(settings, entries) {
    const {favourites, groups} = Pinned.fromEntries(entries);
    writeGroups(settings, 'app-groups', groups);
    global.settings.set_strv('favorite-apps', favourites);
}

export const folderUri = key => key.startsWith(FOLDER) ? key.slice(FOLDER.length) : null;
export const widgetSetting = key => key.startsWith(WIDGET) ? key.slice(WIDGET.length) : null;

/** The setting that has it on the dock, for what is switched on and off. */
const switchFor = key => ({[SHOW_APPS]: 'show-apps',
    [SHOW_DESKTOP]: 'taskbar-show-desktop'})[key] ?? widgetSetting(key);

/** Whether it can be taken off. An app that is only there because it is open can't. */
export function canTakeOff(settings, key) {
    return !isPinnedKey(key) || readPinned(settings).some(e => e.key === key || e.group?.apps.includes(key));
}

export function takeOff(settings, key) {
    if (isPinnedKey(key))
        writePinned(settings, Pinned.remove(readPinned(settings), key));
    else if (folderUri(key))
        settings.set_strv('folders', settings.get_strv('folders').filter(uri => uri !== folderUri(key)));
    else if (isSeparatorKey(key))
        settings.set_strv(SEPARATORS, settings.get_strv(SEPARATORS).filter(other => other !== key));
    else
        settings.set_boolean(switchFor(key), false);
}

/** group: for an app folder, what is in it. An app is pinned by giving it a place (Arrangement.place). */
export function putOn(settings, key, group = null) {
    const folders = settings.get_strv('folders');
    if (group)
        writePinned(settings, Pinned.addGroup(readPinned(settings), group));
    else if (folderUri(key) && !folders.includes(folderUri(key)))
        settings.set_strv('folders', [...folders, folderUri(key)]);
    else if (isSeparatorKey(key))
        settings.set_strv(SEPARATORS, [...settings.get_strv(SEPARATORS), key]);
    else if (switchFor(key))
        settings.set_boolean(switchFor(key), true);
}

/** isOwn: the user had chosen it; else it was as it usually is */
function undoSetting(settings, key, before, after, isOwn) {
    const [was, came, now] = [before, after, settings.get_value(key)].map(value => value.deepUnpack());
    const value = Array.isArray(was) ? undone(was, came, now) : was;
    const back = new GLib.Variant(before.get_type_string(), value);
    if (!isOwn && back.equal(before))
        settings.reset(key);
    else
        settings.set_value(key, back);
}

const offered = new Set(); // what can still be undone

/** With the dock gone, nothing can. */
export function forgetUndo() {
    offered.forEach(notification => notification.destroy());
}

/** Changes something, and says so with a way to undo it. */
export function undoable(settings, key, title, change) {
    const all = [...[...CHANGED, switchFor(key)].filter(Boolean).map(k => [settings, k]),
        [global.settings, 'favorite-apps']];
    const before = all.map(([from, k]) => from.get_value(k)), own = all.map(([from, k]) => from.get_user_value(k));
    change();
    const after = all.map(([from, k]) => from.get_value(k));
    const source = MessageTray.getSystemSource();
    const notification = new MessageTray.Notification({source, title, isTransient: true, forFeedback: true});
    notification.addAction(_('Undo'), () => {
        all.forEach(([from, k], i) => !before[i].equal(after[i]) &&
            undoSetting(from, k, before[i], after[i], Boolean(own[i])));
    });
    offered.add(notification);
    notification.connect('destroy', () => offered.delete(notification));
    source.addNotification(notification);
    return notification;
}
