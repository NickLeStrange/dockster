// SPDX-License-Identifier: GPL-2.0-or-later
//
// Shows one thing of a super theme: the pictures tools/superForge.js made of it, and between them what moves or
// changes: light, sparks, liquid and text. It takes no room of its own: it is drawn from its place to the right and
// down, and round that.

import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {paintSound, partOf, placesIn, rgb, write} from '../shared/superText.js';
import {silence} from '../shared/spectrum.js';
import {Cover} from './cover.js';
import {Liquid} from './liquid.js';
import {motionOf} from './superMotion.js';
import {addShader} from './superShader.js';
import {scaleFactor} from './util.js';

const FADE_MS = 160;
const LEAST = 11; // px as others are counted: smaller writing can't be read
const CATCH_UP = 2.2; // how fast a picture follows its level, a second

const chance = i => {
    const v = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
};

/** A drawing whose size and lines are in px of the picture, however large those are on the screen. */
const Drawing = GObject.registerClass(
class Drawing extends St.DrawingArea {
    constructor({x, y, w, h}, density, draw) {
        super({x: x / density, y: y / density, width: Math.ceil(w) / density, height: Math.ceil(h) / density});
        this._size = [Math.ceil(w), Math.ceil(h)];
        this._draw = draw;
    }

    /** px of the picture */
    setLength(w) {
        this._size[0] = Math.max(1, Math.ceil(w));
        this.width = this._size[0] * this.height / this._size[1];
        this.queue_repaint();
    }

    vfunc_repaint() {
        const cr = this.get_context(), [width, height] = this.get_surface_size();
        cr.scale(width / this._size[0], height / this._size[1]);
        this._draw(cr);
        cr.$dispose();
    }
});

function picture(path, bleed, density) {
    const surface = Cairo.ImageSurface.createFromPNG(path), [w, h] = [surface.getWidth(), surface.getHeight()];
    return new Drawing({x: -bleed, y: -bleed, w, h}, density, cr => {
        cr.setSourceSurface(surface, 0, 0);
        cr.paint();
    });
}

/** A point of light. */
function shine(cr, x, y, r, colour, alpha) {
    const light = new Cairo.RadialGradient(x, y, 0, x, y, r), c = rgb(colour);
    light.addColorStopRGBA(0, 1, 0.97, 0.88, alpha);
    light.addColorStopRGBA(0.18, ...c, alpha * 0.85);
    light.addColorStopRGBA(0.5, ...c, alpha * 0.18);
    light.addColorStopRGBA(1, ...c, 0);
    cr.setSource(light);
    cr.rectangle(x - r, y - r, 2 * r, 2 * r);
    cr.fill();
}

