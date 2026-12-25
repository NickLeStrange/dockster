// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures of a widget's look beside its setting.

import Gtk from 'gi://Gtk';

import {roundedBox} from '../shared/shapes.js';

const ROOM = 6; // px round what is drawn

/** For Gtk.DrawingArea.set_draw_func(): on a bit of dock. draw(cr, width, height) */
export function drawOnDock(draw) {
    return (_area, cr, w, h) => {
        roundedBox(cr, 0, 0, w, h, 10);
        cr.setSourceRGB(0.12, 0.12, 0.12);
        cr.fill();
        cr.translate(ROOM, ROOM);
        draw(cr, w - 2 * ROOM, h - 2 * ROOM);
        cr.$dispose();
    };
}

/** A picture of a look. widest: px */
export function preview(settings, keys, draw, aspect = () => 1, widest = Infinity) {
    const height = 44;
    const area = new Gtk.DrawingArea({content_height: height + 2 * ROOM, valign: Gtk.Align.CENTER, margin_top: 6, margin_bottom: 6});
    area.set_draw_func(drawOnDock(draw));
    const sync = () => {
        area.content_width = Math.round(Math.min(widest, height * aspect())) + 2 * ROOM;
        area.queue_draw();
    };
    sync();
    keys.forEach(key => settings.connect(`changed::${key}`, sync));
    return area;
}

export function withPreview(row, area) {
    row.add_prefix(area);
    return row;
}
