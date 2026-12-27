// SPDX-License-Identifier: GPL-2.0-or-later
//
// Keeps the forecast up to date for the weather widgets, with GNOME's own library: it asks the Norwegian Meteorological
// Institute, as GNOME's clock and Weather app do. Only while a widget is there, and only once the user has said for
// where: where they are, as GNOME's location service has it (to the nearest city), or a city of their choice.

import Geoclue from 'gi://Geoclue';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GWeather from 'gi://GWeather?version=4.0';

import {carryOver, readReport, viewOf} from '../shared/weather.js';

Gio._promisify(Geoclue.Simple, 'new');

const TICK_S = 300; // what is shown goes on with the time
const FRESH_S = 1800, RETRY_S = 300; // how soon to ask again: after a forecast; after none came
const LOCATE_S = 40, ANSWER_S = 40; // how long to wait
const MOVED_M = 5000; // from so far on it is another place
// whose program asks: the institute wants to know, of every one
const CONTACT = 'https://github.com/NickLeStrange/dockster';
const now = () => GLib.DateTime.new_now_utc().to_unix();

/** Resolves to the first answer of start(done), or to null after some seconds or when it is cancelled. */
function answerWithin(seconds, cancellable, start) {
    return new Promise(resolve => {
        let timeoutId = 0, cancelId = 0;
        const done = answer => {
            if (!timeoutId)
                return;
            GLib.Source.remove(timeoutId);
            timeoutId = 0;
            if (!cancellable.is_cancelled()) // (disconnecting waits for its handlers, of which this may be one)
                cancellable.disconnect(cancelId);
            resolve(answer);
        };
        timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            done(null);
            return GLib.SOURCE_REMOVE;
        });
        cancelId = cancellable.connect(() => done(null));
        start(done);
    });
}

/** GNOME's location service. */
class Whereabouts {
    /** moved(): they are elsewhere now */
    constructor(moved) {
        this._moved = moved;
    }

    /** [latitude, longitude], or null if it can't be found. */
    async find(cancellable) {
        if (!this._service) {
            const service = await this._start(cancellable);
            if (cancellable.is_cancelled() || !service)
                return null;
            this._service = service;
            service.get_client()?.set({distance_threshold: MOVED_M});
            service.connectObject('notify::location', () => this._moved(), this);
        }
        const {latitude, longitude} = this._service.location ?? {};
        return Number.isFinite(latitude) ? [latitude, longitude] : null;
    }

    async _start(cancellable) {
        const own = new Gio.Cancellable();
        const service = await answerWithin(LOCATE_S, cancellable, done => {
            // It knows programs by their id, and this one is GNOME Shell.
            Geoclue.Simple.new('org.gnome.Shell', Geoclue.AccuracyLevel.CITY, own).then(done, e => {
                console.debug(`dockster: no location: ${e.message}`);
                done(null);
            });
        });
        if (!service)
            own.cancel();
        return service;
    }

    stop() {
        this._service?.disconnectObject(this);
        this._service?.get_client()?.call_stop(null, null);
        this._service = null;
    }
}

/** The forecast for a place: {name ('' for the nearest city's), coords}. A report, or null if none came. */
async function askForecast({name, coords}, unit, cancellable) {
    const info = new GWeather.Info({
        application_id: 'io.github.nicklestrange.dockster',
        contact_info: CONTACT,
        enabled_providers: GWeather.Provider.MET_NO,
        location: GWeather.Location.new_detached(name, null, ...coords),
    });
    let id = 0;
    const came = await answerWithin(ANSWER_S, cancellable, done => {
        id = info.connect('updated', () => done(true));
        info.update();
    });
    info.disconnect(id);
    if (!came)
        info.abort();
    return came && info.is_valid() ? readReport(info, unit, now()) : null;
}

export class Weather {
    constructor(settings) {
        this._settings = settings;
        this._listeners = new Set();
        this._report = null;
        this._problem = null;
        this._ask = askForecast;
        this._where = new Whereabouts(() => this.update());
    }

    /** Calls this when anything changes, until what it returns is called. */
    follow(changed) {
        this._listeners.add(changed);
        if (this._listeners.size === 1)
            this._start();
        return () => {
            if (this._listeners.delete(changed) && !this._listeners.size)
                this.stop();
        };
    }

    // ---- What there is to show ----

