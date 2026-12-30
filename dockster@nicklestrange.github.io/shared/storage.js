// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dockster's own files, in the user's data folder (~/.local/share/dockster). Only the user can read them.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'replace_contents_bytes_async', 'replace_contents_finish');
Gio._promisify(Gio.File.prototype, 'delete_async');
Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.File.prototype, 'make_directory_async');
Gio._promisify(Gio.File.prototype, 'move_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.File.prototype, 'set_attributes_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'close_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

const BATCH = 200;
const {NOFOLLOW_SYMLINKS} = Gio.FileQueryInfoFlags;

export function dataFile(...path) {
    return Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'dockster', ...path]));
}

const isNotThere = e => [Gio.IOErrorEnum.NOT_FOUND, Gio.IOErrorEnum.NOT_DIRECTORY].some(code =>
    e.matches(Gio.IOErrorEnum, code));

/** What is known of the file itself, not of what it links to (Gio.FileInfo), or null if there is none. */
export async function infoOf(file, attributes = 'standard::type') {
    try {
        return await file.query_info_async(attributes, NOFOLLOW_SYMLINKS, GLib.PRIORITY_DEFAULT, null);
    } catch (e) {
        if (isNotThere(e))
            return null;
        throw e;
    }
}

/** The files in a folder; none if it isn't there. */
export async function filesIn(folder) {
    if (!await infoOf(folder))
        return [];
    const children = await folder.enumerate_children_async('standard::name', NOFOLLOW_SYMLINKS, GLib.PRIORITY_DEFAULT,
        null);
    const files = [];
    for (;;) {
        const infos = await children.next_files_async(BATCH, GLib.PRIORITY_DEFAULT, null);
        if (!infos.length)
            break;
        files.push(...infos.map(info => folder.get_child(info.get_name())));
    }
    await children.close_async(GLib.PRIORITY_DEFAULT, null);
    return files;
}

/** Makes the folder, and those it is in, if they aren't there. isPrivate: only the user can look into them */
export async function makeFolder(folder, {isPrivate = false} = {}) {
    if (await infoOf(folder))
        return;
    await makeFolder(folder.get_parent(), {isPrivate});
    try {
        await folder.make_directory_async(GLib.PRIORITY_DEFAULT, null);
    } catch (e) {
        if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS)) // (made by something else just now)
            throw e;
    }
    if (isPrivate) {
        await setModeIfPossible(folder, 0o700);
    }
}

/** Who can read, change and start it, as for chmod. */
export function setMode(file, mode) {
    const info = new Gio.FileInfo();
    info.set_attribute_uint32('unix::mode', mode);
    return file.set_attributes_async(info, Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, null);
}

/** What a file or folder is called, also with letters that aren't UTF-8. */
export const nameOf = uri => GLib.filename_display_name(Gio.File.new_for_uri(uri).get_basename() ?? uri);

/** Folders on some servers have no such thing. */
async function setModeIfPossible(file, mode) {
    try {
        await setMode(file, mode);
    } catch (e) {
        if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_SUPPORTED))
            throw e;
    }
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
    await makeFolder(file.get_parent(), {isPrivate: true});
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

/** A file, or a folder with all that is in it. */
export async function removeAll(file) {
    const info = await infoOf(file);
    if (info?.get_file_type() === Gio.FileType.DIRECTORY) {
        await setModeIfPossible(file, 0o700); // (it may be one that nothing can be removed from)
        for (const child of await filesIn(file))
            await removeAll(child);
    }
    await removeFile(file);
}

/** To another place on the same drive, all of it at once. over: in place of what is there, if something is */
export function moveFile(from, to, {over = false} = {}) {
    const {NOFOLLOW_SYMLINKS: itself, NO_FALLBACK_FOR_MOVE, OVERWRITE, NONE} = Gio.FileCopyFlags;
    return from.move_async(to, itself | NO_FALLBACK_FOR_MOVE | (over ? OVERWRITE : NONE), GLib.PRIORITY_DEFAULT, null,
        null);
}
