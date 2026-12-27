// SPDX-License-Identifier: GPL-2.0-or-later
//
// A drawing on the dock, sharp at the scale of the screen.

import GObject from 'gi://GObject';
import St from 'gi://St';

import {scaleFactor} from './util.js';

export const Face = GObject.registerClass(
class Face extends St.DrawingArea {
    /**
     * draw(cr, width, height, time), these in pixels of the screen; clock: lookClock.js, if it moves: else its time is
     * 0
     */
    constructor(width, height, draw, clock = null) {
        super({width: width * scaleFactor(), height: height * scaleFactor()});
        this._draw = draw;
        this._clock = clock;
        clock?.follow(this, () => this.queue_repaint());
    }

    vfunc_repaint() {
        const cr = this.get_context();
        this._draw(cr, ...this.get_surface_size(), this._clock?.time ?? 0);
        cr.$dispose();
    }
});