    /**
     * 'unset': they haven't said for where; 'looking'; 'off': location services are; 'lost': where they are can't be
     * found; 'offline': no forecast came; 'ready'. An older forecast still counts.
     */
    get state() {
        if (this._from === 'ask')
            return 'unset';
        if (this._report)
            return 'ready';
        return this._problem ?? 'looking';
    }

    get report() {
        return this.state === 'ready' ? this._report : null;
    }

    /** What to see now (shared/weather.js), or null. */
    view(twelve) {
        return this.report && viewOf(this.report, now(), twelve);
    }

    get isLooking() {
        return Boolean(this._cancellable);
    }

    // ---- For where ----

    get _from() {
        const from = this._settings.get_string('weather-from');
        return from === 'city' && !this._city.name ? 'ask' : from;
    }

    useLocation() {
        this._settings.set_string('weather-from', 'here');
        this.update(); // (again, if it was that already)
    }

    useCity({name, coords}) {
        this._settings.set_value('weather-city', new GLib.Variant('(sdd)', [name, ...coords]));
        this._settings.set_string('weather-from', 'city');
    }

    // ---- Asking ----

    _start() {
        this._location = new Gio.Settings({schema_id: 'org.gnome.system.location'});
        this._location.connectObject('changed::enabled', () => this._from === 'here' && this._startAnew(), this);
        const anew = () => this._startAnew();
        this._settings.connectObject('changed::weather-from', anew, 'changed::weather-city', anew,
            'changed::weather-unit', anew, this);
        this._network = Gio.NetworkMonitor.get_default();
        this._network.connectObject('notify::network-available',
            () => this._network.network_available && this._updateIfOld(), this);
        if (this._reportFor !== this._wanted)
            this._report = null;
        this._tickId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, TICK_S, () => {
            this._changed();
            this._updateIfOld();
            return GLib.SOURCE_CONTINUE;
        });
        if (this._report) // (the dock was only made anew)
            this._updateIfOld();
        else
            this.update();
    }

    /** What a report has to be for. */
    get _wanted() {
        return ['weather-from', 'weather-city',
            'weather-unit'].map(key => this._settings.get_value(key).print(false)).join();
    }

    /** For elsewhere, or otherwise: what there was no longer counts. */
    _startAnew() {
        this._report = null;
        this._where.stop();
        this.update();
    }

    _updateIfOld() {
        const age = now() - (this._askedAt ?? 0);
        if (age >= (this._problem ? RETRY_S : FRESH_S))
            this.update();
    }

    /** Asks for the forecast now. */
    update() {
        this._cancellable?.cancel();
        this._cancellable = null;
        this._problem = null;
        if (this._listeners.size && this._from !== 'ask') {
            const cancellable = this._cancellable = new Gio.Cancellable();
            this._askedAt = now();
            this._look(cancellable).catch(e => {
                console.error(`dockster: weather: ${e.message}`);
                return 'offline';
            }).then(problem => {
                if (cancellable.is_cancelled())
                    return;
                this._cancellable = null;
                this._problem = problem;
                this._changed();
            });
        }
        this._changed();
    }

    /** Returns what is wrong, or null. */
    async _look(cancellable) {
        const place = this._from === 'city' ? this._city : await this._here(cancellable);
        if (typeof place === 'string' || cancellable.is_cancelled())
            return place;
        const report = await this._ask(place, this._settings.get_string('weather-unit'), cancellable);
        if (cancellable.is_cancelled())
            return null;
        if (!report)
            return 'offline';
        this._report = carryOver(report, this._report);
        this._reportFor = this._wanted;
        return null;
    }

    get _city() {
        const [name, ...coords] = this._settings.get_value('weather-city').deepUnpack();
        return {name, coords};
    }

    async _here(cancellable) {
        if (!this._location.get_boolean('enabled'))
            return 'off';
        const coords = await this._where.find(cancellable);
        return coords ? {name: '', coords} : 'lost';
    }

    _changed() {
        this._listeners.forEach(changed => changed());
    }

    /** No widget is there any more, or the dock goes. */
    stop() {
        this._cancellable?.cancel();
        this._cancellable = null;
        this._where.stop();
        [this._settings, this._location, this._network].forEach(source => source?.disconnectObject(this));
        if (this._tickId)
            GLib.Source.remove(this._tickId);
        this._tickId = 0;
        this._listeners.clear();
    }
}
