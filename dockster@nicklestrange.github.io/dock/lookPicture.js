// SPDX-License-Identifier: GPL-2.0-or-later
//
// A widget's picture with icons in the drawing: what is behind them, the icons, and what is in front (shared/pen.js Looks).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {Pen} from '../shared/pen.js';
import {Face} from './face.js';
import {scaleFactor} from './util.js';

/** Draws a widget's picture again, whatever it is made of. */
export function repaint(picture) {
    if (picture instanceof LookPicture)
        picture.repaint();
    else if (picture instanceof Face)
        picture.queue_repaint();
}

export const LookPicture = GObject.registerClass(
class LookPicture extends St.Widget {
    /**
     * look: as in shared/, with draw and maybe front, given data() and ink; aspect: if it isn't the look's own; width: for its
     * height, if there is less room than that. icons: [{make: size => actor, place: [x, y, size]}]
     */
    constructor(size, look, {data = () => ({}), ink, icons = [], aspect = look.aspect, width = aspect}) {
        const scale = scaleFactor(), fit = Math.min(1, width / aspect);
        super({width: size * width * scale, height: size * scale, layout_manager: new Clutter.FixedLayout()});
        const face = draw => {
            this.add_child(new Face(size * width, size, (cr, w, h) => draw(new Pen(cr, w, h, aspect), data(), ink)));
        };
        face(look.draw);
        const [left, top] = [(width - aspect * fit) / 2, (1 - fit) / 2];
        for (const {make, place: [x, y, part]} of icons) {
            const actor = make(Math.round(size * part * fit));
            actor.set_position(Math.round(size * (left + x * fit) * scale), Math.round(size * (top + y * fit) * scale));
            this.add_child(actor);
        }
        if (look.front)
            face(look.front);
    }

    /** What is drawn in it, again. */
    repaint() {
        this.get_children().forEach(repaint);
    }
});
