// SPDX-License-Identifier: GPL-2.0-or-later
//
// Show Apps: opens the app grid, or closes the overview when the grid is showing. Right click: lock, log out, suspend,
// restart, shut down.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';

import {DockItem} from './item.js';
import {DockPopup} from './popup.js';
import {scaleFactor} from './util.js';

const GRID_SIZE = 0.75; // GNOME's icon has less room around it than an app's

export const ShowAppsButton = GObject.registerClass(
class ShowAppsButton extends DockItem {
    constructor(dock) {
        super(dock, {name: 'Show Apps'});
        this.set_child(this.image);
        this.setIconSize(dock.iconSize);
    }

    get labelText() {
        return 'Show Apps';
    }

    /** The user's own image if one is chosen (and still there), else GNOME's grid of dots. */
    makePicture(size) {
        const file = this.customImage;
        const icon = file ? new St.Icon({gicon: new Gio.FileIcon({file}), icon_size: size})
            : new St.Icon({icon_name: 'view-app-grid-symbolic', icon_size: Math.round(size * GRID_SIZE)});
        icon.set_size(size * scaleFactor(), size * scaleFactor());
        return icon;
    }

    get customImage() {
        const uri = this.dock.settings.get_string('show-apps-image');
        const file = uri ? Gio.File.new_for_uri(uri) : null;
        return file?.query_exists(null) ? file : null;
    }

    makeMenu() {
        return new PowerMenu(this);
    }

    activate() {
        if (Main.overview.visible && Main.overview.dash.showAppsButton.checked)
            Main.overview.hide();
        else
            Main.overview.showApps();
    }
});

/** Not SystemActions' own: that one is only there with several users, or with a hidden setting. */
function logOut() {
    Gio.DBus.session.call('org.gnome.SessionManager', '/org/gnome/SessionManager', 'org.gnome.SessionManager', 'Logout',
        new GLib.Variant('(u)', [0]), null, Gio.DBusCallFlags.NONE, -1, null, (bus, result) => {
            try {
                bus.call_finish(result);
            } catch (e) {
                Main.notifyError('Could not log out', e.message);
            }
        });
}

/** What this PC and its administrator allow. GNOME asks before all but Lock and Suspend. */
class PowerMenu extends DockPopup {
    constructor(button) {
        super(button.dock, button);
        this._system = SystemActions.getDefault();
        this._lockdown = new Gio.Settings({schema_id: 'org.gnome.desktop.lockdown'});
        const add = (label, allowed, callback) => {
            const item = this.addAction(label, () => {
                Main.overview.hide();
                callback();
            });
            return () => (item.visible = allowed());
        };
        this._syncs = [
            add('Lock', () => this._system.canLockScreen, () => this._system.activateLockScreen()),
            add('Log Out…', () => !this._lockdown.get_boolean('disable-log-out'), logOut),
        ];
        this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._syncs.push(
            add('Suspend', () => this._system.canSuspend, () => this._system.activateSuspend()),
            add('Restart…', () => this._system.canRestart, () => this._system.activateRestart()),
            add('Shut Down…', () => this._system.canPowerOff, () => this._system.activatePowerOff()));
        this._system.connectObject('notify', () => this._sync(), this.actor); // until it is destroyed
    }

    _sync() {
        this._syncs.forEach(sync => sync());
    }

    open(animate) {
        this._system.forceUpdate(); // it may take a moment to answer
        this._sync();
        super.open(animate);
    }
}
