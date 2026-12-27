// SPDX-License-Identifier: GPL-2.0-or-later
//
// The marks of a running app that are drawn, for the dock (dock/drawnMarks.js) and the settings window. The simple ones
// are made of plain boxes (dock/indicators.js).
//
// A look has:
//   high: how much room it needs beside the icon, px; or around: true, it is drawn on the icon itself;
//   draw(cr, w, h, now): beside, w is as long as the icon, and the icon is above it. Around, it is the icon's box
//     and a bit more;
//   glows: it is light, so it is never dark;
//   flips: it has to have the icon above it, so it is turned if that is elsewhere;
//   moves: while the app is in use; follows: it goes by the pointer.
// `now`: count, of the windows; on, which of them is in use, or -1; lit, 0..1 how much the app is in use; colours, one
// or more [r, g, b] along the mark; t, seconds; at, where the pointer is from its middle, px [x, y]; ink, what shows up
// on the dock.

import Cairo from 'cairo';

import {isLight} from './colours.js';
import {colourAt} from './gradients.js';
import {roundedBox} from './shapes.js';

const {PI, sin, cos, abs, max, min, floor, hypot} = Math;
const TURN = 2 * PI, MOST = 4; // windows that have a mark each
const DIM = 0.62; // how strong it is while the app isn't in use

const between = (from, to, t) => from + (to - from) * t;
const strength = ({lit}) => between(DIM, 1, lit);
const pale = (colour, much) => colour.map(c => c + (255 - c) * much);
const paint = (cr, colour, alpha = 1) => cr.setSourceRGBA(...colour.map(c => c / 255), alpha);
const along = ({colours}, at) => colours.length > 1 ? colourAt(colours, min(1, max(0, at))) : colours[0];

function disc(cr, x, y, rx, ry = rx) {
    cr.save();
    cr.translate(x, y);
    cr.scale(rx, ry);
    cr.newSubPath();
    cr.arc(0, 0, 1, 0, TURN);
    cr.restore();
    cr.fill();
}

function bar(cr, x, y, w, h, r = min(w, h) / 2) {
    roundedBox(cr, x, y, w, h, min(r, w / 2, h / 2));
    cr.fill();
}

/** From left to right, in the mark's colours; ends: how strong it is at either end, and in the middle. */
function across(now, x, w, [end, middle]) {
    const fill = new Cairo.LinearGradient(x, 0, x + w, 0);
    for (let i = 0; i <= 8; i++) {
        const near = 1 - abs(i / 4 - 1);
        fill.addColorStopRGBA(i / 8, ...along(now, i / 8).map(c => c / 255), between(end, middle, near));
    }
    return fill;
}

/** Something small for each window, side by side; the one in use is at full strength. each(x, colour, i, isOn) */
function row(cr, w, now, size, gap, each) {
    const count = min(MOST, max(1, now.count)), length = count * size + (count - 1) * gap;
    for (let i = 0; i < count; i++) {
        const x = (w - length) / 2 + i * (size + gap) + size / 2;
        const isOn = i === min(now.on, MOST - 1);
        const colour = along(now, x / w);
        paint(cr, colour, between(DIM, 1, isOn ? now.lit : 0));
        each(x, colour, i, isOn);
    }
}

function heart(cr, x, y, s) {
    cr.moveTo(x, y + s * 0.48);
    cr.curveTo(x - s * 0.75, y, x - s * 0.5, y - s * 0.55, x, y - s * 0.15);
    cr.curveTo(x + s * 0.5, y - s * 0.55, x + s * 0.75, y, x, y + s * 0.48);
    cr.fill();
}

function star(cr, x, y, r) {
    cr.newSubPath();
    for (let i = 0; i < 10; i++) {
        const a = -PI / 2 + i * PI / 5, d = i % 2 ? r * 0.48 : r;
        cr.lineTo(x + cos(a) * d, y + sin(a) * d);
    }
    cr.closePath();
    cr.fill();
}

function blaze(cr, x, h, wide, high, sway) {
    cr.moveTo(x, h);
    cr.curveTo(x - wide, h, x - wide * 0.8, h - high * 0.55, x + sway, h - high);
    cr.curveTo(x + wide * 0.5, h - high * 0.6, x + wide, h, x, h);
    cr.fill();
}

