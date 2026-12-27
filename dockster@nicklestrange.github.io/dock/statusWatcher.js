// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where apps that run in the background report the icon they would like to have (StatusNotifierWatcher, which apps look
// for on the session bus). There can only be one: if another extension has it, or wants it later, that one gets it, and
// statusItems.js follows it just as well.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export const WATCHER = 'org.kde.StatusNotifierWatcher';
export const WATCHER_PATH = '/StatusNotifierWatcher';
export const ITEM_PATH = '/StatusNotifierItem';
const BUS = ['org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus'];
const WAIT_MS = 1000; // for other extensions, which may be starting too

const XML = `<node><interface name="${WATCHER}">
  <method name="RegisterStatusNotifierItem"><arg type="s" direction="in"/></method>
  <method name="RegisterStatusNotifierHost"><arg type="s" direction="in"/></method>
  <property name="RegisteredStatusNotifierItems" type="as" access="read"/>
  <property name="IsStatusNotifierHostRegistered" type="b" access="read"/>
  <property name="ProtocolVersion" type="i" access="read"/>
  <signal name="StatusNotifierItemRegistered"><arg type="s"/></signal>
  <signal name="StatusNotifierItemUnregistered"><arg type="s"/></signal>
  <signal name="StatusNotifierHostRegistered"/>
</interface></node>`;

export class StatusWatcher {
    constructor() {
        this._items = new Map(); // `name@path` -> the id of watching its name
        this._cancellable = new Gio.Cancellable();
        Main.extensionManager.connectObject('extension-state-changed', () => this._later(), this);
        if (Main.layoutManager._startingUp)
            Main.layoutManager.connectObject('startup-complete', () => this._later(), this);
        else
            this._later();
    }

    /** Things have changed: it may be free, or somebody else may want it. */
    _later() {
        if (this._laterId)
            GLib.Source.remove(this._laterId);
        this._laterId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, WAIT_MS, () => {
            this._laterId = 0;
            if (this._bus)
                this._giveWay();
            else if (!this._starting)
                this._start();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** On a connection of its own: another extension has the shell's, and may offer the same there. */
    _start() {
        this._starting = true;
        const flags = Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION;
        const address = Gio.dbus_address_get_for_bus_sync(Gio.BusType.SESSION, null);
        Gio.DBusConnection.new_for_address(address, flags, null, this._cancellable, (_source, result) => {
            try {
                this._bus = Gio.DBusConnection.new_for_address_finish(result);
            } catch (e) {
                if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                    console.warn(`dockster: apps can't report their icons: ${e.message}`);
                return;
            }
            this._object = Gio.DBusExportedObject.wrapJSObject(XML, this);
            this._object.export(this._bus, WATCHER_PATH);
            this._own();
        });
    }

    /** Ours as soon as it is nobody else's. */
    _own() {
        this._nameId = Gio.bus_own_name_on_connection(this._bus, WATCHER, Gio.BusNameOwnerFlags.NONE, () => {
            this.owned = true;
            this._object.emit_signal('StatusNotifierHostRegistered', null);
        }, () => {
            this.owned = false;
            this._clear();
        });
    }

    /** Somebody else is waiting for it: they come first. */
    _giveWay() {
        if (!this.owned)
            return;
        this._bus.call(...BUS, 'ListQueuedOwners', new GLib.Variant('(s)', [WATCHER]), null, Gio.DBusCallFlags.NONE, -1,
            this._cancellable, (bus, result) => {
                try {
                    if (bus.call_finish(result).deepUnpack()[0].length < 2)
                        return;
                } catch {
                    return; // it is nobody's, or we are going
                }
                Gio.bus_unown_name(this._nameId);
                this.owned = false;
                this._clear();
                this._own();
            });
    }

    _clear() {
        this._items.forEach(id => this._bus.unwatch_name(id));
        this._items.clear();
    }

    // ---- For the apps ----

    get RegisteredStatusNotifierItems() {
        return [...this._items.keys()];
    }

    get IsStatusNotifierHostRegistered() {
        return true;
    }

    get ProtocolVersion() {
        return 0;
    }

    /** service: some give their name on the bus, others the path of their icon's object */
    RegisterStatusNotifierItemAsync([service], invocation) {
        const isPath = GLib.Variant.is_object_path(service);
        if (!isPath && !Gio.dbus_is_name(service)) {
            invocation.return_dbus_error('org.freedesktop.DBus.Error.InvalidArgs', 'Neither a name nor a path');
            return;
        }
        const [name, path] = isPath ? [invocation.get_sender(), service] : [service, ITEM_PATH];
        const id = `${name}@${path}`;
        if (!this._items.has(id)) {
            this._items.set(id, this._bus.watch_name(name, Gio.BusNameWatcherFlags.NONE, null, () => this._remove(id)));
            this._tell('StatusNotifierItemRegistered', id);
        }
        invocation.return_value(null);
    }

    RegisterStatusNotifierHostAsync(_params, invocation) {
        invocation.return_value(null);
    }

    _remove(id) {
        const watch = this._items.get(id);
        if (watch === undefined)
            return;
        this._items.delete(id);
        this._bus.unwatch_name(watch);
        this._tell('StatusNotifierItemUnregistered', id);
    }

    _tell(signal, id) {
        this._object.emit_signal(signal, new GLib.Variant('(s)', [id]));
        this._object.emit_property_changed('RegisteredStatusNotifierItems',
            new GLib.Variant('as', this.RegisteredStatusNotifierItems));
    }

    stop() {
        this._cancellable.cancel();
        Main.extensionManager.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        if (this._laterId)
            GLib.Source.remove(this._laterId);
        this._laterId = 0;
        if (!this._bus)
            return;
        this._clear();
        Gio.bus_unown_name(this._nameId);
        this._object.unexport();
        this._bus.close(null, null);
        this._bus = null;
    }
}
