// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures of a widget's look beside its setting.

import Gtk from 'gi://Gtk';

import {roundedBox} from '../shared/shapes.js';

/** A picture of a look, on a bit of dock. draw(cr, width, height) */
export function preview(settings, keys, draw, aspect = () => 1) {
    const height = 44;
    const area = new Gtk.DrawingArea({content_height: height + 12, valign: Gtk.Align.CENTER, margin_top: 6, margin_bottom: 6});
    area.set_draw_func((_a, cr, w, h) => {
        roundedBox(cr, 0, 0, w, h, 10);
        cr.setSourceRGB(0.12, 0.12, 0.12);
        cr.fill();
        cr.translate(6, 6);
        draw(cr, w - 12, h - 12);
        cr.$dispose();
    });
    const sync = () => {
        area.content_width = Math.round(height * aspect()) + 12;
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
