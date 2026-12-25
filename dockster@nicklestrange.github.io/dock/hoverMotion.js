// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the icons of a dock do while the pointer is on them (shared/iconEffects.js). Not with the zoom, which has its own way of
// showing that (zoom.js).

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {hoverEffect} from '../shared/iconEffects.js';
import {animates, toggleStyleClass} from './util.js';

const WIDE = 1.4; // from here on something is no icon but a widget: it doesn't jump about
const DIM_MS = 180;

export class HoverMotion {
    constructor(dock) {
        this._dock = dock;
        this._item = null; // what the pointer is on
        dock.connectObject('captured-event', (_a, event) => {
            if (event.type() === Clutter.EventType.MOTION)
                this._item?.motion.wake();
            return Clutter.EVENT_PROPAGATE;
        }, this);
        St.Settings.get().connectObject('notify::enable-animations', () => this.sync(), this);
        this.sync();
    }

    /** The setting changed: nothing is left of what was. */
    sync() {
        this.stop();
        const {settings} = this._dock;
        this._effect = animates() && !settings.get_boolean('icon-zoom') ? hoverEffect(settings.get_string('hover-effect')) : null;
        // The plain highlight stays, unless the effect draws something in its place.
        toggleStyleClass(this._dock, 'dockster-own-hover', Boolean(this._effect?.ground));
    }

    _effectFor(item) {
        const {image} = item, isIcon = image.get_stage() && image.width < image.height * WIDE;
        return isIcon || this._effect?.ground ? this._effect : null;
    }

    /** The pointer has come to an item, or left it. */
    hoverChanged(item) {
        if (item.hover && !this._dock.dragging) {
            const effect = this._effectFor(item), last = this._item;
            this._item = effect ? item : null;
            if (last && last !== item)
                last.motion.leave(Boolean(effect?.glides));
            if (effect)
                item.motion.hover(effect, effect.glides && last && last !== item ? this._between(last, item) : null);
            this._dim(effect?.dims ? item : null, effect?.dims);
        } else if (this._item === item && !item.hover) {
            // One beside it may come next, in this same moment: its highlight glides on from here.
            item.motion.leave();
            this._dim(null);
        }
    }

    _between(last, item) {
        if (!last.get_stage() || last.motion.hovering === null)
            return null;
        const [from, to] = [last, item].map(one => one.get_allocation_box());
        return this._dock.vertical ? {offset: from.y1 - to.y1, scale: from.get_height() / to.get_height()}
            : {offset: from.x1 - to.x1, scale: from.get_width() / to.get_width()};
    }

    /** All but this one, or none. */
    _dim(item, much = 0) {
        if (!item && !this._isDim)
            return;
        this._isDim = item !== null;
        for (const other of this._dock.zoomItems.filter(one => one.frame)) {
            const opacity = item && other !== item ? Math.round(255 * (1 - much)) : 255;
            other.frame.ease({opacity, duration: DIM_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        }
    }

    /** An item goes. */
    forget(item) {
        if (this._item === item)
            this._item = null;
    }

    stop() {
        this._item?.motion.leave(true);
        this._item = null;
        this._dim(null);
    }

    destroy() {
        this._dock.disconnectObject(this);
        St.Settings.get().disconnectObject(this);
    }
}
