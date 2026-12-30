// SPDX-License-Identifier: GPL-2.0-or-later
//
// A window can ask for attention, such as when somebody writes to you. Until it has been looked at, its app's icon
// moves now and then, and a hidden dock comes out for a moment. Both can be turned off.

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {ATTENTION} from '../shared/iconEffects.js';
import {animates} from './util.js';

const AGAIN_S = 10;
const OUT_MS = 4000; // how long a hidden dock stays out

const isAsking = window => window.demands_attention || window.urgent;

export class Attention {
    constructor(docks) {
        this._docks = docks;
        this._windows = new Set(); // those that ask
        this._timeoutId = 0;
        const asks = (_display, window) => this._add(window);
        global.display.connectObject('window-demands-attention', asks, 'window-marked-urgent', asks, this);
    }

    get windows() {
        return [...this._windows];
    }

    _add(window) {
        if (this._windows.has(window) || window.has_focus() || window.skip_taskbar)
            return;
        this._windows.add(window);
        const check = () => !isAsking(window) && this._remove(window);
        window.connectObject(
            'notify::demands-attention', check,
            'notify::urgent', check,
            'focus', () => this._remove(window),
            'unmanaged', () => this._remove(window), this);
        this._show(window, {comesOut: true});
        this._timeoutId ||= GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, AGAIN_S, () => {
            if (!this._docks.quiet.on)
                this._windows.forEach(other => this._show(other));
            return GLib.SOURCE_CONTINUE;
        });
    }

    _remove(window) {
        window.disconnectObject(this);
        this._windows.delete(window);
        if (!this._windows.size)
            this._stopTimer();
    }

    _show(window, {comesOut = false} = {}) {
        const {settings, all} = this._docks;
        const app = Shell.WindowTracker.get_default().get_window_app(window);
        if (!app)
            return;
        for (const dock of all) {
            const icon = dock.windowIcons.iconFor(window) ?? dock.iconFor(app.get_id());
            if (!icon)
                continue;
            if (comesOut && settings.get_boolean('attention-reveal'))
                dock.autohide.comeOut(OUT_MS);
            if (animates() && settings.get_boolean('attention-motion'))
                icon.motion.once(ATTENTION);
        }
    }

    _stopTimer() {
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
    }

    stop() {
        this._stopTimer();
        this._windows.forEach(window => window.disconnectObject(this));
        this._windows.clear();
        global.display.disconnectObject(this);
    }
}
