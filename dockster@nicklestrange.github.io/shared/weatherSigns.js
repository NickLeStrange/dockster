// SPDX-License-Identifier: GPL-2.0-or-later
//
// The signs for the weather: a sun, a moon, clouds and what falls from them, drawn at any size in the colours of a
// palette.

import Cairo from 'cairo';

import {Pen} from './pen.js';
import {roundedBox} from './shapes.js';

const TURN = 2 * Math.PI;
const FALLS = 0.16; // how far rain and snow fall, if they do

/** Each colour from the top of a shape to its bottom. */
const FULL = {
    sun: [[255, 221, 87], [255, 158, 27]], moon: [[245, 240, 214], [207, 205, 232]],
    cloud: [[255, 255, 255], [190, 205, 226]],
    behind: [[198, 210, 229], [150, 167, 194]], water: [[122, 196, 255], [53, 132, 228]],
    ice: [[255, 255, 255], [186, 222, 255]],
    bolt: [[255, 225, 92], [255, 166, 0]],
};
/** For on something light. */
const PALE = {
    ...FULL, moon: [[122, 124, 176], [84, 86, 140]], cloud: [[176, 192, 214], [128, 148, 178]],
    behind: [[204, 214, 228], [168, 183, 205]],
    ice: [[120, 178, 232], [84, 146, 210]],
};
export const palette = light => light ? PALE : FULL;

/** All in one colour, as GNOME's own symbols: what is in front has an edge cut out around it. */
export const oneColour = ink => new Proxy({cut: true}, {get: (own, name) => own[name] ?? [ink, ink]});

function fill(cr, [from, to], top, bottom, alpha = 1) {
    const shade = new Cairo.LinearGradient(0, top, 0, bottom);
    [from, to].forEach(([r, g, b], i) => shade.addColorStopRGBA(i, r / 255, g / 255, b / 255, alpha));
    cr.setSource(shade);
}

/** p here and below: a pen (pen.js), for its time */
function drawSun(p, colours, x, y, r, rays) {
    const {cr} = p;
    fill(cr, colours.sun, y - r, y + r);
    cr.newPath();
    cr.arc(x, y, r, 0, TURN);
    cr.fill();
    if (!rays)
        return;
    cr.setLineWidth(r * 0.27);
    cr.setLineCap(Cairo.LineCap.ROUND);
    for (let i = 0; i < 8; i++) {
        const turn = (i / 8 - p.goes(24)) * TURN;
        const far = 1.76 + 0.16 * p.sway(1.9, i / 2);
        const [dx, dy] = [Math.sin(turn), Math.cos(turn)];
        cr.moveTo(x + dx * r * 1.42, y + dy * r * 1.42);
        cr.lineTo(x + dx * r * far, y + dy * r * far);
    }
    fill(cr, colours.sun, y - r * 1.8, y + r * 1.8);
    cr.stroke();
}

/** A crescent: the outer edge of one circle, and back along another. */
function drawMoon(cr, colours, x, y, r) {
    const inner = r * 0.86, [ix, iy] = [x + r * 0.46, y - r * 0.34];
    const apart = Math.hypot(ix - x, iy - y), towards = Math.atan2(iy - y, ix - x);
    const half = Math.acos((r * r + apart * apart - inner * inner) / (2 * r * apart));
    const back = Math.acos((inner * inner + apart * apart - r * r) / (2 * inner * apart));
    cr.newPath();
    cr.arc(x, y, r, towards + half, towards - half + TURN);
    cr.arcNegative(ix, iy, inner, towards + Math.PI + back, towards + Math.PI - back);
    cr.closePath();
    fill(cr, colours.moon, y - r, y + r);
    cr.fill();
}

/** x, y: the middle of its flat bottom; w: how wide */
export function drawCloud(cr, colour, x, y, w, {cut = false, alpha = 1} = {}) {
    const path = () => {
        cr.newPath();
        roundedBox(cr, x - w / 2, y - w * 0.34, w, w * 0.34, w * 0.17);
        for (const [dx, dy, r] of [[-0.17, 0.32, 0.19], [0.1, 0.38, 0.25]]) {
            cr.newSubPath();
            cr.arc(x + w * dx, y - w * dy, w * r, 0, TURN);
        }
    };
    if (cut) {
        path();
        cr.setOperator(Cairo.Operator.CLEAR);
        cr.setLineWidth(w * 0.17);
        cr.strokePreserve();
        cr.fill();
        cr.setOperator(Cairo.Operator.OVER);
    }
    path();
    fill(cr, colour, y - w * 0.63, y, alpha);
    cr.fill();
}

/** Slanted drops under a cloud. */
function drawRain(p, colours, at, top, length) {
    const {cr} = p;
    cr.setLineWidth(0.062);
    cr.setLineCap(Cairo.LineCap.ROUND);
    at.forEach((x, i) => {
        const fallen = p.goes(0.8, i * 0.37);
        const y = top + (i % 2) * 0.05 + fallen * FALLS;
        const over = fallen * FALLS * 0.36;
        cr.moveTo(x + length * 0.18 - over, y);
        cr.lineTo(x - length * 0.18 - over, y + length);
        fill(cr, colours.water, top, top + length, Math.min(1, 2.5 - 2.5 * fallen));
        cr.stroke();
    });
}

