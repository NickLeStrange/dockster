// SPDX-License-Identifier: GPL-2.0-or-later
//
// Icons that grow under the pointer and make room for each other, as on a Mac's Dock.
//
// Smooth because nothing is laid out: each frame only scales and shifts the icons (and the background's width), on the
// monitor's own frame clock (a Clutter.Timeline of the dock's), from where the pointer is in that frame. The whole
// effect grows and goes as a critically damped spring (no jolt at either end, and it can turn back half way), and the
// pointer is followed with a slight lag that rounds off a mouse's steps. Once everything is still the timeline stops:
// a pointer resting on the dock costs nothing.
//
// The shape: at distance d from the pointer an icon is 1 + (zoom - 1) * cos²(πd / 2R) in size, down to its own size at
// R. Each is moved by what the icons between it and the pointer have grown (that curve's integral), so the gaps keep,
// what is under the pointer stays under it, and there is no step anywhere.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

const REACH = 2.6; // icons either side of the pointer that grow
const SPRING = 26; // 1/s: about a sixth of a second in and out
const POINTER_LAG_S = 0.022;
const LONGEST_FRAME_S = 0.05; // after a hitch, carry on from there instead of jumping

/** Size and shift at distance d from the pointer; amount = zoom - 1 at the moment, reach in px. */
export function magnify(d, amount, reach) {
    if (Math.abs(d) >= reach)
        return {scale: 1, shift: Math.sign(d) * amount * reach / 2};
    const angle = Math.PI * d / reach;
    return {
        scale: 1 + amount * (1 + Math.cos(angle)) / 2,
        shift: amount / 2 * (d + reach / Math.PI * Math.sin(angle)),
    };
}

export class IconZoom {
    constructor(dock) {
        this._dock = dock;
        this._strength = 0; // 0 = at rest, 1 = fully zoomed
        this._velocity = 0;
        this._pointer = 0; // along the dock, as followed
        this._timeline = new Clutter.Timeline({actor: dock, duration: 1000, repeat_count: -1});
        this._timeline.connect('new-frame', () => this._frame());
        dock.connectObject(
            'notify::hover', () => this.wake(),
            'captured-event', (_a, event) => {
                if (event.type() === Clutter.EventType.MOTION)
                    this.wake();
                return Clutter.EVENT_PROPAGATE;
            }, this);
    }

    /** The setting is on and animations are welcome. */
    get enabled() {
        const st = St.Settings.get();
        return !this._dock._destroyed && this._dock.settings.get_boolean('icon-zoom') && st.enable_animations &&
            !(St.ReducedMotion !== undefined && st.reducedMotion === St.ReducedMotion.REDUCE);
    }

    /** How much an icon grows right under the pointer (1.5 = half as big again). */
    get factor() {
        return this._dock.settings.get_int('icon-zoom-size') / 100;
    }

    get strength() {
        return this._strength;
    }

    get running() {
        return this._timeline.is_playing();
    }

    /** Something may have changed (the pointer, a menu, a setting): run until it has settled. */
    wake() {
        if (this._timeline && !this._timeline.is_playing() && !this._atRest())
            this._timeline.start();
    }

    /** The last frame drawn still holds: the pointer, the setting and where the icons are laid out are the same. */
    _atRest() {
        if (!this._wanted())
            return this._strength === 0;
        return this._strength === 1 && this._drawn === this._state();
    }

    _state() {
        return `${this._pointerAlong()} ${this._dock.width}x${this._dock.height} ${this._dock.taskbarProgress} ${this.factor}`;
    }

    _wanted() {
        return this.enabled && this._dock.hover && !this._dock._dragging;
    }

    _pointerAlong() {
        const [x, y] = global.get_pointer();
        const dock = this._dock;
        return dock.vertical ? y - dock.y - dock.translation_y : x - dock.x - dock.translation_x;
    }

    _frame() {
        // A menu or a folder's stack points at its icon: stay as we are until it closes.
        if (this._dock.menuManager.activeMenu) {
            this._timeline.stop();
            return;
        }
        const dt = Math.min(this._timeline.get_delta() / 1000, LONGEST_FRAME_S);
        const target = this._wanted() ? 1 : 0;
        const pointer = this._pointerAlong();
        if (target) {
            // Coming in: start from where the pointer is, not where it last left.
            this._pointer = this._strength < 0.02 ? pointer
                : pointer + (this._pointer - pointer) * Math.exp(-dt / POINTER_LAG_S);
        }
        const away = this._strength - target;
        const pull = this._velocity + SPRING * away;
        const decay = Math.exp(-SPRING * dt);
        this._strength = target + (away + pull * dt) * decay;
        this._velocity = (this._velocity - SPRING * pull * dt) * decay;

        const settled = Math.abs(this._strength - target) < 0.001 && Math.abs(this._velocity) < 0.02 &&
            (!target || Math.abs(this._pointer - pointer) < 0.1);
        if (settled) {
            this._strength = target;
            this._velocity = 0;
            if (target)
                this._pointer = pointer;
            this._timeline.stop();
        }
        this._apply();
        if (settled)
            this._drawn = this._state();
    }

    _apply() {
        const dock = this._dock;
        const vertical = dock.vertical;
        const amount = Math.max(0, (this.factor - 1) * this._strength);
        const along = box => vertical ? [box.y1, box.y2] : [box.x1, box.x2];
        const items = dock.zoomItems;
        const first = items.find(i => i.setZoom);
        if (!first)
            return;
        const [a, b] = along(first.get_allocation_box());
        const reach = REACH * (b - a);
        for (const item of items) {
            const [start, end] = along(item.get_allocation_box());
            const {scale, shift} = magnify((start + end) / 2 - this._pointer, amount, reach);
            if (vertical)
                item.translation_y = shift;
            else
                item.translation_x = shift;
            item.setZoom?.(scale);
        }
        const length = vertical ? dock.height : dock.width;
        dock.setSpread(-magnify(-this._pointer, amount, reach).shift,
            magnify(length - this._pointer, amount, reach).shift);
        dock.previews.follow();
    }

    /** Straight back to rest, without animation. */
    reset() {
        this._timeline.stop();
        this._strength = this._velocity = 0;
        for (const item of this._dock.zoomItems) {
            item.set({translation_x: 0, translation_y: 0});
            item.setZoom?.(1);
        }
        this._dock.setSpread(0, 0);
    }

    destroy() {
        this._timeline?.stop();
        this._timeline = null;
        this._dock.disconnectObject(this);
    }
}
