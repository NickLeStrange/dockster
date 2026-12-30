// SPDX-License-Identifier: GPL-2.0-or-later
//
// One beat for all that moves by itself: the widgets' looks, and the marks and icons of apps. It goes by the frames of
// the screen, so nothing holds it up and each step is as long as the last. Only what can be seen gets it: nothing on a
// hidden dock, behind a fullscreen window, or on the desktop behind any other. With nothing to see no clock runs at
// all, until a dock comes back or a window makes room. Everything stands still if animations are off, or while the
// computer saves power.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Mtk from 'gi://Mtk';
import St from 'gi://St';

import {Battery} from './battery.js';
import {animates} from './util.js';
import {WindowWatch} from './windowWatch.js';

const BEAT_MS = 24; // at least: each second frame of most screens
const MANY = 8;
const MUCH = 90000;
const MANY_BEAT_MS = 40; // with more drawings, or px of them, each third: that takes the processor's time
// (what moves with the sound keeps to each second: there it shows)
const BATTERY_BEAT_MS = 80; // on battery, if the user wants to save it
const LONGEST_MS = 100; // after a hitch, all goes on from where it was
const LOOK_MS = 200; // between two looks at what can be seen
const SETTLE_MS = 100; // after a window moved, until it looks what can be seen now

export class LookClock {
    constructor(docks) {
        this._docks = docks;
        // actor -> {beat: what to do each time, always: also while others pause, isShort: soon over,
        // isSteady: as often however much there is to draw}
        this._followers = new Map();
        this._time = 1;
        this._since = 0; // ms, since the last beat
        this._sinceSteady = 0; // the same, for what is steady
        this._seen = null; // the actors that can be seen, or null: to be looked up
        this._sinceSeen = 0; // ms, since that
        this._beatMs = BEAT_MS;
        this._timeline = new Clutter.Timeline({actor: global.stage, duration: 1000, repeat_count: -1});
        this._timeline.connect('new-frame', () => this._frame());
        this._battery = new Battery(() => this.wake());
        docks.quiet.follow(this, () => this.wake());
        this._docks.settings.connectObject('changed::looks-save-battery', () => this.wake(), this);
        this._watch = null; // of the windows, while they are over all that moves
        this._lookId = 0;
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
        return this._timeline.is_playing();
    }

    /** If that is wanted: the pointer is on a dock, or on something on the desktop. */
    get _pauses() {
        return this._docks.settings.get_boolean('looks-pause') &&
            (this._docks.all.some(dock => dock.hover) || Boolean(this._docks.desktop?.pointedAt));
    }

    /**
     * beat() is called now and at each beat, as long as the actor is there, or until leave(). isShort: all stays
     * smooth, also on battery; isSteady: however much else there is to draw
     */
    follow(actor, beat, {always = false, isShort = false, isSteady = false} = {}) {
        const known = this._followers.get(actor);
        this._followers.set(actor, {beat, always, isShort, isSteady});
        if (known?.isShort !== isShort)
            this._seen = null;
        if (!known) {
            actor.connectObject('notify::mapped', () => this.wake(), 'destroy',
                () => this._followers.delete(actor), this);
        }
        beat();
        this._start();
    }

    leave(actor) {
        if (this._followers.delete(actor))
            actor.disconnectObject(this);
    }

    /** Something may have come in sight, or gone. */
    wake() {
        this._seen = null;
        this._start();
    }

    _onAllowed() {
        if (this._allowed === this._mayMove)
            return;
        this._allowed = this._mayMove;
        this._followers.forEach(({beat}) => beat());
        this.wake();
    }

    get _isWanted() {
        return this._allowed && !this._docks.quiet.on && [...this._followers.keys()].some(actor => actor.mapped);
    }

    _start() {
        if (this.running || !this._isWanted)
            return;
        this._stopWatching();
        this._timeline.start();
    }

    _frame() {
        const passed = Math.min(this._timeline.get_delta(), LONGEST_MS);
        this._since += passed;
        this._sinceSteady += passed;
        const isBeat = this._since >= this._beatMs;
        const isSteadyBeat = this._sinceSteady >= (this._saves ? BATTERY_BEAT_MS : BEAT_MS);
        if (isSteadyBeat)
            this._sinceSteady = 0;
        const pauses = isBeat && this._pauses;
        if (isBeat) {
            if (!pauses)
                this._time += this._since / 1000;
            this._sinceSeen += this._since;
            this._since = 0;
            if (!this._seen || this._sinceSeen >= LOOK_MS)
                this._look();
        }
        const seen = this._seen ?? [];
        for (const actor of seen) {
            const follower = this._followers.get(actor); // (none: it has left)
            if (follower?.isSteady ? isSteadyBeat : follower && isBeat && (follower.always || !pauses))
                follower.beat();
        }
        if (isBeat && !seen.length)
            this._rest();
    }

    /** What can be seen, and how much there is to draw. */
    _look() {
        this._sinceSeen = 0;
        this._seen = this._allowed && !this._docks.quiet.on
            ? [...this._followers.keys()].filter(actor => actor.mapped && this._isSeen(actor))
            : [];
        const drawn = this._seen.filter(actor => actor instanceof St.DrawingArea);
        const much = drawn.length > MANY || drawn.reduce((px, {width, height}) => px + width * height, 0) > MUCH;
        this._beatMs = this._saves ? BATTERY_BEAT_MS : much ? MANY_BEAT_MS : BEAT_MS;
    }

    /** On battery all is drawn less often, if that is wanted. */
    get _saves() {
        return this._battery.inUse && this._docks.settings.get_boolean('looks-save-battery') &&
            !this._seen?.some(actor => this._followers.get(actor)?.isShort);
    }

    /** There is nothing to see: no frames are asked for, until something tells that this may be different. */
    _rest() {
        this._timeline.stop();
        this._seen = null;
        if (!this._isWanted)
            return;
        this._watch ??= new WindowWatch(() => this._lookLater());
        this._watch.follow();
    }

    _lookLater() {
        this._lookId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
            this._lookId = 0;
            this._start();
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopWatching() {
        this._watch?.stop();
        this._watch = null;
        if (this._lookId)
            GLib.Source.remove(this._lookId);
        this._lookId = 0;
    }

    _isSeen(actor) {
        if (this._docks.all.some(dock => !dock.isSeen && (dock.contains(actor) || dock.skin?.holds(actor))))
            return false;
        return !this._docks.desktop?.layer?.contains(actor) || !this._isCovered(actor);
    }

    /** One window is over all of it. */
    _isCovered(actor) {
        const [x, y] = actor.get_transformed_position();
        const [width, height] = actor.get_transformed_size();
        if (![x, y, width, height].every(Number.isFinite))
            return false; // it has no place yet: the next look tells
        const place = new Mtk.Rectangle({
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(width),
            height: Math.round(height),
        });
        // (the window of an extension with icons on the desktop is as large as the screen, and behind all of this)
        return global.workspace_manager.get_active_workspace().list_windows()
            .some(window => !window.minimized && window.showing_on_its_workspace() &&
                window.get_window_type() !== Meta.WindowType.DESKTOP && window.get_frame_rect().contains_rect(place));
    }

    stop() {
        this._timeline.stop();
        this._stopWatching();
        this._allowed = false;
        [...this._followers.keys()].forEach(actor => this.leave(actor));
        this._power.disconnectObject(this);
        this._battery.stop();
        this._docks.settings.disconnectObject(this);
        St.Settings.get().disconnectObject(this);
    }
}