function drawFlakes(p, colours, at, y, r) {
    const {cr} = p;
    cr.setLineWidth(r * 0.42);
    cr.setLineCap(Cairo.LineCap.ROUND);
    at.forEach((x, i) => {
        const fallen = p.goes(2.6, i * 0.37), cy = y + (i % 2) * 0.09 + fallen * FALLS;
        for (let arm = 0; arm < 3; arm++) {
            const turn = (arm / 6 + p.goes(5, i / 3)) * TURN;
            const [dx, dy] = [Math.sin(turn) * r, Math.cos(turn) * r];
            cr.moveTo(x - dx, cy - dy);
            cr.lineTo(x + dx, cy + dy);
        }
        fill(cr, colours.ice, y - r, y + r, Math.min(1, 2.5 - 2.5 * fallen));
        cr.stroke();
    });
}

function drawBolt(p, colours, x, y, s) {
    const {cr} = p;
    const strong = p.now(2.9, 0.1) || p.now(2.9, 0.14, -0.08) ? 0.15 : p.pulse(1.45, 0.5, 0.75);
    cr.newPath();
    [[0.06, 0], [-0.13, 0.21], [-0.01, 0.21], [-0.07, 0.4], [0.14, 0.15], [0.02, 0.15],
        [0.1, 0]].forEach(([dx, dy]) => cr.lineTo(x + dx * s, y + dy * s));
    cr.closePath();
    fill(cr, colours.bolt, y, y + 0.4 * s, strong);
    cr.fill();
}

function drawLines(p, colour, lines) {
    const {cr} = p;
    cr.setLineWidth(0.075);
    cr.setLineCap(Cairo.LineCap.ROUND);
    for (const [i, [from, to, y]] of lines.entries()) {
        const over = 0.09 * p.sway(3.4, i * 0.31);
        cr.moveTo(from + over, y);
        cr.lineTo(to + over, y);
    }
    fill(cr, colour, 0.3, 0.9);
    cr.stroke();
}

const moon = (p, colours, x, y, r) => p.moving(x, y, {turn: 0.03, seconds: 4.5},
    () => drawMoon(p.cr, colours, x, y, r));
const drawSky = (p, colours, day, x, y, r, rays) =>
    day ? drawSun(p, colours, x, y, r, rays) : moon(p, colours, x, y, r * 1.25);
const front = (p, colours, x, y, w) => drawCloud(p.cr, colours.cloud, x + 0.03 * p.sway(4.2), y, w, {cut: colours.cut});

/** Each on a square of 1 by 1. */
const SIGNS = {
    clear: (p, colours, day) => day ? drawSun(p, colours, 0.5, 0.5, 0.25, true) : moon(p, colours, 0.46, 0.52, 0.36),
    partly(p, colours, day) {
        drawSky(p, colours, day, 0.64, 0.36, 0.19, true);
        front(p, colours, 0.44, 0.86, 0.74);
    },
    cloudy(p, colours) {
        drawCloud(p.cr, colours.behind, 0.65 - 0.05 * p.sway(4.2), 0.62, 0.56);
        front(p, colours, 0.44, 0.84, 0.76);
    },
    fog(p, colours) {
        front(p, colours, 0.5, 0.6, 0.76);
        drawLines(p, colours.behind, [[0.16, 0.7, 0.74], [0.32, 0.86, 0.9]]);
    },
    showers(p, colours, day) {
        drawSky(p, colours, day, 0.66, 0.27, 0.16, true);
        front(p, colours, 0.45, 0.66, 0.68);
        drawRain(p, colours, [0.32, 0.56], 0.75, 0.17);
    },
    rain(p, colours) {
        front(p, colours, 0.5, 0.63, 0.82);
        drawRain(p, colours, [0.27, 0.5, 0.73], 0.73, 0.18);
    },
    snow(p, colours) {
        front(p, colours, 0.5, 0.61, 0.8);
        drawFlakes(p, colours, [0.26, 0.5, 0.74], 0.77, 0.075);
    },
    storm(p, colours) {
        front(p, colours, 0.5, 0.6, 0.82);
        drawBolt(p, colours, 0.5, 0.58, 1);
        drawRain(p, colours, [0.25, 0.77], 0.7, 0.15);
    },
    wind(p, colours) {
        front(p, colours, 0.5, 0.52, 0.66);
        drawLines(p, colours.behind, [[0.1, 0.74, 0.65], [0.3, 0.92, 0.78], [0.18, 0.6, 0.91]]);
    },
};

/** kind: as in weather.js; time: in seconds, if it moves; colours: a palette. x, y, size: the square it is in */
export function drawSign(cr, {kind, day, time = 0}, x, y, size, colours) {
    cr.save();
    cr.translate(x, y);
    cr.scale(size, size);
    if (colours.cut) { // on its own first: nothing of what is under it may be cut
        cr.rectangle(0, 0, 1, 1);
        cr.clip();
        cr.pushGroup();
    }
    (SIGNS[kind] ?? SIGNS.cloudy)(new Pen(cr, 0, 0, 1, time), colours, day);
    if (colours.cut) {
        cr.popGroupToSource();
        cr.paint();
    }
    cr.restore();
}
