// SPDX-License-Identifier: GPL-2.0-or-later
//
// GNOME's top bar, out of sight when the user wants (setting top-bar):
//   shown:     as GNOME has it; nothing here touches it.
//   maximised: only while a window is maximised, and not for games.
//   smart:     hidden while a window is over its place.
//   dodge:     the same, but already when a window comes nearer than a distance of the user's choice.
//   never:     always hidden, also in the overview, and from the very start as the user logs in.
// Hidden, it still is where it was, only without a height: GNOME's hotkeys for its menus, and the dock's system tray,
// need it there. Pushing the pointer against the top of the screen brings it back for a moment, except with "never". In
// fullscreen GNOME hides it itself. Not on the lock screen: Dockster gives it back before.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Layout from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {easeSteadily} from './steady.js';
import {WindowWatch} from './windowWatch.js';

const CHECK_MS = 100;
const LATE_MS = 400;
const POLL_MS = 250; // while the pointer brought it out
const MOVE_MS = 200;
const PRESSURE = 100, PRESSURE_MS = 1000; // as the dock's (autohide.js)

const isGame = window => /(^|;)Game(;|$)/.test(
    Shell.WindowTracker.get_default().get_window_app(window)?.get_app_info()?.get_categories() ?? '');

export class TopBar {
    /** moved(): it comes or goes */
    constructor(settings, moved) {
        this._settings = settings;
        this._moved = moved;
        this._fresh = true;
        this._box = Main.layoutManager.panelBox;
        settings.connectObject('changed::top-bar', () => this._sync(), 'changed::top-bar-distance',
            () => this._queue(), this);
        Main.layoutManager.connectObject('startup-complete', () => this._sync(), 'monitors-changed',
            () => this._onMonitors(), this);
        // While GNOME is starting up there are no windows to go by yet; but never is never.
        if (this.mode === 'never' || !Main.layoutManager._startingUp)
            this._sync();
    }

    get mode() {
        return this._settings.get_string('top-bar');
    }

    get shown() {
        return !this._watch || this._shown;
    }

    _sync() {
        if (this.mode === 'shown') {
            this._release();
            this._moved();
            return;
        }
        const fresh = this._fresh; // logged in, or unlocked: it isn't seen to go
        this._fresh = false;
        if (!this._watch)
            this._take();
        this._syncBarrier();
        this._update({now: fresh});
    }

    _onMonitors() {
        if (this._watch) {
            this._syncBarrier();
            this._queue();
        }
    }

    /** From now on windows don't leave room for it, and it comes and goes as the setting says. */
    _take() {
        this._shown = true;
        this._track(false);
        this._watch = new WindowWatch(() => this._queue(), () => {
            this._queue();
            this._queue(LATE_MS);
        });
        Main.overview.connectObject('showing', () => this._update(), 'hidden', () => this._queue(), this);
        this._menus = [Main.panel.statusArea.dateMenu, Main.panel.statusArea.quickSettings].map(({menu}) => menu);
        for (const menu of this._menus)
            menu.connectObject('open-state-changed', (_m, open) => this._update({now: open}), this);
        // (at logout)
        this._box.connectObject('notify::height', () => this._queue(), 'destroy', () => this._letGo(), this);
    }

    _track(affectsStruts) {
        Main.layoutManager.untrackChrome(this._box);
        Main.layoutManager.trackChrome(this._box, {affectsStruts, trackFullscreen: true});
    }

    /** As GNOME had it. */
    _release() {
        if (!this._watch)
            return;
        this._letGo();
        this._box.remove_all_transitions();
        this._box.set({translation_y: 0, scale_y: 1, opacity: 255});
        this._track(true);
    }

    /** Nothing watches or moves it any more. */
    _letGo() {
        this._watch.stop();
        this._watch = null;
        for (const id of [this._checkId, this._lateId, this._pollId]) {
            if (id)
                GLib.Source.remove(id);
        }
        this._checkId = this._lateId = this._pollId = 0;
        this._revealed = false;
        this._removeBarrier();
        Main.overview.disconnectObject(this);
        this._menus.forEach(menu => menu.disconnectObject(this)); // (at logout they have left the bar already)
        this._box.disconnectObject(this);
        this._room?.destroy();
        this._room = null;
    }

    // ---- Whether it shows ----