const LOOKS = {
    // ---- Modern ----
    pill: {high: 5, draw(cr, w, h, now) {
        const extra = min(MOST, max(1, now.count)) - 1;
        const long = between(w * 0.16, w * 0.46, now.lit);
        const dot = h * 0.72;
        const gap = h * 0.6;
        let x = (w - long - extra * (dot + gap)) / 2;
        paint(cr, along(now, (x + long / 2) / w), strength(now));
        if (now.colours.length > 1)
            cr.setSource(across(now, x, long, [strength(now), strength(now)]));
        bar(cr, x, h * 0.1, long, h * 0.8);
        x += long + gap;
        for (let i = 0; i < extra; i++, x += dot + gap) {
            paint(cr, along(now, x / w), DIM);
            disc(cr, x + dot / 2, h / 2, dot / 2);
        }
    }},
    lightbar: {around: true, glows: true, draw(cr, w, h, now) {
        const high = h * between(0.34, 0.8, now.lit);
        const line = max(2, h * 0.055);
        const x = w * between(0.2, 0.06, now.lit);
        const wide = w - 2 * x;
        const base = h - line;
        for (let i = 0; i < 24; i++) { // (less light towards the sides and the top)
            const at = i / 23;
            const beam = new Cairo.LinearGradient(0, base, 0, base - high);
            const colour = along(now, at).map(c => c / 255);
            beam.addColorStopRGBA(0, ...colour, 0.7 * strength(now) * sin(PI * (0.03 + 0.94 * at)) ** 1.3);
            beam.addColorStopRGBA(1, ...colour, 0);
            cr.setSource(beam);
            cr.rectangle(x + wide * i / 24, base - high, wide / 24, high);
            cr.fill();
        }
        cr.setSource(across(now, x, wide, [strength(now), strength(now)]));
        bar(cr, x, base, wide, line);
    }},
    frosted: {around: true, draw(cr, w, h, now) {
        const r = min(w, h) * 0.24, colour = along(now, 0.5);
        const glass = new Cairo.LinearGradient(0, 0, 0, h);
        glass.addColorStopRGBA(0, ...pale(colour, 0.75).map(c => c / 255), between(0.2, 0.42, now.lit));
        glass.addColorStopRGBA(1, ...pale(colour, 0.3).map(c => c / 255), between(0.1, 0.34, now.lit));
        roundedBox(cr, 0.5, 0.5, w - 1, h - 1, r);
        cr.setSource(glass);
        cr.fillPreserve();
        paint(cr, pale(colour, 0.8), between(0.25, 0.7, now.lit));
        cr.setLineWidth(1);
        cr.stroke();
    }},
    corner: {around: true, over: true, draw(cr, w, h, now) {
        const r = h * between(0.07, 0.105, now.lit), x = w * 0.14, y = h * 0.14;
        paint(cr, [20, 20, 24], 0.75);
        disc(cr, x, y, r * 1.4);
        paint(cr, along(now, 0), between(0.8, 1, now.lit));
        disc(cr, x, y, r);
        paint(cr, [255, 255, 255], 0.45);
        disc(cr, x - r * 0.25, y - r * 0.3, r * 0.4);
    }},
    fade: {high: 4, draw(cr, w, h, now) {
        const long = w * between(0.5, 1, now.lit), x = (w - long) / 2;
        cr.setSource(across(now, x, long, [0, strength(now)]));
        bar(cr, x, h * 0.12, long, h * 0.76, 0);
    }},
    // ---- Creative ----
    neon: {high: 8, draw(cr, w, h, now) {
        const long = w * between(0.36, 0.76, now.lit);
        const x = (w - long) / 2;
        const power = between(0.45, 1, now.lit);
        const colour = along(now, 0.5);
        for (const [thick, alpha] of [[1, 0.16], [0.74, 0.24], [0.5, 0.45]]) {
            paint(cr, colour, alpha * power);
            bar(cr, x - h * (thick - 0.3) / 2, h * (1 - thick) / 2, long + h * (thick - 0.3), h * thick);
        }
        paint(cr, pale(colour, 0.35 + 0.4 * now.lit), between(0.7, 1, now.lit));
        bar(cr, x, h * 0.37, long, h * 0.26);
    }},
    brackets: {around: true, over: true, draw(cr, w, h, now) {
        const line = max(1.5, h * 0.05);
        const long = h * between(0.16, 0.26, now.lit);
        const a = line / 2;
        const r = h * 0.08;
        cr.setLineWidth(line);
        cr.setLineCap(Cairo.LineCap.ROUND);
        for (const [sx, sy, at] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 1], [1, -1, 0]]) {
            paint(cr, along(now, at), strength(now));
            cr.save();
            cr.translate(sx > 0 ? 0 : w, sy > 0 ? 0 : h);
            cr.scale(sx, sy);
            cr.moveTo(a, a + long);
            cr.lineTo(a, a + r);
            cr.curveTo(a, a, a, a, a + r, a);
            cr.lineTo(a + long, a);
            cr.restore();
            cr.stroke();
        }
    }},
    underglow: {around: true, glows: true, draw(cr, w, h, now) {
        for (const [wide, high, alpha] of [[0.5, 0.32, 0.75], [0.34, 0.14, 0.9]]) {
            const light = new Cairo.RadialGradient(0, 0, 0, 0, 0, 1);
            const colour = pale(along(now, 0.5), high < 0.2 ? 0.45 : 0.1).map(c => c / 255);
            light.addColorStopRGBA(0, ...colour, alpha * between(0.5, 1, now.lit));
            light.addColorStopRGBA(1, ...colour, 0);
            cr.save();
            cr.rectangle(0, 0, w, h);
            cr.clip();
            cr.translate(w / 2, h * 0.97);
            cr.scale(w * wide * between(0.75, 1, now.lit), h * high * between(0.75, 1.1, now.lit));
            cr.setSource(light);
            cr.newSubPath();
            cr.arc(0, 0, 1, 0, TURN);
            cr.fill();
            cr.restore();
        }
    }},
    count: {around: true, over: true, draw(cr, w, h, now) {
        const text = now.count > 9 ? '9+' : `${max(1, now.count)}`;
        const high = h * 0.3;
        const colour = now.lit > 0.5 ? along(now, 0.5) : [38, 38, 44];
        cr.selectFontFace('sans-serif', Cairo.FontSlant.NORMAL, Cairo.FontWeight.BOLD);
        cr.setFontSize(high * 0.82);
        const {width, xBearing, height, yBearing} = cr.textExtents(text);
        const wide = max(high, width + high * 0.6);
        const x = (w - wide) / 2;
        const y = h - high;
        paint(cr, colour, 0.95);
        bar(cr, x, y, wide, high);
        roundedBox(cr, x + 0.5, y + 0.5, wide - 1, high - 1, (high - 1) / 2);
        paint(cr, now.lit > 0.5 ? [255, 255, 255] : along(now, 0.5), now.lit > 0.5 ? 0.5 : 0.9);
        cr.setLineWidth(1);
        cr.stroke();
        paint(cr, now.lit > 0.5 && isLight(colour) ? [25, 25, 28] : [255, 255, 255]);
        cr.moveTo((w - width) / 2 - xBearing, y + (high - height) / 2 - yBearing);
        cr.showText(text);
    }},
    arc: {high: 7, flips: true, draw(cr, w, h, now) {
        const line = h * between(0.24, 0.36, now.lit);
        const half = w * between(0.24, 0.46, now.lit);
        const deep = (h - line) * between(0.6, 1, now.lit);
        cr.setLineWidth(line);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setSource(across(now, w / 2 - half, 2 * half, [strength(now), strength(now)]));
        cr.moveTo(w / 2 - half, line / 2);
        cr.curveTo(w / 2 - half * 0.5, line / 2 + deep * 1.33, w / 2 + half * 0.5, line / 2 + deep * 1.33,
            w / 2 + half, line / 2);
        cr.stroke();
    }},
    // ---- Whimsical ----
    paws: {high: 10, draw(cr, w, h, now) {
        row(cr, w, now, h * 0.95, h * 0.14, (x, _colour, i) => {
            const y = h * (i % 2 ? 0.56 : 0.66), s = h * 0.5; // (they walk)
            disc(cr, x, y + s * 0.18, s * 0.48, s * 0.4);
            for (const [dx, dy] of [[-0.66, -0.3], [-0.24, -0.72], [0.24, -0.72], [0.66, -0.3]])
                disc(cr, x + dx * s, y + dy * s, s * 0.2, s * 0.26);
        });
    }},
    hearts: {high: 9,
        draw: (cr, w, h, now) => row(cr, w, now, h, h * 0.15,
            (x, _colour, _i, isOn) => heart(cr, x, h * 0.5, h * (isOn ? 0.95 : 0.78)))},
    stars: {high: 9,
        draw: (cr, w, h, now) => row(cr, w, now, h, h * 0.12,
            (x, _colour, _i, isOn) => star(cr, x, h * 0.53, h * (isOn ? 0.52 : 0.4)))},
    flame: {high: 11, moves: true, draw(cr, w, h, now) {
        row(cr, w, now, h * 0.72, h * 0.14, (x, colour, i, isOn) => {
            const lit = isOn ? now.lit : 0, flicker = lit * (sin(now.t * 9 + i) * 0.1 + sin(now.t * 14.3) * 0.06);
            const high = h * (between(0.6, 0.88, lit) + flicker);
            const sway = h * 0.12 * sin(now.t * 6.1) * lit;
            blaze(cr, x, h, h * 0.42, high, sway);
            paint(cr, pale(colour, 0.65), between(DIM, 1, lit));
            blaze(cr, x, h, h * 0.24, high * 0.55, sway * 0.4);
        });
    }},
    sprout: {high: 11, draw(cr, w, h, now) {
        const count = min(6, max(1, now.count));
        const high = h * between(0.62, 0.95, min(1, (count - 1) / 3 + 0.3 * now.lit));
        const green = [104, 190, 92];
        paint(cr, green, strength(now));
        cr.setLineWidth(h * 0.12);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.moveTo(w / 2, h);
        cr.lineTo(w / 2, h - high * 0.8);
        cr.stroke();
        for (let i = 0; i < count; i++) {
            const way = i % 2 ? 1 : -1;
            const y = h - high * (0.34 + 0.6 * (count === 1 ? 0.7 : i / (count - 1)));
            const long = h * between(0.6, 0.44, i / 6);
            cr.moveTo(w / 2, y);
            cr.curveTo(w / 2 + way * long * 0.3, y - h * 0.34, w / 2 + way * long, y - h * 0.3,
                w / 2 + way * long * 1.15, y - h * 0.08);
            cr.curveTo(w / 2 + way * long * 0.8, y + h * 0.12, w / 2 + way * long * 0.3, y + h * 0.1, w / 2, y);
            cr.fill();
        }
    }},
    // ---- Whacky ----
    equaliser: {high: 11, moves: true, draw(cr, w, h, now) {
        const count = 7;
        const thick = w * 0.075;
        const gap = w * 0.045;
        const x = (w - count * thick - (count - 1) * gap) / 2;
        for (let i = 0; i < count; i++) {
            const dance = 0.5 + 0.3 * sin(now.t * (5 + i % 3 * 1.7) + i * 2.1) + 0.2 * sin(now.t * 11.3 + i * 1.3);
            const high = h * between(0.22 + 0.1 * (i % 2), max(0.15, dance), now.lit);
            paint(cr, along(now, i / (count - 1)), strength(now));
            bar(cr, x + i * (thick + gap), h - high, thick, high, thick * 0.3);
        }
    }},
    wave: {high: 9, moves: true, draw(cr, w, h, now) {
        const long = w * 0.9, x = (w - long) / 2, line = h * 0.19;
        cr.setLineWidth(line);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setSource(across(now, x, long, [strength(now) * 0.35, strength(now)]));
        for (let i = 0; i <= 36; i++) {
            const at = i / 36;
            const high = (h - line) / 2 * sin(PI * at) * between(0.18, 0.75 + 0.25 * sin(now.t * 2.3), now.lit);
            cr.lineTo(x + long * at, h / 2 + high * sin(at * 4.5 * PI - now.t * 7));
        }
        cr.stroke();
    }},
    muncher: {high: 10, moves: true, draw(cr, w, h, now) {
        const count = min(MOST, max(1, now.count));
        const r = h * 0.5;
        const step = min(h * 0.85, (w - 2 * r) / (count + 0.4));
        const from = (w - count * step - r) / 2 + r * 0.4;
        const round = now.lit > 0.5 ? now.t * 0.55 % 1 : 0, x = from + round * (count + 0.6) * step;
        const bite = 0.12 + (now.lit > 0.5 ? 0.5 * abs(sin(now.t * 9)) : 0.35);
        for (let i = 1; i <= count; i++) {
            const dot = from + i * step + r * 0.35;
            paint(cr, along(now, dot / w), strength(now));
            if (dot > x + r * 0.5)
                disc(cr, dot, h / 2, h * 0.15);
        }
        paint(cr, [255, 208, 50], strength(now));
        cr.moveTo(x, h / 2);
        cr.arc(x, h / 2, r * 0.92, bite, TURN - bite);
        cr.closePath();
        cr.fill();
    }},
    eyes: {around: true, over: true, follows: true, draw(cr, w, h, now) {
        const r = h * 0.17, open = between(0.55, 1, now.lit), y = h * 0.3;
        for (const way of [-1, 1]) {
            const x = w / 2 + way * r * 1.02, dx = now.at[0] - (x - w / 2), dy = now.at[1] - (y - h / 2);
            const far = max(1, hypot(dx, dy)), look = min(1, far / (h * 0.8)) * r * 0.45;
            cr.save();
            cr.rectangle(x - r * 1.2, y - r * 1.2 + (1 - open) * r * 2.2, r * 2.4, r * 2.4); // (sleepy: under a lid)
            cr.clip();
            paint(cr, [30, 30, 34], 0.55);
            disc(cr, x, y, r * 1.1);
            paint(cr, [255, 255, 255]);
            disc(cr, x, y, r);
            paint(cr, [22, 22, 26]);
            disc(cr, x + dx / far * look, y + dy / far * look, r * 0.5);
            paint(cr, [255, 255, 255], 0.9);
            disc(cr, x + dx / far * look - r * 0.16, y + dy / far * look - r * 0.18, r * 0.14);
            cr.restore();
        }
    }},
    caterpillar: {high: 11, moves: true, draw(cr, w, h, now) {
        const count = min(6, max(1, now.count)) + 2;
        const r = min(h * 0.29, w / (count * 1.5 + 1));
        const step = r * 1.45;
        const x = (w - (count - 1) * step) / 2;
        for (let i = 0; i < count; i++) { // the last is its head
            const isHead = i === count - 1;
            const crawl = now.lit * sin(now.t * 6 - i * 1.1) * h * 0.11;
            const colour = along(now, i / (count - 1));
            const cx = x + i * step;
            const cy = h - r * 1.15 - max(0, crawl) - (isHead ? h * 0.08 : 0);
            const size = isHead ? r * 1.2 : r;
            paint(cr, i % 2 ? pale(colour, 0.3) : colour, strength(now));
            disc(cr, cx, cy, size);
            if (!isHead)
                continue;
            cr.setLineWidth(max(1, h * 0.07));
            for (const way of [-0.4, 0.5]) {
                cr.moveTo(cx + way * size, cy - size * 0.7);
                cr.lineTo(cx + way * size * 1.7, cy - size * 1.6);
                cr.stroke();
            }
            paint(cr, [255, 255, 255]);
            disc(cr, cx + size * 0.35, cy - size * 0.1, size * 0.36);
            paint(cr, [20, 20, 24]);
            disc(cr, cx + size * 0.45, cy - size * 0.1, size * 0.18);
        }
    }},
};

