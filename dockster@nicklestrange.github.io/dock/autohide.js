// SPDX-License-Identifier: GPL-2.0-or-later
//
// When the dock is shown or hidden.
//   fixed:       always shown; windows are kept clear of it (struts).
//   intellihide: shown unless a window overlaps the space it needs, so it gets out of the way of maximised windows
//                and comes back when they move, minimise or close.
//   dodge:       the same, but already when a window comes nearer than a distance of the user's choice.
//   autohide:    hidden unless revealed.
// How it goes and comes back is the user's choice too (hideAnimations.js), and how long that takes. A hotkey puts it
// away or brings it out until it is pressed again (put()), whatever the mode; what reveals a hidden dock still does so
// for a moment. Every hiding mode reveals the dock when the pointer pushes against its screen edge (a pressure barrier,
// like the hot corner) or hovers over its hidden edge strip, and keeps it up while the pointer, a menu, a preview or a
// drag is on it. The dock itself moves under the pointer as it comes (and floats a few px off the edge), so that the
// pointer "left" it doesn't count until it is really elsewhere (_syncHeld). In the overview it is always shown. While a
// window is fullscreen GNOME takes it away; with the `over-fullscreen` setting on, pushing against its edge brings it
// out.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Layout from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ANIMATIONS, REST} from './hideAnimations.js';
import {easeSteadily} from './steady.js';
import {WindowWatch} from './windowWatch.js';

const HIDE_DELAY_MS = 500;
const DODGE_DELAY_MS = 80; // it is asked to get out of the way
const CHECK_DELAY_MS = 100;
const LATE_CHECK_MS = 400;
const REVEAL_MS = 2000; // how long it stays out if the pointer doesn't come
const PRESSURE_THRESHOLD = 100; // px of pointer push, as the hot corner uses
const PRESSURE_TIMEOUT_MS = 1000;
const APPEAR_MS = 400; // with its theme, once that is there
const EDGE_STRIP_PX = 1; // visible part when hidden: hovering it reveals the dock too

const {EASE_IN_QUAD, EASE_OUT_QUAD} = Clutter.AnimationMode;

export class AutoHide {
    constructor(dock) {
        this._dock = dock;
        this._shown = true;
        this._revealed = false;
        this._put = null; // 'out' or 'away', by the user
        this._only = false; // away as there is the radial dock, whatever the mode
        this._leaving = false; // put away with the pointer on it: that doesn't count until it has been elsewhere
        this._stretchId = null;
        this._whenOut = null; // what to do once it is all there
        this._held = false; // the pointer brought it, or was on it, and hasn't gone elsewhere since

        dock.connectObject('notify::hover', () => this._onHoverChanged(), this);
        this._watch = new WindowWatch(() => this.queueCheck(), () => {
            this._queueStretch();
            this.queueCheck();
            this._queueLateCheck();
        });
        Main.overview.connectObject(
            'showing', () => this.update(),
            'hidden', () => this.queueCheck(), this);
        global.display.connectObject('in-fullscreen-changed', () => this.onGeometryChanged(), this);
    }

    get mode() {
        return this._dock.settings.get_string('hide-mode');
    }

    get shown() {
        return this._shown;
    }

    /** Not only a strip of it can be seen: it is there, or on its way. */
    get inSight() {
        return this._shown || Boolean(this._moving);
    }

    /**
     * With the radial dock, this one can be out of sight ('edge': it still comes to the pointer; 'never': only when the
     * user asks for it with a hotkey).
     */
    syncRadial() {
        if (this._radialOnly || this._only)
            this.put(!this._radialOnly);
    }

    get _radialOnly() {
        return this._dock.settings.get_string('radial-dock') !== 'shown';
    }

    /** Not even the overview or the pointer bring it. */
    get _gone() {
        return this._isLoading || this._only && this._dock.settings.get_string('radial-dock') === 'never';
    }

    /** A window fills its display, and it may come out over that. */
    get _isOverFullscreen() {
        return this._dock.settings.get_boolean('over-fullscreen') && Boolean(this._dock.monitor?.inFullscreen);
    }

    onGeometryChanged() {
        this._setupBarrier();
        // Hidden while it changed shape (dock <-> taskbar): keep just the edge strip on screen.
        if (!this._shown && !this._moving)
            this._settleHidden();
        this.queueCheck();
    }

    queueCheck() {
        if (this._checkId || !this._watch)
            return;
        this._checkId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, CHECK_DELAY_MS, () => {
            this._checkId = 0;
            this.update();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** The dock stretches along with a window that is being maximised, not after it. */
    _queueStretch() {
        this._stretchId ??= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._stretchId = null;
            this._syncStretch();
            return GLib.SOURCE_REMOVE;
        });
    }

    _syncStretch() {
        this._dock.placement.syncTaskbar();
        if (this._watch)
            this._dock.skin?.syncLow(this._watch); // its tall ends make room as well
    }

