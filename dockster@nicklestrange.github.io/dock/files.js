// SPDX-License-Identifier: GPL-2.0-or-later
//
// Looking at files without holding up the desktop.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.File.prototype, 'load_contents_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'close_async');

const BATCH = 200;
const SIZE_ATTRIBUTES = 'standard::name,standard::type,standard::size';
const {NOFOLLOW_SYMLINKS} = Gio.FileQueryInfoFlags;

const decoder = new TextDecoder();

export async function readText(path, cancellable) {
    const [bytes] = await Gio.File.new_for_path(path).load_contents_async(cancellable);
    return decoder.decode(bytes);
}

/** The next line of a Gio.DataInputStream as text, or null. (GNOME has read_line_async itself give bytes.) */
export function readLine(stream, cancellable) {
    return new Promise((resolve, reject) => {
        stream.read_line_async(GLib.PRIORITY_LOW, cancellable, (_stream, result) => {
            try {
                const [bytes] = stream.read_line_finish(result);
                resolve(bytes && decoder.decode(bytes));
            } catch (e) {
                reject(e);
            }
        });
    });
}

/** What is in a folder, as Gio.FileInfos with these attributes, some at a time. */
export async function* childrenOf(folder, attributes, cancellable, flags = NOFOLLOW_SYMLINKS) {
    const children = await folder.enumerate_children_async(attributes, flags, GLib.PRIORITY_LOW, cancellable);
    try {
        for (;;) {
            const infos = await children.next_files_async(BATCH, GLib.PRIORITY_LOW, cancellable);
            if (!infos.length)
                return;
            yield infos;
        }
    } finally {
        children.close_async(GLib.PRIORITY_LOW, null).catch(() => {}); // nothing is lost if that fails
    }
}

/** Runs it; undefined if it fails, unless that is because it was cancelled. */
async function orMissing(cancellable, look) {
    try {
        return await look();
    } catch (e) {
        if (cancellable.is_cancelled())
            throw e;
        return undefined;
    }
}

/** How many files there are in these, folders with all that is in them, and their size in bytes. Missing ones count as
 * none. */
export async function measure(files, cancellable) {
    const sum = {files: 0, bytes: 0};
    const isFolder = info => {
        if (info.get_file_type() === Gio.FileType.DIRECTORY)
            return true;
        sum.files++;
        sum.bytes += info.get_size();
        return false;
    };
    const folders = [];
    for (const file of files) {
        const info = await orMissing(cancellable, () =>
            file.query_info_async(SIZE_ATTRIBUTES, NOFOLLOW_SYMLINKS, GLib.PRIORITY_LOW, cancellable));
        if (info && isFolder(info))
            folders.push(file);
    }
    while (folders.length) {
        const folder = folders.pop();
        await orMissing(cancellable, async () => {
            for await (const infos of childrenOf(folder, SIZE_ATTRIBUTES, cancellable))
                folders.push(...infos.filter(isFolder).map(info => folder.get_child(info.get_name())));
        });
    }
    return sum;
}
