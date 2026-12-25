// SPDX-License-Identifier: GPL-2.0-or-later
//
// The marks of an app's windows that are drawn (shared/indicatorLooks.js), beside its icon or around it. They change softly when
// the app comes in use. Those that move do so only for the app in use, a few times a second, and not while nobody sees them.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {animates, scaleFactor} from './util.js';

const SOFT_MS = 220;
const TICK_MS = 60;

/** One beat for all marks that move. */
export class MarkClock {
    constructor() {
        this._followers = new Set();
        this._id = 0;
    }

    /** Calls it with each beat, until what this returns is called. */
    follow(beat) {
        this._followers.add(beat);
        this._id ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, TICK_MS, () => {
            this._followers.forEach(follower => follower());
            return GLib.SOURCE_CONTINUE;
        });
        return () => {
            this._followers.delete(beat);
            if (!this._followers.size)
                this.stop();
        };
    }

    get running() {
        return this._id !== 0;
    }

    stop() {
        if (this._id)
            GLib.Source.remove(this._id);
        this._id = 0;
        this._followers.clear();
    }
}

export const DrawnMarks = GObject.registerClass(
class DrawnMarks extends St.DrawingArea {
    /** side: of the icon it is on */
    constructor(look, clock, side) {
        super({reactive: false});
        this.look = look;
        this._clock = clock;
        this._side = side;
        this._lit = 0;
        this._now = null;
        this._stopFollowing = null;
        this._began = GLib.get_monotonic_time();
        this._soften = new Clutter.Timeline({actor: this, duration: SOFT_MS});
        this._soften.connect('new-frame', () => {
            const t = this._soften.get_progress();
            this._setLit(this._from + (this._to - this._from) * t * (2 - t));
        });
        this.connect('notify::mapped', () => this._sync());
        this.connect('destroy', () => {
            this._soften.stop();
            this._rest();
        });
    }

    /** As long as the icon, px, and as high as the look is. */
    setLength(size) {
        const [long, high] = [size, this.look.high].map(v => v * scaleFactor());
        this.set_size(...this._side === 'left' || this._side === 'right' ? [high, long] : [long, high]);
    }

    /** state: {count, on, colours, ink}, as in shared/indicatorLooks.js */
    setState(state) {
        const to = state.on >= 0 ? 1 : 0, isNew = this._now === null;
        this._now = state;
        this._sync();
        if (to === this._to)
            return;
        [this._from, this._to] = [this._lit, to];
        this._soften.stop();
        if (!isNew && this.mapped && animates())
            this._soften.start();
        else
            this._setLit(to);
    }

    _setLit(lit) {
        this._lit = lit;
        this.queue_repaint();
    }

    get moving() {
        return this._stopFollowing !== null;
    }

    _sync() {
        const {moves, follows} = this.look;
        if (this.mapped && animates() && (follows || moves && this._now?.on >= 0))
            this._stopFollowing ??= this._clock.follow(() => this._beat());
        else
            this._rest();
        this.queue_repaint();
    }

    _rest() {
        this._stopFollowing?.();
        this._stopFollowing = null;
    }

    _beat() {
        const pointer = global.get_pointer().slice(0, 2).join();
        if (this.look.follows && pointer === this._seen)
            return;
        this._seen = pointer;
        this.queue_repaint();
    }

    _pointer() {
        const [x, y] = this.get_transformed_position(), [w, h] = this.get_transformed_size(), [px, py] = global.get_pointer();
        return Number.isFinite(x) ? [px - x - w / 2, py - y - h / 2] : [0, 0];
    }

    vfunc_repaint() {
        const cr = this.get_context();
        if (this._now) {
            const [w, h] = this.get_surface_size(), {look, _side: side} = this;
            const t = this.moving ? (GLib.get_monotonic_time() - this._began) / 1e6 : 0;
            const now = {...this._now, lit: this._lit, t, at: look.follows ? this._pointer() : [0, 0]};
            const isUpright = !look.around && (side === 'left' || side === 'right');
            cr.translate(w / 2, h / 2);
            if (isUpright)
                cr.rotate(side === 'left' ? Math.PI / 2 : -Math.PI / 2);
            else if (look.flips && side === 'top')
                cr.scale(1, -1);
            const [wide, high] = isUpright ? [h, w] : [w, h];
            cr.translate(-wide / 2, -high / 2);
            look.draw(cr, wide, high, now);
        }
        cr.$dispose();
    }
});
