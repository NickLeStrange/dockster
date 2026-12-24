// SPDX-License-Identifier: GPL-2.0-or-later
//
// When the dock is shown or hidden.
//   fixed:       always shown; windows are kept clear of it (struts).
//   intellihide: shown unless a window overlaps the space it needs, so it gets out of the way of maximised windows
//                and comes back when they move, minimise or close.
//   dodge:       the same, but already when a window comes nearer than a distance of the user's choice.
//   autohide:    hidden unless revealed.
// How it goes and comes back is the user's choice too (ANIMATIONS), and how long that takes.
// A hotkey puts it away or brings it out until it is pressed again (put()), whatever the mode; what reveals a hidden dock
// still does so for a moment.
// Every hiding mode reveals the dock when the pointer pushes against its screen edge (a pressure barrier, like
// the hot corner) or hovers over its hidden edge strip, and keeps it up while the pointer, a menu, a preview or a
// drag is on it. The dock itself moves under the pointer as it comes (and floats a few px off the edge), so that the
// pointer "left" it doesn't count until it is really elsewhere (_syncHeld). In the overview it is always shown; in fullscreen it is hidden (layout manager).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Layout from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const HIDE_DELAY_MS = 500;
const DODGE_DELAY_MS = 80; // it is asked to get out of the way
const CHECK_DELAY_MS = 100;
const LATE_CHECK_MS = 400;
const PRESSURE_THRESHOLD = 100; // px of pointer push, as the hot corner uses
const PRESSURE_TIMEOUT_MS = 1000;
const SHRUNK = 0.6;
const EDGE_STRIP_PX = 1; // visible part when hidden: hovering it reveals the dock too

const OVERLAP_TYPES = new Set([Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG,
    Meta.WindowType.UTILITY, Meta.WindowType.TOOLBAR, Meta.WindowType.SPLASHSCREEN]);

/** slides: it goes off its edge, else it fades or shrinks where it is; fades: meanwhile; mode: how it moves, away and back */
const {EASE_IN_QUAD, EASE_OUT_QUAD, EASE_OUT_BACK, EASE_IN_BACK} = Clutter.AnimationMode;
const ANIMATIONS = {
    slide: {slides: true},
    'slide-fade': {slides: true, fades: true},
    fade: {fades: true},
    shrink: {shrinks: true, fades: true},
    bounce: {slides: true, away: EASE_IN_BACK, back: EASE_OUT_BACK},
};

