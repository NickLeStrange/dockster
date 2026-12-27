// SPDX-License-Identifier: GPL-2.0-or-later
//
// Moves one icon as shared/iconEffects.js says: while its app starts (launchMotion.js) and while the pointer is on it
// (hoverMotion.js); starting goes first. Only the picture moves: nothing is laid out, and what is clicked stays put.
// Once all is still, nothing runs, and everything that was drawn for it is gone.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {isAtRest, poseOf} from '../shared/iconEffects.js';
import {scaleFactor} from './util.js';

const COMES_S = 0.16; // an effect comes and goes in this time, unless it says otherwise
const LEAST_S = 0.9; // a start is shown at least this long, if its rounds don't say when it can end
const GLIDE_S = 0.2;
const POINTER_LAG_S = 0.05;
const LONGEST_FRAME_S = 0.05;
const ROOM = 0.5; // around the icon for what is drawn there, times its size
const GLINT = 0.24; // how wide a streak of light is, times the icon
const FAR = 2.6; // from where it is seen when it tilts, times its size
const [TOP, MIDDLE, BASE] = [0, 0.5, 1];

const seconds = () => GLib.get_monotonic_time() / 1e6;
const smooth = v => v * v * (3 - 2 * v);
const towards = (from, to, step) => from < to ? Math.min(to, from + step) : Math.max(to, from - step);

/** Something drawn around, or on, an icon. */
const Layer = GObject.registerClass(
class Layer extends St.DrawingArea {
    constructor(draw) {
        super({reactive: false});
        this._draw = draw;
    }

    vfunc_repaint() {
        const cr = this.get_context();
        this._draw(cr, ...this.get_surface_size());
        cr.$dispose();
    }
});

/** Seen from nearby, turned back and sideways, in degrees. */
function tilted([back, sideways], size, scale) {
    const [a, b] = [back, sideways].map(angle => angle * Math.PI / 180), far = size * FAR;
    return new Graphene.Matrix().init_from_float([
        scale * Math.cos(b), 0, 0, scale * Math.sin(b) / far,
        scale * Math.sin(a) * Math.sin(b), scale * Math.cos(a), 0, -scale * Math.sin(a) * Math.cos(b) / far,
        0, 0, 1, 0,
        0, 0, 0, 1]);
}

export class IconMotion {
    constructor(item) {
        this._item = item;
        this._timeline = new Clutter.Timeline({actor: item, duration: 1000, repeat_count: -1});
        this._timeline.connect('new-frame', () => this._frame());
        item.connect('destroy', () => { // (at logout, GNOME takes it away without asking the dock)
            this._timeline.stop();
            this._launch = this._hover = null;
        });
        this._launch = null; // {effect, since, until, on, finale}
        this._hover = null; // {effect, since, wanted, amount, from}
        this._pointer = [0, 0];
        this._layers = {}; // under, over, ground
        this._copies = null; // {kind, actors}
    }

    get launching() {
        return this._launch !== null;
    }

    get hovering() {
        return this._hover?.effect ?? null;
    }

    get running() {
        return this._timeline.is_playing();
    }

    // ---- What it does ----

    /** The app is starting: goes on until finish(). */
    launch(effect) {
        if (this._launch && this._launch.until === null)
            return;
        this._forget();
        this._launch = {effect, since: seconds(), until: null, on: 0, opened: false, finale: 0};
        this._run();
    }

    /** One round of an effect, unless its app is starting. */
    once(effect) {
        if (this._launch)
            return;
        this.launch(effect);
        this.finish(false);
    }

    /** It is there (opened), or it took too long: ends well. */
    finish(opened) {
        const {_launch: launch} = this;
        if (!launch || launch.until !== null)
            return;
        const t = seconds() - launch.since, {period, rests} = launch.effect;
        launch.until = rests ? Math.max(1, Math.ceil(t / period)) * period : Math.max(t, LEAST_S);
        launch.opened = opened;
        if (!this._isSeen) // nobody saw it start
            this._still();
    }

    /** The pointer is on it. from: where the highlight of another icon glides from, {offset, scale}, px */
    hover(effect, from = null) {
        if (this._hover?.effect === effect) {
            this._hover.wanted = true;
        } else {
            if (!this._launch)
                this._forget();
            this._hover = {effect, since: seconds(), wanted: true, amount: 0, from};
            if (from)
                this._hover.amount = 1; // (it was there already)
            this._pointer = this._pointerNow();
        }
        this._run();
    }

    /** The pointer has left. atOnce: its highlight is on another icon now */
    leave(atOnce = false) {
        if (!this._hover)
            return;
        this._hover.wanted = false;
        if (atOnce)
            this._hover.amount = 0;
        this._run();
    }

    /** The pointer moved on it. */
    wake() {
        if (this._hover?.effect.follows)
            this._run();
    }

    // ---- Each frame ----

    /** (what is on the desktop has no such thing) */
    get _isSeen() {
        return this._item.dock.isSeen ?? true;
    }

