// SPDX-License-Identifier: GPL-2.0-or-later
//
// Drawing a mind map with Cairo: in its window, on the dock's fly-out, on the desktop and on paper.

import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {isLight, mix, parseColour} from './colours.js';
import {_, isRightToLeft} from './language.js';
import {layOut} from './mindLayout.js';
import {colourNamed} from './noteColours.js';
import {linesOf, plainText} from './noteText.js';
import {roundedBox} from './shapes.js';

const FONT = 'Adwaita Sans, Cantarell, Sans';
const SIZES = [19, 15, 13]; // px of the text: in the middle, of the branches, of all others
const WIDEST = [300, 240, 220]; // px, before the text goes on in the next line
const PAD = [[22, 14], [15, 9], [11, 7]];
const TICK = 15, GAP = 7, MARK = 12; // px: the checkbox, what is between the parts, the sign of a sticky note
const FOLD = 9; // px: the round sign for what is hidden
const MIDDLE = '#3d5a80';
const NOTE_LINES = 4;
const WHITE = [255, 255, 255], BLACK = [30, 30, 34];
const OUTSIDE = 26; // px a link goes outside of what is between its ends
const DONE = 0.55; // how strong what is done still is

const level = depth => Math.min(depth, 2);
const setColour = (cr, [r, g, b], alpha = 1) => cr.setSourceRGBA(r / 255, g / 255, b / 255, alpha);

/** What a sticky note says, in short: its title, and the first lines. */
export function noteWords(note) {
    const lines = plainText(linesOf(note)).split('\n').map(line => line.trim()).filter(Boolean);
    return {title: note.title.trim(), lines};
}

/**
 * How a link goes from one topic to another: {ends, by}, places of [x, y]. On the same side it goes round the outside
 * of what is between them, so that it isn't behind that; else straight, in a bow.
 */
function wayBetween(layout, places, from, to) {
    if (layout === 'around' || layout !== 'down' && from.side !== to.side) {
        const [dx, dy] = [to.x - from.x, to.y - from.y], bow = 0.18;
        const by = [from.x + dx / 2 - dy * bow, from.y + dy / 2 + dx * bow];
        const edge = ({x, y, w, h}) => {
            const [ex, ey] = [by[0] - x, by[1] - y];
            const part = Math.min(w / 2 / Math.max(1e-6, Math.abs(ex)), h / 2 / Math.max(1e-6, Math.abs(ey)), 1);
            return [x + ex * part, y + ey * part];
        };
        return {ends: [edge(from), edge(to)], by: [by, by]};
    }
    // Along: the way they are stacked; out: away from the topic they are under.
    const [along, out, deep, way] = layout === 'down' ? ['x', 'y', 'h', 1] : ['y', 'x', 'w', from.side || 1];
    const [low, high] = [from[along], to[along]].sort((a, b) => a - b);
    const outer = place => way * place[out] + place[deep] / 2;
    const furthest = Math.max(...places.filter(place => place[along] >= low && place[along] <= high).map(outer));
    const point = (a, o) => layout === 'down' ? [a, o] : [o, a];
    const [ends, by] = [[], []];
    for (const place of [from, to]) {
        const edge = outer(place);
        ends.push(point(place[along], way * edge));
        by.push(point(place[along], way * (edge + (furthest + OUTSIDE - edge) / 0.75))); // (it goes 3/4 of the way)
    }
    return {ends, by};
}

/** How maps are drawn. notes: all sticky notes, for the topics that have one */
export class MindPainter {
    /** ink, paper: [r, g, b]; the paper is only for the colours to go with: it isn't drawn */
    constructor({notes = [], ink = BLACK, paper = WHITE} = {}) {
        Object.assign(this, {notes, ink, paper});
    }

    noteOf(topic) {
        return topic.note ? this.notes.find(({id}) => id === topic.note) ?? null : null;
    }

    /** What a topic says. */
    textOf(topic) {
        if (topic.text || !topic.note)
            return topic.text || _('New topic');
        const note = this.noteOf(topic);
        if (!note)
            return _('This note was deleted');
        const {title, lines} = noteWords(note);
        const shown = [title, ...lines].filter(Boolean).slice(0, NOTE_LINES);
        return shown.join('\n') || _('Empty note');
    }

    /** What a map is called: as its middle. */
    titleOf({root}) {
        return root.text || root.note ? this.textOf(root).split('\n')[0] : _('New mind map');
    }

