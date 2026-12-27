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

/** Goes to the next of these windows, or the one before, in the order they were opened. */
export function cycleWindows(windows, by = 1) {
    const inOrder = [...windows].sort((a, b) => a.get_stable_sequence() - b.get_stable_sequence());
    const now = inOrder.indexOf(global.display.focus_window);
    Main.activateWindow(now < 0 ? windows[0] : inOrder.at((now + by) % inOrder.length));
}

/** The app is in use. Says what was done, or null: nothing. */
function clickInUse(dock, app, windows) {
    const {settings, previews} = dock, action = settings.get_string('click-in-use');
    if (action === 'nothing')
        return null;
    if (windows.length === 1 || action === 'minimize')
        return minimise(windows) ? 'minimize' : null;
    const icon = dock.iconFor?.(app.get_id());
    if (action === 'previews' && icon?.app === app && settings.get_boolean('show-previews')) {
        previews.open(icon);
        return 'previews';
    }
    cycleWindows(windows);
    return 'cycle';
}

/**
 * What a click on an app does: launch, minimise or restore it, or what else the user chose, or only these of its
 * windows. Says which.
 */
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
    const done = windows.includes(global.display.focus_window) ? clickInUse(dock, app, windows) : null;
    if (done)
        return done;
    // Oldest first, so that the stacking order is kept; then focus the most recent.
    for (const window of [...windows].reverse()) {
        if (window.minimized)
            window.unminimize();
    }
    Main.activateWindow(windows[0]);
    return 'restore';
}
