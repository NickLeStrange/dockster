// SPDX-License-Identifier: GPL-2.0-or-later
//
// The user's alarms (shared/alarmTimes.js says what one is), and ringing them. They ring whether or not a clock is on
// the dock, and while the screen is locked, but not while the computer sleeps: what was missed then is told afterwards.

import GnomeDesktop from 'gi://GnomeDesktop';

import {nextTime} from '../shared/alarmTimes.js';
import {_} from '../shared/language.js';
import {dataFile} from '../shared/storage.js';
import {Ringing, tell} from './ringing.js';
import {Store} from './store.js';

const RING_S = 600;
const LATE_MS = 5 * 60000; // later than this it was missed
const MINUTE = 60000;

export class Alarms {
    /** clockText(date): the time as the user reads it */
    constructor(settings, {touched, clockText}) {
        this._settings = settings;
        this._clockText = clockText;
        this._ringing = new Set();
        this.store = new Store(dataFile('alarms.json'), {touched});
        // It ticks each minute, and also follows the clock being set, the time zone and waking up.
        this._clock = new GnomeDesktop.WallClock({time_only: true});
        this._clock.connectObject('notify::clock', () => this.check(), 'notify::timezone',
            () => this._onTimezone(), this);
        this.load();
    }

    load() {
        this.store.load().then(() => this.check())
            .catch(e => console.error(`dockster: can't read the alarms: ${e.message}`));
    }

    get items() {
        return this.store.items;
    }

    get ringing() {
        return [...this._ringing];
    }

    /** The one that rings first, or null. */
    get next() {
        return this.items.filter(alarm => alarm.on && alarm.at).sort((a, b) => a.at - b.at)[0] ?? null;
    }

    /** A new one, or one that was changed: it is on from now. */
    put(alarm) {
        const made = {...alarm, on: true, snoozed: false, at: nextTime(alarm, new Date())};
        const at = this.items.findIndex(({id}) => id === alarm.id);
        if (at < 0)
            this.items.push(made);
        else
            this.items[at] = made;
        this.store.changed();
    }

    remove(alarm) {
        this.store.items = this.items.filter(({id}) => id !== alarm.id);
        this.store.changed();
    }

    setOn(alarm, on) {
        const now = new Date();
        if (on && !nextTime(alarm, now))
            alarm.date = ''; // that day has passed
        alarm.on = on;
        alarm.at = on ? nextTime(alarm, now) : 0;
        this.store.changed();
    }

    /** Anything that is due? */
    check() {
        if (!this.store.ready)
            return;
        const now = Date.now();
        const due = this.items.filter(alarm => alarm.on && alarm.at && alarm.at <= now);
        if (!due.length)
            return;
        for (const alarm of due) {
            const {at} = alarm, copy = {...alarm};
            if (alarm.repeat === 'once' || alarm.snoozed)
                this.store.items = this.items.filter(other => other !== alarm);
            else if (alarm.repeat === 'keep')
                Object.assign(alarm, {on: false, at: 0, date: ''});
            else
                alarm.at = nextTime(alarm, new Date());
            if (now - at > LATE_MS)
                this._missed(copy);
            else
                this._ring(copy);
        }
        this.store.changed();
    }

    _missed({name, at}) {
        tell(_('Missed alarm'), `${name || _('Alarm')}, ${this._clockText(new Date(at))}`);
    }

    _ring(alarm) {
        const minutes = this._settings.get_int('alarm-snooze');
        const ringing = new Ringing({
            title: alarm.name || _('Alarm'),
            body: this._clockText(new Date(alarm.at)),
            sound: alarm.sound,
            usual: 'sunrise',
            gradual: alarm.gradual,
            seconds: RING_S,
            actions: [[_('Snooze {minutes} min', {minutes}), () => this._snooze(alarm, minutes)]],
            ended: alone => {
                this._ringing.delete(ringing);
                if (alone)
                    this._missed(alarm);
            },
        });
        this._ringing.add(ringing);
    }

    /** One of its own that rings once: the alarm itself may be for every day. */
    _snooze(alarm, minutes) {
        const at = Math.floor(Date.now() / MINUTE + minutes) * MINUTE, time = new Date(at);
        this.items.push({
            ...alarm,
            id: `${alarm.id}+`,
            repeat: 'once',
            date: '',
            snoozed: true,
            on: true,
            at,
            hour: time.getHours(),
            minute: time.getMinutes(),
        });
        this.store.changed();
    }

    /** 7 o'clock is 7 o'clock there. */
    _onTimezone() {
        for (const alarm of this.items) {
            if (alarm.on && !alarm.snoozed)
                alarm.at = nextTime(alarm, new Date());
        }
        this.store.changed();
    }

    stop() {
        this._clock.disconnectObject(this);
        this._clock = null;
        this.ringing.forEach(ringing => ringing.stop());
        this.store.stop();
    }
}
