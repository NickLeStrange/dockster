// SPDX-License-Identifier: GPL-2.0-or-later
//
// While an app starts, its icon on every dock moves (shared/iconEffects.js), until its window is there.

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {launchEffect} from '../shared/iconEffects.js';
import {animates} from './util.js';

const LONGEST_S = 10; // some never open a window

export class LaunchMotion {
    constructor(docks) {
        this._docks = docks;
        this._starting = new Map(); // app -> {icons, windows, timeoutId}
        this._opened = new WeakMap(); // app -> when, monotonic time
        // (those that were started elsewhere, such as in the overview)
        Shell.AppSystem.get_default().connectObject('app-state-changed', (_system, app) => {
            if (app.state === Shell.AppState.STARTING)
                this.begin(app);
            else if (app.state === Shell.AppState.RUNNING)
                this._noteOpened(app);
            else
                this._opened.delete(app);
        }, this);
    }

    _noteOpened(app) {
        if (!this._opened.has(app))
            this._opened.set(app, GLib.get_monotonic_time());
    }

    /** When the last of these, which have windows, opened, since Dockster is here. */
    openedAt(apps) {
        // (GNOME may say that one is still starting for a while after its window is there)
        apps.filter(app => app.state === Shell.AppState.STARTING).forEach(app => this._noteOpened(app));
        return Math.max(...apps.map(app => this._opened.get(app) ?? -Infinity));
    }

    /** The app was told to start, or to open another window. */
    begin(app) {
        const effect = animates() ? launchEffect(this._docks.settings.get_string('launch-effect')) : null;
        if (!effect || this._starting.has(app))
            return;
        const icons = this._docks.all.map(dock => dock.iconFor(app.get_id())).filter(Boolean);
        if (!icons.length)
            return;
        const timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, LONGEST_S, () => {
            this._starting.get(app).timeoutId = 0;
            this._end(app, false);
            return GLib.SOURCE_REMOVE;
        });
        this._starting.set(app, {icons, windows: app.get_n_windows(), timeoutId});
        app.connectObject('windows-changed', () => {
            if (app.get_n_windows() > this._starting.get(app)?.windows)
                this._end(app, true);
        }, this);
        icons.forEach(icon => icon.motion.launch(effect));
    }

    _end(app, opened) {
        const {icons, timeoutId} = this._starting.get(app);
        this._starting.delete(app);
        app.disconnectObject(this);
        if (timeoutId)
            GLib.Source.remove(timeoutId);
        icons.forEach(icon => icon.motion.finish(opened)); // (nothing, for one that is gone)
    }

    stop() {
        [...this._starting.keys()].forEach(app => this._end(app, false));
        Shell.AppSystem.get_default().disconnectObject(this);
    }
}
