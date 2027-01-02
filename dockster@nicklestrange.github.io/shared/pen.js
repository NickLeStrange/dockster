// SPDX-License-Identifier: GPL-2.0-or-later
//
// Drawing with Cairo in few words, for the widgets' looks. A picture is one unit high and `aspect` wide, and is fitted
// into the room there is, so it is sharp at any size. The dock and the settings window both use it: nothing of either
// is in here.
//
// A colour is '#rrggbb', [r, g, b], or a list of those: from the top of the shape to its bottom. Options are alpha;
// line: how thick, for an outline instead of a filled shape; turn: how far round its middle, in whole turns. Angles are
// in turns too, clockwise from the top.
//
// The same looks can move: a pen may have a time, and sway(), goes(), pulse(), moving() and so on go by that. Without
// one these change nothing, so a look that stands still is drawn as if they weren't there.

import Cairo from 'cairo';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {parseColour} from './colours.js';
import {roundedBox} from './shapes.js';

const TURN = 2 * Math.PI;
const rgb = colour => typeof colour === 'string' ? parseColour(colour) : colour;
const isList = colour => Array.isArray(colour) && typeof colour[0] !== 'number';

const rooms = new Map(); // how large texts are to go by: what moves asks for the same again and again
const MOST_ROOMS = 500;

function roomFor(layout, like, key) {
    if (!rooms.has(key)) {
        if (rooms.size >= MOST_ROOMS)
            rooms.clear();
        layout.set_text(like, -1);
        const [{width, height}] = layout.get_pixel_extents();
        rooms.set(key, {width, height});
    }
    return rooms.get(key);
}

const MOST_SHAPES = 300;
const shapes = new Map(); // of texts that move, which are the same from one moment to the next

/** A text as a shape, 100 px high: its path, the room it takes, and from where to where its colon is. */
function shapeOf(text, font, weight) {
    const key = `${text}/${weight}/${font}`;
    if (!shapes.has(key)) {
        if (shapes.size >= MOST_SHAPES)
            shapes.clear();
        const cr = new Cairo.Context(new Cairo.ImageSurface(Cairo.Format.A8, 1, 1));
        const layout = PangoCairo.create_layout(cr);
        const description = Pango.FontDescription.from_string(font);
        description.set_weight(weight);
        description.set_absolute_size(100 * Pango.SCALE);
        layout.set_font_description(description);
        layout.set_text(text, -1);
        PangoCairo.layout_path(cr, layout);
        const [{x, y, width, height}] = layout.get_pixel_extents();
        const colon = layout.index_to_pos(Math.max(0, text.indexOf(':')));
        shapes.set(key,
            {path: cr.copyPath(), x, y, width, height,
                colon: [colon.x, colon.x + colon.width].map(v => v / Pango.SCALE)});
        cr.$dispose();
    }
    return shapes.get(key);
}

/** All of that, once Dockster is switched off. */
export function forgetSizes() {
    rooms.clear();
    shapes.clear();
}

/**
 * As write(), for what moves. Letters usually keep to whole pixels, which is sharp, but moving ones would jump from one
 * to the next, and from one size to the next. So these are filled as shapes.
 */
function writeMoving(cr, text, x, y, w, h, ink, {alpha = 1, weight = 700, like = text, font = 'Sans',
    left = false, colon = 1} = {}) {
    const own = shapeOf(text, font, weight), room = shapeOf(like, font, weight);
    if (!room.width || !own.width)
        return;
    const scale = Math.min(w / Math.max(room.width, own.width), h / Math.max(room.height, own.height));
    const fill = strong => {
        cr.newPath();
        cr.appendPath(own.path);
        cr.setSourceRGBA(...rgb(ink).map(c => c / 255), alpha * strong);
        cr.fill();
    };
    cr.save();
    cr.translate(x + (left ? 0 : (w - own.width * scale) / 2) - own.x * scale,
        y + (h - own.height * scale) / 2 - own.y * scale);
    cr.scale(scale, scale);
    if (colon < 1) { // (a time: each letter is one byte)
        const [from, to] = own.colon;
        for (const [x1, x2, strong] of [[own.x - 9, from, 1], [from, to, colon], [to, own.x + own.width + 9, 1]]) {
            cr.save();
            cr.rectangle(x1, own.y - 9, x2 - x1, own.height + 18);
            cr.clip();
            fill(strong);
            cr.restore();
        }
    } else {
        fill(1);
    }
    cr.restore();
}

