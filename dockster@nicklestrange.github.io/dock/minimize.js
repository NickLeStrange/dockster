// SPDX-License-Identifier: GPL-2.0-or-later
//
// Minimising into the dock: the window goes into its app's icon by the effect chosen in the settings
// (effects.js, playfulEffects.js) and the icon gives a little pulse as it lands.
// Restoring plays it backwards: the window comes back out of the icon.
//
// How: GNOME's own minimise animation (windowManager.js) starts first, on every minimise; this takes the window over
// from it (GNOME then has nothing left to finish) and tells mutter itself when it is done. Only where GNOME would
// animate (not in the overview, with animations on, without reduced motion, not for a screen-sized window); else it
// is GNOME's own. The window is drawn from a snapshot, in the pieces the effect gives for each frame, above the dock,
// so it really goes into the icon. (Clutter's DeformEffect, which would bend the window itself, draws nothing on some
// systems, software rendering among them.)
// A minimised window isn't drawn, so a snapshot of it would be empty: the one taken as it was minimised is kept for
// restoring it (without one, e.g. minimised before the dock started, restoring is GNOME's own).
// The icon is followed frame by frame: it can move meanwhile (the taskbar turning back into the dock, the dock
// sliding in).

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {EFFECTS, turnFor} from './effects.js';
import {reducedMotion} from './util.js';

const SHADES = 32; // steps of brightness, of each colour and of how clear it is (one pipeline each)
const SPECK = 64; // px, the pictures of specks
const PLAIN = [1, 1, 1];
const SHOWN = {disc: [0, 0, 1, 1], glow: [0, 0, 1, 1], box: [0.5, 0.5, 0.5, 0.5]}; // of its picture: a box is the middle of a disc

/** A white round picture; strength: how much of it there is, for how far from the middle (0..1). */
function roundPicture(ctx, strength) {
    const data = new Uint8Array(SPECK * SPECK * 4), half = SPECK / 2;
    for (let i = 0; i < SPECK * SPECK; i++) {
        const away = Math.hypot(i % SPECK + 0.5 - half, Math.floor(i / SPECK) + 0.5 - half) / half;
        data.fill(Math.round(255 * Math.min(1, Math.max(0, strength(away)))), i * 4, i * 4 + 4);
    }
    return Cogl.Texture2D.new_from_data(ctx, SPECK, SPECK, Cogl.PixelFormat.RGBA_8888_PRE, SPECK * 4, data);
}

