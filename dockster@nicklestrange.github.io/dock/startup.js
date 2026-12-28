// SPDX-License-Identifier: GPL-2.0-or-later
//
// What starts with the session, looked up while someone looks at it: the apps (shared/autostart.js) and the services
// (userServices.js), and what can be done with them.

import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {add, ownFolder, readAutostart, remove, setOn} from '../shared/autostart.js';
import {launch} from './launching.js';
import {Turns} from './turns.js';
import {UserServices} from './userServices.js';
import {findApp} from './widget.js';

const CLOSING_MS = 5000; // for an app to close its windows, before what is left of it is stopped
const LOOK_MS = 250;

export class Startup {
    /** changed(): there is something new to show */
    constructor(settings, changed) {
        this._settings = settings;
        this._changed = changed;
        this._turns = new Turns();
        this._closing = new Set(); // of timers
        this.apps = null; // until they are known
        this.services = null;
        this.hasServices = true;
    }

    /** Someone looks at it from now on. */
    start() {
        this._isWatched = true;
        if (!this._systemd) {
            this._systemd = new UserServices(() => this.look());
            this._monitor = ownFolder().monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
            this._monitor.connect('changed', () => this.look());
            Shell.AppSystem.get_default().connectObject('app-state-changed', () => this._tell(), this);
        }
        this.look();
    }

    /** Nobody does any more. An app that is closing is still seen to its end. */
    stop() {
        this._isWatched = false;
        this._rest();
    }

    _rest() {
        const {_systemd: systemd} = this;
        if (this._isWatched || this._closing.size || !systemd)
            return;
        Shell.AppSystem.get_default().disconnectObject(this);
        this._monitor.cancel();
        this._monitor = this._systemd = null;
        this._turns.over().then(() => systemd.destroy()); // what was asked for last is still done
    }

    destroy() {
        this._closing.forEach(timer => GLib.source_remove(timer));
        this._closing.clear();
        this.stop();
    }

    _tell() {
        if (this._isWatched)
            this._changed();
    }

    /** Looks at everything again; once, however often it is asked meanwhile. */
    look() {
        const {_systemd: systemd} = this;
        if (this._isWaiting || !this._isWatched)
            return;
        this._isWaiting = true;
        this._turns.next(async () => {
            this._isWaiting = false;
            if (!this._isWatched)
                return;
            const [apps, services] = await Promise.all([readAutostart(), systemd.read().catch(e => {
                console.debug(`dockster: no services: ${e.message}`);
                return null;
            })]);
            this.apps = apps;
            this.services = services ?? [];
            this.hasServices = services !== null;
            this._tell();
        }).catch(e => console.error(`dockster: ${e.message}`));
    }

    /** Does something with them, one thing after the other. Throws if it didn't work. */
    async _do(job) {
        try {
            return await this._turns.next(job);
        } finally {
            this.look();
        }
    }

    // ---- Apps ----

    isRunning(item) {
        return Boolean(this._systemd?.runsApp(item.id)) || findApp(item.id)?.state === Shell.AppState.RUNNING;
    }

    /** Those installed that don't start with the session yet, by name. */
    get toAdd() {
        const have = new Set(this.apps?.map(({id}) => id));
        return Gio.AppInfo.get_all().filter(info => info.should_show() && info.get_filename?.() &&
            !have.has(GLib.path_get_basename(info.get_filename())))
            .sort((a, b) => a.get_name().localeCompare(b.get_name()));
    }

    add(info) {
        return this._changeApps(() => add(info.get_filename()));
    }

    setAppOn(item, on) {
        return this._changeApps(() => setOn(item, on));
    }

    /** Resolves to what brings it back. */
    async remove(item) {
        const bringBack = await this._changeApps(() => remove(item));
        return () => this._changeApps(bringBack);
    }

    /** systemd reads the folders when the user logs in, but not if it kept running since the last time. */
    _changeApps(job) {
        const {_systemd: systemd} = this;
        return this._do(async () => {
            const result = await job();
            await systemd?.reload().catch(() => {}); // (there may be none)
            return result;
        });
    }

    startApp(item) {
        const app = findApp(item.id);
        if (app)
            launch(this._settings, app);
        else
            GioUnix.DesktopAppInfo.new_from_keyfile(item.file)?.launch([], global.create_app_launch_context(0, -1));
    }

    /**
     * As the app itself does it when it has windows, so that it can ask whether to save something. What then still runs
     * without any is stopped.
     */
    quitApp(item) {
        const app = findApp(item.id);
        if (!app?.get_windows().length)
            return this._stopRest(item);
        app.request_quit();
        let left = CLOSING_MS / LOOK_MS;
        const timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, LOOK_MS, () => {
            if (app.get_windows().length && --left)
                return GLib.SOURCE_CONTINUE;
            if (!app.get_windows().length)
                this._stopRest(item).catch(e => console.error(`dockster: ${e.message}`));
            this._closing.delete(timer);
            this._rest();
            return GLib.SOURCE_REMOVE;
        });
        this._closing.add(timer);
        return Promise.resolve();
    }

    async _stopRest(item) {
        const {_systemd: systemd} = this;
        if (systemd?.runsApp(item.id))
            await this._do(() => systemd.stopApp(item.id));
    }

    // ---- Services ----

    startService({name}) {
        return this._onServices(systemd => systemd.start(name));
    }

    stopService({name}) {
        return this._onServices(systemd => systemd.stop(name));
    }

    setServiceOn(service, on) {
        return this._onServices(systemd => systemd.setOn(service, on));
    }

    _onServices(job) {
        const {_systemd: systemd} = this;
        return this._do(() => job(systemd));
    }
}
