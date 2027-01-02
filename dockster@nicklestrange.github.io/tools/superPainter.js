// SPDX-License-Identifier: GPL-2.0-or-later
//
// Draws one thing of a super theme in one size, for tools/superForge.js: what stands still becomes pictures, and what
// moves or changes is described for dock/superLook.js, which shows them in the same order.

import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';
import GdkPixbuf from 'gi://GdkPixbuf';
import GLib from 'gi://GLib';

import {blur, lit} from '../shared/superLight.js';
import {LARGEST, MOST_FRAMES, MOST_LAYERS, MOST_SHADERS, MOST_SPARKS} from '../shared/superLookFile.js';
import {tracePath} from '../shared/superPath.js';
import {readShader} from '../shared/superShader.js';
import {calc, SOFTEST} from '../shared/superTheme.js';
import {ThemeError} from '../shared/superXml.js';
import {Images} from './superImages.js';
import {copiesOf, moved, scaled, turned} from './superMatrix.js';
import {enlarged, inSquares} from './superSquares.js';

const TURN = 2 * Math.PI, RAD = Math.PI / 180;
const MOST_DRAWN = 8000; // in one thing, all repeats and parts counted
const MOST_ON_FRAME = 24; // that move, on the frame of fly-outs
const LARGEST_SQUARE = 50; // units
const CAPS = {butt: Cairo.LineCap.BUTT, round: Cairo.LineCap.ROUND, square: Cairo.LineCap.SQUARE};

/** [r, g, b] and perhaps how solid, as Cairo has it */
const shade = ([r, g, b, alpha = 1]) => [r / 255, g / 255, b / 255, alpha];
const pixbufOf = (px, w, h) =>
    GdkPixbuf.Pixbuf.new_from_bytes(new GLib.Bytes(px), GdkPixbuf.Colorspace.RGB, true, 8, w, h, w * 4);

export class Painter {
    /** size: {w, h, l, r, m: units, scale: px of one, layout}; save(surface): gives the name of the picture's file */
    constructor(theme, element, {w, h, l = 0, r = w, m = 0, scale, layout}, save) {
        Object.assign(this, {theme, scale, layout, known: {w, h, l, r, m}, _save: save});
        this._images = new Images(theme.folder);
        this._isFrame = element.name === 'panel';
        this.bleed = theme.number(element, 'bleed', 30);
        this._width = Math.max(1, Math.ceil((w + 2 * this.bleed) * scale));
        this._height = Math.max(1, Math.ceil((h + 2 * this.bleed) * scale));
        if (this._width * this._height > LARGEST)
            throw new ThemeError(`<${element.name}> is too large`, element.line);
        this._root = [scale, 0, 0, scale, this.bleed * scale, this.bleed * scale];
        this.layers = this._finish(this._all(element, this._root, []));
    }

    _finish(layers) {
        return layers.map(({surface, layers: inner, ...layer}) => {
            const isWhole = surface && ['still', 'glow', 'hand'].includes(layer.kind);
            const {picture, at} = isWhole && !this._isFrame ? this._cropped(surface) : {picture: surface};
            return {
                ...layer,
                ...at && {at},
                ...picture && {file: this._save(picture)},
                ...inner && {layers: this._finish(inner)},
            };
        });
    }

    /** Only the part with something on it, and where that is: when a picture changes, all of it is drawn anew. */
    _cropped(surface) {
        const [[x, y, w, h] = [0, 0, 1, 1]] = this._inkOf(surface, 0, 1);
        if (w === this._width && h === this._height)
            return {picture: surface, at: [0, 0]};
        const picture = new Cairo.ImageSurface(Cairo.Format.ARGB32, w, h), cr = new Cairo.Context(picture);
        cr.setSourceSurface(surface, -x, -y);
        cr.paint();
        cr.$dispose();
        surface.finish();
        return {picture, at: [x, y]};
    }

    _all(element, matrix, layers) {
        element.children.forEach(e => this._add(e, matrix, layers));
        return layers;
    }

