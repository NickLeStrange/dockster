// SPDX-License-Identifier: GPL-2.0-or-later
//
// An icon's picture, sharp at rest and zoomed (zoom.js): drawn at its own size, and, for zooming, at its largest too and
// shown scaled down from that. Both are made up front, as icons load a moment after they are asked for.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

export const IconImage = GObject.registerClass(
class IconImage extends St.Widget {
    /** @param {(size: number) => Clutter.Actor} make - makes the picture at a size */
    _init(make) {
        super._init({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this._make = make;
    }

    /** size in px; zoom: how large it may get (1 = never larger); aspect: how wide it is for its height */
    setSize(size, zoom, aspect = 1) {
        this.destroy_all_children();
        this._large = null;
        const px = size * St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this.set_size(px * aspect, px);
        this._normal = this._make(size);
        this.add_child(this._normal);
        if (zoom > 1) {
            const large = Math.ceil(size * zoom);
            this._large = this._make(large);
            this._large.set_pivot_point(0, 0);
            this._large.set_scale(size / large, size / large);
            this._large.opacity = 0;
            this.add_child(this._large);
        }
    }

    set zoomed(value) {
        if (!this._large || value === (this._large.opacity === 255))
            return;
        this._large.opacity = value ? 255 : 0;
        this._normal.opacity = value ? 0 : 255;
    }

    /** Both pictures, for changing what they show. */
    get pictures() {
        return [this._normal, this._large].filter(Boolean);
    }
});

/** What the dock's icons have in common when zooming: grow from the dock's edge, the marks of its windows staying as they are. */
export function zoomIcon(icon, image, marks, scale) {
    icon.set_scale(scale, scale);
    marks?.set_scale(1 / scale, 1 / scale);
    image.zoomed = scale > 1.01;
}

/** Icons grow away from the screen edge the dock is on. */
export function zoomPivot(position) {
    return {bottom: [0.5, 1], left: [0, 0.5], right: [1, 0.5]}[position];
}