/**
 * Text as large as fits in the box, in its middle. like: a text to go by for the size, so that it stays the same;
 * colon: how strong that is.
 */
export function write(cr, text, x, y, w, h, ink, {alpha = 1, weight = 700, like = text, font = 'Sans', left = false,
    colon = 1} = {}) {
    const layout = PangoCairo.create_layout(cr);
    const description = Pango.FontDescription.from_string(font);
    description.set_weight(weight);
    description.set_absolute_size(100 * Pango.SCALE);
    layout.set_font_description(description);
    const room = roomFor(layout, like, `${like}/${weight}/${font}`);
    if (colon < 1) // (a time: nothing in it to escape)
        layout.set_markup(text.replace(':', `<span alpha="${Math.max(1, Math.round(colon * 100))}%">:</span>`), -1);
    else
        layout.set_text(text, -1);
    const [own] = layout.get_pixel_extents();
    if (!room.width || !own.width)
        return;
    const scale = Math.min(w / Math.max(room.width, own.width), h / Math.max(room.height, own.height));
    cr.save();
    cr.translate(x + (left ? 0 : (w - own.width * scale) / 2) - own.x * scale,
        y + (h - own.height * scale) / 2 - own.y * scale);
    cr.scale(scale, scale);
    cr.setSourceRGBA(...rgb(ink).map(c => c / 255), alpha);
    PangoCairo.show_layout(cr, layout);
    cr.restore();
}

/** Digits of five rows of three dots, as bits. */
const DOTS = {0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122',
    8: '75757', 9: '75717', ':': '01010'};

export class Pen {
    /** In what is w by h pixels; without a size, where the context is. time: in seconds, if it moves */
    constructor(cr, w = 0, h = 0, aspect = 1, time = 0) {
        this.cr = cr;
        this.width = aspect;
        this.time = time;
        if (!h)
            return;
        const scale = Math.min(w / aspect, h);
        cr.translate((w - aspect * scale) / 2, (h - scale) / 2);
        cr.scale(scale, scale);
    }

    // ---- What moves. phase: in whole rounds, for things that don't all do the same at once ----

    /** To and fro, -1 to 1; 0 if nothing moves. */
    sway(seconds, phase = 0) {
        return this.time && Math.sin((this.time / seconds + phase) * TURN);
    }

    /** From 0 to 1, again and again; 0 if nothing moves. */
    goes(seconds, phase = 0) {
        const at = this.time && this.time / seconds + phase;
        return at - Math.floor(at);
    }

    /** Up and down, `least` to 1; 1 if nothing moves. */
    pulse(seconds, phase = 0, least = 0) {
        return this.time ? least + (1 - least) * (0.5 + 0.5 * Math.cos((this.time / seconds + phase) * TURN)) : 1;
    }

    /** Whether it is the short moment, once in so many seconds, that something is done; false if nothing moves. */
    now(seconds, lasts, phase = 0) {
        return Boolean(this.time) && this.goes(seconds, phase) * seconds < lasts;
    }

    /** From 0 to 1, a while there, and quickly back, so that nothing jumps when it begins again; 1 if nothing moves. */
    fills(seconds) {
        const at = this.goes(seconds);
        return this.time ? Math.min(1, at / 0.6, (1 - at) / 0.12) : 1;
    }

    /**
     * What goes from one place to another, and begins again out of sight: [how far, 0 to 1, how strong]. None of it if
     * nothing moves.
     */
    passing(seconds) {
        const at = this.goes(seconds);
        return [at, this.time && Math.min(1, at * 6, (1 - at) * 6)];
    }

    /** One after the other, `count` of them in so many seconds: how much it is the turn of this one, 0 to 1 */
    turnOf(which, count, seconds) {
        const at = (this.goes(seconds) * count - which + count) % count;
        return Math.max(0, Math.min(1, at * 4, 5 - at * 4));
    }