// Draws a window snapshot in the effect's pieces, over the whole screen.
const FlyingWindow = GObject.registerClass(
class FlyingWindow extends Clutter.Actor {
    /** move: as the effect takes it (effects.js); its hole is kept up to date */
    constructor(texture, effect, move) {
        super({reactive: false});
        this._effect = effect;
        this.move = move;
        this.progress = 0;
        const ctx = global.stage.context.get_backend().get_cogl_context();
        this._ctx = ctx;
        this._kinds = new Map([['window', this._makeKind(texture)]]);
    }

    /** What pieces are painted with: a picture, and that in each shade there has been. */
    _makeKind(texture) {
        const base = Cogl.Pipeline.new(this._ctx);
        base.set_layer_texture(0, texture);
        base.set_layer_filters(0, Cogl.PipelineFilter.LINEAR, Cogl.PipelineFilter.LINEAR);
        base.set_layer_wrap_mode(0, Cogl.PipelineWrapMode.CLAMP_TO_EDGE);
        return {base, shades: new Map()};
    }

    _kind(shape) {
        const name = {glow: 'glow', disc: 'disc', box: 'disc'}[shape] ?? 'window';
        let kind = this._kinds.get(name);
        if (!kind) {
            kind = this._makeKind(roundPicture(this._ctx, name === 'glow' ? away => (1 - Math.min(1, away)) ** 2 : away => (1 - away) * SPECK / 4));
            this._kinds.set(name, kind);
        }
        return kind;
    }

    _pipeline({shape, brightness, alpha, colour = PLAIN, tint = colour}) {
        const {base, shades} = this._kind(shape), steps = [...tint.map(c => c * brightness), alpha].map(v => Math.round(v * SHADES));
        const key = steps.reduce((sum, step) => sum * (SHADES + 1) + step, 0);
        let pipeline = shades.get(key);
        if (!pipeline) {
            pipeline = base.copy();
            const c = new Cogl.Color(), [r, g, b, a] = steps.map(step => step / SHADES);
            c.init_from_4f(r * a, g * a, b * a, shape === 'glow' ? a * 0.85 : a); // premultiplied; a light also adds to what is behind it
            pipeline.set_color(c);
            shades.set(key, pipeline);
        }
        return pipeline;
    }

    vfunc_paint(paintContext) {
        const fb = paintContext.get_framebuffer();
        for (const q of this._effect.at(this.progress, this.move)) {
            if (q.alpha <= 0 || q.x2 - q.x1 < 0.05 || q.y2 - q.y1 < 0.05)
                continue;
            const pipeline = this._pipeline(q), [s1, t1, s2, t2] = SHOWN[q.shape] ?? [q.s1, q.t1, q.s2, q.t2];
            if (!q.angle) {
                fb.draw_textured_rectangle(pipeline, q.x1, q.y1, q.x2, q.y2, s1, t1, s2, t2);
                continue;
            }
            const [w, h] = [(q.x2 - q.x1) / 2, (q.y2 - q.y1) / 2];
            fb.push_matrix();
            fb.translate(q.x1 + w, q.y1 + h, 0);
            fb.rotate(q.angle, 0, 0, 1);
            fb.draw_textured_rectangle(pipeline, -w, -h, w, h, s1, t1, s2, t2);
            fb.pop_matrix();
        }
    }
});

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
        const app = Shell.WindowTracker.get_default().get_window_app(window), host = app && this._docks.windowGroups.hostOf(app);
        const own = this._docks.on(window.get_monitor());
        const docks = own ? [own, ...this._docks.all.filter(dock => dock !== own)] : this._docks.all;
        const iconOn = dock => app && (dock.windowIcons.iconFor(window) ?? dock.iconFor(app.get_id()) ?? (host && dock.iconFor(host)));
        const found = docks.map(dock => [dock, iconOn(dock)]).find(([, icon]) => icon);
        const [dock, itsIcon] = found ?? [docks[0], null];
        const icon = [itsIcon, dock?.showApps, dock].find(actor => actor?.get_stage());
        if (!icon)
            return null;
        const [x, y] = icon.get_transformed_position();
        const [w, h] = icon.get_transformed_size();
        if (![x, y, w, h].every(Number.isFinite))
            return null;
        return {dock, icon, x: x + w / 2, y: y + h / 2};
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
        const texture = kind === 'minimize' ? this._snapshot(actor) : this._snapshots.get(window)?.texture;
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

    _snapshot(actor) {
        try {
            return actor.paint_to_content(null)?.get_texture() ?? null;
        } catch (e) {
            console.debug(`dockster: no window snapshot to minimise with: ${e.message}`);
            return null;
        }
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
        const speed = settings.get_int('effect-speed') / 100, scale = settings.get_int('effect-scale') / 100;
        const side = first.dock.position;
        const hole = [first.x, first.y];
        const flying = new FlyingWindow(texture, effect,
            {rect, hole, side, size: first.dock.iconSize, turn: turnFor(rect, hole, side), scale});
        Main.layoutManager.uiGroup.add_child(flying);
        flying.set_size(global.stage.width, global.stage.height);

        let target = first;
        const progress = new St.Adjustment({actor: flying, lower: 0, upper: 1, value: minimize ? 0 : 1});
        const step = () => {
            target = this.target(actor.meta_window) ?? target;
            flying.move.hole = [target.x, target.y];
            flying.progress = progress.value;
            flying.queue_redraw();
        };
        progress.connect('notify::value', step);
        step();

        let done = false;
        const cleanUp = () => {
            done = true;
            this._running.delete(actor);
            progress.remove_transition('value');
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
        progress.ease(minimize ? 1 : 0, {
            duration: Math.round((minimize ? effect.minimizeMs : effect.restoreMs) / speed),
            mode: Clutter.AnimationMode.LINEAR, // the effect shapes its own pace
            onStopped: finish,
        });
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
        for (const window of [...this._snapshots.keys()])
            this._forget(window);
        for (const {finish} of [...this._running.values()])
            finish();
    }
}
