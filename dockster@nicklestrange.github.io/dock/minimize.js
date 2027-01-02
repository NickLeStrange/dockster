// SPDX-License-Identifier: GPL-2.0-or-later
//
// Minimising into the dock: the window goes into its app's icon by the effect chosen in the settings
// (effects.js, playfulEffects.js) and the icon gives a little pulse as it lands.
// Restoring plays it backwards: the window comes back out of the icon.
//
// How: GNOME's own minimise animation (windowManager.js) starts first, on every minimise; this takes the window over
// from it (GNOME then has nothing left to finish) and tells mutter itself when it is done. Only where GNOME would
// animate (not in the overview, with animations on, without reduced motion, not for a screen-sized window); else it
// is GNOME's own. It is drawn from a snapshot (flyingWindow.js), above the dock, so it really goes into the icon.
// A minimised window isn't drawn, so a snapshot of it would be empty: the one taken as it was minimised is kept for
// restoring it (without one, e.g. minimised before the dock started, restoring is GNOME's own).
// GNOME's own animation, and other extensions', ask the window where its icon is: it is told as it is minimised or
// restored, before they start (tell).
// The icon is followed frame by frame: it can move meanwhile (the taskbar turning back into the dock, the dock
// sliding in).

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import Mtk from 'gi://Mtk';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {EFFECTS, turnFor} from './effects.js';
import {FlyingWindow, snapshot} from './flyingWindow.js';
import {reducedMotion} from './util.js';

export class MinimizeEffects {
    constructor(docks) {
        this._docks = docks;
        this._running = new Map(); // window actor -> {kind, flying, finish}
        this._snapshots = new Map(); // minimised window -> its picture as it was minimised, for restoring it
        global.window_manager.connectObject(
            'minimize', (wm, actor) => this._takeOver(wm, actor, 'minimize'),
            'unminimize', (wm, actor) => this._takeOver(wm, actor, 'unminimize'),
            'kill-window-effects', (_wm, actor) => this._running.get(actor)?.finish(), this);
    }

    /** The effect chosen in the settings, or null: GNOME's own. */
    get effect() {
        return EFFECTS[this._docks.settings.get_string('minimize-effect')] ?? null;
    }

    /** Where the window goes (stage coordinates, the middle): its app's icon, on the dock of the window's display or
     * else on another; without one, Show Apps, or the dock itself. */
    target(window) {
        const app = Shell.WindowTracker.get_default().get_window_app(window);
        const host = app && this._docks.windowGroups.hostOf(app);
        const own = this._docks.on(window.get_monitor());
        const docks = own ? [own, ...this._docks.all.filter(dock => dock !== own)] : this._docks.all;
        const iconOn = dock =>
            app && (dock.windowIcons.iconFor(window) ?? dock.iconFor(app.get_id()) ?? (host && dock.iconFor(host)));
        const found = docks.map(dock => [dock, iconOn(dock)]).find(([, icon]) => icon);
        const [dock, itsIcon] = found ?? [docks[0], null];
        const icon = [itsIcon, dock?.showApps, dock].find(actor => actor?.get_stage());
        if (!icon)
            return null;
        const [x, y] = icon.get_transformed_position();
        const [w, h] = icon.get_transformed_size();
        if (![x, y, w, h].every(Number.isFinite))
            return null;
        return {dock, icon, x: x + w / 2, y: y + h / 2, width: w, height: h};
    }

    /** Tells the window where its icon is: on the screen even while the dock is hidden, and on to the edge the dock is
     * at, which is how some effects know which side that is. */
    tell(window) {
        const target = this.target(window);
        const monitor = target && Main.layoutManager.monitors[target.dock.monitorIndex];
        if (!monitor)
            return;
        const {x, y, width: w, height: h} = target, side = target.dock.position;
        const [right, bottom] = [monitor.x + monitor.width, monitor.y + monitor.height];
        const within = (value, from, to) => Math.round(Math.min(to, Math.max(from, value)));
        const x1 = side === 'left' ? monitor.x : within(x - w / 2, monitor.x, right - 1);
        const y1 = side === 'top' ? monitor.y : within(y - h / 2, monitor.y, bottom - 1);
        const x2 = side === 'right' ? right : within(x + w / 2, x1 + 1, right);
        const y2 = side === 'bottom' ? bottom : within(y + h / 2, y1 + 1, bottom);
        window.set_icon_geometry(new Mtk.Rectangle({x: x1, y: y1, width: x2 - x1, height: y2 - y1}));
    }

