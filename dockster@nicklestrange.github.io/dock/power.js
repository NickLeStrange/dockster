// SPDX-License-Identifier: GPL-2.0-or-later
//
// Lock, log out, suspend, restart and shut down: what this PC and its administrator allow. GNOME asks before all but
// Lock and Suspend.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';

import {_} from '../shared/language.js';

/** Not SystemActions' own: that one is only there with several users, or with a hidden setting. */
function logOut() {
    Gio.DBus.session.call('org.gnome.SessionManager', '/org/gnome/SessionManager', 'org.gnome.SessionManager', 'Logout',
        new GLib.Variant('(u)', [0]), null, Gio.DBusCallFlags.NONE, -1, null, (bus, result) => {
            try {
                bus.call_finish(result);
            } catch (e) {
                Main.notifyError(_('Could not log out'), e.message);
            }
        });
}

/** [{label, icon, allowed(), run()}], in order. */
export function powerActions() {
    const system = SystemActions.getDefault();
    const lockdown = new Gio.Settings({schema_id: 'org.gnome.desktop.lockdown'});
    return [
        {
            label: _('Lock'),
            icon: 'system-lock-screen',
            allowed: () => system.canLockScreen,
            run: () => system.activateLockScreen(),
        },
        {
            label: _('Log Out…'),
            icon: 'system-log-out',
            allowed: () => !lockdown.get_boolean('disable-log-out'),
            run: logOut,
        },
        {
            label: _('Suspend'),
            icon: 'weather-clear-night',
            allowed: () => system.canSuspend,
            run: () => system.activateSuspend(),
        },
        {
            label: _('Restart…'),
            icon: 'system-reboot',
            allowed: () => system.canRestart,
            run: () => system.activateRestart(),
        },
        {
            label: _('Shut Down…'),
            icon: 'system-shutdown',
            allowed: () => system.canPowerOff,
            run: () => system.activatePowerOff(),
        },
    ];
}

/** Calls sync() when what is allowed may have changed, until the actor is destroyed; and asks again now. */
export function followPower(actor, sync) {
    const system = SystemActions.getDefault();
    system.connectObject('notify', sync, actor);
    system.forceUpdate(); // it may take a moment to answer
}
