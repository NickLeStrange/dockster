// SPDX-License-Identifier: GPL-2.0-or-later
//
// The apps GNOME itself knows to be running without a window: the same as “Background Apps” in its quick settings.
// GNOME only knows that of Flatpak apps. They have no icon or menu of their own there, so they get the app's icon, and
// a menu to open or quit it. Each has what statusItems.js's have, so that a widget can treat them alike.

import Gio from 'gi://Gio';
import Shell from 'gi://Shell';

import {_} from '../shared/language.js';

const MONITOR = 'org.freedesktop.background.Monitor';
const MONITOR_PATH = '/org/freedesktop/background/monitor';

class GnomeItem {
    /** message: what the app says it is doing, if anything */
    constructor(app, message) {
        Object.assign(this, {app, id: app.get_id(), title: app.get_name(), hint: message, isUrgent: false});
        this.appId = this.id.replace(/\.desktop$/, '');
        this.menuPath = null;
    }

    icon() {
        return this.app.get_icon();
    }

    async activate() {
        this.app.activate();
        return true;
    }

    secondary() {}

    scroll() {}

    /** In a menu of the dock's. */
    addActions(menu) {
        const {title: name} = this;
        menu.addAction(_('Open {name}', {name}), () => this.activate());
        menu.addAction(_('Quit {name}', {name}), () => this._quit());
    }

    /** As GNOME does it: asks the app to, or else ends it. */
    async _quit() {
        try {
            await this.app.activate_action('quit', null, 0, -1, null);
        } catch {
            try {
                Gio.Subprocess.new(['flatpak', 'kill', this.appId], Gio.SubprocessFlags.STDERR_SILENCE);
            } catch (e) {
                console.warn(`dockster: can't quit ${this.id}: ${e.message}`);
            }
        }
    }
}

export class GnomeBackground {
    constructor(changed) {
        this.items = [];
        this._changed = changed;
        this._cancellable = new Gio.Cancellable();
        Gio.DBusProxy.new(Gio.DBus.session, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null, MONITOR, MONITOR_PATH, MONITOR,
            this._cancellable, (_source, result) => {
                try {
                    this._proxy = Gio.DBusProxy.new_finish(result);
                } catch (e) {
                    if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                        console.debug(`dockster: GNOME doesn't say what runs in the background: ${e.message}`);
                    return;
                }
                this._proxy.connectObject('g-properties-changed', () => this._sync(), this);
                this._sync();
            });
    }

    _sync() {
        const items = new Map(); // (an app can be there more than once)
        for (const {app_id: id, message} of
            this._proxy.get_cached_property('BackgroundApps')?.recursiveUnpack() ?? []) {
            const app = Shell.AppSystem.get_default().lookup_app(`${id}.desktop`);
            if (app && (message || !items.has(app)))
                items.set(app, new GnomeItem(app, message ?? ''));
        }
        this.items = [...items.values()].sort((a, b) => a.title.localeCompare(b.title));
        this._changed();
    }

    stop() {
        this._cancellable.cancel();
        this._proxy?.disconnectObject(this);
        this._proxy = null;
        this.items = [];
    }
}
