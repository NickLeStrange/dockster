// SPDX-License-Identifier: GPL-2.0-or-later
//
// Moving an app's windows about, from its menu or by dropping it on the workspace switcher.

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const SETTLE_MS = 700;
const settling = new Map(); // window -> stops waiting for it

/** One that filled the screen gets its own size and place back a moment later, in steps: put it right after each. */
function settle(window, place) {
    settling.get(window)?.();
    const ids = ['size-changed', 'position-changed'].map(signal => window.connect(signal, () => {
        laterId ||= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            laterId = 0;
            place();
            return GLib.SOURCE_REMOVE;
        });
    }));
    ids.push(window.connect('unmanaged', () => stop()));
    let laterId = 0;
    const timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
        stop();
        return GLib.SOURCE_REMOVE;
    });
    const stop = () => {
        GLib.Source.remove(timeoutId);
        if (laterId)
            global.compositor.get_laters().remove(laterId);
        ids.forEach(id => window.disconnect(id));
        settling.delete(window);
    };
    settling.set(window, stop);
}

/** The dock is going: leave windows where they are. */
export function stopSettling() {
    settling.forEach(stop => stop());
}

/**
 * To the middle of a display, clear of the top bar and a dock that windows keep clear of. index: null: the one it is on
 */
export function centre(window, index = null) {
    if (window.minimized)
        window.unminimize();
    const large = window.is_fullscreen() || window.is_maximized();
    if (window.is_fullscreen())
        window.unmake_fullscreen();
    if (window.is_maximized())
        window.unmaximize();
    const area = window.get_work_area_for_monitor(index ?? window.get_monitor());
    const place = () => {
        const {x, y, width, height} = window.get_frame_rect();
        const [toX, toY] = [area.x + Math.max(0, Math.round((area.width - width) / 2)),
            area.y + Math.max(0, Math.round((area.height - height) / 2))];
        if (x !== toX || y !== toY)
            window.move_frame(true, toX, toY);
    };
    // (moving it before it has its own size back would keep it large)
    if (large)
        settle(window, place);
    else
        place();
    Main.activateWindow(window);
}

/** The app's windows go to a workspace; the user stays where they are. */
export function sendTo(windows, index) {
    const workspace = global.workspace_manager.get_workspace_by_index(index);
    if (!workspace)
        return;
    for (const window of windows) {
        if (window.is_on_all_workspaces())
            window.unstick();
        window.change_workspace(workspace);
    }
}
