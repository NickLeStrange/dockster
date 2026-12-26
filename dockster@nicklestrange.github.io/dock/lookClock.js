// SPDX-License-Identifier: GPL-2.0-or-later
//
// One beat for all widgets whose looks move. Only what can be seen gets it: nothing on a hidden dock, or on the desktop behind
// a window. Everything stands still if animations are off, or while the computer saves power.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Mtk from 'gi://Mtk';
import St from 'gi://St';

import {animates} from './util.js';

const BEAT_MS = 50;
const REST_MS = 500; // until it looks again, while there is nothing to see

export class LookClock {
    constructor(docks) {
        this._docks = docks;
        this._followers = new Map(); // actor -> what to do at each beat
        this._began = GLib.get_monotonic_time();
        this._id = 0;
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
        return this._allowed ? (GLib.get_monotonic_time() - this._began) / 1e6 + 1 : 0;
    }

    get running() {
        return this._id !== 0;
    }

    /** beat() is called now and at each beat, as long as the actor is there. */
    follow(actor, beat) {
        this._followers.set(actor, beat);
        actor.connect('notify::mapped', () => this._start());
        actor.connect('destroy', () => this._followers.delete(actor));
        beat();
        this._start();
    }

    _onAllowed() {
        if (this._allowed === this._mayMove)
            return;
        this._allowed = this._mayMove;
        this._followers.forEach(beat => beat());
        this._start();
    }

    _start(wait = BEAT_MS) {
        if (this._id || !this._allowed || ![...this._followers.keys()].some(actor => actor.mapped))
            return;
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, wait, () => {
            this._id = 0;
            this._start(this._beat() ? BEAT_MS : REST_MS);
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Whether there was anything to see. */
    _beat() {
        const seen = [...this._followers].filter(([actor]) => actor.mapped && this._isSeen(actor));
        seen.forEach(([, beat]) => beat());
        return seen.length > 0;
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
        if (this._id)
            GLib.Source.remove(this._id);
        this._id = 0;
        this._allowed = false;
        this._followers.clear();
        this._power.disconnectObject(this);
        St.Settings.get().disconnectObject(this);
    }
}
