// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures for the user's own looks: whatever the PC can open becomes one PNG, with the frames of a moving one side by
// side.

import Cairo from 'cairo';
import Gdk from 'gi://Gdk';
import GdkPixbuf from 'gi://GdkPixbuf';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import {_} from '../shared/language.js';
import {writePng} from '../shared/pngFile.js';

const LARGEST = 512, LARGEST_FRAME = 256, LARGEST_SHEET = 4096; // px
const MOST_FRAMES = 60;
const MOST_BYTES = 30 * 1024 * 1024;
const USUAL_MS = 100; // for each of several pictures
const LEAST_MS = 20;
const LONGEST = 120; // frames there can be, of which some are left out if there are too many

/** Smaller if it is larger than that, never larger. */
function fitted(pixbuf, largest) {
    const [w, h] = [pixbuf.get_width(), pixbuf.get_height()];
    const scale = Math.min(1, largest / Math.max(w, h));
    return scale < 1
        ? pixbuf.scale_simple(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)),
            GdkPixbuf.InterpType.BILINEAR)
        : pixbuf;
}

/**
 * The frames of a moving picture, and how long each shows: {frames, ms}. It doesn't tell how many there are: that is
 * when all begins again, or when it stops.
 */
function framesOf(animation) {
    const at = new GLib.TimeVal({tv_sec: 0, tv_usec: 0});
    const iter = animation.get_iter(at);
    const frames = [];
    const marks = [];
    const times = [];
    for (let i = 0; i < 2 * LONGEST; i++) {
        const pixbuf = iter.get_pixbuf(), ms = iter.get_delay_time();
        marks.push(GLib.compute_checksum_for_bytes(GLib.ChecksumType.SHA256, pixbuf.read_pixel_bytes()));
        times.push(ms < 0 ? USUAL_MS : Math.max(LEAST_MS, ms));
        if (i < LONGEST)
            frames.push(fitted(pixbuf.copy(), LARGEST_FRAME));
        if (ms < 0)
            break;
        at.add(ms * 1000);
        iter.advance(at);
    }
    let count = 1;
    while (count < frames.length && marks.some((mark, i) => i >= count && mark !== marks[i - count]))
        count++;
    const whole = times.slice(0, count).reduce((sum, ms) => sum + ms, 0);
    const shown = Math.min(count, MOST_FRAMES);
    return {frames: Array.from({length: shown}, (_v, i) => frames[Math.floor(i * count / shown)]), ms: whole / shown};
}

function read(file) {
    if (file.query_info('standard::size', Gio.FileQueryInfoFlags.NONE, null).get_size() > MOST_BYTES)
        throw new Error(_('“{name}” is too large. A picture can be 30 MB at most.', {name: file.get_basename()}));
    const animation = GdkPixbuf.PixbufAnimation.new_from_file(file.get_path());
    return animation.is_static_image()
        ? {still: animation.get_static_image().apply_embedded_orientation()}
        : framesOf(animation);
}

/**
 * Writes one picture, or several as the frames of one that moves, as `name` in the folder. Returns how a look has it:
 * {picture, frames, columns, seconds, aspect}. isSheet: it is one already, with all frames in it
 */
export function makePicture(files, folder, name, {isSheet = false} = {}) {
    let frames = [], ms = USUAL_MS;
    try {
        for (const file of files.slice(0, MOST_FRAMES)) {
            const {still, ...moving} = read(file);
            if (still) {
                frames.push(fitted(still, isSheet ? LARGEST_SHEET : files.length > 1 ? LARGEST_FRAME : LARGEST));
            } else {
                frames.push(...moving.frames);
                ({ms} = moving);
            }
        }
    } catch (e) {
        throw e instanceof GLib.Error
            ? new Error(_('This picture can’t be opened: {problem}', {problem: e.message}))
            : e;
    }
    frames = frames.slice(0, MOST_FRAMES);
    const [w, h] = ['get_width', 'get_height'].map(size => Math.max(...frames.map(frame => frame[size]())));
    const columns = Math.ceil(Math.sqrt(frames.length)), rows = Math.ceil(frames.length / columns);
    const sheet = new Cairo.ImageSurface(Cairo.Format.ARGB32, w * columns, h * rows);
    const cr = new Cairo.Context(sheet);
    frames.forEach((frame, i) => {
        const [x, y] = [i % columns * w + (w - frame.get_width()) / 2,
            Math.floor(i / columns) * h + (h - frame.get_height()) / 2];
        Gdk.cairo_set_source_pixbuf(cr, frame, x, y);
        cr.paint();
    });
    cr.$dispose();
    GLib.mkdir_with_parents(folder.get_path(), 0o700);
    writePng(sheet, folder.get_child(name).get_path());
    return {
        picture: name,
        frames: frames.length,
        columns,
        seconds: Math.max(0.1, Math.round(frames.length * ms) / 1000),
        aspect: w / h,
    };
}