    /** How strong a neon tube shines: 1, but for a stutter now and then. */
    flicker(phase = 0) {
        const at = this.goes(5.3, phase) * 5.3;
        return this.time ? at < 0.08 || at > 0.2 && at < 0.27 ? 0.25 : 0.9 + 0.1 * this.sway(0.9, phase) : 1;
    }

    /** What is drawn rocks about (x, y), at its own place otherwise. How far at most: turn, size, up, over */
    moving(x, y, moves, draw) {
        if (!this.time) {
            draw();
            return;
        }
        const {over, up, turn, size} = this.pose(moves);
        this.at(x + over, y - up, {turn, size}, () => {
            this.cr.translate(-x, -y);
            draw();
        });
    }

    /** Where what moves so is now: {over, up, turn, size}. spin: seconds for each time round, instead of rocking */
    pose({seconds = 3, phase = 0, turn = 0, size = 0, up = 0, over = 0, spin = 0}) {
        const now = this.sway(seconds, phase);
        return {over: over * now, up: up * now, turn: spin ? this.goes(spin) : turn * now, size: 1 + size * now};
    }

    /** What is drawn turns round (x, y), all the time. */
    turning(x, y, seconds, draw) {
        this.at(x, y, {turn: this.goes(Math.abs(seconds)) * Math.sign(seconds)}, () => {
            this.cr.translate(-x, -y);
            draw();
        });
    }

    /** Things that keep coming: draw(how far it is, 0 to 1, how strong, which one). None if nothing moves. */
    stream(count, seconds, draw) {
        for (let i = 0; this.time && i < count; i++) {
            const at = this.goes(seconds * (0.85 + i * 0.37 % 0.3), i * 0.618);
            draw(at, Math.min(1, at * 6, (1 - at) * 4), i);
        }
    }

    /** Stars that come and go at these places, if anything moves. */
    twinkle(places, r, colour = '#ffffff', seconds = 2.4) {
        places.forEach(([x, y], i) => {
            const strong = this.time && Math.max(0, this.sway(seconds, i * 0.382));
            if (strong > 0.05)
                this.star(x, y, r * (0.5 + 0.5 * strong), colour, {points: 4, inner: 0.28, alpha: strong});
        });
    }

    /** A light that slides over all that is drawn, once in so many seconds. */
    glint(draw, {colour = '#ffffff', alpha = 0.55, seconds = 3.6, wide = 0.22} = {}) {
        const {cr, width} = this;
        if (!this.time) {
            draw();
            return;
        }
        cr.pushGroup();
        draw();
        const drawn = cr.popGroup(), from = Math.min(-0.5,
            -1.6 * wide), x = from + this.goes(seconds) * (width + 1.1 - from);
        const light = new Cairo.LinearGradient(x - wide, 0, x + wide, wide);
        [0, alpha, 0].forEach((a, i) => light.addColorStopRGBA(i / 2, ...rgb(colour).map(v => v / 255), a));
        cr.setSource(drawn);
        cr.paint();
        cr.setSource(light);
        cr.mask(drawn);
    }

    // ---- Shapes ----

    /** Fills or outlines the path there is. top, bottom: where a list of colours goes from and to. */
    _finish(colour, top, bottom, {alpha = 1, line = 0} = {}) {
        const {cr} = this;
        if (isList(colour)) {
            const shade = new Cairo.LinearGradient(0, top, 0, bottom);
            colour.forEach((c, i) => shade.addColorStopRGBA(i / (colour.length - 1),
                ...rgb(c).map(v => v / 255), alpha));
            cr.setSource(shade);
        } else {
            cr.setSourceRGBA(...rgb(colour).map(v => v / 255), alpha);
        }
        if (line) {
            cr.setLineWidth(line);
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.setLineJoin(Cairo.LineJoin.ROUND);
            cr.stroke();
        } else {
            cr.fill();
        }
    }

