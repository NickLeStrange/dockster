// SPDX-License-Identifier: GPL-2.0-or-later
//
// What can be drawn on a screenshot, or on the screen while it is recorded, in px of that. Each is a layer, never
// changed but replaced (layers.js): {id, kind, points: [[x, y], …], colour: [r, g, b], width, and what its kind has:
// style: of an arrow, dash, fill, bend: how far the middle of a line is beside it, in lengths of it, text, isHidden}.

import Cairo from 'cairo';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

const BY_HAND = ['pen', 'highlighter']; // all points count, not just the first and the last
const LINES = ['line', 'arrow'];
const SHAPES = ['rectangle', 'rounded', 'oval', 'triangle', 'star'];
const FILLS = {none: 0, tint: 0.3, full: 1};
const CURVE = 0.25; // how far the middle of a curved arrow is beside it
const STAR = 0.42; // how deep a star is cut in

export const isByHand = ({kind}) => BY_HAND.includes(kind);
export const isLine = ({kind}) => LINES.includes(kind);
export const isShape = ({kind}) => SHAPES.includes(kind);
export const canBend = drawing => isLine(drawing) && !['block', 'tapered'].includes(drawing.style);
const bendOf = ({bend, style}) => bend ?? (style === 'curved' ? CURVE : 0);

const textSize = width => 12 + width * 4;
/** The thickness that makes the text this large. */
const widthForText = size => Math.max(0.25, (size - 12) / 4);

// ---- How each kind goes ----

/** Where a line goes: {a, b: its ends, c: what bends it, middle}. */
export function courseOf(drawing) {
    const [a] = drawing.points, b = drawing.points.at(-1), bend = canBend(drawing) ? bendOf(drawing) : 0;
    const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [nx, ny] = [b[1] - a[1], a[0] - b[0]];
    return {a, b, c: [mx + 2 * nx * bend, my + 2 * ny * bend], middle: [mx + nx * bend, my + ny * bend]};
}

/** How far a line must bend for its middle to be nearest to this place. */
export function bendTo({points}, [x, y]) {
    const [[ax, ay]] = points, [bx, by] = points.at(-1), [nx, ny] = [by - ay, ax - bx];
    const bend = ((x - (ax + bx) / 2) * nx + (y - (ay + by) / 2) * ny) / (nx * nx + ny * ny || 1);
    return Math.abs(bend) < 0.03 ? 0 : Math.max(-2, Math.min(2, bend));
}

/** From a point towards another, this far. */
function towards([ax, ay], [bx, by], far) {
    const length = Math.hypot(bx - ax, by - ay) || 1;
    return [ax + (bx - ax) / length * far, ay + (by - ay) / length * far];
}

function polygon(cr, points) {
    points.forEach(point => cr.lineTo(...point));
    cr.closePath();
}

function curve(cr, a, c, b) {
    const between = p => [p[0] + (c[0] - p[0]) * 2 / 3, p[1] + (c[1] - p[1]) * 2 / 3];
    cr.moveTo(...a);
    cr.curveTo(...between(a), ...between(b), ...b);
}

/** The three corners of an arrow's head: its tip, and those behind it. */
function head(tip, from, size, wide) {
    const [x, y] = towards(tip, from, size), [dx, dy] = [(tip[0] - x) * wide, (tip[1] - y) * wide];
    return [tip, [x - dy, y + dx], [x + dy, y - dx]];
}

/** One piece with this shape along it: [[how far along, how far to the side], …] in px, for one side of it. */
function along(cr, a, b, side) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [ux, uy] = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    const at = ([far, out]) => [a[0] + ux * far - uy * out, a[1] + uy * far + ux * out];
    polygon(cr, [...side.map(at), ...side.toReversed().map(([far, out]) => at([far, -out]))]);
}

