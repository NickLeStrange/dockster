// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures the user chose for an app, Show Apps or the start menu. They can be anywhere, also on a network drive that
// doesn't answer, so looking at one never holds up the desktop: it is taken to be there until it turns out to be gone.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {dominant, FALLBACK, SAMPLE_PX, suited} from './iconColour.js';

Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.File.prototype, 'read_async');
Gio._promisify(GdkPixbuf.Pixbuf, 'new_from_stream_at_scale_async', 'new_from_stream_finish');

const known = new Map(); // uri -> {isGone, isChecking, colour}
let changed = null;
let cancellable = null;

/** then(): one went or came back, or its colour is known now. */
export function followOwnPictures(then) {
    changed = then;
    cancellable = new Gio.Cancellable();
}

export function forgetOwnPictures() {
    cancellable?.cancel();
    cancellable = changed = null;
    known.clear();
}

/** The picture at this address (a Gio.FileIcon), or null: there is none, or it is gone. */
export function ownPicture(uri) {
    if (!uri)
        return null;
    if (!known.has(uri))
        known.set(uri, {isGone: false, isChecking: false, colour: null});
    const picture = known.get(uri), file = Gio.File.new_for_uri(uri);
    if (!picture.isChecking && cancellable)
        check(file, picture, cancellable);
    return picture.isGone ? null : new Gio.FileIcon({file});
}

/** Its main colour, as iconColour() has it for other icons. */
export function ownPictureColour(icon, light) {
    return suited(known.get(icon.file.get_uri())?.colour ?? FALLBACK, light);
}

/** Each time it is used, as it may have been deleted since. */
async function check(file, picture, stopped) {
    picture.isChecking = true;
    const isGone = !await isThere(file, stopped);
    const colour = isGone ? null : picture.colour ?? await colourOf(file, stopped);
    picture.isChecking = false;
    const isNew = isGone !== picture.isGone || colour !== picture.colour;
    Object.assign(picture, {isGone, colour});
    if (isNew && !stopped.is_cancelled())
        changed();
}

async function isThere(file, stopped) {
    try {
        await file.query_info_async('standard::type', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, stopped);
        return true;
    } catch {
        return false;
    }
}

async function colourOf(file, stopped) {
    try {
        const stream = await file.read_async(GLib.PRIORITY_DEFAULT, stopped);
        const pixbuf = await GdkPixbuf.Pixbuf.new_from_stream_at_scale_async(stream, SAMPLE_PX, SAMPLE_PX, true,
            stopped);
        stream.close_async(GLib.PRIORITY_LOW, null, null);
        return dominant(pixbuf);
    } catch {
        return FALLBACK; // not a picture that can be read
    }
}