    /** Is any window on the active workspace over the dock's shown rectangle, or, to dodge, nearer than it may be? */
    windowOverlaps() {
        const {placement, monitorIndex, settings} = this._dock, shown = placement.shownRect();
        return Boolean(shown) &&
            this._watch.overlaps(monitorIndex, shown, this.mode === 'dodge' ? settings.get_int('dodge-distance') : 0);
    }

    /** Is the pointer where the dock is when shown, or between that and its edge of the screen? */
    _pointerAtDock() {
        const {placement, monitor: m, position} = this._dock, rect = placement.shownRect();
        if (!rect || !m)
            return false;
        const [x, y] = global.get_pointer();
        const left = position === 'left' ? m.x : rect.x;
        const right = position === 'right' ? m.x + m.width : rect.x + rect.width;
        const top = position === 'top' ? placement.topEdge : rect.y;
        const bottom = position === 'bottom' ? m.y + m.height : rect.y + rect.height;
        return x >= left && x < right && y >= top && y < bottom;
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
        if (this._isLoading)
            return false;
        if (!this._gone && (Main.overview.visible || Main.overview.animationInProgress))
            return true;
        if (this._dock.busy || this._revealed || !this._leaving && (this._dock.hover || this._held))
            return true;
        if (this._isOverFullscreen)
            return false;
        return this._put ? this._put === 'out' : !this._only && this._wantedByMode();
    }

    _wantedByMode() {
        return this.mode === 'fixed' || this.mode !== 'autohide' && !this.windowOverlaps();
    }

    /** The user puts it away, or brings it out, until they say otherwise. */
    put(out) {
        this._dock.previews.close();
        this._revealed = this._held = false;
        this._leaving = !out && (this._dock.hover || this._pointerAtDock());
        this._only = !out && this._radialOnly;
        this._put = out === this._wantedByMode() ? null : out ? 'out' : 'away';
        this._dock.placement.syncStrut(); // windows may have its room meanwhile
        this._setupBarrier();
        this.update();
        if (!this.wantShown()) {
            this._cancelHide();
            this._hide();
        }
    }

    /** Out of sight at once, until appear(): its super theme isn't ready (superLoading.js). */
    vanish() {
        this._isLoading = true;
        this._cancelHide();
        this._dock.previews.close();
        this._dock.remove_all_transitions();
        this._moving = this._shown = false;
        this._settleHidden();
        this._removeBarrier();
        this._dock.syncSeen();
    }

    /** It fades in, if it is to be seen now. */
    appear() {
        if (!this._isLoading)
            return;
        this._isLoading = false;
        this._settleHidden();
        this._setupBarrier();
        this._fadesIn = true;
        this.update();
        this._fadesIn = false;
    }

