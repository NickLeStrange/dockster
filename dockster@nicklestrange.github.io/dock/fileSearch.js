// SPDX-License-Identifier: GPL-2.0-or-later
//
// Finds files by name for the start menu (startMenu.js). GNOME's Files app does the looking, as it does for the
// overview: nothing is found without it, or if the user has turned it off under Search in GNOME's settings.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const FILES = 'org.gnome.Nautilus';
const PROVIDER = [FILES, '/org/gnome/Nautilus/SearchProvider', 'org.gnome.Shell.SearchProvider2'];
const MOST = 8;
const LEAST_LETTERS = 2;

function isAllowed() {
    const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.search-providers'});
    return !settings.get_boolean('disable-external') && !settings.get_strv('disabled').includes(`${FILES}.desktop`);
}

const ask = (method, params, cancellable) =>
    new Promise((resolve, reject) => Gio.DBus.session.call(...PROVIDER, method, params, null,
        Gio.DBusCallFlags.NONE, -1, cancellable, (bus, result) => {
            try {
                resolve(bus.call_finish(result).deepUnpack()[0]);
            } catch (e) {
                reject(e);
            }
        }));

function describe(meta) {
    const {id, name, icon, gicon} = meta;
    return {
        file: Gio.File.new_for_uri(id.unpack()),
        name: name.unpack(),
        gicon: icon ? Gio.icon_deserialize(icon) : Gio.icon_new_for_string(gicon?.unpack() ?? 'text-x-generic'),
    };
}

/** [{file, name, gicon}], the best first. */
export async function findFiles(text, cancellable) {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.join('').length < LEAST_LETTERS || !isAllowed())
        return [];
    try {
        const ids = await ask('GetInitialResultSet', new GLib.Variant('(as)', [words]), cancellable);
        const files = ids.filter(id => id.includes('://')).slice(0, MOST);
        if (!files.length)
            return [];
        return (await ask('GetResultMetas', new GLib.Variant('(as)', [files]), cancellable)).map(describe);
    } catch (e) {
        if (!cancellable.is_cancelled())
            console.debug(`dockster: can't search for files: ${e.message}`);
        return [];
    }
}
