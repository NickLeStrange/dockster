// SPDX-License-Identifier: GPL-2.0-or-later
//
// The notifications that wait in GNOME's list, the one under the clock: how many each app has, which ones, and opening
// one.

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {appByName} from './matchApp.js';

const RAISE_MS = 400; // for the app to bring its window itself

/** GNOME has two kinds of sources for apps, each with its own name for it; some only have a title. */
const appOf = source => source.app ?? source._app ?? appByName([source.title]);

export class Notices {
    /** changed(): some count may be another now */
    constructor(changed) {
        this._changed = changed;
        this._sources = new Set();
        Main.messageTray.connectObject(
            'source-added', (_tray, source) => this._follow(source),
            'source-removed', (_tray, source) => this._forget(source), this);
        Main.messageTray.getSources().forEach(source => this._follow(source));
    }

    _follow(source) {
        this._sources.add(source);
        source.connectObject('notify::count', () => this._changed(), this);
        this._changed();
    }

    _forget(source) {
        if (this._sources.delete(source))
            source.disconnectObject(this);
        this._changed();
    }

    _of(app) {
        return [...this._sources].filter(source => appOf(source)?.get_id() === app.get_id());
    }

    countFor(app) {
        return this._of(app).reduce((sum, source) => sum + source.count, 0);
    }

    /** Those of these apps, or all there are; the newest first. */
    list(apps = null) {
        const sources = apps ? apps.flatMap(app => this._of(app)) : [...this._sources];
        // (turned round first: those of the same second stay in that order)
        return sources.flatMap(source => source.notifications).reverse().sort((a, b) => b.datetime.compare(a.datetime));
    }

    /** What a click on it does in GNOME's list too; and its app comes to the front if it doesn't do so itself. */
    open(notification) {
        const {source} = notification, app = appOf(source);
        // With many apps GNOME clears their others at the same time, read or not.
        const others = source.notifications.filter(other => other !== notification && !other.resident);
        others.forEach(other => (other.resident = true));
        Main.overview.hide();
        notification.activate();
        others.forEach(other => (other.resident = false));
        this._cancelRaise();
        if (!app)
            return;
        this._raiseId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, RAISE_MS, () => {
            this._raiseId = 0;
            // (as it is now: GNOME may have a new object for one without a launcher)
            const now = Shell.AppSystem.get_default().get_running().find(running => running.get_id() === app.get_id());
            const window = now?.get_windows()[0];
            if (window && Shell.WindowTracker.get_default().focus_app !== now)
                Main.activateWindow(window);
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelRaise() {
        if (this._raiseId)
            GLib.Source.remove(this._raiseId);
        this._raiseId = 0;
    }

    stop() {
        this._cancelRaise();
        Main.messageTray.disconnectObject(this);
        this._sources.forEach(source => source.disconnectObject(this));
        this._sources.clear();
    }
}
