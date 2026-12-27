// SPDX-License-Identifier: GPL-2.0-or-later
//
// Windows of other apps under one app's icon, as if they were its own: some apps open windows that count as another
// app's, such as an extension's settings opened from Extension Manager. The user puts them together in the menu, or has
// it done for all that an app opens; it is remembered for the next time (shared/windowGroups.js).
//
// An app has opened a window if another app appears while it is in use, and it wasn't the user who started that one
// from the dock, the start menu or the overview. An app that is pinned keeps its own icon.

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {group, GROUPS, OPENERS, readRules, whoIs} from '../shared/windowGroups.js';
import {launches} from './launching.js';

const SETTLE_MS = 500; // a new window doesn't say at once which app it is of
const STARTING_US = 15e6; // so long after the user started something, what appears may be that

/** null: a window without an app that hasn't said yet what it is. GNOME calls all of those "Unknown". */
export function whoIsApp(app, window = app.get_windows()[0]) {
    if (!app.is_window_backed())
        return whoIs(app.get_id());
    const windowClass = window?.get_wm_class();
    return windowClass ? whoIs(app.get_id(), windowClass) : null;
}

export class WindowGroups {
    /** changed(): what goes with what, or the windows of something that does */
    constructor(settings, changed) {
        this._settings = settings;
        this._changed = changed;
        this._system = Shell.AppSystem.get_default();
        this._tracker = Shell.WindowTracker.get_default();
        this._favourites = AppFavorites.getAppFavorites();
        this._settling = new Set(); // timeouts
        this._inUse = []; // the ids of the apps in use, the last first
        this._known = new Set(this._system.get_running().map(app => app.get_id()));
        this._read();
        settings.connectObject(`changed::${GROUPS}`, () => {
            this._read();
            this._queue();
        }, this);
        this._tracker.connectObject(
            'notify::focus-app', () => this._followUse(),
            'tracked-windows-changed', () => this._any && this._queue(), this);
        this._system.connectObject('app-state-changed', (_system, app) => this._stateChanged(app), this);
        this._followUse();
    }

    _read() {
        this._rules = readRules(this._settings);
        this._any = Object.keys(this._rules).length > 0;
    }

    // ---- What goes with what ----

    /** The id of the app this one is to go with, or null. */
    hostOf(app) {
        if (!this._any || this._favourites.isFavorite(app.get_id()))
            return null;
        return this._rules[whoIsApp(app)] ?? null;
    }

    /** The open apps whose windows go with this one's. */
    membersOf(app) {
        const id = app.get_id();
        return this._any ? this._system.get_running().filter(other => other !== app && this.hostOf(other) === id) : [];
    }

    withMembers(apps) {
        return this._any ? [...new Set(apps.flatMap(app => [app, ...this.membersOf(app)]))] : apps;
    }

    // ---- What an app opens ----

    _followUse() {
        const id = this._tracker.focus_app?.get_id();
        if (id && id !== this._inUse[0])
            this._inUse = [id, ...this._inUse.filter(other => other !== id)].slice(0, 2);
    }

    _stateChanged(app) {
        const id = app.get_id();
        if (app.state === Shell.AppState.STOPPED) {
            this._known.delete(id);
        } else if (app.state === Shell.AppState.RUNNING && !this._known.has(id)) {
            this._known.add(id);
            const opener = this._inUse.find(other => other !== id);
            if (!opener || !this._settings.get_strv(OPENERS).includes(opener) || this._startedByUser(app))
                return;
            const timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
                this._settling.delete(timeoutId);
                this._appeared(app, opener);
                return GLib.SOURCE_REMOVE;
            });
            this._settling.add(timeoutId);
        }
    }

    _appeared(app, opener) {
        // (GNOME may have found out by now that it is another app after all, which then appears itself)
        const who = whoIsApp(app);
        if (who && app.get_windows().length && !this._favourites.isFavorite(app.get_id()) && !this._rules[who])
            group(this._settings, who, opener);
    }

    _startedByUser(app) {
        return Main.overview.visible ||
            launches.id === app.get_id() && GLib.get_monotonic_time() - launches.time < STARTING_US;
    }

    _queue() {
        this._queueId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._queueId = 0;
            this._changed();
            return GLib.SOURCE_REMOVE;
        });
    }

    stop() {
        this._settling.forEach(id => GLib.Source.remove(id));
        this._settling.clear();
        if (this._queueId)
            GLib.Source.remove(this._queueId);
        this._queueId = 0;
        for (const source of [this._settings, this._tracker, this._system])
            source.disconnectObject(this);
    }
}
