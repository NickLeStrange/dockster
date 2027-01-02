// SPDX-License-Identifier: GPL-2.0-or-later
//
// Finds the icons of the apps that run in the background (StatusNotifierItem) by asking the programs on the session bus
// themselves, so it doesn't matter who collects them there or what they make of it: everybody at the start, whoever
// comes later, and anybody that says something about its icon. Most have it at the usual path, or in a usual folder;
// for another, find() asks who has that path.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {ITEM_PATH} from './statusWatcher.js';

export const ITEM = 'org.kde.StatusNotifierItem';
export const PROPERTIES = 'org.freedesktop.DBus.Properties';
const BUS = ['org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus'];
const FOLDER = '/org/ayatana/NotificationItem'; // where the library many apps use has them, each by its own name
const SETTLE_MS = 2000; // for a program that has just started

/** Asks an app something: resolves to what it says, unpacked one level, or rejects. */
export function ask(name, path, iface, method, args = null, cancellable = null) {
    return new Promise((resolve, reject) => {
        Gio.DBus.session.call(name, path, iface, method, args, null, Gio.DBusCallFlags.NO_AUTO_START, -1, cancellable,
            (bus, result) => {
                try {
                    resolve(bus.call_finish(result).deepUnpack());
                } catch (e) {
                    reject(e);
                }
            });
    });
}

/** The number of the process that has this name on the bus. */
export async function processOf(name, cancellable) {
    const [pid] = await ask(...BUS, 'GetConnectionUnixProcessID', new GLib.Variant('(s)', [name]), cancellable);
    return pid;
}

/** Whether it has its own name there, `:1.23`, which every program has just one of, unlike those it gives itself. */
const isOwnName = name => name.startsWith(':');

export class StatusSeeker {
    /** found(name, path): there is one, maybe not for the first time; gone(name): that program has quit */
    constructor(found, gone) {
        this._found = found;
        this._cancellable = new Gio.Cancellable();
        this._newcomers = new Set();
        const bus = Gio.DBus.session, {NONE} = Gio.DBusSignalFlags;
        this._signalIds = [
            bus.signal_subscribe(null, ITEM, null, null, null, NONE, (_bus, name, path) => found(name, path)),
            bus.signal_subscribe(BUS[0], BUS[2], 'NameOwnerChanged', BUS[1], null, NONE,
                (_bus, _sender, _path, _iface, _signal, args) => {
                    const [name, , owner] = args.deepUnpack();
                    if (!isOwnName(name))
                        return;
                    if (owner) {
                        this._queue(name);
                    } else {
                        this._newcomers.delete(name);
                        gone(name);
                    }
                }),
        ];
        this._everybody(name => this._visit(name));
    }

    _queue(name) {
        this._newcomers.add(name);
        this._queueId ||= GLib.timeout_add(GLib.PRIORITY_LOW, SETTLE_MS, () => {
            this._queueId = 0;
            this._newcomers.forEach(newcomer => this._visit(newcomer));
            this._newcomers.clear();
            return GLib.SOURCE_REMOVE;
        });
    }

    async _everybody(visit) {
        try {
            const [names] = await ask(...BUS, 'ListNames', null, this._cancellable);
            names.filter(isOwnName).forEach(visit);
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.debug(`dockster: can't look for background apps: ${e.message}`);
        }
    }

    /** Most programs have no such thing, and say so. */
    async _try(name, path) {
        try {
            await ask(name, path, PROPERTIES, 'Get', new GLib.Variant('(ss)', [ITEM, 'Id']), this._cancellable);
        } catch {
            return;
        }
        if (!this._cancellable.is_cancelled())
            this._found(name, path);
    }

    async _visit(name) {
        this._try(name, ITEM_PATH);
        try {
            const [xml] = await ask(name, FOLDER, 'org.freedesktop.DBus.Introspectable', 'Introspect', null,
                this._cancellable);
            for (const {path} of Gio.DBusNodeInfo.new_for_xml(xml).nodes) {
                const whole = `${FOLDER}/${path}`;
                if (GLib.Variant.is_object_path(whole))
                    this._try(name, whole);
            }
        } catch {
            // it has no such folder
        }
    }

    /** One that somebody has heard of. name: any it has on the bus, or none: whoever has this path */
    async find(name, path) {
        if (!name) {
            this._everybody(one => this._try(one, path));
        } else if (isOwnName(name)) {
            this._found(name, path);
        } else {
            const [owner] = await ask(...BUS, 'GetNameOwner', new GLib.Variant('(s)', [name]), this._cancellable)
                .catch(() => []);
            if (owner && !this._cancellable.is_cancelled())
                this._found(owner, path);
        }
    }

    stop() {
        this._cancellable.cancel();
        this._signalIds.forEach(id => Gio.DBus.session.signal_unsubscribe(id));
        if (this._queueId)
            GLib.Source.remove(this._queueId);
        this._queueId = 0;
    }
}
