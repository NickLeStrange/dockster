// SPDX-License-Identifier: GPL-2.0-or-later
//
// Keeps an actor right over (or under) another one beside it, such as badges on an icon. Unlike Clutter's own
// BindConstraint it doesn't ask for a new layout each time the other does: what both are in is laid out then anyway, and
// as the display's scale changes GNOME would warn about one that is asked for halfway.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';

export const Overlay = GObject.registerClass(
class Overlay extends Clutter.Constraint {
    /** room: px it is larger on each side */
    constructor(source, room = 0) {
        super();
        this._source = source;
        this.room = room;
    }

    vfunc_update_allocation(_actor, box) {
        const {x1, y1, x2, y2} = this._source.get_allocation_box(), {room} = this;
        box.set_origin(x1 - room, y1 - room);
        box.set_size(x2 - x1 + 2 * room, y2 - y1 + 2 * room);
    }

    /** It asks for no room: Clutter would remember how much, also once the other is smaller. */
    vfunc_update_preferred_size() {
        return [0, 0];
    }
});
