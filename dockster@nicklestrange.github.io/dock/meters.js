// SPDX-License-Identifier: GPL-2.0-or-later
//
// The meters for how busy the computer is (usage.js), one widget each. A click opens the resource manager.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import {HISTORY} from '../shared/meterLooks.js';
import {SOURCES} from './usage.js';
import {DockWidget, openApp} from './widget.js';

const EVERY_S = 2;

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
        this._history = [];
        this._value = {fraction: null, text: '–', detail: ''};
        this._cancellable = new Gio.Cancellable();
        this.refresh();
        this._measure();
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, EVERY_S, () => {
            this._measure();
            return GLib.SOURCE_CONTINUE;
        });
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
            if (this._cancellable.is_cancelled())
                return;
            this._value = value;
            if (value.fraction !== null)
                this._history = [...this._history, value.fraction].slice(-HISTORY);
            this.repaint();
        } catch (e) {
            if (!this._cancellable.is_cancelled() && !this._failed)
                console.warn(`dockster: can't measure ${this.kind}: ${e.message}`);
            this._failed = true;
        } finally {
            this._measuring = false;
        }
    }

    get labelText() {
        return this._value.detail;
    }

    get lookKeys() {
        return {dock: 'meter-look', desktop: 'desktop-meter-look'};
    }

    lookData() {
        return {...KINDS[this.kind], ...this._value, history: this._history};
    }

    activate() {
        openApp(this.settings.get_string('resource-manager'), 'org.gnome.SystemMonitor.desktop');
    }

    stop() {
        if (this._timeoutId) {
            GLib.Source.remove(this._timeoutId);
            this._timeoutId = 0;
        }
        this._cancellable.cancel();
        this._source.stop();
    }
});

export const METERS = Object.keys(KINDS).map(kind => [`show-${kind}`, Meter]);
