// SPDX-License-Identifier: GPL-2.0-or-later
//
// How far what opens from the dock stays from it: all the same, whatever it is, whatever it opens from, and however
// large the icon under the pointer is. GNOME puts a menu against an actor, so it gets one that is just far enough away.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {scaleFactor} from './util.js';

const CLEAR = 12; // px between the dock's edge and what opens (a bubble's arrow is in between)

/** The button that something is in, or null. */
function buttonOf(actor) {
    while (actor && !(actor instanceof St.Button))
        actor = actor.get_parent();
    return actor;
}

export function rectOf(actor) {
    const extents = actor.get_transformed_extents(), {x, y} = extents.get_top_left();
    return {x, y, width: extents.get_width(), height: extents.get_height()};
}

export class StandOff {
    /** box: GNOME's box pointer of a menu; drawn: it draws its own background, with an arrow (popup.js) */
    constructor(box, drawn = false) {
        this._box = box;
        this._drawn = drawn;
    }

    /** What there is around it that isn't seen: px between its edge on that side and what is drawn. */
    _unseen(side) {
        const node = this._box.get_theme_node(), rise = node.get_length('-arrow-rise');
        const upright = side === St.Side.TOP || side === St.Side.BOTTOM;
        const own = side === St.Side.TOP || side === St.Side.LEFT ? 0
            : (upright
                ? [St.Side.TOP, St.Side.BOTTOM]
                : [St.Side.LEFT, St.Side.RIGHT]).reduce((sum, s) => sum + node.get_margin(s), 0);
        if (this._drawn)
            return rise + own;
        const content = this.content ?? this._box.bin.child; // (menus of the dock say what theirs is)
        return rise + own + node.get_length('-arrow-border-width') + (content?.get_theme_node().get_margin(side) ?? 0);
    }

    /**
     * For a menu that has just been opened. dock: as a menu knows it; source: what it opens from; at: another place for
     * it, {x, y, width, height}; clear: px; over: as it, where along the dock's edge
     */
    sync(dock, source, side, {alignment = 0.5, at = null, clear = CLEAR, over = null} = {}) {
        const button = buttonOf(source);
        if (!button && !at)
            return;
        if (!this._actor) {
            this._actor = new St.Widget({name: 'docksterStandOff', reactive: false});
            this._actor.connect('destroy', () => (this._actor = null)); // (with the shell, when that stops)
            Main.uiGroup.insert_child_at_index(this._actor, 0); // it has its place before the menu
        }
        const place = at ?? over ?? rectOf(source);
        const edge = at ?? dock.edgeRect?.() ?? rectOf(button);
        const away = clear * scaleFactor() - this._unseen(side) - this._box.get_theme_node()
            .get_length('-boxpointer-gap');
        const [upright, start] = [side === St.Side.TOP || side === St.Side.BOTTOM,
            side === St.Side.BOTTOM || side === St.Side.RIGHT];
        const {x, y, width, height} = upright ? {...place, y: edge.y, height: edge.height} : {
            ...place,
            x: edge.x,
            width: edge.width,
        };
        const far = start ? -away : away;
        const [x1, y1, w, h] = [x + (upright ? 0 : far), y + (upright ? far : 0), width, height].map(Math.round);
        this._actor.set_position(x1, y1);
        this._actor.set_size(w, h);
        // now: the menu may be laid out before it
        this._actor.allocate(new Clutter.ActorBox({x1, y1, x2: x1 + w, y2: y1 + h}));
        this._box.setPosition(this._actor, alignment);
    }

    destroy() {
        this._actor?.destroy();
    }
}
