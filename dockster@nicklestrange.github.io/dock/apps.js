// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a click on an app does, on the dock or in an app folder.

import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {launch} from './launching.js';

export function openNewWindow(settings, app) {
    launch(settings, app, {newWindow: true});
    Main.overview.hide();
}

/** What a click on an app does: launch, minimise or restore it, or only these of its windows. Says which. */
export function activateApp(dock, app, windows = dock.windowsFor(app)) {
    if (!windows.length) {
        // Its windows may be on another display or workspace, and those kept apart: then it gets one here.
        if (app.get_windows().length && app.can_open_new_window())
            launch(dock.settings, app, {newWindow: true});
        else if (app.state !== Shell.AppState.STARTING)
            launch(dock.settings, app);
        Main.overview.hide();
        return 'launch';
    }
    if (Main.overview.visible) {
        Main.activateWindow(windows[0]);
        return 'focus';
    }
    if (dock.settings.get_boolean('click-minimizes') && windows.includes(global.display.focus_window) &&
        windows.some(w => !w.minimized)) {
        for (const window of windows)
            window.minimize();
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