    _takeOver(wm, actor, kind) {
        // GNOME's handler ran first: it animates only where it should (and then keeps the actor in this set).
        const gnome = kind === 'minimize' ? Main.wm._minimizing : Main.wm._unminimizing;
        if (!this.effect || !gnome?.has(actor))
            return;
        const window = actor.meta_window;
        if (!window || window.is_monitor_sized() || reducedMotion())
            return;
        const target = this.target(window);
        if (!target)
            return;
        const rect = window.get_buffer_rect();
        const texture = kind === 'minimize' ? snapshot(actor) : this._snapshots.get(window)?.texture;
        this._forget(window);
        if (!texture || rect.width <= 0 || rect.height <= 0)
            return; // GNOME's own animation carries on
        if (kind === 'minimize')
            this._keep(window, texture);
        gnome.delete(actor); // GNOME's own animation won't finish it now (its onStopped finds nothing to do)
        actor.remove_all_transitions();
        actor.set({scale_x: 1, scale_y: 1, pivot_point: new Graphene.Point({x: 0, y: 0})});
        actor.set_position(rect.x, rect.y);
        actor.opacity = 0; // the flying window is drawn instead
        actor.show();
        this._run(wm, actor, kind, target, texture, {x: rect.x, y: rect.y, width: rect.width, height: rect.height});
    }

    // Kept until the window is restored or closed.
    _keep(window, texture) {
        const id = window.connect('unmanaged', () => this._forget(window));
        this._snapshots.set(window, {texture, id});
    }

    _forget(window) {
        const kept = this._snapshots.get(window);
        if (!kept)
            return;
        window.disconnect(kept.id);
        this._snapshots.delete(window);
    }

    _run(wm, actor, kind, first, texture, rect) {
        const minimize = kind === 'minimize';
        const effect = this.effect;
        const {settings} = this._docks;
        const speed = settings.get_int('effect-speed') / 100;
        const scale = settings.get_int('effect-scale') / 100;
        const side = first.dock.position;
        const hole = [first.x, first.y];
        const flying = new FlyingWindow(texture, effect,
            {rect, hole, side, size: first.dock.iconSize, turn: turnFor(rect, hole, side), scale});
        Main.layoutManager.uiGroup.add_child(flying);

        let target = first;
        const step = () => {
            target = this.target(actor.meta_window) ?? target;
            flying.move.hole = [target.x, target.y];
        };

        let done = false;
        const cleanUp = () => {
            done = true;
            this._running.delete(actor);
            flying.stop();
            flying.destroy();
        };
        const finish = () => {
            if (done)
                return;
            cleanUp();
            actor.disconnectObject(this);
            actor.opacity = 255;
            if (minimize) {
                wm.completed_minimize(actor);
                this._pulse(target.icon);
            } else {
                wm.completed_unminimize(actor);
            }
        };
        this._running.set(actor, {kind, flying, finish});
        // A window closed meanwhile: mutter has dropped it, nothing to tell it.
        actor.connectObject('destroy', () => cleanUp(), this);
        flying.play(minimize ? 0 : 1, minimize ? 1 : 0,
            Math.round((minimize ? effect.minimizeMs : effect.restoreMs) / speed), {step, done: finish});
    }

    /** The icon swallows: a quick swell and back. */
    _pulse(icon) {
        if (!icon.child || !icon.get_stage())
            return;
        icon = icon.child; // what is in it: the zoom has the icon's own scale
        icon.set_pivot_point(0.5, 0.5);
        icon.ease({
            scale_x: 1.18,
            scale_y: 1.18,
            duration: 110,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: () => icon.ease({
                scale_x: 1,
                scale_y: 1,
                duration: 160,
                mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD,
            }),
        });
    }

    destroy() {
        global.window_manager.disconnectObject(this);
        global.display.list_all_windows().forEach(window => window.set_icon_geometry(null));
        for (const window of [...this._snapshots.keys()])
            this._forget(window);
        for (const {finish} of [...this._running.values()])
            finish();
    }
}
