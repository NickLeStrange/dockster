// SPDX-License-Identifier: GPL-2.0-or-later
//
// The meters for how busy the computer is (usage.js) and how hot (temperature.js), one widget each. A click opens the
// resource manager.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';

import {_} from '../shared/language.js';
import {HISTORY} from '../shared/meterLooks.js';
import {systemMonitor} from '../shared/systemMonitors.js';
import {degrees, inUnit} from '../shared/weather.js';
import {hottest, Thermometer} from './temperature.js';
import {SOURCES} from './usage.js';
import {DockWidget, openApp} from './widget.js';

const EVERY_S = 2;
const HOT = 0.9; // of what is too hot: red from here on

/** colour: [r, g, b]; alarm: red when nearly full */
const KINDS = {
    cpu: {name: 'CPU', colour: [53, 132, 228], alarm: true},
    memory: {name: 'MEM', colour: [51, 209, 122], alarm: true},
    disk: {name: 'DISK', colour: [255, 163, 72], alarm: true},
    gpu: {name: 'GPU', colour: [192, 97, 203], alarm: true},
    network: {name: 'NET', colour: [51, 199, 222], alarm: false},
};

const Meter = GObject.registerClass(
class Meter extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.kind = key.replace('show-', '');
        this._source = new SOURCES[this.kind]();
        this._thermometer = Thermometer.knows(this.kind) ? new Thermometer(this.kind) : null;
        this._heat = null; // {celsius, limit}, if known
        this._histories = {busy: [], hot: []};
        this._value = {fraction: null, text: '–', detail: ''};
        this._cancellable = new Gio.Cancellable();
        const anew = () => this.repaint();
        this.settings.connectObject('changed::meter-shows', anew, 'changed::desktop-meter-shows', anew,
            'changed::weather-unit', anew, this);
        this.refresh();
        dock.docks.quiet.follow(this, () => this._syncMeasuring());
        this._syncMeasuring();
    }

    /** Again and again, but not during a game or a film. */
    _syncMeasuring() {
        this._stopMeasuring();
        if (this.dock.docks.quiet.on)
            return;
        this._measure();
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, EVERY_S, () => {
            this._measure();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopMeasuring() {
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
    }

    get value() {
        return this._value;
    }

    async _measure() {
        if (this._measuring)
            return;
        this._measuring = true;
        try {
            const value = await this._source.read(this._cancellable);
            const heat = hottest([value.heat, await this._thermometer?.read(this._cancellable)]);
            if (this._cancellable.is_cancelled())
                return;
            this._value = value;
            this._heat = heat;
            this._keep('busy', value.fraction);
            this._keep('hot', heat && this._heatPart);
            this.repaint();
        } catch (e) {
            if (!this._cancellable.is_cancelled() && !this._failed)
                console.warn(`dockster: can't measure ${this.kind}: ${e.message}`);
            this._failed = true;
        } finally {
            this._measuring = false;
        }
    }

    _keep(which, fraction) {
        if (fraction !== null)
            this._histories[which] = [...this._histories[which], fraction].slice(-HISTORY);
    }

    /** How near it is to too hot. */
    get _heatPart() {
        return Math.min(1, Math.max(0, this._heat.celsius / this._heat.limit));
    }

    _inUnit(celsius) {
        return inUnit(celsius, this.settings.get_string('weather-unit'));
    }

    get labelText() {
        if (!this._heat)
            return this._value.detail;
        const {value, sign} = this._inUnit(this._heat.celsius);
        return `${this._value.detail}\n${_('Temperature: {temperature}', {temperature: `${Math.round(value)} ${sign}`})}`;
    }

    get lookKeys() {
        return {dock: 'meter-look', desktop: 'desktop-meter-look'};
    }

    lookData(onDesktop) {
        const {fraction, text} = this._value;
        const {busy, hot} = this._histories;
        const kind = KINDS[this.kind];
        const usual = {...kind, fraction, text, history: busy};
        const shows = this.settings.get_string(onDesktop ? 'desktop-meter-shows' : 'meter-shows');
        if (!this._heat || shows === 'busy')
            return usual;
        const {celsius, limit} = this._heat, say = heat => degrees(this._inUnit(heat).value);
        if (shows === 'both')
            return {...usual, name: `${kind.name} ${say(celsius)}`, isLong: true, isHot: this._heatPart >= HOT};
        return {...kind, fraction: this._heatPart, text: say(celsius), history: hot, textOf: part => say(part * limit)};
    }

    activate() {
        const apps = Shell.AppSystem.get_default().get_installed();
        openApp(systemMonitor(apps, this.settings.get_string('resource-manager'))?.get_id());
    }

    stop() {
        this.settings.disconnectObject(this);
        this.dock.docks.quiet.leave(this);
        this._stopMeasuring();
        this._cancellable.cancel();
        this._source.stop();
    }
});

export const METERS = Object.keys(KINDS).map(kind => [`show-${kind}`, Meter]);
