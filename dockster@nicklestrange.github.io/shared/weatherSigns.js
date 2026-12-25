// SPDX-License-Identifier: GPL-2.0-or-later
//
// The signs for the weather: a sun, a moon, clouds and what falls from them, drawn at any size in the colours of a palette.

import Cairo from 'cairo';

import {roundedBox} from './shapes.js';

const TURN = 2 * Math.PI;

/** Each colour from the top of a shape to its bottom. */
const FULL = {
    sun: [[255, 221, 87], [255, 158, 27]], moon: [[245, 240, 214], [207, 205, 232]], cloud: [[255, 255, 255], [190, 205, 226]],
    behind: [[198, 210, 229], [150, 167, 194]], water: [[122, 196, 255], [53, 132, 228]], ice: [[255, 255, 255], [186, 222, 255]],
    bolt: [[255, 225, 92], [255, 166, 0]],
};
/** For on something light. */
const PALE = {
    ...FULL, moon: [[122, 124, 176], [84, 86, 140]], cloud: [[176, 192, 214], [128, 148, 178]], behind: [[204, 214, 228], [168, 183, 205]],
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

function drawSun(cr, colours, x, y, r, rays) {
    fill(cr, colours.sun, y - r, y + r);
    cr.newPath();
    cr.arc(x, y, r, 0, TURN);
    cr.fill();
    if (!rays)
        return;
    cr.setLineWidth(r * 0.27);
    cr.setLineCap(Cairo.LineCap.ROUND);
    for (let i = 0; i < 8; i++) {
        const [dx, dy] = [Math.sin(i / 8 * TURN), Math.cos(i / 8 * TURN)];
        cr.moveTo(x + dx * r * 1.42, y + dy * r * 1.42);
        cr.lineTo(x + dx * r * 1.76, y + dy * r * 1.76);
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
function drawRain(cr, colours, at, top, length) {
    cr.setLineWidth(0.062);
    cr.setLineCap(Cairo.LineCap.ROUND);
    at.forEach((x, i) => {
        const y = top + (i % 2) * 0.05;
        cr.moveTo(x + length * 0.18, y);
        cr.lineTo(x - length * 0.18, y + length);
    });
    fill(cr, colours.water, top, top + length);
    cr.stroke();
}

function drawFlakes(cr, colours, at, y, r) {
    cr.setLineWidth(r * 0.42);
    cr.setLineCap(Cairo.LineCap.ROUND);
    at.forEach((x, i) => {
        const cy = y + (i % 2) * 0.09;
        for (let arm = 0; arm < 3; arm++) {
            const [dx, dy] = [Math.sin(arm / 6 * TURN) * r, Math.cos(arm / 6 * TURN) * r];
            cr.moveTo(x - dx, cy - dy);
            cr.lineTo(x + dx, cy + dy);
        }
    });
    fill(cr, colours.ice, y - r, y + r);
    cr.stroke();
}

function drawBolt(cr, colours, x, y, s) {
    cr.newPath();
    [[0.06, 0], [-0.13, 0.21], [-0.01, 0.21], [-0.07, 0.4], [0.14, 0.15], [0.02, 0.15], [0.1, 0]].forEach(([dx, dy]) => cr.lineTo(x + dx * s, y + dy * s));
    cr.closePath();
    fill(cr, colours.bolt, y, y + 0.4 * s);
    cr.fill();
}

function drawLines(cr, colour, lines) {
    cr.setLineWidth(0.075);
    cr.setLineCap(Cairo.LineCap.ROUND);
    for (const [from, to, y] of lines) {
        cr.moveTo(from, y);
        cr.lineTo(to, y);
    }
    fill(cr, colour, 0.3, 0.9);
    cr.stroke();
}

const drawSky = (cr, colours, day, x, y, r, rays) => day ? drawSun(cr, colours, x, y, r, rays) : drawMoon(cr, colours, x, y, r * 1.25);
const front = (cr, colours, x, y, w) => drawCloud(cr, colours.cloud, x, y, w, {cut: colours.cut});

/** Each on a square of 1 by 1. */
const SIGNS = {
    clear: (cr, colours, day) => day ? drawSun(cr, colours, 0.5, 0.5, 0.25, true) : drawMoon(cr, colours, 0.46, 0.52, 0.36),
    partly(cr, colours, day) {
        drawSky(cr, colours, day, 0.64, 0.36, 0.19, true);
        front(cr, colours, 0.44, 0.86, 0.74);
    },
    cloudy(cr, colours) {
        drawCloud(cr, colours.behind, 0.65, 0.62, 0.56);
        front(cr, colours, 0.44, 0.84, 0.76);
    },
    fog(cr, colours) {
        front(cr, colours, 0.5, 0.6, 0.76);
        drawLines(cr, colours.behind, [[0.16, 0.7, 0.74], [0.32, 0.86, 0.9]]);
    },
    showers(cr, colours, day) {
        drawSky(cr, colours, day, 0.66, 0.27, 0.16, true);
        front(cr, colours, 0.45, 0.66, 0.68);
        drawRain(cr, colours, [0.32, 0.56], 0.75, 0.17);
    },
    rain(cr, colours) {
        front(cr, colours, 0.5, 0.63, 0.82);
        drawRain(cr, colours, [0.27, 0.5, 0.73], 0.73, 0.18);
    },
    snow(cr, colours) {
        front(cr, colours, 0.5, 0.61, 0.8);
        drawFlakes(cr, colours, [0.26, 0.5, 0.74], 0.77, 0.075);
    },
    storm(cr, colours) {
        front(cr, colours, 0.5, 0.6, 0.82);
        drawBolt(cr, colours, 0.5, 0.58, 1);
        drawRain(cr, colours, [0.25, 0.77], 0.7, 0.15);
    },
    wind(cr, colours) {
        front(cr, colours, 0.5, 0.52, 0.66);
        drawLines(cr, colours.behind, [[0.1, 0.74, 0.65], [0.3, 0.92, 0.78], [0.18, 0.6, 0.91]]);
    },
};

/** kind: as in weather.js; colours: a palette. x, y, size: the square it is in */
export function drawSign(cr, {kind, day}, x, y, size, colours) {
    cr.save();
    cr.translate(x, y);
    cr.scale(size, size);
    if (colours.cut) { // on its own first: nothing of what is under it may be cut
        cr.rectangle(0, 0, 1, 1);
        cr.clip();
        cr.pushGroup();
    }
    (SIGNS[kind] ?? SIGNS.cloudy)(cr, colours, day);
    if (colours.cut) {
        cr.popGroupToSource();
        cr.paint();
    }
    cr.restore();
}
