// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is drawn behind the dock's icons: its background, in the colour or gradient, transparency and corner radius of
// the moment. An actor of its own, under the dock, so it can grow with the zoomed icons (zoom.js) without laying the
// dock out again, and so Blur my Shell can blur behind it.
//
// Blur my Shell blurs the docks it knows by their actors' names and shape. One of them is a container named
// DhruvaContainer holding a `boxActor` (what is on the dock) and a `bgActor` (its background, whose size and corner
// radius the blur takes); it puts its blur between the two. The backdrop has that shape, so it is blurred like any
// other dock, as a dock and stretched. While it is, the blur is the background and ours is clear; a colour the user has
// chosen goes over the blur. The radial dock (radial.js) has a backdrop of the same shape.

import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {cssColour} from '../shared/colours.js';
import {drawGradient} from '../shared/gradients.js';
import {roundedBox} from '../shared/shapes.js';
import {scaleFactor} from './util.js';

const BLUR_NAME = 'DhruvaContainer'; // the name Blur my Shell looks for
const PLAIN_NAME = 'docksterBackdrop';
const SIDES = ['top', 'right', 'bottom', 'left'];

/** Fills what it is in with a gradient. */
export const GradientFill = GObject.registerClass(
class GradientFill extends St.DrawingArea {
    /** look: {gradient, alpha, radii}, the radii in px as roundedBox() takes them */
    setLook(look) {
        this._look = look;
        this.queue_repaint();
    }

    vfunc_repaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const {gradient, alpha, radii} = this._look;
        roundedBox(cr, 0, 0, w, h, radii.map(r => Math.min(r * scaleFactor(), w / 2, h / 2)));
        cr.clip();
        drawGradient(cr, w, h, gradient, alpha);
        cr.$dispose();
    }
});

export const Backdrop = GObject.registerClass({
    Signals: {'blurred-changed': {}},
}, class DocksterBackdrop extends St.Widget {
    constructor({blurrable}) {
        super({name: blurrable ? BLUR_NAME : PLAIN_NAME, reactive: false});
        this.bgActor = new St.Widget({name: 'docksterBackground', style_class: 'dockster-background'});
        this.boxActor = new St.Widget({name: 'docksterBox'});
        this.add_child(this.bgActor);
        this.add_child(this.boxActor);
        const changed = () => this.emit('blurred-changed');
        this.connect('child-added', changed);
        this.connect('child-removed', changed);
    }

    /** Blur my Shell (or anything else that knows this shape) has put a blur in. */
    get blurred() {
        return this.get_children().some(c => c !== this.bgActor && c !== this.boxActor);
    }

    /** A blur goes first: cleaning up, Blur my Shell still wants the others. */
    destroy() {
        this.get_children().filter(child => child !== this.bgActor && child !== this.boxActor)
            .forEach(blur => blur.destroy());
        super.destroy();
    }

    /** Its place and size. */
    setRect({x, y, width, height}) {
        this.set_position(x, y);
        this.set_size(width, height);
        this.boxActor.set_size(width, height);
        this._rect = {width, height};
        this._layOut();
    }

    /** Where the background itself is in that. */
    _boxIn({width, height}) {
        return {x: 0, y: 0, width, height};
    }

    _layOut() {
        if (!this._rect)
            return;
        const box = this._boxIn(this._rect);
        this.bgActor.set(box);
        this._tint?.set(box);
        this._border?.set(box);
        this._fill?.set_size(box.width, box.height);
    }

    /**
     * colour: [r, g, b]; gradient: as gradients.js has them, or null; opacity: 0..1; tint: the same, of the colour over
     * a blur; radius: of the corners, px; edge: the screen edge it sits against (square there), or null; border:
     * {width, colour, sides}, or null
     */
    setLook({colour, gradient, opacity, tint, radius, edge, border = null}) {
        const square = {bottom: [2, 3], top: [0, 1], left: [0, 3], right: [1, 2]}[edge] ?? [];
        const radii = [0, 1, 2, 3].map(corner => square.includes(corner) ? 0 : radius);
        const corners = `border-radius: ${radii.map(r => `${r.toFixed(1)}px`).join(' ')};`;
        const style = alpha => `background-color: ${cssColour(colour, alpha)}; ${corners}`;
        if (tint && !this._tint) {
            this._tint = new St.Widget({name: 'docksterTint'});
            this.boxActor.insert_child_at_index(this._tint, 0);
        } else if (!tint && this._tint) {
            if (this._fill?.get_parent() === this._tint)
                this._fill = null; // goes with it
            this._tint.destroy();
            this._tint = null;
        }
        this._tint?.set_style(style(gradient ? 0 : tint));
        this.bgActor.set_style(style(gradient ? 0 : opacity));
        this._setGradient(gradient, tint || opacity, radii);
        this._setBorder(border, corners);
        this._layOut();
    }

    /** Over all else, so that a blur or a gradient is inside it. */
    _setBorder(border, corners) {
        if (!border) {
            this._border?.destroy();
            this._border = null;
            return;
        }
        if (!this._border) {
            this._border = new St.Widget({name: 'docksterBorder'});
            this.boxActor.add_child(this._border);
        }
        const {width, colour, sides = SIDES} = border;
        const widths = SIDES.map(side => `border-${side}-width: ${sides.includes(side) ? width : 0}px;`);
        this._border.set_style(`border: 0 solid ${cssColour(colour)}; ${widths.join(' ')} ${corners}`);
    }

    _setGradient(gradient, alpha, radii) {
        const parent = this._tint ?? this.bgActor;
        if (this._fill && (!gradient || !alpha || this._fill.get_parent() !== parent)) {
            this._fill.destroy();
            this._fill = null;
        }
        if (!gradient || !alpha)
            return;
        if (!this._fill) {
            this._fill = new GradientFill({name: 'docksterGradient'});
            parent.add_child(this._fill);
        }
        this._fill.setLook({gradient, alpha, radii});
    }
});