    _layout(cr, topic, depth) {
        const layout = PangoCairo.create_layout(cr), font = Pango.FontDescription.from_string(FONT), i = level(depth);
        layout.get_context().set_round_glyph_positions(false); // the same at every scale
        font.set_absolute_size(SIZES[i] * Pango.SCALE);
        font.set_weight(i < 2 ? Pango.Weight.BOLD : Pango.Weight.NORMAL);
        layout.set_font_description(font);
        layout.set_wrap(Pango.WrapMode.WORD_CHAR);
        const text = `${topic.sign ? `${topic.sign} ` : ''}${this.textOf(topic)}`;
        layout.set_text(text, -1);
        if (topic.done) {
            const attributes = new Pango.AttrList();
            attributes.insert(Pango.attr_strikethrough_new(true));
            layout.set_attributes(attributes);
        }
        if (layout.get_pixel_size()[0] > WIDEST[i])
            layout.set_width(WIDEST[i] * Pango.SCALE);
        return layout;
    }

    /** What is beside the text: [before it, after it] */
    _beside(topic) {
        return [topic.done === undefined ? 0 : TICK + GAP, topic.note && topic.text ? MARK + GAP : 0];
    }

    /** cr: any, only to measure with; scaled or not */
    layOut(cr, map) {
        cr.save();
        cr.identityMatrix();
        const placed = layOut(map, (topic, depth) => {
            const [w, h] = this._layout(cr, topic, depth).get_pixel_size(), [px, py] = PAD[level(depth)];
            const [before, after] = this._beside(topic);
            return [Math.max(44, w + before + after + 2 * px), h + 2 * py];
        }, isRightToLeft());
        cr.restore();
        if (map.links.length) {
            const {box} = placed;
            Object.assign(box, {x: box.x - OUTSIDE, y: box.y - OUTSIDE, w: box.w + 2 * OUTSIDE,
                h: box.h + 2 * OUTSIDE});
        }
        return placed;
    }

    /** Where the parts of a topic are that can be clicked: {tick, note, fold}, each {x, y, r} or undefined. */
    partsOf(map, {topic, x, y, w, h, side, depth}) {
        const [px] = PAD[level(depth)], before = isRightToLeft() ? 1 : -1;
        const parts = {};
        if (topic.done !== undefined)
            parts.tick = {x: x + before * (w / 2 - px - TICK / 2), y, r: TICK / 2 + 3};
        if (topic.note && topic.text)
            parts.note = {x: x - before * (w / 2 - px - MARK / 2), y, r: MARK / 2 + 3};
        if (topic.children.length && depth) {
            const [dx, dy] = map.layout === 'down' ? [0, h / 2 + FOLD] : [side * (w / 2 + FOLD), 0];
            parts.fold = {x: x + dx, y: y + dy, r: FOLD};
        }
        return parts;
    }

    /** What is at (x, y) of the map: {place, part: a name as in partsOf(), if it is one}, or null. */
    hit(map, places, x, y, more = 0) {
        for (const place of places.toReversed()) {
            const parts = Object.entries(this.partsOf(map, place));
            const part = parts.find(([, at]) => Math.hypot(at.x - x, at.y - y) <= at.r + more)?.[0];
            if (part || Math.abs(x - place.x) <= place.w / 2 && Math.abs(y - place.y) <= place.h / 2)
                return {place, part};
        }
        return null;
    }

    /**
     * All of it, from the middle of the map. chosen: the id of a topic to show as such; over: one that something is
     * dragged onto; showsFolds: also the signs to hide what is under a topic, not only those for what is hidden
     */
    draw(cr, map, {places}, {chosen = null, over = null, showsFolds = false, accent = [53, 132, 228]} = {}) {
        const at = new Map(places.map(place => [place.topic.id, place]));
        places.filter(({parent}) => parent).forEach(place => this._drawBranch(cr, map, place));
        const links = map.links.map(link => link.map(id => at.get(id))).filter(ends => ends.every(Boolean))
            .map(([from, to]) => wayBetween(map.layout, places, from, to));
        links.forEach(link => this._drawLink(cr, link));
        for (const place of places) {
            this._drawTopic(cr, map, place, showsFolds);
            if ([chosen, over].includes(place.topic.id))
                this._drawChosen(cr, place, accent, place.topic.id === over);
        }
        links.forEach(({ends}) => this._drawEnds(cr, ends));
    }

