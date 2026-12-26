// SPDX-License-Identifier: GPL-2.0-or-later
//
// One beat for all that moves by itself: the widgets' looks, and the marks and icons of apps. It goes by the frames of the
// screen, so nothing holds it up and each step is as long as the last. Only what can be seen gets it: nothing on a hidden dock,
// or on the desktop behind a window. Everything stands still if animations are off, or while the computer saves power.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Mtk from 'gi://Mtk';
import St from 'gi://St';

import {animates} from './util.js';

const BEAT_MS = 24; // at least: each second frame of most screens
const MANY = 8, MUCH = 90000, MANY_BEAT_MS = 40; // with more drawings, or px of them, each third: that takes the processor's time
const LONGEST_MS = 100; // after a hitch, all goes on from where it was
const REST_MS = 500; // until it looks again, while there is nothing to see

export class LookClock {
    constructor(docks) {
        this._docks = docks;
        this._followers = new Map(); // actor -> {beat: what to do each time, always: also while others pause}
        this._time = 1;
        this._since = 0; // ms, since the last beat
        this._beatMs = BEAT_MS;
        this._timeline = new Clutter.Timeline({actor: global.stage, duration: 1000, repeat_count: -1});
        this._timeline.connect('new-frame', () => this._frame());
        this._restId = 0;
        this._power = Gio.PowerProfileMonitor.dup_default();
        this._power.connectObject('notify::power-saver-enabled', () => this._onAllowed(), this);
        St.Settings.get().connectObject('notify', () => this._onAllowed(), this);
        this._allowed = this._mayMove;
    }

    get _mayMove() {
        return animates() && !this._power.power_saver_enabled;
    }

    /** Seconds; 0: all stands still. */
    get time() {
        return this._allowed ? this._time : 0;
    }

    get running() {
        return this._timeline.is_playing() || this._restId !== 0;
    }

    /** If that is wanted: the pointer is on a dock, or on something on the desktop. */
    get _pauses() {
        return this._docks.settings.get_boolean('looks-pause') && (this._docks.all.some(dock => dock.hover) || Boolean(this._docks.desktop?.pointedAt));
    }

    /** beat() is called now and at each beat, as long as the actor is there, or until leave(). */
    follow(actor, beat, always = false) {
        const isNew = !this._followers.has(actor);
        this._followers.set(actor, {beat, always});
        if (isNew) {
            actor.connectObject('notify::mapped', () => this._start(),
                'destroy', () => this._followers.delete(actor), this);
        }
        beat();
        this._start();
    }

    leave(actor) {
        if (this._followers.delete(actor))
            actor.disconnectObject(this);
    }

    _onAllowed() {
        if (this._allowed === this._mayMove)
            return;
        this._allowed = this._mayMove;
        this._followers.forEach(({beat}) => beat());
        this._start();
    }

    get _isWanted() {
        return this._allowed && [...this._followers.keys()].some(actor => actor.mapped);
    }

    _start() {
        if (!this.running && this._isWanted)
            this._timeline.start();
    }

    _frame() {
        const passed = Math.min(this._timeline.get_delta(), LONGEST_MS);
        this._since += passed;
        if (this._since < this._beatMs)
            return;
        const pauses = this._pauses;
        if (!pauses)
            this._time += this._since / 1000;
        this._since = 0;
        const seen = this._isWanted ? [...this._followers].filter(([actor]) => actor.mapped && this._isSeen(actor)) : [];
        seen.forEach(([, {beat, always}]) => (always || !pauses) && beat());
        const drawn = seen.map(([actor]) => actor).filter(actor => actor instanceof St.DrawingArea);
        const much = drawn.length > MANY || drawn.reduce((px, {width, height}) => px + width * height, 0) > MUCH;
        this._beatMs = much ? MANY_BEAT_MS : BEAT_MS;
        if (!seen.length)
            this._rest();
    }

    /** No frames are asked for while there is nothing to see. */
    _rest() {
        this._timeline.stop();
        if (!this._isWanted)
            return;
        this._restId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, REST_MS, () => {
            this._restId = 0;
            this._start();
            return GLib.SOURCE_REMOVE;
        });
    }

    _isSeen(actor) {
        if (this._docks.all.some(dock => !dock.autohide.shown && dock.contains(actor)))
            return false;
        return !this._docks.desktop?.layer?.contains(actor) || !this._isCovered(actor);
    }

    /** One window is over all of it. */
    _isCovered(actor) {
        const [x, y] = actor.get_transformed_position(), [width, height] = actor.get_transformed_size();
        if (![x, y, width, height].every(Number.isFinite))
            return true;
        const place = new Mtk.Rectangle({x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height)});
        return global.get_window_actors().some(({visible, metaWindow}) => visible && !metaWindow.minimized && metaWindow.get_frame_rect().contains_rect(place));
    }

    stop() {
        this._timeline.stop();
        if (this._restId)
            GLib.Source.remove(this._restId);
        this._restId = 0;
        this._allowed = false;
        [...this._followers.keys()].forEach(actor => this.leave(actor));
        this._power.disconnectObject(this);
        St.Settings.get().disconnectObject(this);
    }
}