function rectsOverlap(a, b) {
    return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

export class AutoHide {
    constructor(dock) {
        this._dock = dock;
        this._shown = true;
        this._revealed = false;
        this._put = null; // 'out' or 'away', by the user
        this._leaving = false; // put away with the pointer on it: that doesn't count until it has been elsewhere
        this._whenOut = null; // what to do once it is all there
        this._held = false; // the pointer brought it, or was on it, and hasn't gone elsewhere since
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
    }

    get mode() {
        return this._dock.settings.get_string('hide-mode');
    }

    get shown() {
        return this._shown;
    }

    onGeometryChanged() {
        this._setupBarrier();
        // Hidden while it changed shape (dock <-> taskbar): keep just the edge strip on screen.
        if (!this._shown && !this._moving)
            this._settleHidden();
        this.queueCheck();
    }

    queueCheck() {
        if (this._checkId || !this._windowSignals)
            return;
        this._checkId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, CHECK_DELAY_MS, () => {
            this._checkId = 0;
            this.update();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Is any window on the active workspace over the dock's shown rectangle, or, to dodge, nearer than it may be? */
    windowOverlaps() {
        const shown = this._dock.placement.shownRect();
        if (!shown)
            return false;
        const near = this.mode === 'dodge' ? this._dock.settings.get_int('dodge-distance') : 0;
        const rect = {x: shown.x - near, y: shown.y - near, width: shown.width + 2 * near, height: shown.height + 2 * near};
        this._trackWindows();
        const workspace = global.workspace_manager.get_active_workspace();
        return workspace.list_windows().some(w =>
            OVERLAP_TYPES.has(w.get_window_type()) && w.showing_on_its_workspace() && !w.minimized &&
            !w.is_hidden() && w.get_monitor() === this._dock.monitorIndex && rectsOverlap(w.get_frame_rect(), rect));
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

    /** Is the pointer where the dock is when shown, or between that and its edge of the screen? */
    _pointerAtDock() {
        const rect = this._dock.placement.shownRect(), {monitor: m, position} = this._dock;
        if (!rect || !m)
            return false;
        const [x, y] = global.get_pointer();
        const left = position === 'left' ? m.x : rect.x, right = position === 'right' ? m.x + m.width : rect.x + rect.width;
        const bottom = position === 'bottom' ? m.y + m.height : rect.y + rect.height;
        return x >= left && x < right && y >= rect.y && y < bottom;
    }

    _syncHeld() {
        if (this._leaving && !this._dock.hover && !this._pointerAtDock())
            this._leaving = false;
        if (this._leaving) {
            this._held = false;
            return;
        }
        this._held = this._dock.hover || this._held && this._pointerAtDock();
    }

    /** Decide whether the dock should be shown now. */
    wantShown() {
        if (Main.overview.visible || Main.overview.animationInProgress)
            return true;
        if (this._dock.busy || this._revealed || !this._leaving && (this._dock.hover || this._held))
            return true;
        return this._put ? this._put === 'out' : this._wantedByMode();
    }

    _wantedByMode() {
        return this.mode === 'fixed' || this.mode !== 'autohide' && !this.windowOverlaps();
    }

    /** The user puts it away, or brings it out, until they say otherwise. */
    put(out) {
        this._dock.previews.close();
        this._revealed = this._held = false;
        this._leaving = !out && (this._dock.hover || this._pointerAtDock());
        this._put = out === this._wantedByMode() ? null : out ? 'out' : 'away';
        this._dock.placement.syncStrut(); // windows may have its room meanwhile
        this._setupBarrier();
        this.update();
        if (!this.wantShown()) {
            this._cancelHide();
            this._hide();
        }
    }

    get away() {
        return this._put === 'away';
    }

    /** Brings it out for a moment, if it isn't, and does something once it is all there (a menu points at it). */
    whenOut(action) {
        if (this._shown && !this._moving) {
            action();
            return;
        }
        this._whenOut = action;
        this.reveal();
    }

    // A second check a little later (an unmaximised window's new size may come after the first one).
    _queueLateCheck() {
        if (this._lateCheckId)
            GLib.Source.remove(this._lateCheckId);
        this._lateCheckId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, LATE_CHECK_MS, () => {
            this._lateCheckId = 0;
            this.queueCheck();
            return GLib.SOURCE_REMOVE;
        });
    }

    update() {
        // Follow every window's moves and resizes in every mode: the taskbar depends on them even when nothing
        // else asks (auto-hide, "Never", or while the dock is revealed or hovered).
        this._trackWindows();
        this._dock.placement.syncTaskbar(); // first: the space the dock needs depends on it
        this._dock.zoom.wake(); // a menu may have closed, or the pointer left meanwhile
        this._syncHeld();
        if (this._leaving || this._held && !this._dock.hover)
            this.queueCheck(); // nothing tells when the pointer goes from there
        const want = this.wantShown();
        if (want) {
            this._cancelHide();
            this._show();
        } else if (this._shown && !this._hideId) {
            // A short delay so the dock doesn't flicker when a window brushes past it.
            this._hideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, this.mode === 'dodge' ? DODGE_DELAY_MS : HIDE_DELAY_MS, () => {
                this._hideId = 0;
                if (!this.wantShown())
                    this._hide();
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _cancelHide() {
        if (this._hideId) {
            GLib.Source.remove(this._hideId);
            this._hideId = 0;
        }
    }

    // ---- Going and coming back ----

    get _animation() {
        const chosen = ANIMATIONS[this._dock.settings.get_string('hide-animation')] ?? ANIMATIONS.slide;
        // Off its edge there may be another display, where it must not turn up.
        return chosen.slides && this._hasNeighbour ? {...ANIMATIONS.shrink, fades: Boolean(chosen.fades)} : chosen;
    }

    /** Another display is on the other side of the dock's edge. */
    get _hasNeighbour() {
        const {monitor: m, position} = this._dock;
        return Main.layoutManager.monitors.some(other => other !== m && {
            left: other.x + other.width === m.x && other.y < m.y + m.height && m.y < other.y + other.height,
            right: other.x === m.x + m.width && other.y < m.y + m.height && m.y < other.y + other.height,
            bottom: other.y === m.y + m.height && other.x < m.x + m.width && m.x < other.x + other.width,
        }[position]);
    }

    /** How far to its edge of the screen, leaving `strip` px of it in view. */
    _translation(strip) {
        const dock = this._dock, m = dock.monitor;
        switch (dock.position) {
        case 'left':
            return {translation_x: -(dock.x + strip - m.x - EDGE_STRIP_PX), translation_y: 0};
        case 'right':
            return {translation_x: m.x + m.width - (dock.x + dock.width - strip) - EDGE_STRIP_PX, translation_y: 0};
        default:
            return {translation_x: 0, translation_y: m.y + m.height - (dock.y + dock.height - strip) - EDGE_STRIP_PX};
        }
    }

    /** Off the edge but for a strip that brings it back (the dock floats a few px off the edge when shown); or, next to
     * another display, flattened against the edge as that strip. */
    get _hiddenState() {
        const {vertical, width, height} = this._dock;
        if (!this._hasNeighbour)
            return {...this._translation(vertical ? width : height), scale_x: 1, scale_y: 1};
        const flat = EDGE_STRIP_PX / Math.max(1, vertical ? width : height);
        return {...this._translation(EDGE_STRIP_PX), scale_x: vertical ? flat : 1, scale_y: vertical ? 1 : flat};
    }

    /** Hidden, without any animation. */
    _settleHidden() {
        if (this._dock.monitor)
            this._dock.set({...this._hiddenState, opacity: 255}); // it stays pickable: hovering the strip reveals it
    }

    _show() {
        const dock = this._dock, {back = EASE_OUT_QUAD, slides, fades, shrinks} = this._animation;
        const inPlace = !dock.translation_x && !dock.translation_y && dock.scale_x === 1 && dock.scale_y === 1 && dock.opacity === 255;
        if (this._shown && (inPlace || this._moving))
            return;
        const wasSettled = !this._shown && !this._moving;
        this._shown = true;
        if (wasSettled) { // where the animation starts from
            this._setPivot();
            dock.set({
                ...slides ? this._hiddenState : {translation_x: 0, translation_y: 0},
                scale_x: shrinks ? SHRUNK : 1,
                scale_y: shrinks ? SHRUNK : 1,
                opacity: fades ? 0 : 255,
            });
        }
        this._move({translation_x: 0, translation_y: 0, scale_x: 1, scale_y: 1, opacity: 255}, 'show-time', back);
    }

    _hide() {
        if (!this._shown)
            return;
        this._shown = false;
        this._dock.previews.close();
        const {away = EASE_IN_QUAD, slides, fades, shrinks} = this._animation;
        this._setPivot();
        this._move({
            ...slides ? this._hiddenState : {},
            ...shrinks ? {scale_x: SHRUNK, scale_y: SHRUNK} : {},
            opacity: fades ? 0 : 255,
        }, 'hide-time', away);
    }

    /** It shrinks into its edge. */
    _setPivot() {
        this._dock.set_pivot_point(...{bottom: [0.5, 1], left: [0, 0.5], right: [1, 0.5]}[this._dock.position]);
    }

    _move(to, time, mode) {
        this._moving = true;
        this._dock.ease({
            ...to,
            duration: this._dock.settings.get_int(time),
            mode,
            onStopped: finished => {
                if (!finished)
                    return; // the other way meanwhile
                this._moving = false;
                if (!this._shown) {
                    this._settleHidden();
                    return;
                }
                const action = this._whenOut;
                this._whenOut = null;
                action?.();
            },
        });
    }

    /** Reveal on request (edge pressure, keyboard). Stays until the pointer has been over the dock and left. */
    reveal() {
        this._revealed = true;
        this._revealedHovered = false;
        this._held = this._pointerAtDock();
        this.update();
        // If the pointer never reaches the dock, drop the reveal after a while.
        if (this._revealTimeoutId)
            GLib.Source.remove(this._revealTimeoutId);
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
        if (this._leaving) {
            this.queueCheck();
            return;
        }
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
        if (this.mode === 'fixed' && !this.away)
            return;
        const r = this._dock.placement.shownRect();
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
                GLib.Source.remove(id);
        }
        this._checkId = this._lateCheckId = this._hideId = this._revealTimeoutId = 0;
        for (const [w, ids] of this._windowSignals ?? [])
            ids.forEach(id => w.disconnect(id));
        this._whenOut = null;
        this._windowSignals = null; // nothing is checked after this
        this._removeBarrier();
        global.display.disconnectObject(this);
        global.workspace_manager.disconnectObject(this);
        global.window_manager.disconnectObject(this);
        Main.overview.disconnectObject(this);
    }

    destroy() {
        this.stop();
        this._dock.disconnectObject(this);
        this._dock.remove_all_transitions();
        this._dock.set({translation_x: 0, translation_y: 0, scale_x: 1, scale_y: 1, opacity: 255});
    }
}