    _colourOf({colour, depth}) {
        return parseColour(colour ?? (depth ? this.ink : MIDDLE)) ?? parseColour(MIDDLE);
    }

    /** The line from the topic it is under. */
    _drawBranch(cr, {layout}, place) {
        const {parent, x, y, w, h, side, depth} = place;
        setColour(cr, this._colourOf(place), 0.9);
        cr.setLineWidth(depth === 1 ? 3.5 : 2);
        cr.newPath();
        if (layout === 'down') {
            const [from, to] = [parent.y + parent.h / 2, y - h / 2], middle = (from + to) / 2;
            cr.moveTo(parent.x, from);
            cr.curveTo(parent.x, middle, x, middle, x, to);
        } else if (layout === 'around') {
            cr.moveTo(parent.x, parent.y);
            cr.lineTo(x, y);
        } else if (layout === 'list') {
            const left = parent.x - side * (parent.w / 2 - 12);
            cr.moveTo(left, parent.y + parent.h / 2);
            cr.lineTo(left, y - 6);
            setColour(cr, this._colourOf(parent), 0.9); // (they all go down the same line)
            cr.setLineWidth(2);
            cr.stroke();
            setColour(cr, this._colourOf(place), 0.9);
            cr.moveTo(left, y - 6);
            cr.curveTo(left, y, left, y, left + side * 6, y);
            cr.lineTo(x - side * w / 2, y);
        } else {
            // From the middle one's own middle: a little higher and lower ones leave it at its edge.
            const from = parent.x + side * parent.w / 2, to = x - side * w / 2, middle = (from + to) / 2;
            cr.moveTo(from, parent.y);
            cr.curveTo(middle, parent.y, middle, y, to, y);
        }
        cr.stroke();
    }

    /** Between two that aren't under one another: with dashes. */
    _drawLink(cr, {ends: [start, end], by: [first, second]}) {
        cr.newPath();
        cr.moveTo(...start);
        cr.curveTo(...first, ...second, ...end);
        setColour(cr, this.ink, 0.65);
        cr.setLineWidth(1.8);
        cr.setDash([6, 5], 0);
        cr.stroke();
        cr.setDash([], 0);
    }

    _drawEnds(cr, ends) {
        setColour(cr, this.ink, 0.8);
        for (const [x, y] of ends) {
            cr.newSubPath();
            cr.arc(x, y, 3.2, 0, 2 * Math.PI);
            cr.fill();
        }
    }

    _outline(cr, shape, {x, y, w, h}, more = 0) {
        const radius = Math.min(w / 2, h / 2, {pill: h, square: 2}[shape] ?? 12) + more;
        roundedBox(cr, x - w / 2 - more, y - h / 2 - more, w + 2 * more, h + 2 * more, radius);
    }

    _drawTopic(cr, map, place, showsFolds) {
        const {topic, depth, x, y, w, h} = place, i = level(depth), [px] = PAD[i];
        const colour = this._colourOf(place), note = topic.text ? null : this.noteOf(topic);
        const shape = topic.shape ?? (depth ? 'round' : 'pill');
        let fill = i < 2 ? colour : mix(colour, this.paper, 0.82), ink = this.ink;
        if (topic.note && !topic.text) {
            const [, paper, dark] = colourNamed(note?.colour ?? 'grey');
            [fill, ink] = [parseColour(paper), parseColour(dark)];
        } else if (shape !== 'line' && i < 2) {
            ink = isLight(fill) ? BLACK : WHITE;
        }
        const strong = topic.done ? DONE : 1;
        cr.newPath();
        if (shape === 'line') {
            setColour(cr, this.paper); // the lines behind it don't go through its text
            this._outline(cr, 'square', place);
            cr.fill();
            setColour(cr, colour, strong);
            cr.setLineWidth(depth < 2 ? 3 : 2);
            cr.moveTo(x - w / 2, y + h / 2 - 1);
            cr.lineTo(x + w / 2, y + h / 2 - 1);
            cr.stroke();
        } else {
            setColour(cr, topic.done ? mix(fill, this.paper, 1 - DONE) : fill);
            this._outline(cr, shape, place);
            cr.fillPreserve();
            setColour(cr, i < 2 || note ? mix(fill, BLACK, 0.18) : colour, i < 2 || note ? 0.5 : 0.75 * strong);
            cr.setLineWidth(1.2);
            cr.stroke();
        }

        const [before, after] = this._beside(topic), first = isRightToLeft() ? after : before;
        const layout = this._layout(cr, topic, depth), [tw] = layout.get_pixel_size();
        setColour(cr, ink, topic.done ? 0.75 : 1);
        const free = w - 2 * px - before - after - tw;
        cr.moveTo(x - w / 2 + px + first + free / 2, y - h / 2 + PAD[i][1]);
        PangoCairo.show_layout(cr, layout);

        const {tick, note: mark, fold} = this.partsOf(map, place);
        if (tick)
            this._drawTick(cr, tick, topic.done, ink);
        if (mark)
            this._drawNoteSign(cr, mark, this.noteOf(topic));
        if (fold && (topic.folded || showsFolds))
            this._drawFold(cr, fold, topic, colour);
    }

