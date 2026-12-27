// SPDX-License-Identifier: GPL-2.0-or-later
//
// Finds the video in a window, for picture in picture (pip.js): the part that moves. It looks at small pictures of the
// window for a few seconds, and then a while longer in case more of it moves: someone who sits still and talks, say.
// The pictures are looked at and forgotten; nothing is kept or sent.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {Motion, union} from '../shared/motion.js';

Gio._promisify(Shell.Screenshot, 'composite_to_stream');

const WIDTH = 256; // px of the small pictures
const FIRST = 7, FIRST_MS = 350; // pictures before it says where the video is, and how long apart
const LATER = 14, LATER_MS = 1200;
const WHOLE = 0.9; // of the window: it is all video
const MORE = 1.05; // times as large, to be worth changing to

export class VideoFinder {
    /** found({x, y, width, height}): in parts of the window's frame, perhaps several times; null: it is all video */
    constructor(window, found) {
        this._window = window;
        this._found = found;
        this._count = 0;
        this._box = null;
        this._queue(FIRST_MS);
    }

    _queue(ms) {
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, ms, () => {
            this._id = 0;
            this._look().catch(e => console.warn(`dockster: can't look for the video: ${e.message}`));
            return GLib.SOURCE_REMOVE;
        });
    }

    async _look() {
        const actor = this._window.get_compositor_private();
        const texture = actor?.paint_to_content(null)?.get_texture();
        if (texture) {
            const frame = this._window.get_frame_rect();
            const buffer = this._window.get_buffer_rect();
            const scale = actor.get_resource_scale();
            const area = [frame.x - buffer.x, frame.y - buffer.y, frame.width,
                frame.height].map(n => Math.round(n * scale));
            const stream = Gio.MemoryOutputStream.new_resizable(); // (it isn't to be had without one)
            const picture = await Shell.Screenshot.composite_to_stream(texture, ...area, scale, null, 0, 0, 1, stream);
            if (this._stopped)
                return;
            this._motion ??= new Motion(WIDTH, Math.max(1, Math.round(WIDTH * frame.height / frame.width)));
            const small = picture.scale_simple(this._motion.width, this._motion.height, GdkPixbuf.InterpType.BILINEAR);
            this._motion.add(small.get_pixels(), small.get_rowstride(), small.get_n_channels());
        }
        this._count++;
        if (this._count >= FIRST)
            this._tell();
        if (this._stopped)
            return;
        if (this._count < FIRST + LATER)
            this._queue(this._count < FIRST ? FIRST_MS : LATER_MS);
        else
            this.stop();
    }

    _tell() {
        const now = this._motion?.box();
        if (!now)
            return;
        const box = this._box ? union(this._box, now) : now, size = box.width * box.height;
        if (this._box && size < this._box.width * this._box.height * MORE)
            return;
        this._box = box;
        this._found(size > WHOLE ? null : box);
    }

    stop() {
        if (this._id)
            GLib.Source.remove(this._id);
        this._id = 0;
        this._stopped = true;
    }
}
