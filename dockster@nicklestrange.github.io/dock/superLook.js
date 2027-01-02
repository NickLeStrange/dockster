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
import {Sparks} from './sparks.js';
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

/** at: px that were cropped from its left and top; it turns and grows as if they were there. */
function picture(path, bleed, density, [left, top] = [0, 0]) {
    const surface = Cairo.ImageSurface.createFromPNG(path), [w, h] = [surface.getWidth(), surface.getHeight()];
    const actor = new Drawing({x: left - bleed, y: top - bleed, w, h}, density, cr => {
        cr.setSourceSurface(surface, 0, 0);
        cr.paint();
    });
    actor.set_pivot_point(-left / w, -top / h);
    return actor;
}

/** Light that is drawn once, and then only moved, faded and made smaller: that costs the desktop next to nothing. */
function lightOf(r, density, colour) {
    const actor = new Drawing({x: 0, y: 0, w: 2 * r, h: 2 * r}, density, cr => shine(cr, r, r, r, colour, 1));
    actor.set_pivot_point(0.5, 0.5);
    actor.opacity = 0;
    /** px of the picture, 0..1 */
    actor.shine = (x, y, size, alpha) => {
        actor.set_translation(x / density - actor.width / 2, y / density - actor.height / 2, 0);
        actor.set_scale(size / r, size / r);
        actor.opacity = 255 * Math.min(1, Math.max(0, alpha));
    };
    return actor;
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
            shader: '_shader', hand: '_hand', cover: '_cover', apps: '_apps', sound: '_sound',
            logo: '_logo'}[layer.kind];
        if (make)
            parent.add_child(this[make](layer));
    }

    _still({file, at}) {
        return picture(`${this._folder}/${file}`, this._bleed, this._density, at);
    }

    _glow({file, delay, ...rest}) {
        const {opacity, seconds} = rest;
        const actor = this._still({file, at: rest.at}), from = chance(actor.width + seconds * 7);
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

    _followDrawn(actor, beat) {
        this._clock.follow(actor, beat, {isDrawn: true});
    }

    /** Several things that move as one. */
    _group({layers, x, y, ...rest}) {
        // It has no size, and is where it turns round: all from there to what is in it would be drawn anew
        const {_density: density} = this, at = {x: x / density, y: y / density};
        const actor = new St.Widget({layout_manager: new Clutter.FixedLayout(), ...at, width: 0, height: 0,
            opacity: 255 * Math.min(1, rest.opacity)});
        layers.forEach(layer => this._add(actor, layer));
        actor.get_children().forEach(one => one.set_position(one.x - at.x, one.y - at.y));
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
        if (frames > 1 && !field)
            return this._film({file, x, y, w, h, frames, ...rest});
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

    /** Each frame is drawn once: then they only take turns. */
    _film({file, x, y, w, h, frames, seconds, ...rest}) {
        const {_clock: clock, _density: density} = this;
        const strip = Cairo.ImageSurface.createFromPNG(`${this._folder}/${file}`);
        const actor = new St.Widget({layout_manager: new Clutter.FixedLayout(), x: x / density, y: y / density,
            width: Math.ceil(w) / density, height: Math.ceil(h) / density, opacity: 255 * Math.min(1, rest.opacity)});
        actor.set_pivot_point(0.5, 0.5);
        const pages = Array.from({length: frames}, (_v, i) => new Drawing({x: 0, y: 0, w, h}, density, cr => {
            cr.setSourceSurface(strip, -i * w, 0);
            cr.paint();
        }));
        pages.forEach((page, i) => {
            page.opacity = i ? 0 : 255; // (hiding them would need a new layout each time)
            actor.add_child(page);
        });
        const move = motionOf(actor, {...rest, seconds, unit: rest.unit / density}, clock);
        let frame = 0;
        this._followDrawn(actor, () => {
            const now = Math.floor(clock.time / seconds * frames) % frames;
            if (now !== frame) {
                pages[frame].opacity = 0;
                pages[now].opacity = 255;
                frame = now;
            }
            move?.();
        });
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
        const {x, y, w, h, room, field, text} = layer;
        const actor = new Drawing({x: x - room, y: y - room, w: w + 2 * room, h: h + 2 * room}, this._density,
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
        const {_clock: clock, _density: density} = this, far = 90 * unit;
        const over = 5 * h % 1, high = h + over; // (it begins a little lower, or so thin a line would be blurred)
        const actor = new St.Widget({layout_manager: new Clutter.FixedLayout(), x: x / density,
            y: (y - over) / density});
        const inside = new St.Widget({layout_manager: new Clutter.FixedLayout(), clip_to_allocation: true,
            height: Math.ceil(high) / density});
        const fill = new Drawing({x: 0, y: 0, w, h: high}, density, cr => {
            const all = new Cairo.LinearGradient(0, over, 0, high);
            colours.forEach((c, i) => all.addColorStopRGBA(i / Math.max(1, colours.length - 1), ...rgb(c), 1));
            cr.setSource(all);
            cr.rectangle(0, over, w, h);
            cr.fill();
        });
        const lights = Array.from({length: 3}, () => new Drawing({x: 0, y: 0, w: 2 * far, h: high}, density, cr => {
            const light = new Cairo.LinearGradient(0, 0, 2 * far, 0);
            for (const [to, alpha] of [[0, 0], [0.5, 0.6], [1, 0]])
                light.addColorStopRGBA(to, ...rgb(colour), alpha);
            cr.setSource(light);
            cr.rectangle(0, over, 2 * far, h);
            cr.fill();
        }));
        const end = lightOf(h * 3.9, density, colour);
        [fill, ...lights].forEach(one => inside.add_child(one));
        [inside, end].forEach(one => actor.add_child(one));
        const partNow = () => Math.min(1, Math.max(0, this._fields[field] ?? 0));
        const move = () => {
            const long = w * partNow(), {time} = clock;
            lights.forEach((light, i) => // it runs along it
                (light.translation_x = ((time / 9 + i / 3) % 1 * long - far) / density));
            end.shine(long, over + h / 2, h * (3.4 + 0.5 * Math.sin(time * 2.3)), 0.9);
        };
        const fit = () => {
            inside.width = w * partNow() / density;
            move();
        };
        fit();
        this._byField.push([field, actor, fit]);
        this._followDrawn(actor, move);
        return actor;
    }

    _sparks({x, y, w: usual, rise, count, unit, colour, seconds}) {
        const {_clock: clock, _density: density} = this, room = 30 * unit, sparks = Math.max(0, Math.ceil(count));
        const widthFor = w => (w + 2 * room) / density;
        const actor = new Sparks({x: (x - room) / density, y: (y - rise - room) / density, width: widthFor(usual),
            height: (rise + 2 * room) / density}, rgb(colour), sparks);
        let w = usual;
        this._followDrawn(actor, () => {
            const {time} = clock;
            actor.show(Array.from({length: sparks}, (_v, i) => {
                const life = seconds * (0.7 + 0.6 * chance(i + 3)), whole = time / life + chance(i * 7 + 1);
                const at = whole % 1, turn = Math.floor(whole) * 13 + i;
                const sway = (Math.sin(time * 1.6 + i * 2) * 4 + Math.sin(at * 7 + i * 3) * 8) * at * unit;
                return [(room + w * chance(turn) + sway) / density,
                    (room + rise - rise * at * (0.5 + 0.5 * chance(turn + 5))) / density,
                    (2.2 + 3.4 * chance(turn + 9) * (1 - at * 0.5)) * unit / density,
                    time && Math.sin(Math.PI * Math.min(1, at * 1.05)) * (0.8 + 0.2 * Math.sin(time * 9 + i))];
            }));
        });
        this._lengths.push(across => (actor.width = widthFor(w = usual + across * density)));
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
    _hand({file, field, x, y, at = [0, 0]}) {
        const actor = this._still({file, at}), {_bleed: bleed, _density: density} = this;
        const [left, top] = at;
        actor.set_pivot_point((x + bleed - left) / density / actor.width, (y + bleed - top) / density / actor.height);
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

    /** The user's own for the start menu: `logo`, a Gio.Icon or null. It keeps its shape, in the middle. */
    _logo({x, y, w, h}) {
        const {_density: density} = this, px = Math.min(w, h) / density;
        const actor = new St.Icon({icon_size: Math.max(1, Math.round(px / scaleFactor())),
            x: x / density, y: y / density, width: w / density, height: h / density});
        const show = () => (actor.gicon = this._fields.logo ?? null);
        show();
        this._byField.push(['logo', actor, show]);
        return actor;
    }

    /** Just these of its states, in so many ms. */
    setStates(names, duration) {
        for (const name of this._states.keys())
            this.setState(name, names.has(name), duration);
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
