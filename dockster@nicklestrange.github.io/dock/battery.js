// SPDX-License-Identifier: GPL-2.0-or-later
//
// Whether the computer runs on its battery, as UPower says. Without a battery, or without UPower, it doesn't.

import Gio from 'gi://Gio';

const NAME = 'org.freedesktop.UPower', PATH = '/org/freedesktop/UPower';

export class Battery {
    /** changed(): it was plugged in, or unplugged; also once this is known at first, if it is on battery */
    constructor(changed) {
        this._proxy = null;
        this._cancellable = new Gio.Cancellable();
        const {SYSTEM} = Gio.BusType;
        const {DO_NOT_CONNECT_SIGNALS} = Gio.DBusProxyFlags; // (it still tells when a property changes)
        Gio.DBusProxy.new_for_bus(SYSTEM, DO_NOT_CONNECT_SIGNALS, null, NAME, PATH, NAME, this._cancellable,
            (_source, result) => {
                try {
                    this._proxy = Gio.DBusProxy.new_for_bus_finish(result);
                } catch (e) {
                    if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                        console.debug(`dockster: can't ask about the battery: ${e.message}`);
                    return;
                }
                this._proxy.connectObject('g-properties-changed', changed, this);
                if (this.inUse)
                    changed();
            });
    }

    get inUse() {
        return this._proxy?.get_cached_property('OnBattery')?.unpack() ?? false;
    }

    stop() {
        this._cancellable.cancel();
        this._proxy?.disconnectObject(this);
        this._proxy = null;
    }
}
