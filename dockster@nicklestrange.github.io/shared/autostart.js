// SPDX-License-Identifier: GPL-2.0-or-later
//
// The apps that start with the session: a launcher for each in an "autostart" folder, the user's own or the system's.
// One of the user's counts instead of the system's of the same name. That is how one of the system's is switched off:
// with a copy that says so.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {filesIn, readFile, removeFile, writeFile} from './storage.js';

const GROUP = 'Desktop Entry';
const ENABLED = 'X-GNOME-Autostart-enabled';
const ENDING = '.desktop';

export const ownFolder = () => Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_config_dir(), 'autostart']));
const systemFolders = () => GLib.get_system_config_dirs().map(folder =>
    Gio.File.new_for_path(GLib.build_filenamev([folder, 'autostart'])));

/** What is in a launcher (GLib.KeyFile), or null if it is none. */
export function parse(bytes) {
    try {
        const file = new GLib.KeyFile();
        file.load_from_bytes(new GLib.Bytes(bytes),
            GLib.KeyFileFlags.KEEP_COMMENTS | GLib.KeyFileFlags.KEEP_TRANSLATIONS);
        return file.has_group(GROUP) ? file : null;
    } catch {
        return null;
    }
}

const bytesOf = file => new TextEncoder().encode(file.to_data()[0]);
const copyOf = file => parse(bytesOf(file));

function text(file, key) {
    try {
        return file.get_locale_string(GROUP, key, null);
    } catch {
        return '';
    }
}

function list(file, key) {
    try {
        return file.get_string_list(GROUP, key);
    } catch {
        return [];
    }
}

function flag(file, key, otherwise = false) {
    try {
        return file.get_boolean(GROUP, key);
    } catch {
        return otherwise;
    }
}

/** Whether it starts, as far as its own switches go. */
export const isOn = file => !flag(file, 'Hidden') && flag(file, ENABLED, true);

/** Whether it is one for this desktop, and there at all. What systemd starts instead is among the services. */
function isForHere(file, desktops) {
    const only = list(file, 'OnlyShowIn'), needs = text(file, 'TryExec');
    return (!only.length || only.some(name => desktops.includes(name))) &&
        !list(file, 'NotShowIn').some(name => desktops.includes(name)) &&
        !flag(file, 'X-systemd-skip') && !flag(file, 'X-GNOME-HiddenUnderSystemd') &&
        (!needs || Boolean(GLib.find_program_in_path(needs)));
}

const turned = (file, on) => {
    const copy = copyOf(file);
    if (on && flag(copy, 'Hidden'))
        copy.set_boolean(GROUP, 'Hidden', false);
    copy.set_boolean(GROUP, ENABLED, on);
    return copy;
};

/** Whether the user's file says no more than the system's does, once it is on. */
function isNoMore(own, system) {
    const plain = file => {
        const copy = turned(file, true);
        for (const key of ['Hidden', ENABLED]) {
            try {
                copy.remove_key(GROUP, key);
            } catch {} // it has none
        }
        return copy.to_data()[0].trim();
    };
    return isOn(system) && plain(own) === plain(system);
}

async function readFolder(folder) {
    const found = new Map();
    for (const file of await filesIn(folder)) {
        const name = file.get_basename();
        if (!name.endsWith(ENDING))
            continue;
        const bytes = await readFile(file).catch(() => null); // (a link to nowhere, or not for the user to read)
        const entry = bytes && parse(bytes);
        if (entry)
            found.set(name, entry);
    }
    return found;
}

/**
 * All there are: [{id: the name of its file, name, about, icon, isOn, isSystem: a part of the system without a name of
 * its own in menus, canRemove, file: what is in it, system: what the system's says, if there is one}]
 */
export async function readAutostart(desktops = (GLib.getenv('XDG_CURRENT_DESKTOP') ?? 'GNOME').split(':')) {
    const own = await readFolder(ownFolder()), system = new Map();
    for (const folder of systemFolders()) {
        for (const [id, file] of await readFolder(folder)) {
            if (!system.has(id))
                system.set(id, file);
        }
    }
    const items = [];
    for (const id of new Set([...own.keys(), ...system.keys()])) {
        const file = own.get(id) ?? system.get(id), base = system.get(id) ?? null;
        if (!isForHere(file, desktops))
            continue;
        items.push({
            id, file, system: base,
            name: text(file, 'Name') || id.slice(0, -ENDING.length),
            about: text(file, 'Comment') || text(file, 'GenericName'),
            icon: text(file, 'Icon'),
            isOn: isOn(file),
            isSystem: Boolean(base) && flag(base, 'NoDisplay'),
            canRemove: !base,
        });
    }
    return items.sort((a, b) => a.name.localeCompare(b.name));
}

export async function setOn(item, on) {
    const target = ownFolder().get_child(item.id), changed = turned(item.file, on);
    if (on && item.system && isNoMore(changed, item.system))
        await removeFile(target);
    else
        await writeFile(target, bytesOf(changed));
}

/** Only for one of the user's. Returns what brings it back. */
export async function remove(item) {
    const target = ownFolder().get_child(item.id), bytes = await readFile(target);
    await removeFile(target);
    return () => bytes && writeFile(target, bytes);
}

/** path: of the app's launcher */
export async function add(path) {
    const from = Gio.File.new_for_path(path), file = parse(await readFile(from));
    if (!file)
        throw new Error(`${path} is no launcher`);
    await writeFile(ownFolder().get_child(from.get_basename()), bytesOf(turned(file, true)));
}