    /** Something drawn round (x, y), larger or turned. */
    at(x, y, {size = 1, turn = 0}, draw) {
        this.cr.save();
        this.cr.translate(x, y);
        this.cr.rotate(turn * TURN);
        this.cr.scale(size, size);
        draw();
        this.cr.restore();
    }

    oval(x, y, rx, ry, colour, options = {}) {
        this.cr.newPath();
        this.at(x, y, options, () => {
            this.cr.scale(rx, ry);
            this.cr.arc(0, 0, 1, 0, TURN);
        });
        this._finish(colour, y - ry, y + ry, options);
    }

    disc(x, y, r, colour, options) {
        this.oval(x, y, r, r, colour, options);
    }

    box(x, y, w, h, r, colour, options = {}) {
        this.cr.newPath();
        this.at(x + w / 2, y + h / 2, options, () => roundedBox(this.cr, -w / 2, -h / 2, w, h, r));
        this._finish(colour, y, y + h, options);
    }

    /** Fills or outlines, or draws only inside of, the path that trace(cr) makes in a space 1 high. */
    traced(trace, colour, options) {
        this.cr.newPath();
        trace(this.cr);
        this._finish(colour, 0, 1, options);
    }

    clipped(trace, draw) {
        this.cr.save();
        this.cr.newPath();
        trace(this.cr);
        this.cr.clip();
        draw();
        this.cr.restore();
    }

    /** A path as SVG writes it, of M, L, C, Q and Z with places from the corner. */
    path(text, colour, options) {
        this.cr.newPath();
        this._finish(colour, ...this.trace(text), options);
    }

    /** Only makes the path; returns how high its top and its bottom are. */
    trace(text) {
        const {cr} = this, heights = [];
        for (const [, kind, places] of text.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) {
            const n = places.trim().split(/[\s,]+/).filter(Boolean).map(Number);
            heights.push(...n.filter((_v, i) => i % 2));
            if (kind === 'M')
                cr.moveTo(...n);
            for (let i = 0; kind === 'L' && i < n.length; i += 2)
                cr.lineTo(n[i], n[i + 1]);
            for (let i = 0; kind === 'C' && i < n.length; i += 6)
                cr.curveTo(...n.slice(i, i + 6));
            for (let i = 0; kind === 'Q' && i < n.length; i += 4) {
                const [ax, ay] = cr.getCurrentPoint(), [bx, by, x, y] = n.slice(i, i + 4);
                cr.curveTo(ax + (bx - ax) * 2 / 3, ay + (by - ay) * 2 / 3, x + (bx - x) * 2 / 3, y + (by - y) * 2 / 3,
                    x, y);
            }
            if (kind === 'Z')
                cr.closePath();
        }
        return [Math.min(...heights), Math.max(...heights)];
    }