    get away() {
        return this._only || this._put === 'away';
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
        this._watch?.follow();
        this._syncStretch(); // first: the space the dock needs depends on it
        if (this._watch)
            this._dock.solid.sync(this._watch);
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
            this._hideId = GLib.timeout_add(GLib.PRIORITY_DEFAULT,
                this.mode === 'dodge' ? DODGE_DELAY_MS : HIDE_DELAY_MS, () => {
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
        // Off its edge there may be another display, where it must not turn up. A free one has a long way to go there.
        return chosen.slides && (this._hasNeighbour || this._dock.free.on)
            ? {...ANIMATIONS.shrink, fades: Boolean(chosen.fades)}
            : chosen;
    }

    /** Something is on the other side of the dock's edge: another display, or GNOME's top bar. */
    get _hasNeighbour() {
        const {monitor: m, position, placement} = this._dock;
        return position === 'top' && placement.topEdge > m.y ||
            Main.layoutManager.monitors.some(other => other !== m && {
                left: other.x + other.width === m.x && other.y < m.y + m.height && m.y < other.y + other.height,
                right: other.x === m.x + m.width && other.y < m.y + m.height && m.y < other.y + other.height,
                top: other.y + other.height === m.y && other.x < m.x + m.width && m.x < other.x + other.width,
                bottom: other.y === m.y + m.height && other.x < m.x + m.width && m.x < other.x + other.width,
            }[position]);
    }

    /** px of it that stay in view when it is hidden. */
    get _edge() {
        return this._gone || this._isOverFullscreen ? 0 : EDGE_STRIP_PX;
    }

    /** How far to its edge of the screen, leaving `strip` px of it in view. */
    _translation(strip) {
        const dock = this._dock, m = dock.monitor;
        switch (dock.position) {
        case 'left':
            return {translation_x: -(dock.x + strip - m.x - this._edge), translation_y: 0};
        case 'right':
            return {translation_x: m.x + m.width - (dock.x + dock.width - strip) - this._edge, translation_y: 0};
        case 'top':
            return {translation_x: 0, translation_y: -(dock.y + strip - dock.placement.topEdge - this._edge)};
        default:
            return {translation_x: 0, translation_y: m.y + m.height - (dock.y + dock.height - strip) - this._edge};
        }
    }

    /** Off the edge but for a strip that brings it back (the dock floats a few px off the edge when shown); or, next to
     * another display or the top bar, flattened against the edge as that strip. */
    get _hiddenState() {
        const {vertical, width, height} = this._dock;
        if (!this._hasNeighbour)
            return {...this._translation(vertical ? width : height), scale_x: 1, scale_y: 1};
        const flat = this._edge / Math.max(1, vertical ? width : height);
        return {...this._translation(this._edge), scale_x: vertical ? flat : 1, scale_y: vertical ? 1 : flat};
    }

    /** Hidden, without any animation. */
    _settleHidden() {
        if (!this._dock.monitor)
            return;
        this._setPivot(); // it stays pickable: hovering the strip reveals it, if anything is to
        this._dock.set({...REST, ...this._hiddenState, opacity: this._gone ? 0 : 255});
    }

    _show() {
        const dock = this._dock, animation = this._fadesIn ? ANIMATIONS.fade : this._animation;
        const inPlace = Object.entries(REST).every(([name, value]) => dock[name] === value);
        if (this._shown && (inPlace || this._moving))
            return;
        const wasSettled = !this._shown && !this._moving;
        this._shown = true;
        if (wasSettled) { // where the animation starts from
            this._setPivot(animation.centred);
            dock.set(this._awayState(animation));
        }
        this._move(REST, this._fadesIn ? APPEAR_MS : this._dock.settings.get_int('show-time'),
            animation.back ?? EASE_OUT_QUAD);
        dock.syncSeen();
    }

    _hide() {
        if (!this._shown)
            return;
        this._shown = false;
        this._dock.previews.close();
        if (!this._dock.monitor) // none is connected
            return;
        const animation = this._animation;
        this._setPivot(animation.centred);
        this._move(this._awayState(animation), this._dock.settings.get_int('hide-time'),
            animation.away ?? EASE_IN_QUAD);
    }

    /** Where an animation takes it. */
    _awayState({slides = 0, shape, fades}) {
        const {translation_x: x, translation_y: y} = this._hiddenState;
        return {
            ...REST,
            translation_x: x * slides,
            translation_y: y * slides,
            ...shape?.(this._dock.position),
            opacity: fades ? 0 : 255,
        };
    }

    /** What it does is towards its edge. */
    _setPivot(centred = false) {
        this._dock.set_pivot_point(...centred
            ? [0.5, 0.5]
            : {bottom: [0.5, 1], top: [0.5, 0], left: [0, 0.5], right: [1, 0.5]}[this._dock.position]);
    }

    _move(to, duration, mode) {
        this._moving = true;
        easeSteadily(this._dock, {
            ...to,
            duration,
            mode,
            onStopped: finished => {
                if (!finished)
                    return; // the other way meanwhile
                this._moving = false;
                if (!this._shown) {
                    this._settleHidden();
                    this._dock.syncSeen();
                    return;
                }
                const action = this._whenOut;
                this._whenOut = null;
                action?.();
            },
        });
    }

    /**
     * By itself, for a moment, such as for a window that asks for attention. Not over a film, nor if the user never
     * wants it.
     */
    comeOut(ms) {
        if (!this._gone && !this._dock.monitor?.inFullscreen && !this._shown)
            this.reveal(ms);
    }

    /**
     * Reveal on request (edge pressure, keyboard). Stays until the pointer has been over the dock and left; if it never
     * comes, for so many ms.
     */
    reveal(ms = REVEAL_MS) {
        this._revealed = true;
        this._revealedHovered = false;
        this._held = this._pointerAtDock();
        this.update();
        if (this._revealTimeoutId)
            GLib.Source.remove(this._revealTimeoutId);
        this._revealTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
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
            if (!this._shown && !this._gone)
                this.reveal(); // hovering the hidden edge strip
        } else if (this._revealed && this._revealedHovered) {
            this._revealed = false;
        }
        this.update();
    }

    _setupBarrier() {
        this._removeBarrier();
        if (this._gone || this.mode === 'fixed' && !this.away && !this._isOverFullscreen)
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
        case 'top': // (of the screen: it mustn't stop the pointer on its way to the top bar)
            coords = {x1: r.x, x2: r.x + r.width, y1: m.y, y2: m.y};
            directions = Meta.BarrierDirection.POSITIVE_Y;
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
        if (this._stretchId)
            global.compositor.get_laters().remove(this._stretchId);
        this._stretchId = null;
        this._whenOut = null;
        this._watch?.stop();
        this._watch = null; // nothing is checked after this
        this._removeBarrier();
        Main.overview.disconnectObject(this);
        global.display.disconnectObject(this);
    }

    destroy() {
        this.stop();
        this._dock.disconnectObject(this);
        this._dock.remove_all_transitions();
        this._dock.set(REST);
    }
}

