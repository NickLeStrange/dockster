// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is in the user's calendars, for the calendar's fly-out. GNOME Shell knows what there is and when, also of
// what comes back every week, and its own calendar in the top bar shows it. It doesn't know where that is or the
// notes: those come from where GNOME keeps calendars (Evolution Data Server), which is asked for one event at a time.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {DBusEventSource} from 'resource:///org/gnome/shell/ui/calendar.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {isWholeDays, readEvent} from '../shared/calendarDays.js';

Gio._promisify(Gio.DBusConnection.prototype, 'call');

const SERVER = 'org.gnome.evolution.dataserver';
const SOURCES = [`${SERVER}.Sources5`, '/org/gnome/evolution/dataserver/SourceManager',
    'org.freedesktop.DBus.ObjectManager'];
const FACTORY = [`${SERVER}.Calendar8`, '/org/gnome/evolution/dataserver/CalendarFactory',
    `${SERVER}.CalendarFactory`];
const CALENDAR = `${SERVER}.Calendar`;
const ANSWER_MS = 10000;
const NOTHING = {place: '', notes: ''};

/** Name and colour of a calendar, from its settings file; or null: it is none. */
function readSource(data) {
    const file = new GLib.KeyFile();
    try {
        file.load_from_bytes(new GLib.Bytes(new TextEncoder().encode(data)), GLib.KeyFileFlags.NONE);
        const colour = file.get_string('Calendar', 'Color');
        return {name: file.get_locale_string('Data Source', 'DisplayName', null),
            colour: /^#[0-9a-f]{6}$/i.test(colour) ? colour : null};
    } catch {
        return null;
    }
}

export class CalendarEvents {
    /** changed(): there is something else to show */
    constructor(changed) {
        this._changed = changed;
        this._details = new Map(); // an event's id -> {place, notes}; null while asking
        this._opened = new Map(); // a calendar's id -> a promise of where it is, [bus name, path]
        this._calendars = new Map(); // a calendar's id -> {name, colour}
    }

    /** While the fly-out is open. */
    start() {
        this._cancellable = new Gio.Cancellable();
        // (not the one of the top bar: that goes back to its own days whenever something changes)
        this._source = new DBusEventSource();
        this._source.connectObject('changed', () => {
            this._details.clear();
            this._changed();
        }, this);
        this._readCalendars();
    }

    stop() {
        if (!this._source)
            return;
        this._cancellable.cancel();
        this._cancellable = null;
        this._source.disconnectObject(this);
        this._source.destroy();
        this._source = null;
        // GNOME keeps an eye on one stretch of days at a time: from now on again on what the top bar shows.
        Main.panel.statusArea.dateMenu?._eventSource?._loadEvents?.(true);
        for (const opened of this._opened.values())
            opened.then(at => at && this._call([...at, CALENDAR], 'Close')).catch(() => {});
        this._opened.clear();
        this._details.clear();
    }

    /** Has GNOME get what there is from one day up to another. */
    want(begin, end) {
        this._source?.requestRange(begin, end);
    }

    /** What there is from one moment to another: whole days first, then by when they begin. */
    between(begin, end) {
        return (this._source?.getEvents(begin, end) ?? [])
            .filter(event => event.end > begin || event.date >= begin) // (not what ended as this began)
            .map(event => ({
                id: event.id,
                name: event.summary?.trim() ?? '',
                date: event.date,
                end: event.end,
                isWhole: isWholeDays(event),
                calendar: this._calendars.get(event.id.split('\n')[0]) ?? null,
            }))
            .sort((a, b) => b.isWhole - a.isWhole || a.date - b.date);
    }

    /** Where it is, and the notes with it. Asks for them if need be; what is there meanwhile is empty. */
    detailsOf({id}) {
        if (!this._details.has(id) && this._cancellable) {
            this._details.set(id, null);
            this._readDetails(id);
        }
        return this._details.get(id) ?? NOTHING;
    }

    // ---- Asking ----

    async _call([name, path, iface], method, params = null, cancellable = null) {
        const answer = await Gio.DBus.session.call(name, path, iface, method, params, null,
            Gio.DBusCallFlags.NONE, ANSWER_MS, cancellable);
        return answer.recursiveUnpack();
    }

    async _readCalendars() {
        const cancellable = this._cancellable;
        try {
            const [objects] = await this._call(SOURCES, 'GetManagedObjects', null, cancellable);
            for (const object of Object.values(objects)) {
                const {UID: id, Data: data} = object[`${SERVER}.Source`] ?? {}, calendar = data && readSource(data);
                if (calendar)
                    this._calendars.set(id, calendar);
            }
            this._changed();
        } catch (e) {
            if (!cancellable.is_cancelled())
                console.debug(`dockster: no names of calendars: ${e.message}`);
        }
    }

    /** Where a calendar can be asked, [bus name, path]; null: it can't. */
    async _open(calendar) {
        try {
            const [path, name] = await this._call(FACTORY, 'OpenCalendar', new GLib.Variant('(s)', [calendar]));
            await this._call([name, path, CALENDAR], 'Open');
            return [name, path];
        } catch (e) {
            console.debug(`dockster: can't open a calendar: ${e.message}`);
            return null;
        }
    }

    /** id: the calendar, the event and which time of it, on a line each */
    async _readDetails(id) {
        const cancellable = this._cancellable, [calendar, event, time = ''] = id.split('\n');
        if (!this._opened.has(calendar))
            this._opened.set(calendar, this._open(calendar));
        const at = await this._opened.get(calendar);
        // (a single time that was changed has notes of its own; else those of all of them count)
        for (const which of time ? [time, ''] : ['']) {
            if (!at || cancellable.is_cancelled())
                return;
            try {
                const [text] = await this._call([...at, CALENDAR], 'GetObject',
                    new GLib.Variant('(ss)', [event, which]), cancellable);
                if (!this._details.has(id))
                    return; // it has changed since
                this._details.set(id, readEvent(text));
                this._changed();
                return;
            } catch (e) {
                if (!cancellable.is_cancelled())
                    console.debug(`dockster: no details of an event: ${e.message}`);
            }
        }
    }
}
