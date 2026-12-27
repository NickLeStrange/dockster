// SPDX-License-Identifier: GPL-2.0-or-later
//
// An app's icon as a stack of its windows (shared/stackLooks.js).

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {cssColour} from '../shared/colours.js';
import {STACK_LOOKS} from '../shared/stackLooks.js';
import {scaleFactor} from './util.js';

const CARD_RADIUS = 0.18; // of the icon's size

/** make(size): the app's picture; ink: what shows on the dock, for the cards */
export function stackPicture(look, count, size, make, ink) {
    const px = size * scaleFactor();
    const stack = new St.Widget({layout_manager: new Clutter.FixedLayout(), width: px, height: px});
    for (const layer of STACK_LOOKS[look](count)) {
        const width = layer.width ?? layer.size, height = layer.height ?? layer.size;
        let actor;
        if (layer.card) {
            actor = new St.Widget({
                width: Math.round(width * px),
                height: Math.round(height * px),
                style: `background-color: ${cssColour(ink, layer.shade * 0.7)}; border-radius: ${Math.round(size * CARD_RADIUS)}px;`,
            });
        } else {
            actor = make(Math.round(size * layer.size));
            actor.opacity = Math.round(255 * layer.shade);
            actor.set_pivot_point(0.5, 0.5);
            actor.rotation_angle_z = layer.angle;
        }
        actor.set_position(Math.round((layer.x - width / 2) * px), Math.round((layer.y - height / 2) * px));
        stack.add_child(actor);
    }
    return stack;
}