    /** Through all of these places. */
    line(points, line, colour, {closed = false, ...options} = {}) {
        this.cr.newPath();
        points.forEach(point => this.cr.lineTo(...point));
        if (closed)
            this.cr.closePath();
        this._finish(colour, Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[1])),
            {line, ...options});
    }

    /** With straight sides. */
    shape(points, colour, options) {
        this.line(points, 0, colour, {closed: true, ...options});
    }

    arc(x, y, r, from, to, line, colour, options) {
        this.cr.newPath();
        this.cr.arc(x, y, r, (from - 0.25) * TURN, (to - 0.25) * TURN);
        this._finish(colour, y - r, y + r, {line, ...options});
    }

    /** A slice of a round thing. */
    slice(x, y, r, from, to, colour, options) {
        this.cr.newPath();
        this.cr.moveTo(x, y);
        this.cr.arc(x, y, r, (from - 0.25) * TURN, (to - 0.25) * TURN);
        this.cr.closePath();
        this._finish(colour, y - r, y + r, options);
    }

    /** A star, or with an inner part near 1 a cog or a sun. */
    star(x, y, r, colour, {points = 5, inner = 0.45, ...options} = {}) {
        this.shape(this.round(points * 2, i => i % 2 ? r * inner : r).map(([dx, dy]) => [x + dx, y + dy]),
            colour, options);
    }

    heart(x, y, s, colour, options) {
        const at = (dx, dy) => `${x + dx * s} ${y + dy * s}`;
        this.path(`M${at(0, 0.45)} C${at(-0.75, 0)} ${at(-0.5, -0.62)} ${at(0, -0.22)} C${at(0.5, -0.62)} ${at(0.75, 0)} ${at(0, 0.45)} Z`,
            colour, options);
    }

    /** Places round a middle, the first at the top. r: how far, or how to get that for each */
    round(count, r) {
        return Array.from({length: count}, (_v, i) => {
            const far = typeof r === 'function' ? r(i) : r, angle = i / count * TURN;
            return [Math.sin(angle) * far, -Math.cos(angle) * far];
        });
    }

    /** A soft light; it swells a little if things move. */
    glow(x, y, r, colour, strong = 0.6) {
        const alpha = strong * this.pulse(2.6, x + y, 0.55);
        const light = new Cairo.RadialGradient(x, y, 0, x, y, r), c = rgb(colour).map(v => v / 255);
        light.addColorStopRGBA(0, ...c, alpha);
        light.addColorStopRGBA(1, ...c, 0);
        this.cr.setSource(light);
        this.cr.newPath();
        this.cr.arc(x, y, r, 0, TURN);
        this.cr.fill();
    }

    /** What is drawn shows only in a box with round corners. */
    within(x, y, w, h, r, draw) {
        this.cr.save();
        this.cr.newPath();
        roundedBox(this.cr, x, y, w, h, r);
        this.cr.clip();
        draw();
        this.cr.restore();
    }

    text(text, x, y, w, h, colour, options) {
        (this.time ? writeMoving : write)(this.cr, `${text}`, x, y, w, h, colour, options);
    }

    /** Digits of an old computer, as wide as they need; returns how wide. cell: of one dot */
    dots(text, x, y, cell, colour, {round = false, ...options} = {}) {
        let left = x;
        for (const letter of text) {
            const rows = DOTS[letter] ?? '00000', wide = letter === ':' ? 1 : 3;
            [...rows].forEach((row, r) => {
                for (let c = 0; c < wide; c++) {
                    if (Number(row) & 1 << wide - 1 - c && round)
                        this.disc(left + (c + 0.5) * cell, y + (r + 0.5) * cell, cell * 0.42, colour, options);
                    else if (Number(row) & 1 << wide - 1 - c)
                        this.box(left + c * cell, y + r * cell, cell * 0.96, cell * 0.96, 0, colour, options);
                }
            });
            left += (wide + 1) * cell;
        }
        return left - cell - x;
    }

    /** Two eyes and a smile, s wide; asleep: the eyes are closed. mouth: 'smile', 'open' or 'none' */
    face(x, y, s, {ink = '#3a2a2a', asleep = false, mouth = 'smile', blush = '#ff8fa3'} = {}) {
        const isShut = asleep || this.now(3.7, 0.17, x + y);
        for (const side of [-1, 1]) {
            const ex = x + side * s * 0.32;
            if (isShut) {
                this.arc(ex, y - s * 0.04, s * 0.1, 0.3, 0.7, s * 0.055, ink);
            } else {
                this.disc(ex, y, s * 0.1, ink);
                this.disc(ex + s * 0.035, y - s * 0.035, s * 0.035, '#ffffff');
            }
            if (blush)
                this.oval(x + side * s * 0.5, y + s * 0.17, s * 0.1, s * 0.065, blush, {alpha: 0.6});
        }
        if (mouth === 'open')
            this.oval(x, y + s * 0.2, s * 0.08, s * 0.11, '#a8323e');
        else if (mouth === 'smile')
            this.arc(x, y + s * 0.09, s * 0.11, 0.32, 0.68, s * 0.055, ink);
    }

    /** It sleeps. */
    snooze(x, y, s, colour) {
        for (const [dx, dy, size] of [[0, 0, 1], [0.75, -0.75, 0.7]])
            this.line([[-0.3, -0.35], [0.3, -0.35], [-0.3, 0.35], [0.3, 0.35]].map(([a, b]) =>
                [x + (dx + a * size + 0.12 * this.sway(2.6, dx)) * s,
                    y + (dy + b * size + 0.14 * this.sway(1.9, dx)) * s]),
            s * 0.16 * size, colour, {alpha: this.pulse(3.2, -dx, 0.35)});
    }
}

