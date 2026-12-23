// SPDX-License-Identifier: GPL-2.0-or-later
//
// When the dock is shown or hidden.
//   fixed:       always shown; windows are kept clear of it (struts).
//   intellihide: shown unless a window overlaps the space it needs, so it gets out of the way of maximised and
//                nearby windows and comes back when they move, minimise or close.
//   autohide:    hidden unless revealed.
// Either hiding mode reveals the dock when the pointer pushes against its screen edge (a pressure barrier, like
// the hot corner) or hovers over its hidden edge strip, and keeps it up while the pointer, a menu, a preview or a
// drag is on it. In the overview it is always shown; in fullscreen it is hidden (layout manager).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Layout from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const ANIMATION_MS = 200;
const HIDE_DELAY_MS = 500;
const CHECK_DELAY_MS = 100;
const LATE_CHECK_MS = 400;
const PRESSURE_THRESHOLD = 100; // px of pointer push, as the hot corner uses
const PRESSURE_TIMEOUT_MS = 1000;
const EDGE_STRIP_PX = 1; // visible part when hidden: hovering it reveals the dock too

const OVERLAP_TYPES = new Set([Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG,
    Meta.WindowType.UTILITY, Meta.WindowType.TOOLBAR, Meta.WindowType.SPLASHSCREEN]);

