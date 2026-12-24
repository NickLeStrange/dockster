// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dockster's own files, in the user's data folder (~/.local/share/dockster). Only the user can read them.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'replace_contents_bytes_async', 'replace_contents_finish');
Gio._promisify(Gio.File.prototype, 'delete_async');

export function dataFile(...path) {
    return Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'dockster', ...path]));
}

/** What is in the file (Uint8Array), or null if there is none. */
export async function readFile(file) {
    try {
        const [bytes] = await file.load_contents_async(null);
        return bytes;
    } catch (e) {
        if (e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            return null;
        throw e;
    }
}

/** Whole or not at all: a file already there is only replaced once the new one is written. */
export async function writeFile(file, bytes) {
    GLib.mkdir_with_parents(file.get_parent().get_path(), 0o700);
    await file.replace_contents_bytes_async(new GLib.Bytes(bytes), null, false,
        Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null);
}

export async function removeFile(file) {
    try {
        await file.delete_async(GLib.PRIORITY_DEFAULT, null);
    } catch (e) {
        if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            throw e;
    }
}
