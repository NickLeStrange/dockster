// SPDX-License-Identifier: GPL-2.0-or-later
//
// The icon for picture in picture: icon themes have none that says it.

import St from 'gi://St';

import {roundedBox} from '../shared/shapes.js';
import {scaleFactor} from './util.js';

/** A screen with a small one in its corner, in the colour of the text around it. */
export function pipPicture(size) {
    const px = size * scaleFactor(), area = new St.DrawingArea({width: px, height: px});
    area.connect('repaint', () => {
        const cr = area.get_context();
        const {red, green, blue, alpha} = area.get_theme_node().get_foreground_color();
        const u = px / 16;
        cr.setSourceRGBA(red / 255, green / 255, blue / 255, alpha / 255);
        cr.setLineWidth(1.8 * u);
        roundedBox(cr, u, 2.5 * u, 14 * u, 11 * u, 2 * u);
        cr.stroke();
        roundedBox(cr, 8 * u, 7.5 * u, 5.5 * u, 4.5 * u, u);
        cr.fill();
        cr.$dispose();
    });
    return area;
}