const phased = (moves, index) => ({...moves, phase: (moves.each ?? 0) * index});
/** How much smaller what rocks is, to stay within its room. */
const fitOf = ({turn = 0, size = 0, up = 0, over = 0}) => 1 - 1.4 * Math.max(up, over, size) - 2 * turn;

/** Draws what rocks as a whole. index: which of several it is */
function rock(pen, {aspect, moves}, draw, index = 0) {
    if (!moves || !pen.time) {
        draw();
        return;
    }
    const {x = aspect / 2, y = 0.5} = moves, fit = fitOf(moves);
    pen.at(aspect / 2 * (1 - fit), 0.5 * (1 - fit), {size: fit}, () => pen.moving(x, y, phased(moves, index), draw));
}

/** Which of several looks side by side it is, from what it shows. */
export const indexOf = data => data?.index ?? (Number(data) || 0);

/** All that a look draws, or only what is in `front` of its icons. */
export const drawPart = (pen, look, data, ink, part = 'draw') =>
    rock(pen, look, () => look[part](pen, data, ink), indexOf(data));

/**
 * Where an icon in a look is at that time: {x, y: its middle, turn, size: how much larger}. place: [x, y, size] as it
 * stands still; i: which of the look's icons. A look has `moves` if it rocks as a whole; floats(pen, i): how far an
 * icon is off its place.
 */
export function placed(look, [left, top, own], i, time, index = 0) {
    const pen = new Pen(null, 0, 0, look.aspect, time), [dx, dy] = look.floats?.(pen, i) ?? [0, 0];
    const [x, y] = [left + own / 2 + dx, top + own / 2 + dy];
    if (!look.moves || !time)
        return {x, y, turn: 0, size: 1};
    const [ax, ay] = [look.moves.x ?? look.aspect / 2, look.moves.y ?? 0.5];
    const {over, up, turn, size} = pen.pose(phased(look.moves, index)), fit = fitOf(look.moves);
    const [sin, cos] = [Math.sin(turn * TURN), Math.cos(turn * TURN)];
    const [fromX, fromY] = [(x - ax) * size, (y - ay) * size];
    const inRoom = (v, middle) => middle + (v - middle) * fit;
    return {x: inRoom(ax + over + fromX * cos - fromY * sin, look.aspect / 2),
        y: inRoom(ay - up + fromX * sin + fromY * cos, 0.5), turn, size: size * fit};
}

/** The looks of one kind of widget: {name: how to draw it, or {aspect: how wide it is for its height, draw}}. */
export class Looks {
    /** The user's own (ownLooks.js), by name, for all kinds. */
    static added = new Map();

    constructor(looks) {
        this._looks = new Map(Object.entries(looks)
            .map(([name, look]) =>
                [name, typeof look === 'function' ? {aspect: 1, draw: look} : {aspect: 1, ...look}]));
    }

    /** These, and more of them. */
    and(looks) {
        return new this.constructor({...Object.fromEntries(this._looks), ...looks});
    }

    get names() {
        return [...this._looks.keys()];
    }

    /** The first, if there is none of that name. */
    get(name) {
        return this._looks.get(name) ?? Looks.added.get(name) ?? this._looks.values().next().value;
    }

    /** How these rock as a whole when they move: {name: as for Pen.moving(), and x, y: what about, if not the middle;
     *  each: how much later the next of several does it, in whole rounds}. */
    rocking(all) {
        for (const [name, moves] of Object.entries(all))
            this._looks.set(name, {...this.get(name), moves});
        return this;
    }

    /** data: what it shows; ink: the colour of what is straight on the dock, light on a dark dock; time: if it moves */
    draw(cr, w, h, name, data, ink, time = 0) {
        const look = this.get(name);
        cr.save();
        drawPart(new Pen(cr, w, h, look.aspect, time), look, data, ink);
        cr.restore();
    }
}
