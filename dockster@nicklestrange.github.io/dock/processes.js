// SPDX-License-Identifier: GPL-2.0-or-later
//
// Stopping an app that doesn't close when asked: ending its process (SIGTERM: it may still tidy up), or killing it.

import Gio from 'gi://Gio';
import Shell from 'gi://Shell';

export const END = 'TERM';
export const KILL = 'KILL';

/** Never GNOME Shell itself, whose own windows are an app too. */
export function processesOf(app) {
    const own = new Gio.Credentials().get_unix_pid();
    return app.get_pids().filter(pid => pid > 1 && pid !== own);
}

/** The names of other apps that are open in the same process, and would go with it. */
export function sharedWith(app) {
    const pids = processesOf(app);
    return Shell.AppSystem.get_default().get_running()
        .filter(other => other !== app && processesOf(other).some(pid => pids.includes(pid)))
        .map(other => other.get_name());
}

export function stopApp(app, signal) {
    const pids = processesOf(app);
    if (pids.length)
        Gio.Subprocess.new(['kill', `-${signal}`, ...pids.map(String)], Gio.SubprocessFlags.STDERR_SILENCE);
}
