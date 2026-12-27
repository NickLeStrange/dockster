// SPDX-License-Identifier: GPL-2.0-or-later
//
// The line between the dock's sections (pinned apps, running apps, folders), in the style chosen in the settings.
// Drawn along its own length, so each style is the same for a dock at the bottom and one on a side.

import Cairo from 'cairo';
import GObject from 'gi://GObject';
import St from 'gi://St';

const WHITE = [1, 1, 1], BLACK = [0, 0, 0];

function line(cr, ink, x, width, length) {
    cr.setSourceRGBA(...ink, 0.18);
    cr.rectangle(x, 0, width, length);
    cr.fill();
}

function pill(cr, width, from, to) {
    const r = width / 2;
    cr.newPath();
    cr.arc(r, from + r, r, Math.PI, 0);
    cr.arc(r, to - r, r, 0, Math.PI);
    cr.closePath();
    cr.fill();
}

/** Each: how thick it is, px, and how to draw it from top to bottom. */
const STYLES = {
    line: {thickness: 1, draw: (cr, ink, width, length) => line(cr, ink, 0, width, length)},
    faded: {
        thickness: 2,
        draw(cr, ink, width, length) {
            const fade = new Cairo.LinearGradient(0, 0, 0, length);
            fade.addColorStopRGBA(0, ...ink, 0);
            fade.addColorStopRGBA(0.5, ...ink, 0.5);
            fade.addColorStopRGBA(1, ...ink, 0);
            cr.setSource(fade);
            cr.rectangle(0, 0, width, length);
            cr.fill();
        },
    },
    double: {
        thickness: 5,
        draw(cr, ink, width, length) {
            line(cr, ink, 0, width / 5, length);
            line(cr, ink, width * 4 / 5, width / 5, length);
        },
    },
    bar: {
        thickness: 4,
        draw(cr, ink, width, length) {
            cr.setSourceRGBA(...ink, 0.35);
            pill(cr, width, length * 0.25, length * 0.75);
        },
    },
    dots: {
        thickness: 4,
        draw(cr, ink, width, length) {
            cr.setSourceRGBA(...ink, 0.45);
            for (const i of [-1, 0, 1]) {
                const middle = length / 2 + i * width * 2.5;
                pill(cr, width, middle - width / 2, middle + width / 2);
            }
        },
    },
};

export const DockSeparator = GObject.registerClass(
class DockSeparator extends St.DrawingArea {
    constructor() {
        super({style_class: 'dockster-separator'});
        this.setLook('line', false, false);
    }

    /**
     * style: as in the settings; vertical: on a dock on a side of the screen, where it lies flat; light: the dock is
     */
    setLook(style, vertical, light) {
        this._look = STYLES[style] ?? STYLES.line;
        this._flat = vertical;
        this._ink = light ? BLACK : WHITE;
        this.set_style(`${vertical ? 'height' : 'width'}: ${this._look.thickness}px;`);
        this.queue_repaint();
    }

    vfunc_repaint() {
        const cr = this.get_context();
        const [width, height] = this.get_surface_size();
        if (this._flat) {
            // Turned on its side: what is drawn down goes across.
            cr.translate(0, height);
            cr.rotate(-Math.PI / 2);
            this._look.draw(cr, this._ink, height, width);
        } else {
            this._look.draw(cr, this._ink, width, height);
        }
        cr.$dispose();
    }
});
