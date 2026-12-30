// SPDX-License-Identifier: GPL-2.0-or-later
//
// A widget's picture with icons in the drawing: what is behind them, the icons, and what is in front (shared/pen.js
// Looks).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {drawPart, indexOf, Pen, placed} from '../shared/pen.js';
import {Face} from './face.js';
import {scaleFactor} from './util.js';

const WHOLE = {aspect: 1, place: [0, 0, 1]};

/** Draws a widget's picture again, whatever it is made of. */
export function repaint(picture) {
    if (picture instanceof LookPicture)
        picture.repaint();
    else if (picture instanceof Face)
        picture.queue_repaint();
    else
        picture.syncSign?.(); // of a super theme (superSign.js)
}

/**
 * An actor goes along with a look that moves. place: where in the look it is, if it isn't all there is to see; size: px
 * of the look's height; i: which of its icons; index: which of several looks side by side
 */
export function carry(actor, clock, look, size, {place = WHOLE.place, i = 0, index = 0} = {}) {
    if (!clock || !look.moves && !look.floats)
        return;
    const shape = {...WHOLE, ...look}, scale = scaleFactor(), rest = placed(shape, place, i, 0);
    actor.set_pivot_point(0.5, 0.5);
    clock.follow(actor, () => {
        const now = placed(shape, place, i, clock.time, index);
        actor.set({
            translation_x: (now.x - rest.x) * size * scale,
            translation_y: (now.y - rest.y) * size * scale,
            rotation_angle_z: now.turn * 360,
            scale_x: now.size,
            scale_y: now.size,
        });
    });
}

export const LookPicture = GObject.registerClass(
class LookPicture extends St.Widget {
    /**
     * look: as in shared/, with draw and maybe front, given data() and ink; aspect: if it isn't the look's own; width:
     * for its height, if there is less room than that. icons: [{make: size => actor, place: [x, y, size]}]; clock: if
     * it moves
     */
    constructor(size, look, {data = () => ({}), ink, icons = [], aspect = look.aspect, width = aspect, clock = null}) {
        const scale = scaleFactor(), fit = Math.min(1, width / aspect), shape = {...look, aspect};
        super({width: size * width * scale, height: size * scale, layout_manager: new Clutter.FixedLayout()});
        const face = part => {
            this.add_child(new Face(size * width, size,
                (cr, w, h, time) => drawPart(new Pen(cr, w, h, aspect, time), shape, data(), ink, part), clock));
        };
        face('draw');
        const [left, top] = [(width - aspect * fit) / 2, (1 - fit) / 2];
        icons.forEach(({make, place}, i) => {
            const [x, y, part] = place, actor = make(Math.round(size * part * fit));
            actor.set_position(Math.round(size * (left + x * fit) * scale), Math.round(size * (top + y * fit) * scale));
            this.add_child(actor);
            carry(actor, clock, shape, size * fit, {place, i, index: indexOf(data())});
        });
        if (look.front)
            face('front');
    }

    /** What is drawn in it, again. */
    repaint() {
        this.get_children().forEach(repaint);
    }
});
