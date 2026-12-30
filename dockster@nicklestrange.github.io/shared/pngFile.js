// SPDX-License-Identifier: GPL-2.0-or-later
//
// Writes a drawing as a PNG file. Cairo doesn't tell when that fails, such as on a full drive, so it is looked at
// afterwards: a whole one has its end. What was there before stays until then.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_} from './language.js';

const END = 'IEND';
const AFTER = 8; // bytes: the word and its checksum end the file

function isWhole(file) {
    try {
        const size = file.query_info('standard::size', Gio.FileQueryInfoFlags.NONE, null).get_size();
        const stream = file.read(null);
        stream.seek(Math.max(0, size - AFTER), GLib.SeekType.SET, null);
        const bytes = stream.read_bytes(END.length, null).toArray();
        stream.close(null);
        return new TextDecoder('latin1').decode(bytes) === END;
    } catch {
        return false;
    }
}

/** The new file, for this user only if it takes the place of another: gives what that one lets others do, or null. */
function begin(file, part) {
    try {
        const info = file.query_info('unix::mode', Gio.FileQueryInfoFlags.NONE, null);
        const {PRIVATE, REPLACE_DESTINATION} = Gio.FileCreateFlags;
        part.replace(null, false, PRIVATE | REPLACE_DESTINATION, null).close(null);
        return info.get_attribute_uint32('unix::mode') & 0o777;
    } catch { // there is none yet
        return null;
    }
}

/** Throws if it can't be written. */
export function writePng(surface, path) {
    const file = Gio.File.new_for_path(path), part = Gio.File.new_for_path(`${path}.part`);
    const mode = begin(file, part);
    surface.writeToPNG(part.get_path());
    if (!isWhole(part)) {
        try {
            part.delete(null);
        } catch {} // it was never there
        throw new Error(_('The picture can’t be written. Is the drive full?'));
    }
    if (mode) {
        try {
            part.set_attribute_uint32('unix::mode', mode, Gio.FileQueryInfoFlags.NONE, null);
        } catch {} // that drive has none
    }
    part.move(file, Gio.FileCopyFlags.OVERWRITE, null, null);
}
