// SPDX-License-Identifier: GPL-2.0-or-later
//
// The user's own systemd, which runs the services of the session: which there are, stopping and starting them, and
// blocking them, so that nothing can start them (systemd calls that masking). Only what the user may do anyway: nothing
// here is for the whole PC, or needs a password.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {servicesFrom, unitOfApp, withStarters} from '../shared/units.js';

const NAME = 'org.freedesktop.systemd1', PATH = '/org/freedesktop/systemd1';
const MANAGER = `${NAME}.Manager`, UNIT = `${NAME}.Unit`;
const CHANGES = ['JobRemoved', 'UnitFilesChanged', 'UnitNew', 'UnitRemoved'];
const SETTLE_MS = 250;
const isUp = unit => ['active', 'activating', 'reloading'].includes(unit?.active);

export class UserServices {
    /** changed(): something started, stopped or was blocked */
    constructor(changed) {
        this._changed = changed;
        this._cancellable = new Gio.Cancellable();
        this._units = new Map(); // name -> {title, active, sub, path}
        this._files = new Map(); // name -> {path, state}
        this._signals = CHANGES.map(name => Gio.DBus.session.signal_subscribe(NAME, MANAGER, name, PATH, null,
            Gio.DBusSignalFlags.NONE, () => this._queue()));
        this._subscribe();
    }

    async _call(method, args = null, path = PATH, iface = MANAGER) {
        const answer = await new Promise((resolve, reject) => Gio.DBus.session.call(NAME, path, iface, method, args,
            null, Gio.DBusCallFlags.NO_AUTO_START, -1, this._cancellable, (bus, result) => {
                try {
                    resolve(bus.call_finish(result));
                } catch (e) {
                    reject(e);
                }
            }));
        return answer.deepUnpack();
    }

    /** systemd only tells those who ask. If something else in GNOME Shell has asked, that is left as it is. */
    async _subscribe() {
        try {
            await this._call('Subscribe');
            this._isSubscribed = true;
        } catch {}
    }

    _queue() {
        this._queued ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
            this._queued = 0;
            this._changed();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** All to show (shared/units.js). Throws if there is no systemd for the session. */
    async read() {
        const patterns = ['*.service', '*.socket', '*.timer', '*.path'];
        const [[units], [files]] = await Promise.all([this._call('ListUnits'),
            this._call('ListUnitFilesByPatterns', new GLib.Variant('(asas)', [[], patterns]))]);
        this._units = new Map(units.map(([name, title, , active, sub, , path]) =>
            [name, {title, active, sub, path}]));
        this._files = new Map(files.map(([path, state]) => [GLib.path_get_basename(path), {path, state}]));
        const own = GLib.build_filenamev([GLib.get_user_config_dir(), 'systemd', 'user']);
        const parts = {files: this._files, units: this._units, own};
        const more = await Promise.all(servicesFrom(parts).map(async ({name}) => [name, await this._moreOf(name)]));
        for (const [name, {title}] of more) {
            if (title && !this._units.has(name))
                this._units.set(name, {title, active: 'inactive', sub: 'dead'});
        }
        return servicesFrom({...parts, more: new Map(more)});
    }

    async _moreOf(name) {
        try {
            // (loading one doesn't start it)
            const path = this._units.get(name)?.path ??
                (await this._call('LoadUnit', new GLib.Variant('(s)', [name])))[0];
            const [all] = await this._call('GetAll', new GLib.Variant('(s)', [UNIT]), path,
                'org.freedesktop.DBus.Properties');
            const value = key => all[key]?.deepUnpack();
            return {
                title: value('Description'), wantedBy: value('WantedBy'), requiredBy: value('RequiredBy'),
                canStop: value('CanStop'), state: value('UnitFileState'),
            };
        } catch {
            return {}; // it went meanwhile
        }
    }

    /** Whether an app the session started is still running, as far as systemd knows. */
    runsApp(id) {
        const unit = this._units.get(unitOfApp(id));
        return isUp(unit) && unit.sub !== 'exited';
    }

    stopApp(id) {
        return this._run('StopUnit', unitOfApp(id));
    }

    _run(method, name) {
        return this._call(method, new GLib.Variant('(ss)', [name, 'replace']));
    }

    /** What would start it again right away is stopped too. */
    async stop(name) {
        const sockets = withStarters(name, this._units).filter(unit => unit.endsWith('.socket'));
        for (const unit of [...sockets.filter(socket => isUp(this._units.get(socket))), name])
            await this._run('StopUnit', unit);
    }

    async start(name) {
        const sockets = withStarters(name, this._files).filter(unit =>
            unit.endsWith('.socket') && this._files.get(unit).state === 'enabled');
        for (const unit of [...sockets, name])
            await this._run('StartUnit', unit);
    }

    /** From the next login on, and for all that would start it before; what runs goes on. */
    async setOn({name, isOwn}, on) {
        const units = withStarters(name, this._files);
        if (isOwn) { // it can't be blocked: that would take the place of its own file
            await (on ? this._call('EnableUnitFiles', new GLib.Variant('(asbb)', [units, false, false]))
                : this._call('DisableUnitFiles', new GLib.Variant('(asb)', [units, false])));
        } else {
            await (on ? this._call('UnmaskUnitFiles', new GLib.Variant('(asb)', [units, false]))
                : this._call('MaskUnitFiles', new GLib.Variant('(asbb)', [units, false, false])));
        }
        await this.reload();
    }

    /** Has it look at its files again, also at those of the apps. */
    async reload() {
        await this._call('Reload');
        this._queue();
    }

    destroy() {
        this._signals.forEach(id => Gio.DBus.session.signal_unsubscribe(id));
        if (this._queued)
            GLib.source_remove(this._queued);
        this._queued = 0;
        this._cancellable.cancel();
        if (this._isSubscribed) {
            Gio.DBus.session.call(NAME, PATH, MANAGER, 'Unsubscribe', null, null, Gio.DBusCallFlags.NO_AUTO_START, -1,
                null, null);
        }
    }
}
