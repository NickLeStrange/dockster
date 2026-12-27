// SPDX-License-Identifier: GPL-2.0-or-later
//
// The checkboxes in sticky notes: a small box as if drawn with a pen, and in it, once it is ticked, a tick, a heart, a
// star, a flower, a paw or a smile, which hops in.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import {parseColour} from '../shared/colours.js';
import {_, N_} from '../shared/language.js';
import {animates, scaleFactor} from './util.js';

const TICK_SIZE = 20; // px
const HOP_MS = 420;
const TURN = 2 * Math.PI;

const rgb = colour => parseColour(colour).map(c => c / 255);

function dot(cr, x, y, r) {
    cr.newSubPath();
    cr.arc(x, y, r, 0, TURN);
}

/** Each on a square from -1 to 1. name: [what it is called, its colour, drawing it] */
export const TICK_LOOKS = {
    tick: [N_('Tick'), '#26a269', cr => {
        cr.moveTo(-0.62, 0.02);
        cr.curveTo(-0.42, 0.18, -0.28, 0.4, -0.18, 0.6);
        cr.curveTo(0.08, 0, 0.42, -0.52, 0.92, -0.92);
        cr.setLineWidth(0.34);
        cr.stroke();
    }],
    heart: [_('Heart'), '#e0457b', cr => {
        cr.moveTo(0, 0.78);
        cr.curveTo(-1.35, -0.12, -0.72, -1.05, 0, -0.38);
        cr.curveTo(0.72, -1.05, 1.35, -0.12, 0, 0.78);
        cr.fill();
    }],
    star: [_('Star'), '#f0a30a', cr => {
        for (let i = 0; i < 10; i++) {
            const r = i % 2 ? 0.44 : 0.92, a = i * TURN / 10 - TURN / 4;
            cr.lineTo(r * Math.cos(a), r * Math.sin(a) + 0.05);
        }
        cr.closePath();
        cr.setLineWidth(0.16);
        cr.fillPreserve();
        cr.stroke();
    }],
    flower: [_('Flower'), '#a35fd0', cr => {
        for (let i = 0; i < 5; i++)
            dot(cr, 0.47 * Math.cos(i * TURN / 5 - TURN / 4), 0.47 * Math.sin(i * TURN / 5 - TURN / 4), 0.36);
        cr.fill();
        cr.setSourceRGB(1, 0.85, 0.35);
        dot(cr, 0, 0, 0.27);
        cr.fill();
    }],
    paw: [_('Paw'), '#8a5a3c', cr => {
        cr.moveTo(0, -0.05);
        cr.curveTo(0.5, -0.05, 0.85, 0.75, 0.3, 0.75);
        cr.curveTo(0.1, 0.75, -0.1, 0.75, -0.3, 0.75);
        cr.curveTo(-0.85, 0.75, -0.5, -0.05, 0, -0.05);
        for (const [x, y] of [[-0.68, -0.1], [-0.26, -0.55], [0.26, -0.55], [0.68, -0.1]])
            dot(cr, x, y, 0.2);
        cr.fill();
    }],
    smile: [_('Smile'), '#f2b705', cr => {
        dot(cr, 0, 0, 0.86);
        cr.fill();
        cr.setSourceRGB(0.25, 0.17, 0.02);
        dot(cr, -0.3, -0.2, 0.12);
        dot(cr, 0.3, -0.2, 0.12);
        cr.fill();
        cr.setLineWidth(0.14);
        cr.arc(0, 0.08, 0.44, 0.35, Math.PI - 0.35);
        cr.stroke();
    }],
};

/** The box, its corners a little uneven. */
function drawBox(cr, ink) {
    cr.moveTo(-0.5, -0.78);
    cr.curveTo(-0.1, -0.86, 0.35, -0.8, 0.56, -0.78);
    cr.curveTo(0.84, -0.74, 0.8, -0.5, 0.82, -0.1);
    cr.curveTo(0.8, 0.3, 0.86, 0.76, 0.54, 0.8);
    cr.curveTo(0.2, 0.84, -0.3, 0.78, -0.56, 0.8);
    cr.curveTo(-0.86, 0.76, -0.78, 0.4, -0.82, 0);
    cr.curveTo(-0.8, -0.44, -0.86, -0.74, -0.5, -0.78);
    cr.closePath();
    cr.setSourceRGBA(1, 1, 1, 0.6);
    cr.fillPreserve();
    cr.setSourceRGBA(...rgb(ink), 0.75);
    cr.setLineWidth(0.17);
    cr.stroke();
}

function drawing(size, draw) {
    const area = new St.DrawingArea({width: size * scaleFactor(), height: size * scaleFactor()});
    area.connect('repaint', () => {
        const cr = area.get_context(), [width, height] = area.get_surface_size();
        cr.translate(width / 2, height / 2);
        cr.scale(width / 2.3, height / 2.3);
        cr.setLineCap(1);
        cr.setLineJoin(1);
        draw(cr);
        cr.$dispose();
    });
    return area;
}

/** One of them by itself, to choose. */
export const tickPicture = (look, size) => drawing(size, cr => {
    const [, colour, draw] = TICK_LOOKS[look];
    cr.setSourceRGB(...rgb(colour));
    draw(cr);
});

export const NoteTick = GObject.registerClass(
class NoteTick extends St.Button {
    constructor(look, done) {
        super({
            style_class: 'dockster-note-tick',
            toggle_mode: true,
            checked: done,
            can_focus: true,
            accessible_name: _('Done'),
            y_align: Clutter.ActorAlign.START,
        });
        this._ink = '#000000';
        this._box = drawing(TICK_SIZE, cr => drawBox(cr, this._ink));
        this.look = look;
        const layers = new St.Widget({layout_manager: new Clutter.BinLayout()});
        layers.add_child(this._box);
        this._sign = drawing(TICK_SIZE, cr => {
            const [, colour, draw] = TICK_LOOKS[this._look];
            cr.setSourceRGB(...rgb(colour));
            draw(cr);
        });
        this._sign.set({pivot_point: new Graphene.Point({x: 0.5, y: 0.5}), visible: done});
        layers.add_child(this._sign);
        this.child = layers;
        this.connect('notify::checked', () => this._hop());
    }

    get look() {
        return this._look;
    }

    set look(look) {
        this._look = TICK_LOOKS[look] ? look : 'tick';
        this._sign?.queue_repaint();
    }

    paint(ink) {
        this._ink = ink;
        this._box.queue_repaint();
    }

    _hop() {
        const {_sign: sign, checked} = this;
        sign.remove_all_transitions();
        sign.visible = checked;
        sign.set({scale_x: 1, scale_y: 1, rotation_angle_z: 0});
        if (!checked || !animates())
            return;
        sign.set({scale_x: 0.1, scale_y: 0.1, rotation_angle_z: -50});
        sign.ease({
            scale_x: 1,
            scale_y: 1,
            rotation_angle_z: 0,
            duration: HOP_MS,
            mode: Clutter.AnimationMode.EASE_OUT_BACK,
        });
    }
});
