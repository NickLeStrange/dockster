// SPDX-License-Identifier: GPL-2.0-or-later
//
// In an app's menu (menu.js): the app's page in GNOME's Settings: permissions, notifications, storage and so on.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';

const SETTINGS_ID = 'org.gnome.Settings.desktop';
const SETTINGS_START_TIMEOUT_MS = 15000;
const SETTINGS_SETTLE_MS = 500;
let pending = null; // stops waiting for Settings to start

/** Stop anything still waiting to happen (the dock is going). */
export function cancelPending() {
    pending?.();
}

/** GNOME Settings' page for the app: permissions, notifications, storage, default handlers. */
export function propertiesProvider(ctx) {
    const {app} = ctx;
    if (app.is_window_backed())
        return;
    ctx.addAction(_('App Properties'), () => {
        openAppProperties(app.get_id().replace(/\.desktop$/, ''));
        Main.overview.hide();
    });
}

function runSettings(id) {
    try {
        Gio.Subprocess.new(['gnome-control-center', 'applications', id], Gio.SubprocessFlags.NONE);
    } catch (e) {
        Main.notifyError(_('Could not open app properties'), e.message);
    }
}

/**
 * Settings (GNOME 51) only goes to the app asked for when it is already running: started by the request, it shows the
 * list of apps instead. So when it isn't running, ask again once its window is up.
 */
function openAppProperties(id) {
    const settings = Shell.AppSystem.get_default().lookup_app(SETTINGS_ID);
    const running = settings?.get_windows().length > 0;
    runSettings(id);
    cancelPending();
    if (running || !settings)
        return;
    let timeoutId = 0, changedId = 0;
    const done = () => {
        if (changedId)
            settings.disconnect(changedId);
        if (timeoutId)
            GLib.Source.remove(timeoutId);
        changedId = timeoutId = 0;
        pending = null;
    };
    pending = done;
    changedId = settings.connect('windows-changed', () => {
        if (!settings.get_windows().length)
            return;
        done();
        // Its list of apps loads just after the window shows.
        pending = done;
        timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTINGS_SETTLE_MS, () => {
            timeoutId = 0;
            done();
            runSettings(id);
            return GLib.SOURCE_REMOVE;
        });
    });
    timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTINGS_START_TIMEOUT_MS, () => {
        timeoutId = 0;
        done();
        return GLib.SOURCE_REMOVE;
    });
}
