// SPDX-License-Identifier: GPL-2.0-or-later
//
// The mind maps, each in a file of its own among Dockster's (shared/storage.js). Their window writes them; the dock
// shows them.

import Gio from 'gi://Gio';

import {ID, readMap} from './mindMap.js';
import {dataFile, filesIn, makeFolder, readFile, removeFile, writeFile} from './storage.js';

const FOLDER = 'mindmaps';

const mapFile = id => dataFile(FOLDER, `${id}.json`);

/** All there are, the last changed first. One that can't be read is left out, and left alone. */
export async function readMaps() {
    const files = (await filesIn(dataFile(FOLDER))).filter(file => file.get_basename().endsWith('.json'));
    const maps = await Promise.all(files.map(async file => {
        try {
            const map = readMap(new TextDecoder().decode(await readFile(file)));
            return `${map.id}.json` === file.get_basename() ? map : null;
        } catch (e) {
            console.warn(`dockster: can't read the mind map ${file.get_basename()}: ${e.message}`);
            return null;
        }
    }));
    return maps.filter(Boolean).sort((a, b) => b.changed - a.changed);
}

/** That one as it is now, or null if it is gone. */
export async function readMapOf(id) {
    const bytes = await readFile(mapFile(id));
    return bytes && readMap(new TextDecoder().decode(bytes));
}

export const writeMap = map => writeFile(mapFile(map.id), new TextEncoder().encode(JSON.stringify(map)));

export const removeMap = id => ID.test(id) ? removeFile(mapFile(id)) : Promise.resolve();

/** Calls changed() whenever something is new there; returns what stops that. */
export async function watchMaps(changed) {
    const folder = dataFile(FOLDER);
    await makeFolder(folder, {isPrivate: true});
    const monitor = folder.monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
    // (Saving writes another file, and gives it the name of the old one.)
    monitor.connect('changed', (_m, ...files) =>
        files.slice(0, 2).some(file => file?.get_basename().endsWith('.json')) && changed());
    return () => monitor.cancel();
}
