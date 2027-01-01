// SPDX-License-Identifier: GPL-2.0-or-later
//
// The frame of a super theme round a fly-out or menu: its <panel>, with its <crest>s on it.
//
// It is drawn once, square. What stands still, and light, is cut in nine: the corners stay as they are, and the sides
// are as long as the panel is. What moves keeps its size, and stays with the corner or the side it was drawn by; if it
// goes from one side to the other, it does so on the panel too.

import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import {SuperLook} from './superLook.js';
import {motionOf} from './superMotion.js';
import {scaleFactor} from './util.js';

const SPAN = 240; // units between the corners of the picture
const WIDE = 0.6; // as much of the picture is from one side to the other
const MOST = 0.6; // of a panel that something in a corner or in the middle takes: on smaller ones it isn't there

/** The frame's, and those of the crests on it. */
export function frameJobs({theme, density}) {
    const scale = scaleFactor() * density, side = 2 * theme.panelStyle().frame + SPAN;
    const job = (element, w, h) => ({element: theme.things.indexOf(element), w, h, scale, layout: 'dock'});
    return [job(theme.panel, side, side), ...theme.crests.map(crest => {
        const {width, height} = theme.sizeOf(crest);
        return job(crest, width, height);
    })];
}

/** [from, length] of its three parts, on something `whole` px long */
const parts = (whole, corner) => [[0, corner], [corner, whole - 2 * corner], [whole - corner, corner]];

/**
 * The nine parts of a picture. Each has itself mirrored after it, both ways, so there is no seam where it starts anew,
 * and nothing of its far side shows at its edge: repeating one is much faster than having Cairo mirror it each time.
 */
function cut(picture, corner) {
    const spans = parts(picture.getWidth(), corner), turns = [1, -1];
    return spans.map(([y, h]) => spans.map(([x, w]) => {
        const piece = new Cairo.ImageSurface(Cairo.Format.ARGB32, 2 * w, 2 * h);
        const cr = new Cairo.Context(piece);
        for (const sy of turns) {
            for (const sx of turns) {
                cr.save();
                cr.rectangle(sx < 0 ? w : 0, sy < 0 ? h : 0, w, h);
                cr.clip();
                cr.translate(sx < 0 ? 2 * w : 0, sy < 0 ? 2 * h : 0);
                cr.scale(sx, sy);
                cr.setSourceSurface(picture, -x, -y);
                cr.paint();
                cr.restore();
            }
        }
        cr.$dispose();
        return piece;
    }));
}

const cutBefore = new WeakMap(); // look -> Map(which of its pictures -> those, cut)

/** Reading and cutting takes long, and each thing that opens has a frame: once for all of them. */
function cutOnce(look, which, corner, open) {
    if (!cutBefore.has(look))
        cutBefore.set(look, new Map());
    const known = cutBefore.get(look);
    if (!known.has(which))
        known.set(which, open().map(picture => cut(picture, corner)));
    return known.get(which);
}

/** Pictures cut in nine, one of them at a time. density: px of them for one of the stage */
const Nine = GObject.registerClass(
class Nine extends St.DrawingArea {
    constructor(pieces, corner, density) {
        super();
        this._corner = corner;
        this._density = density;
        this._all = pieces;
        this._at = 0;
    }

    turnTo(i) {
        if (i === this._at)
            return;
        this._at = i;
        this.queue_repaint();
    }

    vfunc_repaint() {
        const cr = this.get_context(), [area] = this.get_surface_size();
        const [width, height] = [this.width, this.height].map(length => Math.round(length * this._density));
        if (!area || !width || !height) { // it has no size yet
            cr.$dispose();
            return;
        }
        const toArea = area / (this.width * this._density);
        cr.scale(toArea, toArea);
        const corner = Math.min(this._corner, Math.floor(width / 2), Math.floor(height / 2));
        const [across, down] = [parts(width, corner), parts(height, corner)];
        this._all[this._at].forEach((row, j) => row.forEach((piece, i) => {
            const [[x, w], [y, h]] = [across[i], down[j]];
            if (w <= 0 || h <= 0)
                return;
            const pattern = new Cairo.SurfacePattern(piece);
            pattern.setExtend(Cairo.Extend.REPEAT);
            cr.save();
            cr.rectangle(x, y, w, h);
            cr.clip();
            // (a corner that doesn't fit loses what is towards the middle)
            cr.translate(i === 2 ? x + w - piece.getWidth() / 2 : x, j === 2 ? y + h - piece.getHeight() / 2 : y);
            cr.setSource(pattern);
            cr.paint();
            cr.restore();
        }));
        cr.$dispose();
    }
});

const isWide = (length, side) => length >= side * WIDE;

