// SPDX-License-Identifier: GPL-2.0-or-later
//
// What an open app stands on, on the taskbar: a tile of clear glass that takes on the main colour of the app's icon
// towards its lower edge. Faint for apps that are open; for the one in use there is a light on under it.

import Cairo from 'cairo';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {cssColour} from '../shared/colours.js';
import {roundedBox} from '../shared/shapes.js';
import {scaleFactor} from './util.js';

const RADIUS = 6; // px
const FAINT = {glass: [[0, 0.03], [0.5, 0.06], [1, 0.34]], rim: [0.1, 0.4], shine: 0.05, light: 0};
const LIT = {glass: [[0, 0.1], [0.4, 0.22], [0.75, 0.52], [1, 0.95]], rim: [0.35, 1], shine: 0.2, light: 0.55};

export const GlassTile = GObject.registerClass(
class GlassTile extends St.DrawingArea {
    constructor() {
        super({reactive: false});
    }

    /** colour: [r, g, b]; lit: the app is in use */
    setLook(colour, lit) {
        const look = `${colour} ${lit}`;
        if (look === this._shown)
            return;
        this._shown = look;
        [this._colour, this._look] = [colour, lit ? LIT : FAINT];
        // (its light falls on what is around it too)
        this.set_style(`border-radius: ${RADIUS}px; ${lit ? `background-color: ${cssColour(colour, 0.08)}; ` +
            `box-shadow: 0 1px 9px 1px ${cssColour(colour, 0.6)};` : ''}`);
        this.queue_repaint();
    }

    /**
     * What can be read on its lower edge in the colour it has there: [r, g, b], or null if it's too faint to matter.
     */
    get ink() {
        const [r, g, b] = this._colour;
        return this._look !== LIT ? null : 0.3 * r + 0.59 * g + 0.11 * b > 165 ? [30, 30, 30] : [255, 255, 255];
    }

    vfunc_repaint() {
        const cr = this.get_context(), [w, h] = this.get_surface_size(), scale = scaleFactor();
        const {_colour: colour, _look: look} = this;
        const rgb = colour.map(c => c / 255);
        const radius = Math.min(RADIUS * scale, w / 2, h / 2);
        const down = stops => {
            const fill = new Cairo.LinearGradient(0, 0, 0, h);
            stops.forEach(([at, alpha]) => fill.addColorStopRGBA(at, ...rgb, alpha));
            return fill;
        };
        roundedBox(cr, 0, 0, w, h, radius);
        cr.clip();
        cr.setSource(down(look.glass));
        cr.paint();
        if (look.light) { // the lamp, just under its lower edge
            const lamp = new Cairo.RadialGradient(0, 0, 0, 0, 0, 1);
            const pale = rgb.map(c => c + (1 - c) * 0.6);
            lamp.addColorStopRGBA(0, ...pale, look.light);
            lamp.addColorStopRGBA(1, ...pale, 0);
            cr.save();
            cr.translate(w / 2, h * 1.02);
            cr.scale(w * 0.62, h * 0.5);
            cr.setSource(lamp);
            cr.paint();
            cr.restore();
        }
        const shine = new Cairo.LinearGradient(0, 0, 0, h * 0.5); // on the glass, from above
        shine.addColorStopRGBA(0, 1, 1, 1, look.shine);
        shine.addColorStopRGBA(1, 1, 1, 1, 0);
        cr.setSource(shine);
        cr.paint();
        roundedBox(cr, scale / 2, scale / 2, w - scale, h - scale, Math.max(0, radius - scale / 2));
        cr.setLineWidth(scale);
        cr.setSource(down([[0, look.rim[0]], [1, look.rim[1]]]));
        cr.stroke();
        cr.$dispose();
    }
});
