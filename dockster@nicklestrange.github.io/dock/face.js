// SPDX-License-Identifier: GPL-2.0-or-later
//
// A drawing on the dock, sharp at the scale of the screen.

import GObject from 'gi://GObject';
import St from 'gi://St';

import {scaleFactor} from './util.js';

export const Face = GObject.registerClass(
class Face extends St.DrawingArea {
    /** draw(cr, width, height), these in pixels of the screen */
    constructor(width, height, draw) {
        super({width: width * scaleFactor(), height: height * scaleFactor()});
        this._draw = draw;
    }

    vfunc_repaint() {
        const cr = this.get_context();
        this._draw(cr, ...this.get_surface_size());
        cr.$dispose();
    }
});