    /** The dock went out of sight, or came back: what was going on waits, and goes on. */
    syncSeen() {
        if (!this._isSeen)
            this._timeline.stop();
        else if (this._launch || this._hover)
            this._run();
    }

    _run() {
        if (!this._timeline.is_playing() && this._isSeen)
            this._timeline.start();
    }

    _still() {
        this._timeline.stop();
        this._launch = null;
        this._forget();
        this._setPose(null);
    }

    _pointerNow() {
        const {picture} = this._item.frame;
        const [x, y] = picture.get_parent().get_transformed_position();
        const [px, py] = global.get_pointer();
        const box = picture.get_allocation_box();
        const [w, h] = [box.get_width() || 1, box.get_height() || 1];
        return [(px - x - box.x1) / w, (py - y - box.y1) / h].map(v => Math.max(-0.5, Math.min(0.5, v - 0.5)));
    }

    _frame() {
        const dt = Math.min(this._timeline.get_delta() / 1000, LONGEST_FRAME_S);
        if (this._launch && !this._launchFrame(dt)) {
            this._launch = null;
            this._forget();
            if (this._hover)
                this._hover.since = seconds();
        }
        if (!this._launch && !(this._hover && this._hoverFrame(dt))) {
            this._timeline.stop();
            if (!this._hover) {
                this._forget();
                this._setPose(null);
            }
        }
    }

    /** Returns whether there is more to come. */
    _launchFrame(dt) {
        const launch = this._launch;
        const {effect} = launch;
        const t = seconds() - launch.since;
        const isOver = launch.until !== null && t >= launch.until;
        if (isOver && effect.finale && launch.opened) {
            const f = launch.finale += dt / effect.finale;
            this._show(effect, {t, p: 0, round: 0, on: 1, f});
            return f < 1;
        }
        if (isOver && effect.rests)
            return false;
        launch.on = towards(launch.on, isOver ? 0 : 1, dt / COMES_S);
        this._show(effect, {t, p: t / effect.period % 1, round: Math.floor(t / effect.period), on: smooth(launch.on)});
        return !isOver || launch.on > 0;
    }

    _hoverFrame(dt) {
        const hover = this._hover, {effect} = hover, t = seconds() - hover.since;
        hover.amount = towards(hover.amount, hover.wanted ? 1 : 0, dt / (effect.comes ?? COMES_S));
        if (!hover.wanted && !hover.amount) {
            this._hover = null;
            return false;
        }
        const now = effect.follows && hover.wanted ? this._pointerNow() : this._pointer;
        const lag = Math.exp(-dt / POINTER_LAG_S);
        this._pointer = now.map((v, i) => v + (this._pointer[i] - v) * lag);
        const glide = hover.from ? 1 - smooth(Math.min(1, t / GLIDE_S)) : 0;
        this._show(effect, {t, p: 0, round: 0, on: smooth(hover.amount)}, glide);
        const isStill = hover.wanted && hover.amount === 1 && !glide && t > (effect.lasts ?? 0) &&
            now.every((v, i) => Math.abs(v - this._pointer[i]) < 0.004);
        return !isStill;
    }

    _show(effect, moment, glide = 0) {
        const {dock} = this._item;
        this._now = {...moment, at: this._pointer, colour: dock.colourOf(this._item), ink: dock.ink};
        for (const name of ['under', 'over', 'ground']) {
            if (effect[name]) {
                this._layers[name] ??= this._makeLayer(name, effect);
                this._layers[name].queue_repaint();
            }
        }
        if (this._layers.ground) {
            const {offset, scale} = this._hover?.from ?? {offset: 0, scale: 1};
            const way = dock.vertical ? 'y' : 'x';
            this._layers.ground.set({[`translation_${way}`]: offset * glide,
                [`scale_${way}`]: 1 + (scale - 1) * glide});
        }
        this._setPose(poseOf(effect, this._now));
    }

    _makeLayer(name, effect) {
        const {frame, dock} = this._item;
        if (name === 'ground') {
            const ground = new Layer((cr, w, h) => effect.ground(cr, w, h, this._now));
            this._item.setGround(ground);
            return ground;
        }
        const room = effect.room ?? ROOM;
        const layer = new Layer((cr, w, h) => {
            const size = Math.min(w, h) / (1 + 2 * room);
            cr.translate(w / 2, h / 2);
            // As if the edge of the screen were below.
            cr.rotate({left: Math.PI / 2, right: -Math.PI / 2}[dock.position] ?? 0);
            cr.scale(size, dock.position === 'top' ? -size : size);
            effect[name](cr, this._now);
        });
        frame.addLayer(layer, {over: name === 'over', room: Math.round(room * dock.iconSize * scaleFactor())});
        return layer;
    }

    // ---- The picture ----

