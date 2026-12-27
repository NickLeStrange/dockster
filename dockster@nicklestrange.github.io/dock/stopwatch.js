// SPDX-License-Identifier: GPL-2.0-or-later
//
// The stopwatch: it counts up, and rings when it reaches its goal, if it has one. There it stops;
// started again, it begins at nothing.

import GLib from 'gi://GLib';

import {spanText} from '../shared/alarmTimes.js';
import {_} from '../shared/language.js';
import {Ringing} from './ringing.js';

const RING_S = 60;

export class Stopwatch {
    constructor(settings, changed) {
        this._settings = settings;
        this._changed = changed;
        this._before = 0; // ms, until it was last paused
        this._since = 0; // when it was started after that, or 0
        settings.connectObject('changed::stopwatch-goal', () => this._sync(), this);
    }

    get running() {
        return this._since > 0;
    }

    get elapsed() {
        return this._before + (this.running ? Date.now() - this._since : 0);
    }

    /** ms, or 0 for none */
    get goal() {
        return this._settings.get_int('stopwatch-goal') * 1000;
    }

    get ringing() {
        return this._ringing ?? null;
    }

    /** It has stopped at its goal. */
    get done() {
        return !this.running && this.goal > 0 && this._before === this.goal;
    }

    toggle() {
        this._before = this.done ? 0 : this.elapsed;
        this._ringing?.stop();
        this._since = this.running ? 0 : Date.now();
        this._sync();
    }

    reset() {
        this._before = this._since = 0;
        this._ringing?.stop();
        this._sync();
    }

    /** Waits for the goal, if that is still ahead. */
    _sync() {
        this._cancel();
        const left = this.goal - this.elapsed;
        if (this.running && this.goal && left > 0) {
            this._goalId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, left, () => {
                this._goalId = 0;
                if (this.elapsed < this.goal) {
                    this._sync(); // (the computer's clock was set)
                } else {
                    this._before = this.goal;
                    this._since = 0;
                    this._ring();
                    this._changed();
                }
                return GLib.SOURCE_REMOVE;
            });
        }
        this._changed();
    }

    _ring() {
        this._ringing?.stop();
        this._ringing = new Ringing({
            title: _('Stopwatch'),
            body: _('You’ve reached {time}.', {time: spanText(this.goal)}),
            sound: this._settings.get_string('stopwatch-sound'),
            usual: 'chime',
            gradual: this._settings.get_boolean('stopwatch-gradual'),
            seconds: RING_S,
            ended: () => (this._ringing = null),
        });
    }

    _cancel() {
        if (this._goalId)
            GLib.Source.remove(this._goalId);
        this._goalId = 0;
    }

    stop() {
        this._cancel();
        this._settings.disconnectObject(this);
        this._ringing?.stop();
    }
}
