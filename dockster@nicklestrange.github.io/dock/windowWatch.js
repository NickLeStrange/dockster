// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where windows are: for what gets out of their way (autohide.js, topBar.js). It tells whenever one on the workspace in
// use came, went, moved or changed its size.

import Meta from 'gi://Meta';

const {WindowType} = Meta;
const COUNTED = new Set([WindowType.NORMAL, WindowType.DIALOG, WindowType.MODAL_DIALOG,
    WindowType.UTILITY, WindowType.TOOLBAR,
    WindowType.SPLASHSCREEN]);

function overlap(a, b) {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export class WindowWatch {
    /** changed(): something moved; resizing(): one begins to maximise or the other way, and has its new size later */
    constructor(changed, resizing = changed) {
        this._changed = changed;
        this._windows = new Map(); // window -> its signals
        global.display.connectObject('restacked', changed, 'window-created', changed, 'grab-op-end', changed, this);
        global.workspace_manager.connectObject('active-workspace-changed', changed, this);
        // At the start of a (un)maximise: the window's new size arrives later (Wayland: when the app has drawn it).
        // Each window's own size-changed catches it as well (follow()).
        global.window_manager.connectObject('minimize', changed, 'unminimize', changed, 'map', changed,
            'destroy', changed,
            'size-change', resizing, this);
    }

    /** Tells when any window that is on the workspace now moves or changes its size (e.g. dragged over the dock). */
    follow() {
        const windows = new Set(global.workspace_manager.get_active_workspace().list_windows());
        for (const window of this._windows.keys()) {
            if (!windows.has(window))
                this._forget(window);
        }
        for (const window of windows) {
            if (this._windows.has(window))
                continue;
            this._windows.set(window, [
                window.connect('position-changed', () => this._changed()),
                window.connect('size-changed', () => this._changed()),
                window.connect('unmanaged', () => {
                    this._forget(window);
                    this._changed();
                }),
            ]);
        }
    }

    _forget(window) {
        this._windows.get(window)?.forEach(id => window.disconnect(id));
        this._windows.delete(window);
    }

    /** Those that can be seen on a display. */
    on(monitorIndex) {
        this.follow();
        return global.workspace_manager.get_active_workspace().list_windows().filter(w =>
            COUNTED.has(w.get_window_type()) && w.showing_on_its_workspace() && !w.minimized && !w.is_hidden() &&
            w.get_monitor() === monitorIndex);
    }

    /** Is one over this rectangle, or nearer to it than `near` px? */
    overlaps(monitorIndex, {x, y, width, height}, near = 0) {
        const rect = {x: x - near, y: y - near, width: width + 2 * near, height: height + 2 * near};
        return this.on(monitorIndex).some(w => overlap(w.get_frame_rect(), rect));
    }

    stop() {
        [...this._windows.keys()].forEach(window => this._forget(window));
        for (const source of [global.display, global.workspace_manager, global.window_manager])
            source.disconnectObject(this);
    }
}