/** What an arrow is made of (partsOf). */
function arrowParts(drawing, line) {
    const {width, style = 'open'} = drawing, {a, b, c} = courseOf(drawing);
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), size = Math.min(10 + width * 3, length);
    if (style === 'block') {
        const long = Math.min(8 + width * 5, length * 0.6), half = width * 1.4;
        return [{fill: 1, trace: cr => along(cr, a, b, [[0, half], [length - long, half],
            [length - long, half + 4 + width * 1.8], [length, 0]])}];
    }
    if (style === 'tapered') {
        const long = Math.min(size * 1.2, length * 0.7);
        return [{fill: 1, trace: cr => along(cr, a, b, [[0, 0], [length - long, width * 0.8],
            [length - long * 1.15, width * 0.8 + size * 0.42], [length, 0]])}];
    }
    if (style === 'open') {
        const [tip, one, other] = head(b, c, Math.min(12 + width * 2.5, length), 0.55);
        return [{...line, trace: cr => curve(cr, a, c, b)}, {...line, dash: null, trace: cr => {
            cr.moveTo(...one);
            cr.lineTo(...tip);
            cr.lineTo(...other);
        }}];
    }
    // The line ends within the head, or a thick one would show beside its tip.
    const isBoth = style === 'both', long = isBoth ? Math.min(size, length / 2) : size;
    const parts = [{fill: 1, trace: cr => polygon(cr, head(b, c, long, 0.5))}];
    if (isBoth)
        parts.push({fill: 1, trace: cr => polygon(cr, head(a, c, long, 0.5))});
    if (style === 'dot') {
        parts.push({fill: 1, trace: cr => {
            cr.newSubPath();
            cr.arc(...a, 3 + width * 1.1, 0, 2 * Math.PI);
        }});
    }
    const within = long * 0.8;
    parts.unshift({...line, trace: cr => curve(cr, isBoth ? towards(a, c, within) : a, c, towards(b, c, within))});
    return parts;
}

function traceShape(cr, {kind, points}) {
    const [x, y, right, bottom] = boxOf(points), [w, h] = [right - x, bottom - y];
    if (kind === 'rectangle') {
        cr.rectangle(x, y, w, h);
    } else if (kind === 'rounded') {
        const r = Math.min(w, h) * 0.22;
        cr.newSubPath();
        [[right - r, y + r], [right - r, bottom - r], [x + r, bottom - r], [x + r, y + r]].forEach(([cx, cy], i) =>
            cr.arc(cx, cy, r, (i - 1) * Math.PI / 2, i * Math.PI / 2));
        cr.closePath();
    } else if (kind === 'triangle') {
        polygon(cr, [[x + w / 2, y], [right, bottom], [x, bottom]]);
    } else if (kind === 'star') {
        polygon(cr, Array.from({length: 10}, (_v, i) => {
            const far = i % 2 ? STAR : 1, angle = (i / 5 - 0.5) * Math.PI;
            return [x + w / 2 * (1 + Math.cos(angle) * far), y + h / 2 * (1 + Math.sin(angle) * far)];
        }));
    } else if (w && h) {
        cr.save();
        cr.translate(x + w / 2, y + h / 2);
        cr.scale(w / 2, h / 2);
        cr.newSubPath();
        cr.arc(0, 0, 1, 0, 2 * Math.PI);
        cr.restore();
    }
}

/** What it is made of: [{trace(cr), fill: how solid, stroke: how thick, dash}] */
function partsOf(drawing) {
    const {kind, points, width, dash, fill = 'none'} = drawing;
    const line = {stroke: kind === 'highlighter' ? width * 4 : width,
        dash: {dashed: [width * 3 + 2, width * 2.5 + 2], dotted: [0.01, width * 2 + 2]}[dash]};
    if (isByHand(drawing)) {
        return [{...line, trace: cr => {
            points.forEach(point => cr.lineTo(...point));
            if (points.length === 1)
                cr.lineTo(points[0][0] + 0.01, points[0][1]); // a dot
        }}];
    }
    if (kind === 'line') {
        const {a, b, c} = courseOf(drawing);
        return [{...line, trace: cr => curve(cr, a, c, b)}];
    }
    if (kind === 'arrow')
        return arrowParts(drawing, line);
    return [{...line, fill: FILLS[fill], trace: cr => traceShape(cr, drawing)}];
}