/** The simple ones, only for the settings window's picture: how long a mark is, and in use, how high, how round. */
const SIMPLE = {
    dots: [5, 12, 5, 2.5], squares: [5, 12, 5, 1], diamonds: [5, 6, 5, 0], rings: [5, 12, 5, 2.5],
    dashes: [8, 14, 3, 1.5],
    line: [17, 34, 3, 1.5], segments: [22, 22, 3, 1],
};

export const drawnLook = name => LOOKS[name] ?? null;

/** What a simple one looks like, on a picture of an icon `size` px wide that is above (0, 0) to (size, ..). */
export function drawSimple(cr, name, size, now) {
    const px = size / 48;
    if (SIMPLE[name]) {
        const [length, inUse, high, round] = SIMPLE[name].map(v => v * px);
        const count = name === 'line' ? 1 : now.count;
        const gap = 3 * px;
        const lengths = Array.from({length: count}, (_v, i) => i === now.on ? inUse : length);
        let x = (size - lengths.reduce((a, b) => a + b) - (count - 1) * gap) / 2;
        lengths.forEach((long, i) => {
            paint(cr, along(now, (x + long / 2) / size), i === now.on ? 1 : DIM);
            if (name === 'diamonds')
                [[0, -1], [1, 0], [0, 1],
                    [-1, 0]].forEach(([dx, dy]) => cr.lineTo(x + (1 + dx) * long / 2, 3 * px + (1 + dy) * high / 2));
            else
                roundedBox(cr, x, 3 * px, long, high, min(round, long / 2));
            if (name === 'rings') {
                cr.setLineWidth(px);
                cr.stroke();
            } else {
                cr.fill();
            }
            x += long + gap;
        });
        return;
    }
    const out = name === 'glow' ? 6 * px : 3 * px; // around the icon
    roundedBox(cr, -out, -size - out, size + 2 * out, size + 2 * out, size * 0.24);
    paint(cr, along(now, 0.5), name === 'outline' ? 1 : 0.55);
    cr.setLineWidth(2 * px);
    if (name === 'outline')
        cr.stroke();
    else
        cr.fill();
}
