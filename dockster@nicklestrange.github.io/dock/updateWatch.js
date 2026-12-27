// SPDX-License-Identifier: GPL-2.0-or-later
//
// Looks once a day whether there is a newer Dockster (shared/updates.js), and says so, once for each version. After
// that it waits in the settings.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Config from 'resource:///org/gnome/shell/misc/config.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {_} from '../shared/language.js';
import {FAILED, FOUND, INSTALLED, NONE, READY, Updates} from '../shared/updates.js';
import {updateTexts} from '../shared/updateTexts.js';
import {UpdateDialog} from './updateDialog.js';

const FIRST_S = 40; // after logging in, which is busy enough
const AGAIN_S = 1800; // between two times it is seen whether a day has passed
const DAY_S = 86400;

export class UpdateWatch {
    /** firstS: when it looks first */
    constructor(extension, settings, firstS = FIRST_S) {
        this._settings = settings;
        this.updates = new Updates(settings, extension, Config.PACKAGE_VERSION);
        this.dialog = null;
        this._notification = null;
        this._timeoutId = 0;
        if (!this.updates.isPossible)
            return;
        this.updates.settle();
        this._state = this.updates.state;
        settings.connectObject('changed::update-state', () => this._sync(),
            'changed::look-for-updates', () => this._wait(1), this);
        this._wait(firstS);
    }

    _wait(seconds) {
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
        if (!this._settings.get_boolean('look-for-updates'))
            return;
        this._timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, seconds, () => {
            this._timeoutId = 0;
            this._look().catch(e => console.log(`dockster: no look for a newer version: ${e.message}`));
            this._wait(AGAIN_S);
            return GLib.SOURCE_REMOVE;
        });
    }

    async _look() {
        const passed = GLib.get_real_time() / 1e6 - this._settings.get_int64('update-checked');
        if ((passed < 0 || passed >= DAY_S) && Gio.NetworkMonitor.get_default().network_available)
            await this.updates.look();
        this._tellOnce();
    }

    /** Not if it was seen in the settings window already. */
    _tellOnce() {
        const {found, state} = this.updates;
        if (this._timeoutId === null || state !== FOUND || this._settings.get_string('update-told') === found.version)
            return;
        this._settings.set_string('update-told', found.version);
        this._notify(_('Click here to see what’s new, and to update if you like.'), _('Update…'));
    }

    _sync() {
        const before = this._state, {state} = this.updates;
        this._state = state;
        if (state === NONE)
            this._notification?.destroy();
        // Put away while it went on: it says when it wants something.
        if (this._isHidden && state !== before && [READY, INSTALLED, FAILED].includes(state)) {
            this._isHidden = false;
            this._notify(updateTexts(this.updates)[1], {[READY]: _('Install…'), [INSTALLED]: _('Log Out…')}[state]);
        }
    }

    _notify(body, action) {
        this._notification?.destroy();
        const icon = 'software-update-available-symbolic';
        const source = new MessageTray.Source({title: 'Dockster', iconName: icon});
        Main.messageTray.add(source);
        const notification = this._notification = new MessageTray.Notification({
            source,
            title: updateTexts(this.updates)[0],
            body,
            iconName: icon,
        });
        notification.connect('destroy', () => {
            if (this._notification === notification)
                this._notification = null;
        });
        notification.connect('activated', () => this.open());
        if (action) {
            notification.addAction(action, () => this.open());
            notification.addAction(_('Not Now'), () => {});
        }
        source.addNotification(notification);
    }

    open() {
        if (this.dialog)
            return;
        Main.panel.closeCalendar();
        const dialog = this.dialog = new UpdateDialog(this.updates, this._settings);
        dialog.connect('closed', () => (this._isHidden = this.updates.isBusy));
        dialog.connect('destroy', () => (this.dialog = null));
        if (!dialog.open())
            dialog.destroy(); // something else has all the keys
    }

    stop() {
        this._settings.disconnectObject(this);
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = null;
        this.updates.stop();
        this.dialog?.destroy();
        this._notification?.destroy();
    }
}