    _drawTick(cr, {x, y}, isDone, ink) {
        const half = TICK / 2;
        setColour(cr, ink);
        cr.setLineWidth(1.6);
        roundedBox(cr, x - half + 1, y - half + 1, TICK - 2, TICK - 2, 3.5);
        cr.stroke();
        if (!isDone)
            return;
        cr.setLineWidth(2.2);
        cr.moveTo(x - 3.6, y + 0.2);
        cr.lineTo(x - 0.8, y + 3);
        cr.lineTo(x + 4, y - 3.2);
        cr.stroke();
    }

    _drawNoteSign(cr, {x, y}, note) {
        const [, paper, dark] = colourNamed(note?.colour ?? 'grey'), half = MARK / 2;
        setColour(cr, parseColour(paper));
        roundedBox(cr, x - half, y - half, MARK, MARK, 2);
        cr.fillPreserve();
        setColour(cr, parseColour(dark), 0.6);
        cr.setLineWidth(1);
        cr.stroke();
        for (const by of [-2, 1]) {
            cr.moveTo(x - 3, y + by);
            cr.lineTo(x + (by < 0 ? 3 : 1), y + by);
        }
        cr.stroke();
    }

    /** How many are hidden there, or a line to hide them with. */
    _drawFold(cr, {x, y, r}, topic, colour) {
        setColour(cr, topic.folded ? colour : this.paper);
        cr.newSubPath();
        cr.arc(x, y, r - 1, 0, 2 * Math.PI);
        cr.fillPreserve();
        setColour(cr, colour);
        cr.setLineWidth(1.5);
        cr.stroke();
        if (!topic.folded) {
            cr.moveTo(x - 3.5, y);
            cr.lineTo(x + 3.5, y);
            cr.stroke();
            return;
        }
        const count = under => under.reduce((all, child) => all + 1 + count(child.children), 0);
        const layout = PangoCairo.create_layout(cr), font = Pango.FontDescription.from_string(FONT);
        font.set_absolute_size(10 * Pango.SCALE);
        font.set_weight(Pango.Weight.BOLD);
        layout.set_font_description(font);
        layout.set_text(`${Math.min(99, count(topic.children))}`, -1);
        const [w, h] = layout.get_pixel_size();
        setColour(cr, isLight(colour) ? BLACK : WHITE);
        cr.moveTo(x - w / 2, y - h / 2);
        PangoCairo.show_layout(cr, layout);
    }

    _drawChosen(cr, place, accent, isOver) {
        setColour(cr, accent);
        cr.setLineWidth(isOver ? 4 : 2.5);
        cr.newPath();
        this._outline(cr, place.topic.shape ?? (place.depth ? 'round' : 'pill'), place, 4);
        cr.stroke();
    }

    /**
     * All of it, as large as there is room for in what is w by h, but no larger than `most` times. Returns where it is:
     * {places, scale, x, y}, or null
     */
    drawFitted(cr, map, w, h, {margin = 0, most = Infinity, ...options} = {}) {
        const placed = this.layOut(cr, map), {box} = placed;
        const scale = Math.min(most, (w - 2 * margin) / box.w, (h - 2 * margin) / box.h);
        if (!(scale > 0))
            return null;
        const [x, y] = [w / 2 - (box.x + box.w / 2) * scale, h / 2 - (box.y + box.h / 2) * scale];
        cr.save();
        cr.translate(x, y);
        cr.scale(scale, scale);
        this.draw(cr, map, placed, options);
        cr.restore();
        return {places: placed.places, scale, x, y};
    }
}
