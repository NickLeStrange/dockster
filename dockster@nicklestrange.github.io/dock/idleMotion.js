// SPDX-License-Identifier: GPL-2.0-or-later
//
// Moves an app's icon and its marks as shared/iconMotions.js says: the icon all the time, the marks while the app runs,
// and once when it has just opened. Only what is drawn moves; nothing is laid out, and a click still lands where the
// icon stands.

import GLib from 'gi://GLib';
import St from 'gi://St';

import {ARRIVAL_S, arrivalPose, both, iconPose, markPose, STILL} from '../shared/iconMotions.js';
import {animates} from './util.js';

const TOGETHER = 30; // along the dock: this many icons are one whole round apart
const NEXT_MARK = 0.12; // rounds, between the marks of one icon
const LATER_S = 0.1; // each mark comes this much after the one before
const SMALL_STEPS = 0.12; // for marks around the icon, which are as large as it is
/** Which way is out of the icon, for marks on each side of it: [x, y]. */
const OUT = {bottom: [0, 1], top: [0, -1], left: [-1, 0], right: [1, 0]};
const EDGE = {[St.Side.BOTTOM]: OUT.bottom, [St.Side.TOP]: OUT.top, [St.Side.LEFT]: OUT.left,
    [St.Side.RIGHT]: OUT.right};

/** Sets only what is different from `last`, the pose it has. unit: px that `out` and `along` count in */
function setPose({actor, last}, {out, along, wide, tall, turn}, [x, y], unit) {
    const next = {
        translation_x: (x * out + (x ? 0 : along)) * unit,
        translation_y: (y * out + (y ? 0 : along)) * unit,
        scale_x: x ? tall : wide,
        scale_y: x ? wide : tall,
        rotation_angle_z: turn,
    };
    for (const [name, value] of Object.entries(next)) {
        if (last[name] !== value)
            actor[name] = last[name] = value;
    }
}

export class IdleMotion {
    /** frame: the IconFrame; icon: what moves as the icon */
    constructor(dock, frame, icon) {
        this._dock = dock;
        this._frame = frame;
        this._icon = {actor: icon, last: {}};
        icon.set_pivot_point(0.5, 0.5);
        this._marks = []; // {actor, opacity, turn: as they stand still, last}
    }

    get _clock() {
        return this._dock.docks.lookClock;
    }

    /**
     * marks: the actors there are; around: they are drawn on the icon; side: else, where they are; movesIcon: it is an
     * app's or a folder's; openedAt: when its app opened, monotonic time
     */
    sync({marks, around, side, movesIcon, openedAt = -Infinity}) {
        const {settings} = this._dock;
        const wanted = key => settings.get_string(key);
        const allowed = animates();
        this._iconMotion = movesIcon && wanted('icon-motion') !== 'none' ? wanted('icon-motion') : null;
        this._markMotion = marks.length && wanted('indicator-motion') !== 'none' ? wanted('indicator-motion') : null;
        const arrives = allowed && marks.length && wanted('indicator-arrival') !== 'none' &&
            this._sinceOf(openedAt) < ARRIVAL_S;
        this._arrival = arrives ? wanted('indicator-arrival') : null;
        Object.assign(this, {
            _around: around,
            _side: side,
            _openedAt: openedAt,
            _edge: EDGE[this._dock.side],
            _size: this._dock.iconSize,
        });
        const known = new Map(this._marks.map(mark => [mark.actor, mark]));
        this._marks = marks.map(actor => {
            const {turn = actor.rotation_angle_z, last = {}} = known.get(actor) ?? {};
            actor.set_pivot_point(0.5, 0.5);
            return {actor, turn, last, opacity: actor.fullOpacity ?? actor.opacity};
        });
        if (this._iconMotion || this._markMotion || this._arrival) {
            this._follow();
        } else if (this._moves) {
            this._clock.leave(this._frame);
            this._settle();
        }
        this._moves = Boolean(this._iconMotion || this._markMotion || this._arrival);
    }

    _follow() {
        this._clock.follow(this._frame, () => this._beat(), {always: true, isShort: this._arrival !== null});
    }

    _sinceOf(openedAt) {
        return (GLib.get_monotonic_time() - openedAt) / 1e6;
    }

    _beat() {
        const {time} = this._clock;
        if (this._iconMotion)
            setPose(this._icon, time ? iconPose(this._iconMotion, time, this._phase) : STILL, this._edge, this._size);
        if (!this._marks.length)
            return;
        const since = this._sinceOf(this._openedAt);
        if (!this._frame.get_stage()) { // a new icon: nothing has a size yet
            if (this._arrival)
                this._marks.forEach(({actor}) => (actor.opacity = 0));
            return;
        }
        this._marks.forEach((mark, i) => {
            const {actor, opacity, turn} = mark;
            const moves = this._markMotion && time
                ? markPose(this._markMotion, time, this._phase * 3 + i * NEXT_MARK)
                : STILL;
            const pose = this._arrival
                ? both(moves, arrivalPose(this._arrival, (since - i * LATER_S) / ARRIVAL_S))
                : moves;
            const way = this._around ? OUT.bottom : OUT[this._side];
            const [w, h] = [actor.width, actor.height];
            setPose(mark, {...this._around ? this._calmer(pose) : pose, turn: pose.turn + turn}, way,
                this._around ? h * SMALL_STEPS : Math.min(w, h));
            actor.opacity = Math.round(opacity * Math.max(0, Math.min(1, pose.alpha)));
        });
        if (this._arrival && since > ARRIVAL_S + this._marks.length * LATER_S) {
            this._arrival = null;
            if (this._iconMotion || this._markMotion) {
                this._follow();
            } else {
                this._moves = false;
                this._clock.leave(this._frame);
                this._settle();
            }
        }
    }

    /** What is as large as the icon grows less, but may still come from nothing. */
    _calmer({wide, tall, ...pose}) {
        const less = size => size > 1 ? 1 + (size - 1) * SMALL_STEPS * 3 : size;
        return {...pose, wide: less(wide), tall: less(tall)};
    }

    /** Where it is on the dock, in rounds; a new one is nowhere yet. */
    get _phase() {
        const {x1, y1} = this._frame.get_parent()?.get_allocation_box() ?? {x1: 0, y1: 0};
        const at = this._dock.vertical ? y1 : x1;
        return (Number.isFinite(at) ? at : 0) / (this._size * TOGETHER);
    }

    _settle() {
        setPose(this._icon, STILL, OUT.bottom, 0);
        for (const mark of this._marks) {
            setPose(mark, {...STILL, turn: mark.turn}, OUT.bottom, 0);
            mark.actor.opacity = mark.opacity;
        }
    }
}