    _n(e, key, usual) {
        return e.has(key) ? calc(e.get(key), this.known, e.line) : usual;
    }

    /** How far something is soft, which takes time and memory. */
    _soft(e, key, usual) {
        return Math.min(SOFTEST, this._n(e, key, usual));
    }

    _surface() {
        return new Cairo.ImageSurface(Cairo.Format.ARGB32, this._width, this._height);
    }

    /** What stands still is drawn into one picture, up to the next thing that doesn't. */
    _still(layers) {
        if (layers.at(-1)?.kind !== 'still')
            layers.push({kind: 'still', surface: this._surface()});
        return layers.at(-1).surface;
    }

    _add(e, matrix, layers) {
        const before = layers.length;
        this._addOne(e, matrix, layers);
        if (['use', 'mirror', 'repeat'].includes(e.name) || e.name === 'group' && !e.has('animate'))
            return; // what is in it was counted there
        this._made = (this._made ?? 0) + layers.length - before;
        if (this._made > MOST_LAYERS)
            throw new ThemeError('There is too much in it that moves or changes', e.line);
        if (this._isFrame) {
            this._moves = (this._moves ?? 0) + layers.slice(before).filter(({kind}) => kind !== 'still').length;
            if (this._moves > MOST_ON_FRAME)
                throw new ThemeError(`A <panel> can have ${MOST_ON_FRAME} things that move at most`, e.line);
        }
    }

    _addOne(e, matrix, layers) {
        this._drawn = (this._drawn ?? 0) + 1;
        if (this._drawn > MOST_DRAWN)
            throw new ThemeError('There is too much in it: repeat fewer things', e.line);
        const n = (key, usual) => this._n(e, key, usual), {w} = this.known;
        if (e.get('layout', this.layout) !== this.layout)
            return;
        switch (e.name) {
        case 'use':
            this._all(this.theme.part(e), this.theme.isPlaced(e) ? this._inGroup(e, matrix) : matrix, layers);
            break;
        case 'shader':
            layers.push(this._shader(e, matrix));
            break;
        case 'group': {
            if (e.has('animate')) {
                layers.push(this._movingGroup(e, matrix));
                break;
            }
            this._all(e, this._inGroup(e, matrix), layers);
            break;
        }
        case 'mirror': {
            const at = 2 * n('at', w / 2);
            this._all(e, matrix, layers);
            this._all(e, e.get('way') === 'down'
                ? scaled(moved(matrix, 0, at), 1, -1) : scaled(moved(matrix, at, 0), -1, 1), layers);
            break;
        }
        case 'repeat': {
            const {_luck: luck = 0} = this;
            for (const copy of copiesOf(e, matrix, this._n.bind(this), w, luck)) {
                this._luck = copy.luck;
                copy.children.forEach(child => this._add(child, copy.matrix, layers));
            }
            this._luck = luck;
            break;
        }
        case 'state':
            layers.push({kind: 'state', when: e.get('when', ''), layers: this._all(e, matrix, [])});
            break;
        case 'hand': {
            const [x, y] = [n('cx', w / 2), n('cy', this.known.h / 2)], own = this._all(e, matrix, []);
            const still = own.find(({kind}) => kind === 'still');
            if (still)
                layers.push({...still, kind: 'hand', field: e.get('field', ''),
                    x: matrix[0] * x + matrix[2] * y + matrix[4] - this._root[4],
                    y: matrix[1] * x + matrix[3] * y + matrix[5] - this._root[5]});
            break;
        }
        case 'plate':
            this._plate(this._still(layers), e, matrix);
            break;
        case 'fill':
            this._fill(this._still(layers), e, matrix);
            break;
        case 'image':
            if (['animate', 'field', 'frames'].some(key => e.has(key)))
                layers.push(this._movingImage(e, matrix));
            else
                this._image(this._still(layers), e, matrix);
            break;
        case 'glow':
            layers.push({kind: 'glow', surface: this._glow(e, matrix), ...this._beats(e)});
            break;
        default:
            layers.push(this._moving(e, matrix));
        }
    }