export function rectsOverlap(a, b) {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export class AutoHide {
    constructor(dock) {
        this._dock = dock;
        this._shown = true;
        this._revealed = false;
        this._windowSignals = new Map();

        dock.connectObject('notify::hover', () => this._onHoverChanged(), this);
        global.display.connectObject(
            'restacked', () => this.queueCheck(),
            'window-created', () => this.queueCheck(),
            'grab-op-end', () => this.queueCheck(), this);
        global.workspace_manager.connectObject('active-workspace-changed', () => this.queueCheck(), this);
        global.window_manager.connectObject(
            'minimize', () => this.queueCheck(),
            'unminimize', () => this.queueCheck(),
            'map', () => this.queueCheck(),
            'destroy', () => this.queueCheck(),
            // At the start of a (un)maximise: the window's new size arrives later (Wayland: when the app has drawn
            // it), so check again then too. Each window's own size-changed catches it as well (_trackWindows).
            'size-change', () => {
                this.queueCheck();
                this._queueLateCheck();
            }, this);
        Main.overview.connectObject(
            'showing', () => this.update(),
            'hidden', () => this.queueCheck(), this);
        this.reset();
    }

    get mode() {
        return this._dock.settings.get_string('hide-mode');
    }

    get shown() {
        return this._shown;
    }

    reset() {
        this._setupBarrier();
        this.update();
    }

    onGeometryChanged() {
        this._setupBarrier();
        // Hidden while it changed shape (dock <-> taskbar): keep just the edge strip on screen.
        if (!this._shown && !this._dock.get_transition('translation-y') && !this._dock.get_transition('translation-x')) {
            const [tx, ty] = this._hiddenTranslation();
            this._dock.set({translation_x: tx, translation_y: ty});
        }
        this.queueCheck();
    }

    queueCheck() {
        if (this._checkId || this._stopped)
            return;
        this._checkId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, CHECK_DELAY_MS, () => {
            this._checkId = 0;
            this.update();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Does any window on the active workspace overlap the dock's shown rectangle? */
    windowOverlaps() {
        const rect = this._dock.shownRect();
        if (!rect)
            return false;
        this._trackWindows();
        const workspace = global.workspace_manager.get_active_workspace();
        return workspace.list_windows().some(w =>
            OVERLAP_TYPES.has(w.get_window_type()) && w.showing_on_its_workspace() && !w.minimized &&
            !w.is_hidden() && rectsOverlap(w.get_frame_rect(), rect));
    }

    /** Re-check when any window on the workspace moves or resizes (e.g. dragged over the dock). */
    _trackWindows() {
        const windows = new Set(global.workspace_manager.get_active_workspace().list_windows());
        for (const [w, ids] of this._windowSignals) {
            if (!windows.has(w)) {
                ids.forEach(id => w.disconnect(id));
                this._windowSignals.delete(w);
            }
        }
        for (const w of windows) {
            if (this._windowSignals.has(w))
                continue;
            this._windowSignals.set(w, [
                w.connect('position-changed', () => this.queueCheck()),
                w.connect('size-changed', () => this.queueCheck()),
                w.connect('unmanaged', () => {
                    this._windowSignals.get(w)?.forEach(id => w.disconnect(id));
                    this._windowSignals.delete(w);
                    this.queueCheck();
                }),
            ]);
        }
    }

    /** Decide whether the dock should be shown now. */
    wantShown() {
        if (Main.overview.visible || Main.overview.animationInProgress)
            return true;
        if (this.mode === 'fixed')
            return true;
        if (this._dock.hover || this._dock.busy)
            return true;
        if (this._revealed)
            return true;
        if (this.mode === 'autohide')
            return false;
        return !this.windowOverlaps();
    }

    // A second check a little later (an unmaximised window's new size may come after the first one).
    _queueLateCheck() {
        if (this._lateCheckId)
            GLib.source_remove(this._lateCheckId);
        this._lateCheckId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, LATE_CHECK_MS, () => {
            this._lateCheckId = 0;
            this.queueCheck();
            return GLib.SOURCE_REMOVE;
        });
    }

    update() {
        if (this._stopped)
            return;
        // Follow every window's moves and resizes in every mode: the taskbar depends on them even when nothing
        // else asks (auto-hide, "Never", or while the dock is revealed or hovered).
        this._trackWindows();
        this._dock.syncTaskbar(); // first: the space the dock needs depends on it
        this._dock.zoom?.wake(); // a menu may have closed, or the pointer left meanwhile
        const want = this.wantShown();
        if (want) {
            this._cancelHide();
            this._show();
        } else if (this._shown && !this._hideId) {
            // A short delay so the dock doesn't flicker when a window brushes past it.
            this._hideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, HIDE_DELAY_MS, () => {
                this._hideId = 0;
                if (!this.wantShown())
                    this._hide();
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _cancelHide() {
        if (this._hideId) {
            GLib.source_remove(this._hideId);
            this._hideId = 0;
        }
    }

    /** Slide off the edge, leaving EDGE_STRIP_PX on screen (the dock floats a few px off the edge when shown). */
    _hiddenTranslation() {
        const dock = this._dock;
        const m = dock.monitor;
        if (!m)
            return [0, 0];
        switch (dock.position) {
        case 'left':
            return [-(dock.x + dock.width - m.x - EDGE_STRIP_PX), 0];
        case 'right':
            return [m.x + m.width - dock.x - EDGE_STRIP_PX, 0];
        default:
            return [0, m.y + m.height - dock.y - EDGE_STRIP_PX];
        }
    }

    _show() {
        if (this._shown && this._dock.translation_x === 0 && this._dock.translation_y === 0)
            return;
        this._shown = true;
        this._dock.ease({
            translation_x: 0,
            translation_y: 0,
            opacity: 255,
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }

    _hide() {
        if (!this._shown)
            return;
        this._shown = false;
        this._dock.previews.close();
        const [tx, ty] = this._hiddenTranslation();
        this._dock.ease({
            translation_x: tx,
            translation_y: ty,
            opacity: 255, // stays pickable: hovering the edge strip reveals it
            duration: ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_IN_QUAD,
        });
    }

    /** Reveal on request (edge pressure, keyboard). Stays until the pointer has been over the dock and left. */
    reveal() {
        this._revealed = true;
        this._revealedHovered = false;
        this.update();
        // If the pointer never reaches the dock, drop the reveal after a while.
        if (this._revealTimeoutId)
            GLib.source_remove(this._revealTimeoutId);
        this._revealTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 2000, () => {
            this._revealTimeoutId = 0;
            if (!this._revealedHovered) {
                this._revealed = false;
                this.update();
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _onHoverChanged() {
        if (this._dock.hover) {
            if (this._revealed)
                this._revealedHovered = true;
            if (!this._shown)
                this.reveal(); // hovering the hidden edge strip
        } else if (this._revealed && this._revealedHovered) {
            this._revealed = false;
        }
        this.update();
    }

    _setupBarrier() {
        this._removeBarrier();
        if (this.mode === 'fixed')
            return;
        const r = this._dock.shownRect();
        const m = this._dock.monitor;
        if (!r || !m)
            return;
        let coords, directions;
        switch (this._dock.position) {
        case 'left':
            coords = {x1: m.x, x2: m.x, y1: r.y, y2: r.y + r.height};
            directions = Meta.BarrierDirection.POSITIVE_X;
            break;
        case 'right':
            coords = {x1: m.x + m.width, x2: m.x + m.width, y1: r.y, y2: r.y + r.height};
            directions = Meta.BarrierDirection.NEGATIVE_X;
            break;
        default:
            coords = {x1: r.x, x2: r.x + r.width, y1: m.y + m.height, y2: m.y + m.height};
            directions = Meta.BarrierDirection.NEGATIVE_Y;
        }
        try {
            this._pressure = new Layout.PressureBarrier(PRESSURE_THRESHOLD, PRESSURE_TIMEOUT_MS,
                Shell.ActionMode.NORMAL);
            this._pressure.connect('trigger', () => this.reveal());
            this._barrier = new Meta.Barrier({backend: global.backend, ...coords, directions});
            this._pressure.addBarrier(this._barrier);
        } catch (e) {
            // No pointer barriers (e.g. some virtual or remote sessions): the hover strip still works.
            console.debug(`dockster: no pressure barrier: ${e.message}`);
            this._removeBarrier();
        }
    }

    _removeBarrier() {
        if (this._pressure) {
            this._pressure.destroy();
            this._pressure = null;
        }
        if (this._barrier) {
            this._barrier.destroy();
            this._barrier = null;
        }
    }

    /** Stop everything going on, without touching the dock: GNOME may be destroying it. */
    stop() {
        for (const id of [this._checkId, this._lateCheckId, this._hideId, this._revealTimeoutId]) {
            if (id)
                GLib.source_remove(id);
        }
        this._checkId = this._lateCheckId = this._hideId = this._revealTimeoutId = 0;
        for (const [w, ids] of this._windowSignals)
            ids.forEach(id => w.disconnect(id));
        this._windowSignals.clear();
        this._removeBarrier();
        global.display.disconnectObject(this);
        global.workspace_manager.disconnectObject(this);
        global.window_manager.disconnectObject(this);
        Main.overview.disconnectObject(this);
        this._stopped = true;
    }

    destroy() {
        this.stop();
        this._dock.disconnectObject(this);
        this._dock.remove_all_transitions();
        this._dock.set({translation_x: 0, translation_y: 0, opacity: 255});
    }
}

