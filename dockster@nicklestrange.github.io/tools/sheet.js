// SPDX-License-Identifier: GPL-2.0-or-later
//
// The picture in the editor's window (editor.js), under the drawings. Where these made it larger, squares show what
// stays see-through.

import Gdk from 'gi://Gdk?version=4.0';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Gsk from 'gi://Gsk?version=4.0';
import Gtk from 'gi://Gtk?version=4.0';

const SQUARE = 8; // px of the window

const grey = value => new Gdk.RGBA({red: value, green: value, blue: value, alpha: 1});
const rect = (x, y, width, height) => new Graphene.Rect().init(x, y, width, height);

export const Sheet = GObject.registerClass(
class DocksterSheet extends Gtk.Widget {
    /** where(): {scale, x, y: of the picture, whole: what is kept, in px of the picture} */
    constructor(texture, where) {
        super({hexpand: true, vexpand: true, overflow: Gtk.Overflow.HIDDEN});
        this._texture = texture;
        this._where = where;
    }

    vfunc_snapshot(snapshot) {
        const {scale, x, y, whole} = this._where(), {width, height} = this._texture;
        if (whole.width > width || whole.height > height) {
            snapshot.push_repeat(rect(x + whole.x * scale, y + whole.y * scale, whole.width * scale,
                whole.height * scale), rect(0, 0, 2 * SQUARE, 2 * SQUARE));
            snapshot.append_color(grey(0.86), rect(0, 0, 2 * SQUARE, 2 * SQUARE));
            snapshot.append_color(grey(0.74), rect(0, 0, SQUARE, SQUARE));
            snapshot.append_color(grey(0.74), rect(SQUARE, SQUARE, SQUARE, SQUARE));
            snapshot.pop();
        }
        snapshot.append_scaled_texture(this._texture, Gsk.ScalingFilter.TRILINEAR,
            rect(x, y, width * scale, height * scale));
    }
});
