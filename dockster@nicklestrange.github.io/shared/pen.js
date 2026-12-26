// SPDX-License-Identifier: GPL-2.0-or-later
//
// Drawing with Cairo in few words, for the widgets' looks. A picture is one unit high and `aspect` wide, and is fitted into
// the room there is, so it is sharp at any size. The dock and the settings window both use it: nothing of either is in here.
//
// A colour is '#rrggbb', [r, g, b], or a list of those: from the top of the shape to its bottom. Options are alpha; line:
// how thick, for an outline instead of a filled shape; turn: how far round its middle, in whole turns. Angles are in turns
// too, clockwise from the top.

import Cairo from 'cairo';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {parseColour} from './colours.js';
import {roundedBox} from './shapes.js';

const TURN = 2 * Math.PI;
const rgb = colour => typeof colour === 'string' ? parseColour(colour) : colour;
const isList = colour => Array.isArray(colour) && typeof colour[0] !== 'number';

/** Text as large as fits in the box, in its middle. like: a text to go by for the size, so that it stays the same. */
export function write(cr, text, x, y, w, h, ink, {alpha = 1, weight = 700, like = text, font = 'Sans', left = false} = {}) {
    const layout = PangoCairo.create_layout(cr), description = Pango.FontDescription.from_string(font);
    description.set_weight(weight);
    description.set_absolute_size(100 * Pango.SCALE);
    layout.set_font_description(description);
    layout.set_text(like, -1);
    const [room] = layout.get_pixel_extents();
    layout.set_text(text, -1);
    const [own] = layout.get_pixel_extents();
    if (!room.width || !own.width)
        return;
    const scale = Math.min(w / Math.max(room.width, own.width), h / Math.max(room.height, own.height));
    cr.save();
    cr.translate(x + (left ? 0 : (w - own.width * scale) / 2) - own.x * scale, y + (h - own.height * scale) / 2 - own.y * scale);
    cr.scale(scale, scale);
    cr.setSourceRGBA(...rgb(ink).map(c => c / 255), alpha);
    PangoCairo.show_layout(cr, layout);
    cr.restore();
}

/** Digits of five rows of three dots, as bits. */
const DOTS = {0: '75557', 1: '26227', 2: '71747', 3: '71717', 4: '55711', 5: '74717', 6: '74757', 7: '71122', 8: '75757', 9: '75717', ':': '01010'};

export class Pen {
    /** In what is w by h pixels; without a size, where the context is. */
    constructor(cr, w = 0, h = 0, aspect = 1) {
        this.cr = cr;
        this.width = aspect;
        if (!h)
            return;
        const scale = Math.min(w / aspect, h);
        cr.translate((w - aspect * scale) / 2, (h - scale) / 2);
        cr.scale(scale, scale);
    }

    /** Fills or outlines the path there is. top, bottom: where a list of colours goes from and to. */
    _finish(colour, top, bottom, {alpha = 1, line = 0} = {}) {
        const {cr} = this;
        if (isList(colour)) {
            const shade = new Cairo.LinearGradient(0, top, 0, bottom);
            colour.forEach((c, i) => shade.addColorStopRGBA(i / (colour.length - 1), ...rgb(c).map(v => v / 255), alpha));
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
                cr.curveTo(ax + (bx - ax) * 2 / 3, ay + (by - ay) * 2 / 3, x + (bx - x) * 2 / 3, y + (by - y) * 2 / 3, x, y);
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
        this._finish(colour, Math.min(...points.map(p => p[1])), Math.max(...points.map(p => p[1])), {line, ...options});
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
        this.shape(this.round(points * 2, i => i % 2 ? r * inner : r).map(([dx, dy]) => [x + dx, y + dy]), colour, options);
    }

    heart(x, y, s, colour, options) {
        const at = (dx, dy) => `${x + dx * s} ${y + dy * s}`;
        this.path(`M${at(0, 0.45)} C${at(-0.75, 0)} ${at(-0.5, -0.62)} ${at(0, -0.22)} C${at(0.5, -0.62)} ${at(0.75, 0)} ${at(0, 0.45)} Z`, colour, options);
    }

    /** Places round a middle, the first at the top. r: how far, or how to get that for each */
    round(count, r) {
        return Array.from({length: count}, (_v, i) => {
            const far = typeof r === 'function' ? r(i) : r, angle = i / count * TURN;
            return [Math.sin(angle) * far, -Math.cos(angle) * far];
        });
    }

    /** A soft light. */
    glow(x, y, r, colour, alpha = 0.6) {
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
        write(this.cr, `${text}`, x, y, w, h, colour, options);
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
        for (const side of [-1, 1]) {
            const ex = x + side * s * 0.32;
            if (asleep) {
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
            this.line([[-0.3, -0.35], [0.3, -0.35], [-0.3, 0.35], [0.3, 0.35]].map(([a, b]) => [x + (dx + a * size) * s, y + (dy + b * size) * s]),
                s * 0.16 * size, colour);
    }
}

/** The looks of one kind of widget: {name: how to draw it, or {aspect: how wide it is for its height, draw}}. */
export class Looks {
    constructor(looks) {
        this._looks = new Map(Object.entries(looks).map(([name, look]) => [name, typeof look === 'function' ? {aspect: 1, draw: look} : {aspect: 1, ...look}]));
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
        return this._looks.get(name) ?? this._looks.values().next().value;
    }

    /** data: what it shows; ink: the colour of what is straight on the dock, light on a dark dock */
    draw(cr, w, h, name, data, ink) {
        const {aspect, draw} = this.get(name);
        cr.save();
        draw(new Pen(cr, w, h, aspect), data, ink);
        cr.restore();
    }
}