/** The dock's: it goes where the dock goes. */
export const DockBackdrop = GObject.registerClass(
class DockBackdrop extends Backdrop {
    constructor(dock, params) {
        super(params);
        this._dock = dock;
        this._delegate = dock.iconDrops.delegate; // where it reaches past the dock, icons can be dropped too
        this._spread = [0, 0];
        dock.get_parent().insert_child_below(this, dock);
        dock.connectObject(
            'notify::translation-x', () => this._follow(),
            'notify::translation-y', () => this._follow(),
            'notify::scale-x', () => this._follow(),
            'notify::scale-y', () => this._follow(),
            'notify::opacity', () => this._follow(),
            'notify::visible', () => this._follow(), this);
        this._follow();
    }

    _follow() {
        const {translation_x, translation_y, scale_x, scale_y, pivot_point, opacity, visible, skin} = this._dock;
        this.set({translation_x, translation_y, scale_x, scale_y, pivot_point, opacity,
            visible: visible && (!skin?.on || skin.glass !== null)});
    }

    /** A super theme has a bar of its own: if that is glass, only the blur behind it is wanted. */
    syncVisible() {
        this._follow();
    }

    /** Without the dock's slide in and out. */
    setRect(rect) {
        super.setRect(rect);
        // Layout changes can restack chrome: keep below the dock.
        const siblings = this.get_parent().get_children();
        if (siblings.indexOf(this) > siblings.indexOf(this._dock))
            Main.uiGroup.set_child_below_sibling(this, this._dock);
    }

    /** How far the background reaches past the dock at its start and end (left/right, or top/bottom on a side). */
    setSpread(start, end) {
        this._spread = [start, end];
        this._layOut();
    }

    _boxIn({width, height}) {
        const [start, end] = this._spread;
        return this._dock.vertical ? {x: 0, y: -start, width, height: height + start + end} : {
            x: -start,
            y: 0,
            width: width + start + end,
            height,
        };
    }
});
