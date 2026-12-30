// SPDX-License-Identifier: GPL-2.0-or-later
//
// The cover of what is playing, with round corners, or as a round label. It is read without anything waiting for it;
// until then, and if there is none, it is a note.

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {scaleFactor} from './util.js';

Gio._promisify(Gio.File.prototype, 'read_async');
Gio._promisify(GdkPixbuf.Pixbuf, 'new_from_stream_at_scale_async', 'new_from_stream_finish');

const KEPT_PX = 480; // the shorter side
const MOST = 6;
const covers = new Map(); // song -> its picture, square, or a promise of it: a dock asks for it many times
const {BILINEAR} = GdkPixbuf.InterpType;

/** The middle of a picture, as wide as it is high. */
function square(picture) {
    const {width, height} = picture, side = Math.min(width, height), to = Math.min(side, KEPT_PX);
    return picture.new_subpixbuf((width - side) >> 1, (height - side) >> 1, side, side).scale_simple(to, to, BILINEAR)
        .add_alpha(false, 0, 0, 0);
}

async function load(uri) {
    try {
        const stream = await Gio.File.new_for_uri(uri).read_async(GLib.PRIORITY_DEFAULT, null);
        const picture = await GdkPixbuf.Pixbuf.new_from_stream_at_scale_async(stream, 2 * KEPT_PX, 2 * KEPT_PX, true,
            null);
        stream.close_async(GLib.PRIORITY_LOW, null, null);
        return square(picture);
    } catch {
        return null; // not there, or not a picture
    }
}

/** Its picture, null if there is none, or a promise of either. */
function coverOf({cover, title}) {
    if (!cover)
        return null;
    const key = `${cover}\n${title}`; // (some players use one file for all)
    if (!covers.has(key)) {
        if (covers.size >= MOST)
            covers.delete(covers.keys().next().value);
        covers.set(key, load(cover).then(picture => {
            if (!picture)
                covers.delete(key); // it may be there the next time
            else if (covers.has(key))
                covers.set(key, picture);
            return picture;
        }));
    }
    return covers.get(key);
}

export const forgetCovers = () => covers.clear();

/** Its pixels with the corners cut off; r: how round they are. */
function rounded(picture, r) {
    const pixels = picture.get_pixels(), {width, height, rowstride} = picture;
    for (let row = 0; row < height; row++) {
        const down = Math.max(0, r - Math.min(row, height - 1 - row) - 0.5);
        const gone = r - Math.sqrt(Math.max(0, r * r - down * down));
        for (let i = 0; i < gone; i++) {
            const alpha = Math.round(255 * Math.max(0, i + 1 - gone));
            pixels[row * rowstride + i * 4 + 3] = pixels[row * rowstride + (width - 1 - i) * 4 + 3] = alpha;
        }
    }
    return pixels;
}

export const Cover = GObject.registerClass(
class Cover extends St.Widget {
    /** player: or null; size: px of CSS; round: its corners, as a part of that: 0.5 is a circle */
    constructor(player, size, round = 0.1) {
        const px = Math.round(size * scaleFactor());
        super({width: px, height: px, layout_manager: new Clutter.BinLayout()});
        this._note = new St.Icon({
            icon_name: 'audio-x-generic-symbolic',
            icon_size: Math.round(size * (round < 0.5 ? 0.8 : 0.5)),
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this._note);
        this.connect('destroy', () => (this._isGone = true));
        const picture = player && coverOf(player);
        const show = found => found && !this._isGone && this._show(found, px, round);
        if (picture instanceof Promise)
            picture.then(show).catch(e => console.error(e));
        else
            show(picture);
    }

    get hasPicture() {
        return !this._note.visible;
    }

    _show(picture, px, round) {
        const fitting = picture.scale_simple(px, px, BILINEAR);
        const image = St.ImageContent.new_with_preferred_size(px, px);
        image.set_bytes(global.stage.context.get_backend().get_cogl_context(), rounded(fitting, px * round),
            Cogl.PixelFormat.RGBA_8888, px, px, fitting.rowstride);
        this.content = image;
        this._note.visible = false;
    }
});
