// SPDX-License-Identifier: GPL-2.0-or-later
//
// The user's own looks as files: keeping, removing, and giving them to others as a folder (docs/own-looks.md).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_} from '../shared/language.js';
import {encode} from '../shared/openssl.js';
import {
    chooseOwn, chosenOwn, forgetLook, kindOf, loadLook, LOOK_FILE, lookFolder, ownLook, ownName,
    pictureIn, readLook, readyLook,
} from '../shared/ownLooks.js';
import {dataFile, writeFile} from '../shared/storage.js';
import {makePicture} from './ownPictures.js';

const known = new Set(); // their ids

export const newId = () => GLib.uuid_string_random();
const namesIn = folder => folder.query_exists(null)
    ? [...folder.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null)].map(info =>
        info.get_name()) : [];

/** Before anything that shows them. */
export async function loadLooks() {
    for (const id of namesIn(dataFile('looks'))) {
        try {
            if (!known.has(id) && await loadLook(id))
                known.add(id);
        } catch (e) {
            console.warn(`dockster: a look of the user's own can't be used: ${e.message}`);
        }
    }
}

/** The names of those for the widget with this setting, by what they're called. */
export function ownNames(key) {
    const names = [...known].map(ownName).filter(name => ownLook(name).kind === kindOf(key));
    return names.sort((a, b) => ownLook(a).name.localeCompare(ownLook(b).name));
}

/** told: as in look.json; its pictures are in the folder of that id already */
export async function saveLook(id, told) {
    await writeFile(lookFolder(id).get_child(LOOK_FILE), encode(JSON.stringify(told, null, 2)));
    await loadLook(id);
    known.add(id);
}

/** All in the folder, and the folder. */
export function removeFolder(folder) {
    namesIn(folder).forEach(name => folder.get_child(name).delete(null));
    if (folder.query_exists(null))
        folder.delete(null);
}

export function removeLook(settings, id) {
    for (const [key, chosen] of Object.entries(chosenOwn(settings))) {
        if (chosen === id)
            chooseOwn(settings, key, null);
    }
    known.delete(id);
    forgetLook(id);
    removeFolder(lookFolder(id));
}

/**
 * One that somebody made; returns its id, or throws an Error that says what is wrong. key: the setting it is meant for
 */
export async function importLook(from, key) {
    let told;
    try {
        told = await readLook(from);
    } catch (e) {
        throw new Error(_('look.json can’t be read: {problem}', {problem: e.message}));
    }
    if (!told)
        throw new Error(_('There is no look.json in that folder.'));
    const id = newId(), folder = lookFolder(id);
    try {
        for (const [i, part] of (Array.isArray(told.parts) ? told.parts : []).entries()) {
            const files = [part?.picture ?? []].flat().map(name => from.get_child(GLib.path_get_basename(`${name}`)));
            if (!files.length)
                continue;
            const missing = files.find(file => !file.query_exists(null));
            if (missing)
                throw new Error(_('There is no “{name}” in that folder.', {name: missing.get_basename()}));
            const {picture, frames, columns, seconds} = makePicture(files, folder, `picture-${i}.png`,
                {isSheet: part.frames > 1});
            Object.assign(part, {picture}, frames > 1 && {frames, columns, seconds: part.seconds ?? seconds});
        }
        if (readyLook(told, pictureIn(folder)).kind !== kindOf(key))
            throw new Error(_('This look is for another widget: “{widget}”.', {widget: told.widget}));
        await saveLook(id, told);
    } catch (e) {
        removeFolder(folder);
        throw e;
    }
    return id;
}

/** A folder of its own there, to give to somebody or to work on; returns it. */
export function exportLook(id, to) {
    const name = ownLook(ownName(id)).name.replace(/[/\\]/g, '-').replace(/^\.+/, '') || id;
    let folder = to.get_child(name);
    for (let i = 2; folder.query_exists(null); i++)
        folder = to.get_child(`${name} ${i}`);
    folder.make_directory(null);
    for (const file of namesIn(lookFolder(id)))
        lookFolder(id).get_child(file).copy(folder.get_child(file), Gio.FileCopyFlags.NONE, null, null);
    return folder;
}
