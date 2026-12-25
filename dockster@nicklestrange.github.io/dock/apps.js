// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a click on an app does, on the dock or in an app folder.

import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {launch} from './launching.js';

export function openNewWindow(dock, app) {
    launch(dock.settings, app, {newWindow: true});
    dock.docks.launchMotion.begin(app);
    Main.overview.hide();
}

/** Those that can be; says whether there were any. A dialog that belongs to another window can't. */
export function minimise(windows) {
    const open = windows.filter(window => !window.minimized && window.can_minimize());
    open.forEach(window => window.minimize());
    return open.length > 0;
}

/** What a click on an app does: launch, minimise or restore it, or only these of its windows. Says which. */
export function activateApp(dock, app, windows = dock.windowsFor(app)) {
    if (!windows.length) {
        // Its windows may be on another display or workspace, and those kept apart: then it gets one here.
        if (app.get_windows().length && app.can_open_new_window())
            launch(dock.settings, app, {newWindow: true});
        else if (app.state !== Shell.AppState.STARTING)
            launch(dock.settings, app);
        dock.docks.launchMotion.begin(app);
        Main.overview.hide();
        return 'launch';
    }
    if (Main.overview.visible) {
        Main.activateWindow(windows[0]);
        return 'focus';
    }
    if (dock.settings.get_boolean('click-minimizes') && windows.includes(global.display.focus_window) &&
        minimise(windows)) {
        return 'minimize';
    }
    // Oldest first, so that the stacking order is kept; then focus the most recent.
    for (const window of [...windows].reverse()) {
        if (window.minimized)
            window.unminimize();
    }
    Main.activateWindow(windows[0]);
    return 'restore';
}