/** By which part of the side something is: 0, its beginning; 0.5, its middle; 1, its end. */
const partAt = (at, side) => at < side / 3 ? 0 : at > side * 2 / 3 ? 1 : 0.5;

/** One way: how much further on and longer something is, and whether there is room for it. */
function fit(from, length, side, extra) {
    if (isWide(length, side))
        return {by: 0, longer: extra, fits: length + extra > 0};
    const part = partAt(from + length / 2, side), taken = [from + length, length, side - from][part * 2];
    return {by: part * extra, longer: 0, fits: taken <= (side + extra) * MOST};
}

export const PanelFrame = GObject.registerClass(
class PanelFrame extends St.Widget {
    /** skin: of the dock whose theme it is (superSkin.js) */
    constructor({skin}) {
        super({reactive: false, layout_manager: new Clutter.FixedLayout()});
        this._skin = skin;
        this._madeFor = PanelFrame._sizesOf(skin);
        this._jobs = frameJobs(skin);
        this._places = []; // place(width, height), for all on it
        this.connect('destroy', () => {
            this._stopWaiting?.();
            if (this._longerId)
                global.compositor.get_laters().remove(this._longerId);
        });
        if (!this._read())
            this._stopWaiting = skin.pictures.follow(() => this._read() && this.queue_relayout());
    }

    static _sizesOf({theme, density}) {
        return [theme, density, scaleFactor()];
    }

    /** Whether it is still as this has it: {skin} */
    isFor({skin}) {
        return skin === this._skin && PanelFrame._sizesOf(skin).every((v, i) => v === this._madeFor[i]);
    }

    _read() {
        const {pictures, theme, density, clock} = this._skin, looks = this._jobs.map(job => pictures.get(job));
        if (looks.includes(null))
            return false;
        this._stopWaiting?.();
        this._stopWaiting = null;
        const [frame, ...crests] = looks, {scale, w} = this._jobs[0];
        this._look = frame;
        this._corner = Math.round(frame.bleed + theme.panelStyle().frame * scale);
        this._bleed = frame.bleed / density;
        this._side = w * scale / density;
        this._beats = [];
        this._addAll(this, frame.layers);
        if (this._beats.length)
            clock.follow(this, () => this._beats.forEach(beat => beat()));
        theme.crests.forEach((crest, i) => this._addCrest(crest, crests[i]));
        return true;
    }

    // ---- What is on it ----

    _addAll(parent, layers) {
        let still = [];
        const drawStill = () => {
            if (still.length)
                this._addNine(parent, still, () => [this._together(still)]);
            still = [];
        };
        for (const layer of layers) {
            if (layer.kind === 'still' || layer.kind === 'glow' && !layer.animate) {
                still.push(layer); // (those that follow each other are one)
                continue;
            }
            drawStill();
            this._addMoving(parent, layer);
        }
        drawStill();
    }

    _open({file}) {
        return Cairo.ImageSurface.createFromPNG(`${this._look.folder}/${file}`);
    }

    _together(layers) {
        const [first, ...others] = layers.map(layer => [this._open(layer), Math.min(1, layer.opacity ?? 1)]);
        if (!others.length && first[1] === 1)
            return first[0];
        const all = new Cairo.ImageSurface(Cairo.Format.ARGB32, first[0].getWidth(), first[0].getHeight());
        const cr = new Cairo.Context(all);
        for (const [picture, opacity] of [first, ...others]) {
            cr.setSourceSurface(picture, 0, 0);
            cr.paintWithAlpha(opacity);
        }
        cr.$dispose();
        return all;
    }

    /** One that is as large as the frame. */
    _addWhole(parent, actor) {
        parent.add_child(actor);
        this._places.push((width, height) => {
            const [x2, y2] = [width, height].map(length => length + 2 * this._bleed);
            actor.allocate(new Clutter.ActorBox({x1: 0, y1: 0, x2, y2}));
        });
        return actor;
    }

    /** open(): the pictures of these layers */
    _addNine(parent, layers, open) {
        const which = layers.map(({file, opacity}) => `${file} ${opacity}`).join();
        return this._addWhole(parent, new Nine(cutOnce(this._look, which, this._corner, open),
            this._corner, this._skin.density));
    }

    _move(actor, layer) {
        const move = motionOf(actor, {...layer, unit: layer.unit / this._skin.density}, this._skin.clock);
        actor.opacity = 255 * Math.min(1, layer.opacity);
        if (move)
            this._beats.push(move);
    }

    _addMoving(parent, layer) {
        const {density} = this._skin;
        const [x, y, w, h] = (layer.box ?? [layer.x, layer.y, layer.w, layer.kind === 'sparks' ? 0 : layer.h])
            .map(v => v / density);
        const spans = isWide(w, this._side) || isWide(h, this._side);
        if (layer.kind === 'glow') {
            this._move(this._addNine(parent, [layer], () => [this._open(layer)]), layer);
        } else if (layer.kind === 'group' && spans) {
            const actor = this._addWhole(parent, new St.Widget({layout_manager: new Clutter.FixedLayout()}));
            this._addAll(actor, layer.layers);
            this._turnRound(actor, layer.x / density, layer.y / density);
            this._move(actor, layer);
        } else if (layer.kind === 'image' && spans) {
            const actor = this._addNine(parent, [layer], () => this._framesOf(layer)), {clock} = this._skin;
            actor.set_pivot_point(0.5, 0.5);
            this._move(actor, layer);
            if (layer.frames > 1) {
                clock.follow(actor, () =>
                    actor.turnTo(Math.floor(clock.time / layer.seconds * layer.frames) % layer.frames));
            }
        } else {
            this._addLook(parent, layer, [x, y, w, h]);
        }
    }

    /** Each as large as the whole picture. */
    _framesOf({file, x, y, w, frames}) {
        const strip = this._open({file}), size = Math.round(this._side * this._skin.density + 2 * this._look.bleed);
        return Array.from({length: frames}, (_v, i) => {
            const one = new Cairo.ImageSurface(Cairo.Format.ARGB32, size, size), cr = new Cairo.Context(one);
            cr.translate(x + this._look.bleed, y + this._look.bleed);
            cr.rectangle(0, 0, w, strip.getHeight());
            cr.clip();
            cr.setSourceSurface(strip, -i * w, 0);
            cr.paint();
            cr.$dispose();
            return one;
        });
    }

    _turnRound(actor, x, y) {
        this._places.push((width, height) => actor.set_pivot_point(...[[x, width], [y, height]].map(([at, length]) =>
            (this._bleed + at + partAt(at, this._side) * (length - this._side)) / (length + 2 * this._bleed))));
    }

    /** One that keeps its size, or gets longer by itself. */
    _addLook(parent, layer, [x, y, w, h]) {
        const {density, clock} = this._skin, actor = new SuperLook({...this._look, layers: [layer]}, density, clock);
        parent.add_child(actor);
        this._places.push((width, height) => {
            const across = fit(x, w, this._side, width - this._side), down = fit(y, h, this._side, height - this._side);
            const [left, top] = [across, down].map(({by}) => Math.round(this._bleed + by));
            actor.opacity = across.fits && down.fits ? 255 : 0; // (hiding it would need a new layout)
            actor.allocate(new Clutter.ActorBox({x1: left, y1: top, x2: left, y2: top}));
            this._makeLonger(actor, across.longer, down.longer);
        });
    }

    /** Soon: this is the middle of a layout. */
    _makeLonger(actor, across, down) {
        this._longer ??= new Map();
        const [wasAcross, wasDown] = this._longer.get(actor) ?? [0, 0];
        if (wasAcross === across && wasDown === down)
            return;
        this._longer.set(actor, [across, down]);
        this._longerId ||= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._longerId = 0;
            this._longer.forEach((by, look) => look.makeLonger(...by));
            return false;
        });
    }

    _addCrest(crest, look) {
        const {theme, density, clock} = this._skin, scale = scaleFactor(), {width: w, height: h} = theme.sizeOf(crest);
        const actor = new SuperLook(look, density, clock), at = crest.get('at', 'top');
        const [wide, high, rise] = [w, h, theme.number(crest, 'rise', h / 2)].map(v => v * scale);
        this.add_child(actor);
        this._places.push((width, height) => {
            const has = side => at.includes(side);
            // Where its middle is: at a corner, or in the middle of a side, that far out
            const x = has('left') ? wide / 2 - rise : has('right') ? width - wide / 2 + rise : width / 2;
            const y = has('top') ? high / 2 - rise : has('bottom') ? height - high / 2 + rise : height / 2;
            const isAlone = !at.includes('-'); // in a corner there is room for it on smaller ones too
            const fits = isAlone ? (has('top') || has('bottom') ? wide * 1.5 < width : high * 1.5 < height)
                : wide * 2 < width && high * 2 < height;
            actor.opacity = fits ? 255 : 0; // (hiding it would need a new layout, in the middle of this one)
            const [left, top] = [[x, wide], [y, high]].map(([mid, size]) => Math.round(this._bleed + mid - size / 2));
            actor.allocate(new Clutter.ActorBox({x1: left, y1: top, x2: left, y2: top}));
        });
    }

    /** On a panel of this size, px. */
    place(width, height) {
        const out = this._bleed ?? 0;
        this.allocate(new Clutter.ActorBox({x1: -out, y1: -out, x2: width + out, y2: height + out}));
        this._places.forEach(place => place(width, height));
    }
});