/** All points are in it: [left, top, right, bottom]. */
export function boxOf(points) {
    const [xs, ys] = [0, 1].map(i => points.map(point => point[i]));
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// ---- Text and emoji ----

/** Written at its first point, which is the left end of the line it stands on. Returns {layout, box}. */
function layoutOf(cr, {points: [[x, y]], width, text}) {
    const layout = PangoCairo.create_layout(cr), font = Pango.FontDescription.from_string('Sans Bold');
    font.set_absolute_size(textSize(width) * Pango.SCALE);
    layout.set_font_description(font);
    layout.set_text(text, -1);
    const base = layout.get_baseline() / Pango.SCALE, [, size] = layout.get_pixel_extents();
    return {layout, box: [x, y - base, x + size.width, y - base + size.height]};
}

/** As large as its box, whatever size its font has it in. */
function drawEmoji(cr, {points, text}) {
    const [x, y, right, bottom] = boxOf(points), size = 100;
    const layout = PangoCairo.create_layout(cr), font = Pango.FontDescription.from_string('Sans');
    font.set_absolute_size(size * Pango.SCALE);
    layout.set_font_description(font);
    layout.set_text(text, -1);
    const [, is] = layout.get_pixel_extents(), scale = Math.min((right - x) / is.width, (bottom - y) / is.height);
    cr.translate((x + right - is.width * scale) / 2, (y + bottom - is.height * scale) / 2);
    cr.scale(scale, scale);
    PangoCairo.show_layout(cr, layout);
}

// ---- For the editor ----

const joinOf = ({kind}) => kind === 'rectangle' || kind === 'triangle' || kind === 'star'
    ? Cairo.LineJoin.MITER : Cairo.LineJoin.ROUND;

function prepare(cr, drawing, {stroke, dash}) {
    cr.setLineWidth(stroke);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(joinOf(drawing));
    cr.setDash(dash ?? [], 0);
}

export function draw(cr, drawing) {
    const {kind, colour: [r, g, b], points} = drawing;
    cr.save();
    cr.newPath();
    if (kind === 'emoji') {
        cr.setSourceRGB(r, g, b); // (where there is no font with colours)
        drawEmoji(cr, drawing);
    } else if (kind === 'text') {
        const {layout, box: [, top]} = layoutOf(cr, drawing);
        cr.setSourceRGB(r, g, b);
        cr.moveTo(points[0][0], top);
        PangoCairo.show_layout(cr, layout);
    } else {
        for (const part of partsOf(drawing)) {
            part.trace(cr);
            if (part.fill) {
                cr.setSourceRGBA(r, g, b, part.fill);
                cr.fillPreserve();
            }
            if (part.stroke) {
                prepare(cr, drawing, part);
                cr.setSourceRGBA(r, g, b, kind === 'highlighter' ? 0.4 : 1);
                cr.strokePreserve();
            }
            cr.newPath();
        }
    }
    cr.restore();
}

/** What it takes up: [left, top, right, bottom]. */
export function extent(cr, drawing) {
    if (drawing.kind === 'text')
        return layoutOf(cr, drawing).box;
    if (drawing.kind === 'emoji')
        return boxOf(drawing.points);
    cr.save();
    const corners = partsOf(drawing).flatMap(part => {
        cr.newPath();
        part.trace(cr);
        prepare(cr, drawing, {...part, dash: null, stroke: part.stroke ?? 0});
        const [x, y, right, bottom] = part.stroke ? cr.strokeExtents() : cr.fillExtents();
        return [[x, y], [right, bottom]];
    });
    cr.newPath();
    cr.restore();
    return boxOf(corners);
}

/** What its handles are around: its own points, not how thick it is. */
export const frameOf = (cr, drawing) => drawing.kind === 'text' ? extent(cr, drawing) : boxOf(drawing.points);

export const isIn = ([left, top, right, bottom], [x, y], near = 0) =>
    x >= left - near && x <= right + near && y >= top - near && y <= bottom + near;

/** Is it at this place, or nearer than `near`? */
export function touches(cr, drawing, at, near) {
    if (['text', 'emoji'].includes(drawing.kind))
        return isIn(extent(cr, drawing), at, near);
    cr.save();
    const isThere = partsOf(drawing).some(part => {
        cr.newPath();
        part.trace(cr);
        prepare(cr, drawing, {stroke: (part.stroke ?? 0) + 2 * near});
        return cr.inStroke(...at) || Boolean(part.fill) && cr.inFill(...at);
    });
    cr.newPath();
    cr.restore();
    return isThere;
}

// ---- Changing one: these return another ----

export const moved = (drawing, dx, dy) =>
    ({...drawing, points: drawing.points.map(([x, y]) => [x + dx, y + dy])});

/** Another box for it, both as frameOf() has them. Text and emoji keep their proportions: the box has them already. */
export function resized(drawing, from, to) {
    const place = (v, i) => {
        const was = from[i + 2] - from[i];
        return was ? to[i] + (v - from[i]) * (to[i + 2] - to[i]) / was : to[i];
    };
    const points = drawing.points.map(point => point.map(place));
    if (drawing.kind !== 'text')
        return {...drawing, points};
    const size = textSize(drawing.width) * (to[3] - to[1]) / (from[3] - from[1]);
    return {...drawing, points, width: widthForText(size)};
}
