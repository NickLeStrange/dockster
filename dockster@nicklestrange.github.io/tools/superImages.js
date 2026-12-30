// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pictures that come with a super theme, as files beside it: read once in each size, and painted into a box.

import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';

import {ThemeError} from '../shared/superXml.js';

const MOST_BYTES = 32e6, LONGEST = 8192; // px

function surfaceOf(pixbuf) {
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, pixbuf.get_width(), pixbuf.get_height());
    const cr = new Cairo.Context(surface);
    Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
    cr.paint();
    cr.$dispose();
    return surface;
}

/** Paints this part of a picture, [x, y, w, h] in its px, over the box, without a seam to the one next to it. */
function paintPart(cr, surface, [sx, sy, sw, sh], [x, y, w, h]) {
    if (sw <= 0 || sh <= 0 || w <= 0 || h <= 0)
        return;
    cr.save();
    cr.setAntialias(Cairo.Antialias.NONE);
    cr.rectangle(x, y, w, h);
    cr.clip();
    cr.translate(x, y);
    cr.scale(w / sw, h / sh);
    const pattern = new Cairo.SurfacePattern(surface);
    pattern.setExtend(Cairo.Extend.PAD);
    cr.translate(-sx, -sy);
    cr.setSource(pattern);
    cr.paint();
    cr.restore();
}

/** [from, length] of the three parts of something `whole` long, with ends of these lengths. */
const three = (whole, first, last) => [[0, first], [first, whole - first - last], [whole - last, last]];

export class Images {
    /** folder: the theme's */
    constructor(folder) {
        this._folder = Gio.File.new_for_path(folder);
        this._sizes = new Map();
        this._surfaces = new Map();
    }

    /** [w, h] of the file, in its own px */
    size(name, line) {
        if (!this._sizes.has(name)) {
            const file = this._folder.resolve_relative_path(name);
            try {
                if (file.query_info('standard::size', Gio.FileQueryInfoFlags.NONE, null).get_size() > MOST_BYTES)
                    throw new Error('large');
                const [format, w, h] = GdkPixbuf.Pixbuf.get_file_info(file.get_path());
                if (!format || w < 1 || h < 1 || Math.max(w, h) > LONGEST)
                    throw new Error('size');
                this._sizes.set(name, [w, h]);
            } catch {
                throw new ThemeError(`The picture “${name}” can’t be read, or is too large`, line);
            }
        }
        return this._sizes.get(name);
    }

    /** px: how many there are to be for one of the file's: an SVG is drawn that sharp, others stay as they are */
    _read(name, px, line) {
        const [w, h] = this.size(name, line), isSvg = /\.svg$/i.test(name);
        const by = isSvg ? Math.min(px, LONGEST / Math.max(w, h)) : 1, key = `${name} ${by.toFixed(3)}`;
        if (!this._surfaces.has(key)) {
            const path = this._folder.resolve_relative_path(name).get_path();
            try {
                this._surfaces.set(key, surfaceOf(isSvg
                    ? GdkPixbuf.Pixbuf.new_from_file_at_scale(path, Math.max(1, Math.round(w * by)),
                        Math.max(1, Math.round(h * by)), false)
                    : GdkPixbuf.Pixbuf.new_from_file(path)));
            } catch {
                throw new ThemeError(`The picture “${name}” can’t be read`, line);
            }
        }
        return this._surfaces.get(key);
    }

    /**
     * Paints it into the box [x, y, w, h], in units. unit: px of one; fit: how it fills the box; scale: units for one
     * px of the file, where it keeps its size; slice: px at its top, right, bottom and left that a frame keeps;
     * frame, frames: which of how many that stand side by side in the file
     */
    paint(cr, name, [x, y, w, h], {unit, fit, scale, slice, frame = 0, frames = 1, line}) {
        const [whole, ph] = this.size(name, line), pw = whole / frames;
        const [byWidth, byHeight] = [w / pw, h / ph];
        const keeps = fit === 'tile' || fit === 'frame';
        const by = {inside: Math.min(byWidth, byHeight), cover: Math.max(byWidth, byHeight)}[fit];
        const surface = this._read(name, (keeps ? scale : by ?? Math.max(byWidth, byHeight)) * unit, line);
        const own = surface.getWidth() / whole; // px of what was read for one of the file
        cr.save();
        cr.rectangle(x, y, w, h);
        cr.clip();
        if (fit === 'tile') {
            const pattern = new Cairo.SurfacePattern(surface);
            pattern.setExtend(Cairo.Extend.REPEAT);
            cr.translate(x, y);
            cr.scale(scale / own, scale / own);
            cr.setSource(pattern);
            cr.paint();
        } else if (fit === 'frame') {
            const small = Math.min(scale, w / Math.max(1, slice[1] + slice[3]), h / Math.max(1, slice[0] + slice[2]));
            const [top, right, bottom, left] = slice;
            const from = [three(pw, left, right), three(ph, top, bottom)];
            const to = [three(w, left * small, right * small), three(h, top * small, bottom * small)];
            for (const [j, [sy, sh]] of from[1].entries()) {
                for (const [i, [sx, sw]] of from[0].entries())
                    paintPart(cr, surface, [sx, sy, sw, sh].map(v => v * own),
                        [x + to[0][i][0], y + to[1][j][0], to[0][i][1], to[1][j][1]]);
            }
        } else {
            const wide = by ? pw * by : w, high = by ? ph * by : h;
            paintPart(cr, surface, [pw * frame, 0, pw, ph].map(v => v * own),
                [x + (w - wide) / 2, y + (h - high) / 2, wide, high]);
        }
        cr.restore();
    }
}
