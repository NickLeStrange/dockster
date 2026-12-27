// SPDX-License-Identifier: GPL-2.0-or-later
//
// Windows opening and closing by the effects chosen in the settings (windowEffects.js).
//
// As for minimising (minimize.js), GNOME's own animation starts first, so this is only where GNOME would animate; the
// window is taken over from it, and mutter told when it is done. A window that opens is often still being drawn by its
// app: its picture is taken anew as it changes.

import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Meta from 'gi://Meta';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {FlyingWindow, snapshot} from './flyingWindow.js';
import {reducedMotion} from './util.js';
import {WINDOW_EFFECTS} from './windowEffects.js';

const PICTURE_MS = 60; // at least between two pictures of a window that opens

export class OpenCloseEffects {
    constructor(settings) {
        this._settings = settings;
        this._running = new Map(); // window actor -> {flying, finish}
        this._waiting = new Map(); // window actor -> stops waiting to open it
        global.window_manager.connectObject(
            'map', (wm, actor) => this._onMap(wm, actor),
            'destroy', (wm, actor) => this._close(wm, actor),
            'size-change', (_wm, actor) => this._running.get(actor)?.finish(), // maximised, say: GNOME shows that
            'kill-window-effects', (_wm, actor) => {
                this._waiting.get(actor)?.();
                this._running.get(actor)?.finish();
            }, this);
    }

    /** For the tests. */
    get running() {
        return [...this._running.values()];
    }

    /** The one chosen, or null: GNOME's own, or this window has none. inProgress: the windows GNOME animates */
    _effectFor(key, actor, inProgress) {
        const effect = WINDOW_EFFECTS[this._settings.get_string(key)], window = actor.meta_window;
        const fits = effect && inProgress?.has(actor) && actor.mapped &&
            window?.get_window_type() === Meta.WindowType.NORMAL &&
            !window.skip_taskbar && !window.is_monitor_sized() && !reducedMotion();
        return fits ? effect : null;
    }

    /** GNOME has a new window wait until the overview is gone, and starts its animation just after this. */
    _onMap(wm, actor) {
        if (!this._effectFor('open-effect', actor, Main.wm._mapping))
            return;
        const laters = global.compositor.get_laters();
        let laterId = 0;
        const stop = () => {
            this._waiting.delete(actor);
            Main.overview.disconnectObject(actor);
            actor.disconnectObject(this);
            if (laterId)
                laters.remove(laterId);
            laterId = 0;
        };
        const queue = () => {
            laterId ||= laters.add(Meta.LaterType.BEFORE_REDRAW, () => {
                if (Main.wm._mapping.has(actor) && !actor.get_transition('opacity'))
                    return GLib.SOURCE_CONTINUE; // it would fade in behind ours
                laterId = 0;
                stop();
                this._open(wm, actor);
                return GLib.SOURCE_REMOVE;
            });
        };
        this._waiting.set(actor, stop);
        actor.connectObject('destroy', stop, this);
        if (Main.overview.visible)
            Main.overview.connectObject('hidden', queue, actor);
        else
            queue();
    }

    _open(wm, actor) {
        const effect = this._effectFor('open-effect', actor, Main.wm._mapping);
        if (effect && this._run(actor, effect, Main.wm._mapping,
            {opens: true, completed: () => wm.completed_map(actor)}))
            this._followPicture(actor);
    }

    _close(wm, actor) {
        const effect = this._effectFor('close-effect', actor, Main.wm._destroying);
        if (effect)
            this._run(actor, effect, Main.wm._destroying, {opens: false, completed: () => wm.completed_destroy(actor)});
    }

    /** Takes the window over from GNOME; says whether it could. */
    _run(actor, effect, inProgress, {opens, completed}) {
        const {_settings: settings} = this, {meta_window: window} = actor;
        const place = () => {
            const {x, y, width, height} = window.get_buffer_rect();
            return {x, y, width, height};
        };
        inProgress.delete(actor); // GNOME's own animation won't finish it now (its onStopped finds nothing to do)
        actor.remove_all_transitions(); // before its picture is taken, which would stop them too
        const rect = place(), texture = this._picture(actor);
        if (!texture || rect.width <= 0 || rect.height <= 0) {
            actor.set({scale_x: 1, scale_y: 1, opacity: 255});
            completed();
            return false;
        }
        // the flying window is drawn instead
        actor.set({scale_x: 1, scale_y: 1, opacity: 0, pivot_point: new Graphene.Point({x: 0, y: 0})});

        const [speed, scale] = ['effect-speed', 'effect-scale'].map(key => settings.get_int(key) / 100);
        const flying = new FlyingWindow(texture, effect, {rect, turn: Math.random() < 0.5 ? -1 : 1, scale});
        global.window_group.insert_child_above(flying, actor); // among the windows: one behind others stays there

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
            if (opens)
                actor.opacity = 255;
            completed();
        };
        this._running.set(actor, {flying, finish});
        actor.connectObject('destroy', () => cleanUp(), this); // nothing to tell mutter then
        const step = () => {
            if (opens)
                flying.move.rect = place(); // its app may still change its size
        };
        flying.play(opens ? 1 : 0, opens ? 0 : 1, Math.round((opens ? effect.openMs : effect.closeMs) / speed),
            {step, done: finish});
        return true;
    }

    /** Of the window as it is, though it is hidden or GNOME has begun to shrink it. */
    _picture(actor) {
        const {opacity, scale_x: scaleX, scale_y: scaleY} = actor;
        actor.set({opacity: 255, scale_x: 1, scale_y: 1});
        const texture = snapshot(actor);
        actor.set({opacity, scale_x: scaleX, scale_y: scaleY});
        return texture;
    }

    /** Its picture anew when its app has drawn, though not each time. */
    _followPicture(actor) {
        let last = GLib.get_monotonic_time();
        actor.connectObject('damaged', () => {
            const now = GLib.get_monotonic_time(), flying = this._running.get(actor)?.flying;
            if (!flying || now - last < PICTURE_MS * 1000)
                return;
            last = now;
            const texture = this._picture(actor);
            if (texture)
                flying.setTexture(texture);
        }, this);
    }

    destroy() {
        global.window_manager.disconnectObject(this);
        for (const stop of [...this._waiting.values()])
            stop();
        for (const {finish} of [...this._running.values()])
            finish();
    }
}
