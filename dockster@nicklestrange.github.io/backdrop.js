// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is drawn behind the dock's icons: its background, in the colour, transparency and corner radius of the
// moment. An actor of its own, under the dock, so it can grow with the zoomed icons (zoom.js) without laying the dock
// out again, and so Blur my Shell can blur behind it.
//
// Blur my Shell blurs the docks it knows by their actors' names and shape. One of them is a container named
// DhruvaContainer holding a `boxActor` (what is on the dock) and a `bgActor` (its background, whose size and corner
// radius the blur takes); it puts its blur between the two. The backdrop has that shape, so it is blurred like any
// other dock, as a dock and stretched. While it is, the blur is the background and ours is clear; a colour the user has
// chosen goes over the blur.

import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {cssColour} from './iconColour.js';

const BLUR_NAME = 'DhruvaContainer'; // the name Blur my Shell looks for
const PLAIN_NAME = 'docksterBackdrop';

export const DockBackdrop = GObject.registerClass({
    Signals: {'blurred-changed': {}},
}, class DockBackdrop extends St.Widget {
    _init(dock, {blurrable}) {
        super._init({name: blurrable ? BLUR_NAME : PLAIN_NAME, reactive: false});
        this._dock = dock;
        this._delegate = dock.dropDelegate; // where it reaches past the dock, icons can be dropped too
        this._spread = [0, 0];
        this._style = null;
        this.bgActor = new St.Widget({name: 'docksterBackground', style_class: 'dockster-background'});
        this.boxActor = new St.Widget({name: 'docksterBox'});
        this.add_child(this.bgActor);
        this.add_child(this.boxActor);
        const changed = () => this.emit('blurred-changed');
        this.connect('child-added', changed);
        this.connect('child-removed', changed);

        dock.get_parent().insert_child_below(this, dock);
        dock.connectObject(
            'notify::translation-x', () => this._follow(),
            'notify::translation-y', () => this._follow(),
            'notify::opacity', () => this._follow(),
            'notify::visible', () => this._follow(), this);
        this.connect('destroy', () => dock.disconnectObject(this));
        this._follow();
    }

    /** Blur my Shell (or anything else that knows this shape) has put a blur in. */
    get blurred() {
        return this.get_children().some(c => c !== this.bgActor && c !== this.boxActor);
    }

    _follow() {
        const {translation_x, translation_y, opacity, visible} = this._dock;
        this.set({translation_x, translation_y, opacity, visible});
    }

    /** The dock's place and size (without its slide in and out). */
    setRect({x, y, width, height}) {
        this.set_position(x, y);
        this.set_size(width, height);
        this.boxActor.set_size(width, height);
        this._rect = {width, height};
        this._layOut();
        // Layout changes can restack chrome: keep below the dock.
        const siblings = this.get_parent()?.get_children() ?? [];
        if (siblings.indexOf(this) > siblings.indexOf(this._dock))
            Main.uiGroup.set_child_below_sibling(this, this._dock);
    }

    /** How far the background reaches past the dock at its start and end (left/right, or top/bottom on a side). */
    setSpread(start, end) {
        this._spread = [start, end];
        this._layOut();
    }

    _layOut() {
        if (!this._rect)
            return;
        const {width, height} = this._rect;
        const [start, end] = this._spread;
        if (this._dock.vertical) {
            this.bgActor.set_position(0, -start);
            this.bgActor.set_size(width, height + start + end);
        } else {
            this.bgActor.set_position(-start, 0);
            this.bgActor.set_size(width + start + end, height);
        }
        this._tint?.set_position(this.bgActor.x, this.bgActor.y);
        this._tint?.set_size(this.bgActor.width, this.bgActor.height);
    }

    /** colour: [r, g, b]; opacity 0..1; tint: the same, of the colour over a blur; corner radius in px; the screen edge it
     * sits against (square there) or null */
    setLook({colour, opacity, tint, radius, edge}) {
        const square = {bottom: [2, 3], left: [0, 3], right: [1, 2]}[edge] ?? [];
        // top left, top right, bottom right, bottom left
        const radii = [0, 1, 2, 3].map(i => `${(square.includes(i) ? 0 : radius).toFixed(1)}px`).join(' ');
        const style = alpha => `background-color: ${cssColour(colour, alpha)}; border-radius: ${radii};`;
        if (tint && !this._tint) {
            this._tint = new St.Widget({name: 'docksterTint'});
            this.boxActor.insert_child_at_index(this._tint, 0);
            this._layOut();
        } else if (!tint && this._tint) {
            this._tint.destroy();
            this._tint = null;
        }
        this._tint?.set_style(style(tint));
        if (style(opacity) === this._style)
            return;
        this._style = style(opacity);
        this.bgActor.set_style(this._style);
    }
});
