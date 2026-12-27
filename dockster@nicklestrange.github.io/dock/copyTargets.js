// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where copied files are pasted. No app says so; but Files tells which folders it shows, so those are watched for files
// with the copied ones' names, for a while.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const [NAME, PATH] = ['org.freedesktop.FileManager1', '/org/freedesktop/FileManager1'];
const WATCH_S = 15 * 60;
const {CREATED, MOVED_IN, RENAMED} = Gio.FileMonitorEvent;

export class CopyTargets {
    constructor() {
        this._monitors = new Map(); // folder's URI -> monitor
        this._folders = [];
        this._watchId = Gio.DBus.session.watch_name(NAME, Gio.BusNameWatcherFlags.NONE, () => this._ask(),
            () => this._show([]));
        this._signalId = Gio.DBus.session.signal_subscribe(null, 'org.freedesktop.DBus.Properties',
            'PropertiesChanged', PATH, NAME,
            Gio.DBusSignalFlags.NONE, (_bus, _sender, _path, _iface, _signal, args) => {
                const {OpenLocations: open} = args.get_child_value(1).deepUnpack();
                if (open)
                    this._show(open.deepUnpack());
                else
                    this._ask();
            });
    }

    _ask() {
        Gio.DBus.session.call(NAME, PATH, 'org.freedesktop.DBus.Properties', 'Get',
            new GLib.Variant('(ss)', [NAME, 'OpenLocations']),
            null, Gio.DBusCallFlags.NO_AUTO_START, -1, null, (bus, result) => {
                try {
                    this._show(bus.call_finish(result).deepUnpack()[0].deepUnpack());
                } catch (e) {
                    console.debug(`dockster: Files doesn't say what it shows: ${e.message}`);
                }
            });
    }

    _show(uris) {
        this._folders = uris;
        this._sync();
    }

    /** found(folder's URI): a file of these came into it */
    follow(uris, found) {
        this.unfollow();
        const files = uris.map(uri => Gio.File.new_for_uri(uri));
        this._names = new Set(files.map(file => file.get_basename()));
        this._from = new Set(files.map(file => file.get_parent()?.get_uri()));
        this._found = found;
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, WATCH_S, () => {
            this._timeoutId = 0;
            this.unfollow();
            return GLib.SOURCE_REMOVE;
        });
        this._sync();
    }

    unfollow() {
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
        this._found = null;
        this._sync();
    }

    _sync() {
        const wanted = new Set(this._found
            ? this._folders.map(uri => Gio.File.new_for_uri(uri).get_uri()).filter(uri => !this._from.has(uri))
            : []);
        for (const [uri, monitor] of this._monitors) {
            if (!wanted.has(uri)) {
                monitor.cancel();
                this._monitors.delete(uri);
            }
        }
        for (const uri of wanted) {
            if (this._monitors.has(uri))
                continue;
            try {
                const monitor = Gio.File.new_for_uri(uri).monitor_directory(Gio.FileMonitorFlags.WATCH_MOVES, null);
                monitor.connect('changed', (_m, file, other, event) => {
                    const came = event === RENAMED ? other : file;
                    if ([CREATED, MOVED_IN, RENAMED].includes(event) && this._names.has(came?.get_basename()))
                        this._found?.(uri);
                });
                this._monitors.set(uri, monitor);
            } catch (e) {
                console.debug(`dockster: can't watch ${uri}: ${e.message}`);
            }
        }
    }

    stop() {
        this.unfollow();
        Gio.DBus.session.unwatch_name(this._watchId);
        Gio.DBus.session.signal_unsubscribe(this._signalId);
    }
}