    /** null: as it always is */
    _setPose(pose) {
        const {image, dock} = this._item, isStill = !pose || isAtRest(pose);
        this._setCopies(isStill ? null : pose);
        this._setLight(isStill ? 0 : pose.bright);
        if (isStill) {
            if (this._isMoved) {
                image.set({
                    translation_x: 0,
                    translation_y: 0,
                    scale_x: 1,
                    scale_y: 1,
                    rotation_angle_z: 0,
                    opacity: 255,
                });
                image.set_transform(null);
            }
            this._isMoved = false;
            return;
        }
        this._isMoved = true;
        const size = image.height;
        const {position, vertical} = dock;
        const back = {top: TOP, left: TOP}[position] ?? BASE;
        const pivot = {base: vertical ? [back, MIDDLE] : [MIDDLE, back], top: [MIDDLE, TOP],
            middle: [MIDDLE, MIDDLE]}[pose.from];
        const out = pose.out * ({top: 1, left: 1}[position] ?? -1);
        image.set_pivot_point(...pivot);
        image.set({
            translation_x: (pose.x + (vertical ? out : pose.along)) * size,
            translation_y: (pose.y + (vertical ? pose.along : out)) * size,
            scale_x: vertical ? pose.tall : pose.wide,
            scale_y: vertical ? pose.wide : pose.tall,
            rotation_angle_z: pose.turn,
            opacity: pose.spread > 0 ? 0 : Math.round(255 * pose.alpha),
        });
        image.set_transform(pose.tilt ? tilted(pose.tilt, size, pose.wide) : null);
    }

    _setLight(bright) {
        const {image} = this._item;
        if (!bright) {
            if (this._light)
                image.remove_effect(this._light);
            this._light = null;
            return;
        }
        if (!this._light) {
            this._light = new Clutter.BrightnessContrastEffect();
            image.add_effect(this._light);
        }
        this._light.set_brightness(bright);
    }

    /** More pictures of it, for what one can't do: a streak of light, part of it grey, in pieces, or mirrored. */
    _setCopies(pose) {
        const kind = !pose
            ? null
            : pose.glint !== null
                ? 'glint'
                : pose.grey > 0 ? 'grey' : pose.spread > 0 ? 'pieces' : pose.mirror > 0 ? 'mirror' : null;
        if (kind !== this._copies?.kind) {
            this._copies?.actors.forEach(copy => copy.destroy());
            this._copies = kind &&
                {kind, actors: Array.from({length: kind === 'pieces' ? 4 : 1}, () => this._makeCopy(kind))};
        }
        if (!kind)
            return;
        const {image, dock} = this._item;
        const [w, h] = [image.width, image.height];
        const [first] = this._copies.actors;
        if (kind === 'glint') {
            const from = Math.max(0, (pose.glint - GLINT / 2) * w);
            const to = Math.min(w, (pose.glint + GLINT / 2) * w);
            first.visible = to > from;
            first.set_clip(from, 0, Math.max(1, to - from), h);
        } else if (kind === 'grey') {
            first.get_effects()[0].factor = pose.grey;
            first.visible = pose.fill < 1;
            first.set_clip(0, 0, w, Math.max(1, h * (1 - pose.fill)));
        } else if (kind === 'mirror') {
            first.set({opacity: Math.round(90 * pose.mirror),
                translation_y: h * (1 - 2 * pose.out) * (dock.position === 'top' ? -1 : 1) * pose.tall});
            first.set_pivot_point(0.5, 0.5);
            first.set_scale(pose.wide, -pose.tall);
            first.set_clip(0, h * 0.7, w, h * 0.3);
        } else {
            this._copies.actors.forEach((copy, i) => {
                const [right, down] = [i % 2, Math.floor(i / 2)];
                const angle = Math.atan2(down - 0.5, right - 0.5) + pose.spread * 1.3;
                copy.set_clip(right * w / 2, down * h / 2, w / 2, h / 2);
                copy.set({translation_x: Math.cos(angle) * pose.spread * w * 0.5,
                    translation_y: Math.sin(angle) * pose.spread * h * 0.5});
                copy.set_pivot_point(0.25 + right / 2, 0.25 + down / 2);
                copy.rotation_angle_z = pose.spread * 100 * (i % 2 ? 1 : -1);
            });
        }
    }

    _makeCopy(kind) {
        const copy = new Clutter.Clone({source: this._item.image});
        if (kind === 'glint') {
            const light = new Clutter.BrightnessContrastEffect();
            light.set_brightness(0.42);
            copy.add_effect(light);
        } else if (kind === 'grey') {
            copy.add_effect(new Clutter.DesaturateEffect({factor: 0}));
        }
        this._item.frame.addLayer(copy, {over: kind !== 'mirror'});
        return copy;
    }

    /** What is drawn for an effect goes with it. */
    _forget() {
        Object.values(this._layers).forEach(layer => layer.destroy());
        this._layers = {};
        this._copies?.actors.forEach(copy => copy.destroy());
        this._copies = null;
    }
}
