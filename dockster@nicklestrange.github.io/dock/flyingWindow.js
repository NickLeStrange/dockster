// SPDX-License-Identifier: GPL-2.0-or-later
//
// A window as an effect (effects.js, windowEffects.js) has it, drawn from a snapshot in the pieces the effect gives for
// each frame. (Clutter's DeformEffect, which would bend the window itself, draws nothing on some systems, software
// rendering among them.) minimize.js and openClose.js have it instead of the window while it is on its way.

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {PLAIN} from './effectSums.js';
import {keepSteady} from './steady.js';

const SHADES = 32; // steps of brightness, of each colour and of how clear it is (one pipeline each)
const SPECK = 64; // px, the pictures of specks
// of its picture: a box is the middle of a disc
const SHOWN = {disc: [0, 0, 1, 1], glow: [0, 0, 1, 1], box: [0.5, 0.5, 0.5, 0.5]};

/** A white round picture; strength: how much of it there is, for how far from the middle (0..1). */
function roundPicture(ctx, strength) {
    const data = new Uint8Array(SPECK * SPECK * 4), half = SPECK / 2;
    for (let i = 0; i < SPECK * SPECK; i++) {
        const away = Math.hypot(i % SPECK + 0.5 - half, Math.floor(i / SPECK) + 0.5 - half) / half;
        data.fill(Math.round(255 * Math.min(1, Math.max(0, strength(away)))), i * 4, i * 4 + 4);
    }
    return Cogl.Texture2D.new_from_data(ctx, SPECK, SPECK, Cogl.PixelFormat.RGBA_8888_PRE, SPECK * 4, data);
}

/** A picture of a window's actor as it is now, or null. */
export function snapshot(actor) {
    try {
        return actor.paint_to_content(null)?.get_texture() ?? null;
    } catch (e) {
        console.debug(`dockster: no window snapshot for an effect: ${e.message}`);
        return null;
    }
}

/** Draws one in the effect's pieces, over the whole screen. */
export const FlyingWindow = GObject.registerClass(
class FlyingWindow extends Clutter.Actor {
    /** move: as the effect takes it (effects.js); its hole is kept up to date */
    constructor(texture, effect, move) {
        super({reactive: false, width: global.stage.width, height: global.stage.height});
        this._effect = effect;
        this.move = move;
        this.progress = 0;
        const ctx = global.stage.context.get_backend().get_cogl_context();
        this._ctx = ctx;
        this._kinds = new Map();
        this.setTexture(texture);
    }

    /** A new picture of the window. */
    setTexture(texture) {
        this._kinds.set('window', this._makeKind(texture));
    }

    /** From progress `from` to `to`. step(): before each frame; done(): at the end, or once stop() is called */
    play(from, to, duration, {step, done}) {
        this._way = new St.Adjustment({actor: this, lower: 0, upper: 1, value: from});
        const sync = () => {
            step();
            this.progress = this._way.value;
            this.queue_redraw();
        };
        this._way.connect('notify::value', sync);
        sync();
        // the effect shapes its own pace
        this._way.ease(to, {duration, mode: Clutter.AnimationMode.LINEAR, onStopped: done});
        const transition = this._way.get_transition('value');
        if (transition)
            keepSteady(transition);
    }

    stop() {
        this._way.remove_transition('value');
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
            kind = this._makeKind(roundPicture(this._ctx,
                name === 'glow' ? away => (1 - Math.min(1, away)) ** 2 : away => (1 - away) * SPECK / 4));
            this._kinds.set(name, kind);
        }
        return kind;
    }

    _pipeline({shape, brightness, alpha, colour = PLAIN, tint = colour}) {
        const {base, shades} = this._kind(shape);
        const steps = [...tint.map(c => c * brightness), alpha].map(v => Math.round(v * SHADES));
        const key = steps.reduce((sum, step) => sum * (SHADES + 1) + step, 0);
        let pipeline = shades.get(key);
        if (!pipeline) {
            pipeline = base.copy();
            const c = new Cogl.Color(), [r, g, b, a] = steps.map(step => step / SHADES);
            // premultiplied; a light also adds to what is behind it
            c.init_from_4f(r * a, g * a, b * a, shape === 'glow' ? a * 0.85 : a);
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
            const pipeline = this._pipeline(q);
            const [s1, t1, s2, t2] = SHOWN[q.shape] ?? [q.s1, q.t1, q.s2, q.t2];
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
