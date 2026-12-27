// SPDX-License-Identifier: GPL-2.0-or-later
//
// The files that were opened last with an app, for its menu (menuApp.js). Apps note them in a list they all share,
// unless the user has turned that off in GNOME's privacy settings.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {namesOf, plainName} from './matchApp.js';

Gio._promisify(Gio.File.prototype, 'load_bytes_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');

const MOST = 6;

const isRemembered = () =>
    new Gio.Settings({schema_id: 'org.gnome.desktop.privacy'}).get_boolean('remember-recent-files');

async function readList(cancellable) {
    const file = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'recently-used.xbel']));
    const list = new GLib.BookmarkFile();
    try {
        const [bytes] = await file.load_bytes_async(cancellable);
        list.load_from_data(bytes.toArray());
    } catch (e) {
        if (!cancellable.is_cancelled() && !e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            console.debug(`dockster: can't read the recent files: ${e.message}`);
    }
    return list;
}

async function exists(file, cancellable) {
    try {
        await file.query_info_async('standard::type', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancellable);
        return true;
    } catch {
        return false;
    }
}

/** The app's, the latest first, as Gio.Files that are still there. */
export async function recentFiles(app, cancellable) {
    if (!isRemembered())
        return [];
    const list = await readList(cancellable), names = namesOf(app);
    // (on this computer only: looking for others could take long)
    const uris = list.get_uris()
        .filter(uri => uri.startsWith('file:') &&
            list.get_applications(uri).some(name => names.includes(plainName(name))));
    const latestFirst = uris.map(uri => ({uri, at: list.get_modified_date_time(uri).to_unix()}))
        .sort((a, b) => b.at - a.at);
    const files = [];
    for (const {uri} of latestFirst) {
        const file = Gio.File.new_for_uri(uri);
        if (await exists(file, cancellable))
            files.push(file);
        if (files.length === MOST || cancellable.is_cancelled())
            break;
    }
    return files;
}
