// SPDX-License-Identifier: GPL-2.0-or-later
//
// The picture in the editor's window (editor.js), under the drawings. Where these made it larger, it has the colour the
// user chose for that, or squares show what stays see-through.

import Gdk from 'gi://Gdk?version=4.0';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Gsk from 'gi://Gsk?version=4.0';
import Gtk from 'gi://Gtk?version=4.0';

import {beside} from './around.js';

const SQUARE = 8; // px of the window

const grey = value => new Gdk.RGBA({red: value, green: value, blue: value, alpha: 1});
const rect = (x, y, width, height) => new Graphene.Rect().init(x, y, width, height);

export const Sheet = GObject.registerClass(
class DocksterSheet extends Gtk.Widget {
    /**
     * where(): {scale, x, y: of the picture, whole: what is kept, in px of the picture,
     * colour: of what is beside it, or null}
     */
    constructor(texture, where) {
        super({hexpand: true, vexpand: true, overflow: Gtk.Overflow.HIDDEN});
        this._texture = texture;
        this._where = where;
    }

    vfunc_snapshot(snapshot) {
        const {scale, x, y, whole, colour} = this._where(), {width, height} = this._texture;
        const all = rect(x + whole.x * scale, y + whole.y * scale, whole.width * scale, whole.height * scale);
        const isLarger = whole.width > width || whole.height > height;
        if (isLarger && !colour) {
            snapshot.push_repeat(all, rect(0, 0, 2 * SQUARE, 2 * SQUARE));
            snapshot.append_color(grey(0.86), rect(0, 0, 2 * SQUARE, 2 * SQUARE));
            snapshot.append_color(grey(0.74), rect(0, 0, SQUARE, SQUARE));
            snapshot.append_color(grey(0.74), rect(SQUARE, SQUARE, SQUARE, SQUARE));
            snapshot.pop();
        }
        if (isLarger && colour) {
            for (const [left, top, w, h] of beside(whole, width, height)) // a little below the picture: no gap shows
                snapshot.append_color(colour, rect(x + left * scale - 0.5, y + top * scale - 0.5, w * scale + 1,
                    h * scale + 1));
            // Its edge, as it may have the colour of the window.
            const edge = new Gsk.RoundedRect().init_from_rect(all, 0), line = new Gdk.RGBA();
            line.parse('rgba(128, 128, 128, 0.6)');
            snapshot.append_border(edge, [1, 1, 1, 1], [line, line, line, line]);
        }
        snapshot.append_scaled_texture(this._texture, Gsk.ScalingFilter.TRILINEAR,
            rect(x, y, width * scale, height * scale));
    }
});