    _queue(ms = CHECK_MS) {
        const which = ms === LATE_MS ? '_lateId' : '_checkId';
        if (!this._watch || this[which])
            return; // (without one GNOME's bar is as it was, whatever the distance)
        this[which] = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this[which] = 0;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** One of its own menus is open; not one the dock has on loan (tray.js). */
    get _menuOpen() {
        const source = Main.panel.menuManager.activeMenu?.sourceActor;
        return Boolean(source && Main.panel.contains(source));
    }

    get _maximised() {
        // (a window on half the screen reaches the top too)
        return this._watch.on(Main.layoutManager.primaryIndex).filter(w => w.maximized_vertically);
    }

    _wanted() {
        const {mode} = this, {primaryIndex, primaryMonitor: m} = Main.layoutManager;
        this._watch.follow();
        if (mode === 'never' || !m)
            return false;
        if (Main.overview.visible || Main.overview.animationInProgress || this._menuOpen || this._revealed)
            return true;
        if (mode === 'maximised')
            return this._maximised.some(w => !isGame(w));
        const place = {x: m.x, y: m.y, width: m.width, height: this._box.height};
        return !this._watch.overlaps(primaryIndex, place,
            mode === 'dodge' ? this._settings.get_int('top-bar-distance') : 0);
    }

    /** now: without moving, as a menu is opening from it, or nobody has seen it yet */
    _update({now = false} = {}) {
        this._syncRoom();
        const wanted = this._wanted();
        if (wanted === this._shown)
            return;
        this._shown = wanted;
        if (wanted)
            this._show(now);
        else
            this._hide(now);
        this._moved();
    }

    /**
     * Maximised windows are where it comes: they leave room for it from the start, so they needn't change their size.
     */
    _syncRoom() {
        const m = Main.layoutManager.primaryMonitor;
        if (this.mode !== 'maximised' || !m) {
            this._room?.destroy(); // GNOME stops tracking it with it
            this._room = null;
            return;
        }
        if (!this._room) {
            this._room = new St.Widget({name: 'docksterTopRoom', reactive: false});
            this._room.connect('destroy', () => (this._room = null)); // (GNOME does so at logout)
            Main.layoutManager.addChrome(this._room, {affectsStruts: true, trackFullscreen: true});
            Main.uiGroup.set_child_below_sibling(this._room, null);
        }
        const windows = this._maximised, onlyGames = windows.length > 0 && windows.every(isGame);
        this._room.set({x: m.x, y: m.y, width: m.width, height: onlyGames ? 0 : this._box.height});
    }

    // ---- Going and coming back ----

    /** Another display is above: it must not turn up there. */
    get _below() {
        const {monitors, primaryMonitor: m} = Main.layoutManager;
        return monitors.some(other => other !== m && other.y + other.height === m.y && other.x < m.x + m.width &&
            m.x < other.x + other.width);
    }

    get _away() {
        return this._below ? {opacity: 0} : {translation_y: -this._box.height};
    }

    _show(now) {
        if (!this._box.scale_y)
            this._box.set({scale_y: 1, ...this._away});
        this._move({translation_y: 0, opacity: 255}, now ? 0 : MOVE_MS);
    }

    _hide(now) {
        this._move(this._away, now ? 0 : MOVE_MS, () => this._box.set({scale_y: 0, translation_y: 0, opacity: 255}));
    }

    _move(to, duration, done = () => {}) {
        this._box.remove_all_transitions();
        easeSteadily(this._box, {...to, duration, mode: Clutter.AnimationMode.EASE_OUT_QUAD, onComplete: done});
    }

    /** The pointer asked for it: it stays while the pointer is on it. */
    reveal() {
        this._revealed = true;
        this._update();
        this._pollId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, POLL_MS, () => {
            const m = Main.layoutManager.primaryMonitor, [x, y] = global.get_pointer();
            if (this._menuOpen || m && x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + this._box.height * 1.5)
                return GLib.SOURCE_CONTINUE;
            this._pollId = 0;
            this._revealed = false;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }

    _syncBarrier() {
        this._removeBarrier();
        const m = Main.layoutManager.primaryMonitor;
        if (this.mode === 'never' || !m || this._below)
            return;
        try {
            this._pressure = new Layout.PressureBarrier(PRESSURE, PRESSURE_MS, Shell.ActionMode.NORMAL);
            this._pressure.connect('trigger', () => this.reveal());
            this._barrier = new Meta.Barrier({
                backend: global.backend,
                x1: m.x,
                x2: m.x + m.width,
                y1: m.y,
                y2: m.y,
                directions: Meta.BarrierDirection.POSITIVE_Y,
            });
            this._pressure.addBarrier(this._barrier);
        } catch (e) {
            console.debug(`dockster: no pressure barrier: ${e.message}`); // some virtual or remote sessions
            this._removeBarrier();
        }
    }

    _removeBarrier() {
        this._pressure?.destroy();
        this._barrier?.destroy();
        this._pressure = this._barrier = null;
    }

    stop() {
        this._settings.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        this._release();
    }
}
