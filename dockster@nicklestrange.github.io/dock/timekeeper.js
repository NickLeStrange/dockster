// SPDX-License-Identifier: GPL-2.0-or-later
//
// The alarms and the stopwatch. They go on while the screen is locked, when there is no dock (extension.js).

import Gio from 'gi://Gio';

import {timeText} from '../shared/dates.js';
import {Alarms} from './alarms.js';
import {Stopwatch} from './stopwatch.js';

export class Timekeeper {
    constructor(settings) {
        this._desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        this._listeners = new Set();
        this.touched = null; // set by the docks: something the user keeps was changed
        this.alarms = new Alarms(settings, {touched: () => this.touched?.(), clockText: date => this.clockText(date)});
        this.alarms.store.listen(() => this._tell());
        this.stopwatch = new Stopwatch(settings, () => this._tell());
    }

    get halves() {
        return this._desktop.get_string('clock-format') === '12h';
    }

    /** '7:00 AM' or '07:00', as GNOME's clock. */
    clockText(date) {
        const {hours, minutes, half} = timeText(date, this.halves ? '12-ampm' : '24');
        return `${hours}:${minutes}${half ? ` ${half}` : ''}`;
    }

    /** Calls it whenever an alarm or the stopwatch changed; returns what stops that. */
    listen(callback) {
        this._listeners.add(callback);
        return () => this._listeners.delete(callback);
    }

    _tell() {
        this._listeners.forEach(callback => callback());
    }

    stop() {
        this._listeners.clear();
        this.alarms.stop();
        this.stopwatch.stop();
    }
}
