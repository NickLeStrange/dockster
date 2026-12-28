// SPDX-License-Identifier: GPL-2.0-or-later
//
// How an AppImage file is made up, as far as dock/appImages.js needs to know, and the launchers it makes.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {dataFile, removeFile} from './storage.js';

export const PREFIX = 'dockster-appimage-'; // of the launchers made for them
export const HEADER = 64; // bytes of an ELF file

/** 'Some App' for some_app-1.2.3-x86_64.AppImage */
export function nameFrom(basename) {
    const plain = basename.replace(/\.appimage$/i,
        '').replace(/[-_. ]*(x86[-_]64|amd64|aarch64|arm64|armhf|i[36]86|linux|x64)\b/gi, '')
        .replace(/[-_ ]v?\d+(\.\d+)+.*$/, '').replace(/[-_]+/g, ' ').trim();
    return (plain || basename).replace(/^\p{Ll}/u, first => first.toUpperCase());
}

const isProgram = bytes => bytes.length >= HEADER && String.fromCharCode(...bytes.slice(1, 4)) === 'ELF';

/** Whether it says of itself that it is an AppImage. */
export const hasMark = bytes => isProgram(bytes) && String.fromCharCode(...bytes.slice(8, 10)) === 'AI' &&
    [1, 2].includes(bytes[10]);

/** Where the image begins: right after the program, whose header says how long it is; or null. */
export function imageOffset(bytes) {
    if (!isProgram(bytes) || bytes[5] !== 1)
        return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const [table, size, count] = bytes[4] === 2
        ? [Number(view.getBigUint64(40, true)), view.getUint16(58, true), view.getUint16(60, true)]
        : [view.getUint32(32, true), view.getUint16(46, true), view.getUint16(48, true)];
    return table + size * count;
}

/** A path in the image, of a link at `from`; null: it leads out of it. */
export function linkedPath(from, target) {
    const parts = target.startsWith('/') ? [] : from.split('/').slice(0, -1);
    for (const part of target.split('/')) {
        if (part === '..') {
            if (!parts.length)
                return null;
            parts.pop();
        } else if (part && part !== '.') {
            parts.push(part);
        }
    }
    return parts.join('/') || null;
}

export const launchers = () => Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'applications']));

/** Whether this launcher was made here. */
export function isOurs(path) {
    return GLib.path_get_basename(path).startsWith(PREFIX) && GLib.path_get_dirname(path) === launchers().get_path();
}

/** Only its launcher and picture: the AppImage is the user's file. */
export async function removeAppImage(path) {
    const stem = GLib.path_get_basename(path).replace(/\.desktop$/, '');
    for (const file of [Gio.File.new_for_path(path),
        ...['png', 'svg'].map(kind => dataFile('appimages', `${stem}.${kind}`))])
        await removeFile(file);
}