export const SuperLook = GObject.registerClass(
class SuperLook extends St.Widget {
    /**
     * look: {folder, bleed, layers}; density: px of the pictures for one of the stage; clock: lookClock.js; fields:
     * what its texts and bars show
     */
    constructor({folder, bleed, layers}, density, clock, fields = {}) {
        super({layout_manager: new Clutter.FixedLayout()});
        this._folder = folder;
        this._bleed = bleed;
        this._density = density;
        this._clock = clock;
        this._fields = fields;
        this._states = new Map(); // name -> [actor]
        this._shown = new Set();
        this._byField = [];
        this._liquids = [];
        this._sheens = [];
        this._levels = []; // what to tell pictures that show how full something is
        this._lengths = []; // what makes them longer
        layers.forEach(layer => this._add(this, layer));
    }

    vfunc_get_preferred_width() {
        return [0, 0];
    }

    vfunc_get_preferred_height() {
        return [0, 0];
    }

    _add(parent, layer) {
        const make = {still: '_still', glow: '_glow', state: '_state', liquid: '_liquid', text: '_text', bar: '_bar',
            sparks: '_sparks', sheen: '_sheen', image: '_image', group: '_group',
            shader: '_shader', hand: '_hand', cover: '_cover', apps: '_apps', sound: '_sound'}[layer.kind];
        if (make)
            parent.add_child(this[make](layer));
    }

    _still({file}) {
        return picture(`${this._folder}/${file}`, this._bleed, this._density);
    }

    _glow({file, delay, ...rest}) {
        const {opacity, seconds} = rest;
        const actor = this._still({file}), from = chance(actor.width + seconds * 7);
        actor.opacity = 255 * Math.min(1, opacity);
        this._move(actor, {...rest, delay: delay - from * seconds});
        return actor;
    }

    /** By itself, as `animate` says. */
    _move(actor, layer) {
        const move = motionOf(actor, {...layer, unit: layer.unit / this._density}, this._clock);
        if (move)
            this._clock.follow(actor, move);
    }

    /** Several things that move as one. */
    _group({layers, x, y, ...rest}) {
        const {_density: density} = this, actor = new St.Widget({layout_manager: new Clutter.FixedLayout(),
            width: 100, height: 100, opacity: 255 * Math.min(1, rest.opacity)});
        actor.set_pivot_point(x / density / 100, y / density / 100);
        layers.forEach(layer => this._add(actor, layer));
        this._move(actor, rest);
        return actor;
    }

    /**
     * How full it is, for show(part): a level comes at its own pace, and what the battery says at once. Gives what to
     * call at each beat, or null.
     */
    _followPart(actor, field, show) {
        const {_clock: clock} = this;
        if (field !== 'level') {
            const now = () => show(field ? this._fields[field] ?? 1 : 1);
            now();
            if (field)
                this._byField.push([field, actor, now]);
            return null;
        }
        let part = null, wanted = 1, last = 0;
        this._levels.push(level => {
            wanted = Math.min(1, Math.max(0, level));
            if (part === null || !clock.time)
                show(part = wanted);
        });
        return () => {
            const passed = Math.min(0.1, Math.max(0, clock.time - last));
            last = clock.time;
            if (part !== null && Math.abs(wanted - part) > 0.002)
                show(part += (wanted - part) * Math.min(1, passed * CATCH_UP));
        };
    }

    /** One of the theme's own: in frames, moving, or only as much of it as something is full. */
    _image({file, x, y, w, h, frames, field, from, ...rest}) {
        const {_clock: clock} = this, strip = Cairo.ImageSurface.createFromPNG(`${this._folder}/${file}`);
        let frame = 0, part = 0;
        const actor = new Drawing({x, y, w, h}, this._density, cr => {
            const [left, top, wide, high] = partOf(part, from, w, h);
            cr.rectangle(left, top, wide, high);
            cr.clip();
            cr.setSourceSurface(strip, -frame * w, 0);
            cr.paint();
        });
        actor.set_pivot_point(0.5, 0.5);
        actor.opacity = 255 * Math.min(1, rest.opacity);
        const fill = this._followPart(actor, field, now => {
            part = now;
            actor.queue_repaint();
        });
        const move = motionOf(actor, {...rest, unit: rest.unit / this._density}, clock);
        const turnPage = frames > 1 ? () => {
            const now = Math.floor(clock.time / rest.seconds * frames) % frames;
            if (now !== frame) {
                frame = now;
                actor.queue_repaint();
            }
        } : null;
        const beats = [fill, move, turnPage].filter(Boolean);
        if (beats.length)
            clock.follow(actor, () => beats.forEach(beat => beat()));
        return actor;
    }

    /** Drawn by the graphics card, with lines of the theme's own. */
    _shader({file, x, y, w, h, field, ...rest}) {
        const {_density: density} = this;
        const box = {x: x / density, y: y / density, width: w / density, height: h / density}, usual = {...box};
        const actor = new St.Widget({layout_manager: new Clutter.BinLayout(), ...box});
        if (file) {
            const strip = Cairo.ImageSurface.createFromPNG(`${this._folder}/${file}`);
            actor.add_child(new Drawing({x: 0, y: 0, w, h}, density, cr => {
                cr.setSourceSurface(strip, 0, 0);
                cr.paint();
            }));
        }
        const holder = new St.Widget({layout_manager: new Clutter.FixedLayout(),
            opacity: 255 * Math.min(1, rest.opacity)});
        const setSize = () => {
            holder.set_size(box.x + box.width, box.y + box.height);
            holder.set_pivot_point((box.x + box.width / 2) / holder.width, (box.y + box.height / 2) / holder.height);
        };
        setSize();
        holder.add_child(actor);
        const set = addShader(actor, rest, this._clock);
        this._lengths.push((across, down) => {
            box.width = usual.width + across;
            box.height = usual.height + down;
            [actor, ...actor.get_children()].forEach(one => one.set_size(box.width, box.height));
            setSize();
            set('size', [rest.size[0] * box.width / usual.width, rest.size[1] * box.height / usual.height]);
        });
        const fill = this._followPart(actor, field, part => set('level', part));
        if (fill)
            this._clock.follow(holder, fill);
        this._move(actor, {...rest, opacity: 1});
        return holder;
    }

    _state({when, layers}) {
        const actor = new St.Widget({layout_manager: new Clutter.FixedLayout(), opacity: 0, visible: false});
        layers.forEach(layer => this._add(actor, layer));
        this._states.set(when, [...this._states.get(when) ?? [], actor]);
        return actor;
    }

    _liquid({x, y, r, look}) {
        const size = 2 * r / this._density;
        const actor = new Liquid(size, look, this._clock);
        actor.set_position((x - r) / this._density, (y - r) / this._density);
        this._liquids.push(actor);
        return actor;
    }

    _text(layer) {
        const {x, y, w, h, shadow, field, text} = layer;
        const actor = new Drawing({x: x - shadow, y: y - shadow, w: w + 2 * shadow, h: h + 2 * shadow}, this._density,
            cr => {
                const words = field ? this._fields[field] ?? '' : text;
                if (words !== '')
                    write(cr, `${words}`, {...layer, least: LEAST * scaleFactor() * this._density});
            });
        if (field)
            this._byField.push([field, actor]);
        return actor;
    }

    _bar({x, y, w, h, field, colour, colours, unit}) {
        const room = 5 * h;
        const actor = new Drawing({x: x - room, y: y - room, w: w + 2 * room, h: h + 2 * room}, this._density, cr => {
            const part = Math.min(1, Math.max(0, this._fields[field] ?? 0)), end = room + w * part;
            const {time} = this._clock;
            const fill = new Cairo.LinearGradient(0, room, 0, room + h);
            colours.forEach((c, i) => fill.addColorStopRGBA(i / Math.max(1, colours.length - 1), ...rgb(c), 1));
            cr.rectangle(room, room, w * part, h);
            cr.setSource(fill);
            cr.fillPreserve();
            cr.clip();
            for (let i = 0; i < 3; i++) { // light runs along it
                const at = room + (time / 9 + i / 3) % 1 * w * part, far = 90 * unit;
                const light = new Cairo.LinearGradient(at - far, 0, at + far, 0);
                for (const [to, alpha] of [[0, 0], [0.5, 0.6], [1, 0]])
                    light.addColorStopRGBA(to, ...rgb(colour), alpha);
                cr.setSource(light);
                cr.rectangle(at - far, room, 2 * far, h);
                cr.fill();
            }
            cr.resetClip();
            shine(cr, end, room + h / 2, h * (3.4 + 0.5 * Math.sin(time * 2.3)), colour, 0.9);
        });
        this._byField.push([field, actor]);
        this._clock.follow(actor, () => actor.queue_repaint());
        return actor;
    }

    _sparks({x, y, w: usual, rise, count, unit, colour, seconds}) {
        const room = 30 * unit;
        let w = usual;
        const actor = new Drawing({x: x - room, y: y - rise - room, w: w + 2 * room, h: rise + 2 * room}, this._density,
            cr => {
                const {time} = this._clock;
                for (let i = 0; time && i < count; i++) {
                    const life = seconds * (0.7 + 0.6 * chance(i + 3)), whole = time / life + chance(i * 7 + 1);
                    const at = whole % 1, turn = Math.floor(whole) * 13 + i;
                    const sway = (Math.sin(time * 1.6 + i * 2) * 4 + Math.sin(at * 7 + i * 3) * 8) * at * unit;
                    shine(cr, room + w * chance(turn) + sway, room + rise - rise * at * (0.5 + 0.5 * chance(turn + 5)),
                        (2.2 + 3.4 * chance(turn + 9) * (1 - at * 0.5)) * unit, colour,
                        Math.sin(Math.PI * Math.min(1, at * 1.05)) * (0.8 + 0.2 * Math.sin(time * 9 + i)));
                }
            });
        this._clock.follow(actor, () => actor.queue_repaint());
        this._lengths.push(across => actor.setLength((w = usual + across * this._density) + 2 * room));
        return actor;
    }

    /** Light that goes over it once, each time what it is in comes up. */
    _sheen({x, y, w, h, opacity, seconds, unit}) {
        let since = null;
        const actor = new Drawing({x, y, w, h}, this._density, cr => {
            const at = since === null ? 2 : (this._clock.time - since) / seconds * 1.6 - 0.3;
            if (at > 1.4)
                return;
            const mid = w * at, light = new Cairo.LinearGradient(mid - 26 * unit, 0, mid + 26 * unit, 22 * unit);
            [[0, 0], [0.5, opacity], [1, 0]].forEach(([to, alpha]) => light.addColorStopRGBA(to, 1, 0.96, 0.86, alpha));
            cr.setSource(light);
            cr.paint();
        });
        this._clock.follow(actor, () => {
            if (since !== null && this._clock.time - since < seconds * 1.2)
                actor.queue_repaint();
        });
        this._sheens.push(() => (since = this._clock.time));
        return actor;
    }

    /** Of a clock: turns round (x, y); its field says how far, 0..1. */
    _hand({file, field, x, y}) {
        const actor = this._still({file}), {_bleed: bleed, _density: density} = this;
        actor.set_pivot_point((x + bleed) / density / actor.width, (y + bleed) / density / actor.height);
        const turn = () => (actor.rotation_angle_z = 360 * (this._fields[field] ?? 0));
        turn();
        this._byField.push([field, actor, turn]);
        return actor;
    }

    /** Of what is playing: `player`, and `song` is another for each cover. */
    _cover({x, y, w, h, round}) {
        const {_density: density} = this, size = Math.min(w, h) / density;
        const actor = new St.Widget({x: x / density, y: y / density, width: w / density, height: h / density,
            layout_manager: new Clutter.FixedLayout()});
        const show = () => {
            actor.destroy_all_children();
            if (this._fields.player)
                actor.add_child(new Cover(this._fields.player, size / scaleFactor(), round / density / size));
        };
        show();
        this._byField.push(['song', actor, show]);
        return actor;
    }

    /** Of what is playing: `sound` says how strong it is, `hears` whether that changes. */
    _sound(layer) {
        const {sound = silence, soundLook, hears} = this._fields;
        const actor = new Drawing(layer, this._density, cr => paintSound(cr, layer, sound(), soundLook));
        if (hears)
            this._clock.follow(actor, () => actor.queue_repaint(), {always: true, isSteady: true});
        return actor;
    }

    /** The icons of `apps`, each with icon(px) of its own. */
    _apps(layer) {
        const {_density: density} = this, {apps = []} = this._fields;
        const actor = new St.Widget({layout_manager: new Clutter.FixedLayout()});
        placesIn(apps.length, layer).forEach(([x, y, size], i) => actor.add_child(new St.Icon({
            gicon: apps[i].icon(Math.round(size)), icon_size: Math.max(1, Math.round(size / density / scaleFactor())),
            x: x / density, y: y / density})));
        return actor;
    }

    /** Just these of its states. */
    setStates(names) {
        for (const name of this._states.keys())
            this.setState(name, names.has(name));
    }

    /** One of its states comes, or goes, in so many ms. */
    setState(name, on, duration = FADE_MS) {
        if (this._shown.has(name) === Boolean(on))
            return;
        if (on)
            this._shown.add(name);
        else
            this._shown.delete(name);
        if (on && name === 'hover')
            this._sheens.forEach(begin => begin());
        for (const actor of this._states.get(name) ?? []) {
            actor.remove_all_transitions();
            actor.show();
            actor.ease({opacity: on ? 255 : 0, duration, mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                onComplete: () => (actor.visible = this._shown.has(name))});
        }
    }

    setFields(fields) {
        const changed = this._byField.filter(([name]) => name in fields && fields[name] !== this._fields[name]);
        this._fields = {...this._fields, ...fields};
        changed.forEach(([, actor, show = () => actor.queue_repaint()]) => show());
    }

    /** Shaders and sparks get so many px longer than they are in the theme. */
    makeLonger(across, down) {
        this._lengths.forEach(set => set(across, down));
    }

    /** 0..1: how full its liquid is. */
    setLevel(level) {
        this._liquids.forEach(liquid => (liquid.level = level));
        this._levels.forEach(show => show(level));
    }
});
