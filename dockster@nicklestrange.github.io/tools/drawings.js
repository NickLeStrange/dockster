// SPDX-License-Identifier: GPL-2.0-or-later
//
// What can be drawn on a screenshot (editor.js), all in the picture's own px. A drawing is
// {kind, points: [[x, y], …], colour: [r, g, b], width, text}.

import Cairo from 'cairo';

import {N_} from '../shared/language.js';

export const KINDS = [
    ['pen', N_('Pen: draw by hand'), [[2, 14], [3, 6], [6, 3], [8, 7], [8, 12], [11, 13], [14, 9], [18, 4]]],
    ['highlighter', N_('Highlighter: see-through, to mark text'), [[3, 10], [17, 10]]],
    ['line', N_('Straight line'), [[3, 17], [17, 3]]],
    ['arrow', N_('Arrow'), [[3, 17], [17, 3]]],
    ['rectangle', N_('Rectangle'), [[3, 4], [17, 16]]],
    ['oval', N_('Oval'), [[2, 4], [18, 16]]],
    ['text', N_('Text: click where you want it'), [[4, 17]]],
]; // the last: how its button shows it, in 20 px
const BY_HAND = new Set(['pen', 'highlighter']); // all points count, not just the first and the last

const textSize = width => 12 + width * 4;

function trace(cr, {kind, points}) {
    const [[ax, ay]] = points, [bx, by] = points.at(-1);
    if (BY_HAND.has(kind)) {
        points.forEach(([x, y]) => cr.lineTo(x, y));
        if (points.length === 1)
            cr.lineTo(ax + 0.01, ay); // a dot
    } else if (kind === 'rectangle') {
        cr.rectangle(Math.min(ax, bx), Math.min(ay, by), Math.abs(bx - ax), Math.abs(by - ay));
    } else if (kind === 'oval') {
        const [rx, ry] = [Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2];
        if (!rx || !ry)
            return;
        cr.save();
        cr.translate((ax + bx) / 2, (ay + by) / 2);
        cr.scale(rx, ry);
        cr.newSubPath();
        cr.arc(0, 0, 1, 0, 2 * Math.PI);
        cr.restore();
    } else {
        cr.moveTo(ax, ay);
        cr.lineTo(bx, by);
    }
}

function head(cr, {points, width}) {
    const [[ax, ay]] = points, [bx, by] = points.at(-1), angle = Math.atan2(by - ay, bx - ax);
    const size = Math.min(12 + width * 2.5, Math.hypot(bx - ax, by - ay));
    for (const side of [-1, 1]) {
        cr.moveTo(bx, by);
        cr.lineTo(bx - size * Math.cos(angle + side * 0.5), by - size * Math.sin(angle + side * 0.5));
    }
}

function writeText(cr, {points: [[x, y]], width, text}) {
    cr.selectFontFace('Sans', Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD);
    cr.setFontSize(textSize(width));
    cr.moveTo(x, y);
    cr.showText(text);
}

export function draw(cr, drawing) {
    const {kind, colour: [r, g, b], width} = drawing, soft = kind === 'highlighter';
    cr.save();
    cr.setSourceRGBA(r, g, b, soft ? 0.4 : 1);
    if (kind === 'text') {
        writeText(cr, drawing);
    } else {
        cr.setLineWidth(soft ? width * 4 : width);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setLineJoin(kind === 'rectangle' ? Cairo.LineJoin.MITER : Cairo.LineJoin.ROUND);
        trace(cr, drawing);
        if (kind === 'arrow')
            head(cr, drawing);
        cr.stroke();
    }
    cr.restore();
}

/** What it takes up: [left, top, right, bottom]. */
export function extent(cr, drawing) {
    const {kind, points, width, text} = drawing;
    cr.save();
    let box;
    if (kind === 'text') {
        cr.selectFontFace('Sans', Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD);
        cr.setFontSize(textSize(width));
        const [[x, y]] = points;
        const size = cr.textExtents(text);
        const left = x + size.xBearing;
        const top = y + size.yBearing;
        box = [left, top, left + size.width, top + size.height];
    } else {
        cr.setLineWidth(kind === 'highlighter' ? width * 4 : width);
        cr.setLineCap(Cairo.LineCap.ROUND);
        trace(cr, drawing);
        if (kind === 'arrow')
            head(cr, drawing);
        box = cr.strokeExtents();
        cr.newPath();
    }
    cr.restore();
    return box;
}

/** Is it at this place, or nearer than `near`? For the eraser. */
export function touches(cr, drawing, x, y, near) {
    const {kind, points, width, text} = drawing;
    cr.save();
    let there;
    if (kind === 'text') {
        cr.selectFontFace('Sans', Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD);
        cr.setFontSize(textSize(width));
        const [[left, base]] = points, size = textSize(width);
        there = x >= left - near && x <= left + cr.textExtents(text).xAdvance + near &&
            y <= base + size * 0.25 + near && y >= base - size - near;
    } else {
        cr.setLineWidth((kind === 'highlighter' ? width * 4 : width) + 2 * near);
        cr.setLineCap(Cairo.LineCap.ROUND);
        trace(cr, drawing);
        there = cr.inStroke(x, y);
        cr.newPath();
    }
    cr.restore();
    return there;
}
