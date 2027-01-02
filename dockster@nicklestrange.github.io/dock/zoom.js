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
//
// On a taskbar there is nowhere to grow to at the ends: each area stays where it is held (the left one by its left end,
// the right one by its right, the middle one by its middle). So is a dock with too little room beside it. What is
// pushed the other way for that would slide from under the pointer, so the curve is centred a little aside, on just
// what comes to be under it.
//
// The ends of a super theme (superSkin.js) move along with the dock's. Tall ones keep their size; those that are
// lowered are as high as the bar, and grow like all else.

import Clutter from 'gi://Clutter';

import {isTarget} from './dragPreview.js';
import {animates} from './util.js';

const REACH = 2.6; // icons either side of the pointer that grow
const SPRING = 26; // 1/s: about a sixth of a second in and out
const POINTER_LAG_S = 0.022;
const LONGEST_FRAME_S = 0.05; // after a hitch, carry on from there instead of jumping

/** Size and shift at distance d from the pointer; amount = zoom - 1 at the moment, reach in px. */
function magnify(d, amount, reach) {
    if (Math.abs(d) >= reach)
        return {scale: 1, shift: Math.sign(d) * amount * reach / 2};
    const angle = Math.PI * d / reach;
    return {
        scale: 1 + amount * (1 + Math.cos(angle)) / 2,
        shift: amount / 2 * (d + reach / Math.PI * Math.sin(angle)),
    };
}

/**
 * Where the curve has its middle, and how far all of an area is moved, for its hold not to move. hold: its ends or
 * middle
 */
function holdStill(hold, pointer, amount, reach) {
    const offset = at => -hold.reduce((sum, end) => sum + magnify(end - at, amount, reach).shift, 0) / hold.length;
    // (at + offset(at) only ever grows with at)
    let [low, high] = [pointer - amount * reach, pointer + amount * reach];
    for (let i = 0; i < 24; i++) {
        const at = (low + high) / 2;
        if (at + offset(at) < pointer)
            low = at;
        else
            high = at;
    }
    return {at: low, offset: offset(low)};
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
        return this._dock.zooms && animates();
    }

    /** How much an icon grows right under the pointer (1.5 = half as big again). */
    get factor() {
        return this._dock.settings.get_int('icon-zoom-size') / 100;
    }

    get strength() {
        return this._strength;
    }

    /** px that a dock can get longer at one of its ends, at most */
    get most() {
        return this.enabled ? (this.factor - 1) * REACH * this._dock.itemLength : 0;
    }

    get running() {
        return this._timeline.is_playing();
    }

    /** Something may have changed (the pointer, a menu, a setting): run until it has settled. */
    wake() {
        if (!this._timeline.is_playing() && !this._atRest())
            this._timeline.start();
    }

    /** The last frame drawn still holds: the pointer, the setting and where the icons are laid out are the same. */
    _atRest() {
        if (!this._wanted())
            return this._strength === 0;
        return this._strength === 1 && this._drawn === this._state();
    }

    _state() {
        const {width, height, placement, skin} = this._dock;
        return [this._pointerAlong(), width, height, placement.taskbarProgress, this.factor, skin?.isSmall].join(' ');
    }

    _wanted() {
        const {hover, skin, dragging, free} = this._dock;
        return this.enabled && (hover || Boolean(skin?.hasPointer)) && !dragging && !free.moving;
    }

    _pointerAlong() {
        const [x, y] = global.get_pointer();
        const dock = this._dock;
        return dock.vertical ? y - dock.y - dock.translation_y : x - dock.x - dock.translation_x;
    }

    _frame() {
        // A menu or a folder's stack points at its icon: stay as we are until it closes.
        if (this._dock.menuOpen) {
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

    /**
     * Whether there is too little of the screen left before the dock's start, and after its end, for all it can grow.
     */
    _crampedEnds(reach) {
        const {monitor: m, vertical, x, y, width, height, skin} = this._dock;
        const [left, right] = skin?.ends?.beside ?? [0, 0];
        const most = (this.factor - 1) * reach / 2;
        if (!m)
            return [false, false];
        const [before, after] = vertical
            ? [y - m.y, m.y + m.height - y - height]
            : [x - m.x - left, m.x + m.width - x - width - right];
        return [before < most, after < most];
    }

    _apply() {
        const dock = this._dock;
        const vertical = dock.vertical;
        const amount = Math.max(0, (this.factor - 1) * this._strength);
        const placeOf = item => {
            const box = item.get_allocation_box();
            return vertical ? [box.y1, box.y2] : [box.x1, box.x2];
        };
        const items = dock.zoomItems, ends = dock.skin?.zoomEnds ?? [];
        const reach = REACH * dock.itemLength; // (widgets can be wider than an icon)
        const isWide = dock.placement.taskbarProgress === 1;
        const areas = dock.isTaskbar ? dock.placement.areas : isWide ? [[], items, []] : [items];
        const groups = areas.map(area => [...area]);
        // (those of a taskbar stand in the corners of the screen)
        if (ends[0])
            groups[0].unshift(ends[0]);
        if (ends[1])
            groups.at(-1).push(ends[1]);
        const cramped = groups.length > 1 ? null : this._crampedEnds(reach);
        let held = {at: this._pointer, offset: 0};
        groups.forEach((group, area) => {
            if (!group.length)
                return;
            const boxes = group.map(item => item.span ?? placeOf(item));
            const [first, last] = [boxes[0][0], boxes.at(-1)[1]];
            const hold = !cramped
                ? [[first], [first, last], [last]][area]
                : [first, last].filter((_end, i) => cramped[i]);
            if (hold.length)
                held = holdStill(hold, this._pointer, amount, reach);
            const {at, offset} = held;
            group.forEach((item, i) => {
                const {scale, shift} = magnify((boxes[i][0] + boxes[i][1]) / 2 - at, amount, reach);
                item[vertical ? 'translation_y' : 'translation_x'] = shift + offset;
                item.setZoom?.(scale);
            });
        });
        const length = vertical ? dock.height : dock.width;
        dock.look.setSpread(-magnify(-held.at, amount, reach).shift - held.offset,
            magnify(length - held.at, amount, reach).shift + held.offset);
        dock.previews.follow();
    }

    /** Straight back to rest, without animation. */
    reset() {
        this._timeline.stop();
        this._strength = this._velocity = 0;
        for (const item of this._dock.zoomItems) {
            item.set({translation_x: 0, translation_y: 0});
            if (!isTarget(item)) // (that one stays swollen while the dock is laid out again)
                item.setZoom?.(1);
        }
        for (const end of this._dock.skin?.zoomEnds.filter(Boolean) ?? []) {
            end.translation_x = 0;
            end.setZoom(1);
        }
        this._dock.look.setSpread(0, 0);
    }

    destroy() {
        this._timeline.stop();
        this._dock.disconnectObject(this);
    }
}