    // ---- Shapes ----

    /** grow: this much larger than it is said to be */
    _trace(cr, e, grow = 0) {
        const n = (key, usual) => this._n(e, key, usual), {w, h} = this.known;
        cr.newPath();
        if (e.has('d')) {
            tracePath(cr, e.get('d').replace(/\{([^}]*)\}/g, (_all, size) => calc(size, this.known, e.line)), e.line);
        } else if (e.has('cx')) {
            for (const [r, by] of [[n('r', 10), grow], ...e.has('inner-r') ? [[n('inner-r'), 0]] : []]) {
                cr.newSubPath();
                cr.arc(n('cx'), n('cy', 0), Math.max(0, r + by), 0, TURN);
                cr.closePath();
            }
        } else {
            const box = inset => {
                const x = n('x', 0) + inset, y = n('y', 0) + inset;
                const wide = n('w', w) - 2 * inset, high = n('h', h) - 2 * inset;
                if (wide <= 0 || high <= 0)
                    return;
                const cut = Math.max(0, n('cut', 0) - inset * 0.6);
                const round = Math.min(wide / 2, high / 2, Math.max(0, n('round', 0) - inset));
                cr.newSubPath();
                if (cut) {
                    [[cut, 0], [wide - cut, 0], [wide, cut], [wide, high - cut], [wide - cut, high], [cut, high],
                        [0, high - cut], [0, cut]].forEach(([a, b]) => cr.lineTo(x + a, y + b));
                } else {
                    [[wide - round, round, -90], [wide - round, high - round, 0], [round, high - round, 90],
                        [round, round, 180]].forEach(([a, b, from]) =>
                        cr.arc(x + a, y + b, round, from * RAD, (from + 90) * RAD));
                }
                cr.closePath();
            };
            box(-grow);
            if (e.has('hole'))
                box(n('hole'));
        }
        cr.setFillRule(Cairo.FillRule.EVEN_ODD);
    }

    /**
     * The shape as {alpha, x, y, w, h}, in px of the picture, with `room` px round it; null if there is nothing of it.
     * grow: with an outline of so many units
     */
    _mask(e, matrix, room = 1, grow = 0) {
        const surface = this._surface(), cr = new Cairo.Context(surface);
        this._use(cr, matrix);
        this._trace(cr, e);
        const line = e.has('stroke') ? this._n(e, 'stroke') : 0;
        const px = Math.hypot(matrix[0], matrix[1]);
        cr.identityMatrix();
        const [x1, y1, x2, y2] = line ? cr.pathExtents() : cr.fillExtents(); // (a line has nothing to fill)
        this._use(cr, matrix);
        cr.setSourceRGBA(1, 1, 1, 1);
        if (line) {
            cr.setLineWidth(line + 2 * grow);
            cr.setLineCap(CAPS[e.get('ends')] ?? Cairo.LineCap.BUTT);
            cr.setLineJoin(Cairo.LineJoin.ROUND);
            cr.stroke();
        } else if (grow) {
            cr.fillPreserve();
            cr.setLineWidth(2 * grow);
            cr.setMiterLimit(3);
            cr.stroke();
        } else {
            cr.fill();
        }
        cr.$dispose();
        const more = room + (line + 2 * grow) * px;
        const x = Math.floor(x1 - more), y = Math.floor(y1 - more);
        const w = Math.ceil(x2 + more) - x, h = Math.ceil(y2 + more) - y;
        const left = Math.max(0, x), top = Math.max(0, y);
        const wide = Math.min(this._width, x + w) - left, high = Math.min(this._height, y + h) - top;
        if (wide <= 0 || high <= 0 || x2 <= x1 && !line)
            return null;
        const pixbuf = Gdk.pixbuf_get_from_surface(surface, left, top, wide, high);
        const px4 = pixbuf.get_pixels(), row = pixbuf.get_rowstride(), alpha = new Uint8Array(w * h);
        for (let j = 0; j < high; j++) {
            for (let i = 0, from = j * row + 3, to = (j + top - y) * w + left - x; i < wide; i++, from += 4)
                alpha[to++] = px4[from];
        }
        return {alpha, x, y, w, h};
    }

    /** The same in squares of so many units, or as it is without. */
    _squared(mask, pixels) {
        const {scale, bleed} = this, from = Math.round(bleed * scale);
        const size = Math.round(Math.min(LARGEST_SQUARE, pixels) * scale);
        return mask && size > 1 ? inSquares(mask, size, from, from) : mask;
    }

    /** What is under a shape with an outline: {mask, ink: sets its colour}, or null */
    _outline(e, matrix, pixels) {
        const grow = this._soft(e, 'outline', 0);
        const mask = grow > 0 && this._squared(this._mask(e, matrix, 1, grow), pixels);
        const colour = this.theme.colour(e.get('outline-colour', '#000000'), e.line).map(v => v / 255);
        return mask ? {mask, ink: cr => cr.setSourceRGBA(...colour, 1)} : null;
    }

    _use(cr, [a, b, c, d, e, f]) {
        cr.identityMatrix();
        // (GJS has no way to set a matrix: turned, scaled, leant and mirrored in steps)
        const turn = Math.atan2(b, a), x = Math.hypot(a, b), y = (a * d - b * c) / x;
        cr.translate(e, f);
        cr.rotate(turn);
        cr.scale(x, y);
    }

    /** Paints a colour, or a pattern, through some alpha. */
    _through(target, source, alpha, {x, y, w, h}, opacity = 1) {
        const px = new Uint8Array(w * h * 4);
        for (let i = 0; i < alpha.length; i++)
            px[i * 4 + 3] = Math.min(255, alpha[i] * opacity);
        const mask = new Cairo.ImageSurface(Cairo.Format.ARGB32, w, h), on = new Cairo.Context(mask);
        Gdk.cairo_set_source_pixbuf(on, pixbufOf(px, w, h), 0, 0);
        on.paint();
        on.$dispose();
        const cr = new Cairo.Context(target);
        source(cr);
        cr.identityMatrix();
        cr.maskSurface(mask, x, y);
        cr.$dispose();
    }

    // ---- What stands still ----

    _plate(target, e, matrix) {
        const n = (key, usual) => this._n(e, key, usual), {scale, theme} = this, shadow = this._soft(e, 'shadow', 0) * scale;
        const material = theme.material(e), {pixels} = material, mask = this._squared(this._mask(e, matrix), pixels);
        if (!mask)
            return;
        const bevel = this._soft(e, 'bevel', 4), [lx, ly] = theme.light.way, line = this._outline(e, matrix, pixels);
        if (shadow > 0) {
            const {alpha, x, y, w, h} = line?.mask ?? mask;
            const room = Math.ceil(shadow * 1.6), wide = w + 2 * room, high = h + 2 * room;
            const under = new Uint8Array(wide * high);
            for (let j = 0; j < h; j++)
                under.set(alpha.subarray(j * w, (j + 1) * w), (j + room) * wide + room);
            this._through(target, cr => cr.setSourceRGBA(0, 0, 0, 0.85), blur(under, wide, high, shadow / 2), {
                x: x - room - lx * shadow * 0.4,
                y: y - room - ly * shadow * 0.5,
                w: wide,
                h: high,
            });
        }
        if (line)
            this._through(target, line.ink, line.mask.alpha, line.mask);
        const {x, y, w, h, small} = mask, size = small ? w / small.w : 1, one = small ?? mask;
        const px = lit(one.alpha, one.w, one.h, material, theme.light, {
            bevel,
            raise: n('raise', bevel * 0.75),
            carve: e.get('carve') === 'yes',
            scale: scale / size,
            left: small ? small.x : x - this.bleed * scale,
            top: small ? small.y : y - this.bleed * scale,
            isHard: Boolean(small),
        });
        const cr = new Cairo.Context(target);
        Gdk.cairo_set_source_pixbuf(cr, pixbufOf(small ? enlarged(px, small.w, size, 4) : px, w, h), x, y);
        cr.paint();
        cr.$dispose();
    }

    _colours(e, key = 'fill', usual = '#000000') {
        return e.get(key, usual).trim().split(/\s+/).map(name => this.theme.colour(name, e.line));
    }

    /** Those of a <fill>, which can be clear or nearly so: [r, g, b, opacity] */
    _seeThrough(e) {
        return e.get('fill', '#000000').trim().split(/\s+/).map(name => this.theme.seeThrough(name, e.line));
    }

    /** One colour, or a few from top to bottom, or from the middle outwards. */
    _setColours(cr, e, matrix, colours) {
        const n = (key, usual) => this._n(e, key, usual), round = e.has('cx');
        this._use(cr, matrix);
        if (colours.length < 2) {
            cr.setSourceRGBA(...shade(colours[0]));
            return;
        }
        const top = round ? n('cy', 0) - n('r', 10) : n('y', 0), high = round ? 2 * n('r', 10) : n('h', this.known.h);
        const gradient = e.get('direction') === 'out' && round
            ? new Cairo.RadialGradient(n('cx'), n('cy', 0), 0, n('cx'), n('cy', 0), n('r', 10))
            : new Cairo.LinearGradient(0, top, 0, top + high);
        colours.forEach((colour, i) =>
            gradient.addColorStopRGBA(i / (colours.length - 1), ...shade(colour)));
        cr.setSource(gradient);
    }

    _fill(target, e, matrix) {
        const n = (key, usual) => this._n(e, key, usual), {scale} = this;
        const inner = this._soft(e, 'inner', 0) * scale, soft = this._soft(e, 'blur', 0) * scale, opacity = n('opacity', 1);
        const pixels = soft > 0 ? 0 : n('pixels', this.theme.light.pixels);
        const line = this._outline(e, matrix, pixels);
        const mask = this._squared(this._mask(e, matrix, Math.ceil(3 * soft) + 1), pixels);
        if (!mask)
            return;
        if (line)
            this._through(target, line.ink, opacity < 1 ? this._around(line.mask, mask) : line.mask.alpha, line.mask,
                opacity);
        let {alpha} = mask;
        if (inner > 0) // a shadow that falls into it
            alpha = this._within(mask, inner);
        else if (soft > 0)
            alpha = blur(alpha, mask.w, mask.h, soft);
        this._through(target, cr => this._setColours(cr, e, matrix, this._seeThrough(e)), alpha, mask, opacity);
    }

    /** The larger shape without the other, for under what can be seen through. */
    _around({alpha, x, y, w, h}, inner) {
        const out = Uint8Array.from(alpha);
        for (let j = Math.max(y, inner.y); j < Math.min(y + h, inner.y + inner.h); j++) {
            for (let i = Math.max(x, inner.x); i < Math.min(x + w, inner.x + inner.w); i++) {
                const at = (j - y) * w + i - x;
                out[at] = Math.max(0, out[at] - inner.alpha[(j - inner.y) * inner.w + i - inner.x]);
            }
        }
        return out;
    }

    _within({alpha, w, h}, sigma) {
        const room = Math.ceil(sigma * 2), wide = w + 2 * room, high = h + 2 * room, down = Math.round(sigma * 0.22);
        const around = new Uint8Array(wide * high).fill(255);
        for (let j = 0; j < h; j++) {
            for (let i = 0; i < w; i++)
                around[(j + room) * wide + i + room] = 255 - alpha[j * w + i];
        }
        const soft = blur(around, wide, high, sigma), out = new Float32Array(w * h);
        for (let j = 0; j < h; j++) {
            for (let i = 0; i < w; i++) {
                const v = soft[(j + room - down) * wide + i + room] / 255;
                out[j * w + i] = (1 - (1 - v) ** 2) * alpha[j * w + i];
            }
        }
        return out;
    }

    /** Light that comes from something: only stronger and weaker later. */
    _glow(e, matrix) {
        const n = (key, usual) => this._n(e, key, usual), surface = this._surface();
        const colour = this.theme.colour(e.get('colour', '#ffffff'), e.line).map(v => v / 255);
        if (e.has('cx') && !e.has('inner-r')) {
            const cr = new Cairo.Context(surface), [x, y, r] = [n('cx'), n('cy', 0), n('r', 20)];
            const light = new Cairo.RadialGradient(x, y, 0, x, y, r);
            for (let i = 0; i <= 8; i++)
                light.addColorStopRGBA(i / 8, ...colour, (1 - i / 8) ** 2.4);
            this._use(cr, matrix);
            cr.setSource(light);
            cr.paint();
            cr.$dispose();
            return surface;
        }
        const soft = this._soft(e, 'blur', 6) * this.scale, mask = this._mask(e, matrix, Math.ceil(3 * soft) + 1);
        for (const [k, opacity] of mask ? [[1, 1], [0.35, 0.6]] : [])
            this._through(surface, cr => cr.setSourceRGBA(...colour, 1), blur(mask.alpha, mask.w, mask.h, soft * k),
                mask, opacity);
        return surface;
    }

    // ---- Pictures of the theme's own ----

    /** Where it goes, in units. */
    _boxOf(e) {
        const n = (key, usual) => this._n(e, key, usual), {w, h} = this.known;
        if (e.has('cx'))
            return [n('cx') - n('r', 10), n('cy', 0) - n('r', 10), 2 * n('r', 10), 2 * n('r', 10)];
        return [n('x', 0), n('y', 0), n('w', w), n('h', h)];
    }

    /** frame, frames: for one that moves, which of how many */
    _image(target, e, matrix, opacity = this._n(e, 'opacity', 1), frame = 0, frames = 1) {
        const n = (key, usual) => this._n(e, key, usual), cr = new Cairo.Context(target);
        const sides = e.get('slice', '0').trim().split(/\s+/).map(v => Math.max(0, calc(v, {}, e.line)));
        const [top, right = top, bottom = top, left = right] = sides;
        this._use(cr, matrix);
        if (['round', 'cut', 'cx', 'd', 'hole'].some(key => e.has(key))) { // cut out
            this._trace(cr, e);
            cr.clip();
        }
        cr.pushGroup();
        this._images.paint(cr, e.get('file'), this._boxOf(e), {
            unit: Math.hypot(matrix[0], matrix[1]),
            fit: e.get('fit', 'stretch'),
            scale: Math.max(0.01, n('scale', 1)),
            slice: [top, right, bottom, left],
            line: e.line,
            frame,
            frames,
        });
        cr.popGroupToSource();
        cr.paintWithAlpha(Math.min(1, Math.max(0, opacity)));
        cr.$dispose();
    }

    /** A strip of all its frames, each just as large as it is on the thing itself. */
    _movingImage(e, matrix) {
        const [x, y, w, h] = this._boxOf(e);
        const frames = Math.min(MOST_FRAMES, Math.max(1, Math.round(this._n(e, 'frames', 1))));
        const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) =>
            [matrix[0] * a + matrix[2] * b + matrix[4], matrix[1] * a + matrix[3] * b + matrix[5]]);
        const [left, top] = [0, 1].map(i => Math.floor(Math.min(...corners.map(at => at[i]))));
        const [right, bottom] = [0, 1].map(i => Math.ceil(Math.max(...corners.map(at => at[i]))));
        const wide = Math.max(1, right - left), high = Math.max(1, bottom - top);
        if (wide * high * frames > LARGEST)
            throw new ThemeError('The picture is too large for that many frames', e.line);
        const strip = new Cairo.ImageSurface(Cairo.Format.ARGB32, wide * frames, high), cr = new Cairo.Context(strip);
        for (let i = 0; i < frames; i++) {
            const one = new Cairo.ImageSurface(Cairo.Format.ARGB32, wide, high);
            this._image(one, e, [...matrix.slice(0, 4), matrix[4] - left, matrix[5] - top], 1, i, frames);
            cr.setSourceSurface(one, i * wide, 0);
            cr.paint();
            one.finish();
        }
        cr.$dispose();
        const edge = this.bleed * this.scale;
        return {kind: 'image', surface: strip, ...this._beats(e), frames, x: left - edge, y: top - edge, w: wide, h: high,
            field: e.get('field', ''), from: e.get('from', 'bottom')};
    }

    // ---- What moves, or changes ----

    _inGroup(e, matrix) {
        const n = (key, usual) => this._n(e, key, usual);
        const own = scaled(turned(moved(matrix, n('x', 0), n('y', 0)), n('turn', 0) * RAD), n('scale', 1));
        return e.has('flip') ? scaled(moved(own, 2 * n('flip'), 0), -1, 1) : own;
    }

    /** All that is in it moves as one, round (cx, cy) as that is in the group. */
    _movingGroup(e, matrix) {
        const own = this._inGroup(e, matrix), {w, h} = this.known, edge = this.bleed * this.scale;
        const x = this._n(e, 'cx', w / 2), y = this._n(e, 'cy', h / 2);
        const layers = this._all(e, own, []);
        return {kind: 'group', layers, ...this._isFrame && {box: this._boxAround(layers)}, ...this._beats(e),
            x: own[0] * x + own[2] * y + own[4] - edge, y: own[1] * x + own[3] * y + own[5] - edge};
    }

    /** [x, y, w, h] of all that is drawn in them: dock/superFrame.js keeps it by its corner or side. */
    _boxAround(layers) {
        const edge = this.bleed * this.scale, boxes = layers.flatMap(({surface, kind, box, x, y, w, h}) => {
            if (box)
                return [box];
            return kind === 'still' || kind === 'glow' ? this._inkOf(surface, edge)
                : [[x, y, w, kind === 'sparks' ? 0 : h]];
        });
        if (!boxes.length)
            return [0, 0, 0, 0];
        const [left, top] = [0, 1].map(i => Math.min(...boxes.map(box => box[i])));
        const [right, bottom] = [0, 1].map(i => Math.max(...boxes.map(box => box[i] + box[i + 2])));
        return [left, top, right - left, bottom - top];
    }

    /** Where there is anything on it (of 255, at least so much), as a list of one box or none. */
    _inkOf(surface, edge, least = 8) {
        const {_width: w, _height: h} = this, pixbuf = Gdk.pixbuf_get_from_surface(surface, 0, 0, w, h);
        const px = pixbuf.get_pixels(), row = pixbuf.get_rowstride();
        let [left, top, right, bottom] = [w, h, -1, -1];
        for (let j = 0; j < h; j++) {
            for (let i = 0; i < w; i++) {
                if (px[j * row + i * 4 + 3] < least)
                    continue;
                left = Math.min(left, i);
                right = Math.max(right, i);
                top = Math.min(top, j);
                bottom = j;
            }
        }
        return right < 0 ? [] : [[left - edge, top - edge, right - left + 1, bottom - top + 1]];
    }

    /** Its lines are for the graphics card; only its picture is drawn here. */
    _shader(e, matrix) {
        const [x, y, w, h] = this._boxOf(e), unit = Math.hypot(matrix[0], matrix[1]), edge = this.bleed * this.scale;
        const [mx, my] = [x + w / 2, y + h / 2]; // (it isn't turned with what it is in: only its middle is)
        const wide = Math.max(1, Math.round(w * unit)), high = Math.max(1, Math.round(h * unit));
        this._shaders = (this._shaders ?? 0) + 1;
        if (this._shaders > MOST_SHADERS)
            throw new ThemeError(`One thing can have ${MOST_SHADERS} shaders at most`, e.line);
        if (wide * high > LARGEST)
            throw new ThemeError('This <shader> is too large', e.line);
        let surface = null;
        if (e.has('file')) {
            surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, wide, high);
            this._image(surface, e, [unit, 0, 0, unit, -x * unit, -y * unit], 1);
        }
        return {
            kind: 'shader', ...surface && {surface}, ...this._beats(e), code: readShader(e),
            colours: this._colours(e, 'colour', '#ffffff').slice(0, 3).map(colour => colour.map(v => v / 255)),
            x: matrix[0] * mx + matrix[2] * my + matrix[4] - edge - wide / 2,
            y: matrix[1] * mx + matrix[3] * my + matrix[5] - edge - high / 2,
            w: wide, h: high, size: [w, h], speed: this._n(e, 'speed', 1), field: e.get('field', ''),
            round: e.has('cx') ? w / 2 : this._n(e, 'round', 0),
        };
    }

    _beats(e) {
        return {
            opacity: this._n(e, 'opacity', 1),
            animate: e.get('animate', ''),
            delay: this._n(e, 'delay', 0),
            amount: this._n(e, 'amount', null),
            way: e.get('way', ''),
            unit: this.scale,
            seconds: Math.max(0.2, this._n(e, 'seconds', 3)),
        };
    }

    /** In px from the top left of the thing itself. */
    _moving(e, matrix) {
        const n = (key, usual) => this._n(e, key, usual), {scale, bleed, known: {w, h}} = this;
        const place = (x, y) => [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]]
            .map(v => v - bleed * scale);
        const size = Math.hypot(matrix[0], matrix[1]), colours = key => this._colours(e, key, '#ffffff');
        const common = {kind: e.name, ...this._beats(e)};
        if (e.name === 'liquid') {
            const [x, y] = place(n('cx', w / 2), n('cy', h / 2)), one = key => colours(key)[0].map(v => v / 255);
            return {...common, x, y, r: n('r', 40) * size, look: {
                deep: one('deep'), colour: one('colour'), bright: one('bright'), speed: n('speed', 1),
                veins: n('veins', 0.7), bubbles: n('bubbles', 0.4), seed: (x * 7 + y * 3) % 9,
            }};
        }
        if (e.name === 'icon' || e.name === 'symbol')
            return {...common, inset: n('inset', e.name === 'icon' ? 12 : 25) * scale};
        const corners = [place(n('x', 0), n('y', 0)), place(n('x', 0) + n('w', w), n('y', 0) + n('h', h))];
        const [x, y] = [0, 1].map(i => Math.min(corners[0][i], corners[1][i]));
        const box = {x, y, w: Math.abs(corners[1][0] - corners[0][0]), h: Math.abs(corners[1][1] - corners[0][1])};
        if (e.name === 'text') {
            const shadow = n('shadow', 0) * size, outline = this._soft(e, 'outline', 0) * size;
            return {...common, ...box, field: e.get('field'), text: e.text.trim(), size: n('size', 16) * size,
                weight: n('weight', 500), align: e.get('align', 'start'), spacing: n('spacing', 0) * size,
                shadow, outline, room: Math.max(shadow, outline), font: e.get('font', ''),
                outlineColour: this.theme.colour(e.get('outline-colour', '#000000'), e.line),
                colours: colours(e.has('fill') ? 'fill' : 'colour')};
        }
        if (e.name === 'sparks')
            return {...common, ...box, rise: n('rise', 60) * size, count: Math.min(MOST_SPARKS, n('count', 8)),
                unit: size, colour: colours('colour')[0]};
        if (e.name === 'sound') {
            const material = e.has('material') && this.theme.material(e);
            const mix = (a, b, part) => a.map((c, i) => c + (b[i] - c) * part);
            const isLit = e.get('lit') === 'yes'; // as on a screen
            return {...common, ...box, like: e.get('like', ''),
                colours: material ? isLit ? [material.bright, mix(material.bright, material.base, 0.4)]
                    : [mix(material.bright, material.base, 0.5), material.base] : colours('fill')};
        }
        return {...common, ...box, unit: size, field: e.get('field'), colour: colours('colour')[0],
            colours: colours('fill'), edge: colours('edge')[0], cut: n('cut', 0) * size, round: n('round', 0) * size};
    }
}
