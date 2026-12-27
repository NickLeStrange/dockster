// SPDX-License-Identifier: GPL-2.0-or-later
//
// The sky as it is, and the colours of the temperature: for the weather widget's looks and its panel.

import Cairo from 'cairo';

import {mix} from './colours.js';
import {roundedBox} from './shapes.js';
import {Pen} from './pen.js';
import {drawCloud, drawSign, palette} from './weatherSigns.js';

const WHITE = [255, 255, 255], TURN = 2 * Math.PI;

const paint = (cr, [r, g, b], alpha = 1) => cr.setSourceRGBA(r / 255, g / 255, b / 255, alpha);

/** From (x0, y0) to (x1, y1), as the colour to paint with. */
export function shade(cr, [x0, y0, x1, y1], colours, alpha = 1) {
    const gradient = new Cairo.LinearGradient(x0, y0, x1, y1);
    colours.forEach(([r, g, b], i) => gradient.addColorStopRGBA(i / (colours.length - 1), r / 255, g / 255,
        b / 255, alpha));
    cr.setSource(gradient);
}

/** From freezing to hot: [°C, colour]. */
const WARMTH = [
    [-10, [120, 110, 240]], [0, [64, 140, 255]], [10, [38, 190, 210]], [18, [82, 200, 110]], [25, [250, 196, 40]],
    [31, [255, 130, 40]], [38, [235, 50, 50]],
];

/** The colour of a temperature in °C. */
export function warmth(celsius) {
    if (!Number.isFinite(celsius))
        return [150, 160, 175];
    const above = WARMTH.findIndex(([at]) => celsius < at);
    if (above <= 0)
        return above ? WARMTH.at(-1)[1] : WARMTH[0][1];
    const [[from, cold], [to, warm]] = WARMTH.slice(above - 1);
    return mix(cold, warm, (celsius - from) / (to - from));
}

const SKIES = {
    clear: [[28, 113, 216], [98, 176, 246]], partly: [[45, 120, 205], [140, 190, 235]],
    cloudy: [[92, 112, 138], [158, 174, 192]],
    fog: [[128, 140, 152], [188, 196, 204]], showers: [[62, 104, 158], [134, 164, 196]],
    rain: [[52, 72, 104], [98, 122, 152]],
    snow: [[116, 144, 184], [200, 216, 234]], storm: [[38, 38, 66], [88, 84, 122]],
    wind: [[74, 118, 150], [150, 186, 200]],
};
const NIGHT = [[14, 18, 48], [48, 52, 104]], DUSK = [[72, 62, 130], [250, 146, 92]];
const STARS = [[0.12, 0.2], [0.3, 0.12], [0.46, 0.3], [0.22, 0.46], [0.6, 0.14], [0.86, 0.5], [0.95, 0.16]];

/** Its colours now: warmer near sunrise and sunset, dark at night. */
function skyOf({kind, day, sun}) {
    const own = SKIES[kind] ?? SKIES.cloudy;
    if (!day)
        return own.map((c, i) => mix(NIGHT[i], c, ['clear', 'partly'].includes(kind) ? 0 : 0.28));
    const near = sun?.up ? Math.max(0, 1 - Math.min(sun.way, 1 - sun.way) / 0.09) : 0;
    return own.map((c, i) => mix(c, DUSK[i], near * (['clear', 'partly'].includes(kind) ? 0.85 : 0.4)));
}

/** A picture of the sky as it is, in the whole box: also behind the top of the forecast (weatherPanel.js). */
export function drawScene(cr, w, h, view, radius) {
    const {kind, day, time = 0} = view;
    const p = new Pen(cr, 0, 0, 1, time);
    const grey = !['clear', 'partly', 'showers'].includes(kind);
    cr.save();
    roundedBox(cr, 0, 0, w, h, radius);
    cr.clip();
    shade(cr, [0, 0, 0, h], skyOf(view));
    cr.paint();
    if (!day && !grey) {
        for (const [i, [sx, sy]] of STARS.entries()) {
            cr.newPath();
            cr.arc(w * sx, h * sy, h * (0.013 + i % 3 * 0.006), 0, TURN);
            paint(cr, WHITE, 0.85 * p.pulse(2.7, i * 0.38, 0.25));
            cr.fill();
        }
    }
    const [x, y, r] = [w - h * 0.36, h * 0.35, h * 0.2];
    if (!grey) {
        const glow = new Cairo.RadialGradient(x, y, r * 0.5, x, y, h * (0.75 + 0.13 * p.sway(3.4)));
        const colour = day ? [1, 0.93, 0.65] : [0.8, 0.82, 1];
        glow.addColorStopRGBA(0, ...colour, day ? 0.6 : 0.3);
        glow.addColorStopRGBA(1, ...colour, 0);
        cr.setSource(glow);
        cr.paint();
        if (day) {
            cr.newPath();
            cr.arc(x, y, r, 0, TURN);
            shade(cr, [x, y - r, x, y + r], [[255, 244, 190], [255, 205, 84]]);
            cr.fill();
        } else {
            drawSign(cr, {kind: 'clear', day, time}, x - r * 1.35, y - r * 1.35, r * 2.7, palette(false));
        }
    }
    const cloud = day ? [[255, 255, 255], [214, 226, 240]] : [[126, 134, 176], [78, 86, 130]];
    const dark = [[176, 188, 206], [122, 136, 160]];
    if (kind === 'partly' || kind === 'showers')
        drawCloud(cr, cloud, w - h * (0.42 + 0.2 * p.sway(9)), h * 0.72, h * 0.66, {alpha: 0.95});
    if (grey && kind !== 'fog') {
        const own = ['rain', 'storm'].includes(kind) ? dark : cloud;
        drawCloud(cr, own, w - h * (0.16 - 0.12 * p.sway(11)), h * 0.4, h * 0.6, {alpha: 0.6});
        drawCloud(cr, own, w - h * (0.44 + 0.16 * p.sway(8)), h * 0.57, h * 0.72, {alpha: 0.92});
    }
    if (kind === 'fog') {
        for (const [at, alpha] of [[0.18, 0.35], [0.4, 0.5], [0.62, 0.35], [0.84, 0.5]]) {
            roundedBox(cr, w * (at * 0.3 - 0.05 + 0.1 * p.sway(6, at)), h * at - h * 0.045, w * 0.95, h * 0.09,
                h * 0.045);
            paint(cr, WHITE, alpha);
            cr.fill();
        }
    }
    drawFalling(p, w, h, kind);
    cr.restore();
}

function drawFalling(p, w, h, kind) {
    const {cr} = p, wet = ['rain', 'showers', 'storm'].includes(kind);
    if (!wet && kind !== 'snow')
        return;
    for (let i = 0, count = Math.round(w / h * 9); i < count; i++) {
        // Spread evenly, but not in rows; or on the way down from the top.
        const x = w * ((i * 0.381966) % 1), y = h * (p.time
            ? -0.1 + 1.2 * p.goes(wet ? 0.9 : 4.5, i * 0.617)
            : 0.5 + (i * 0.617) % 0.46);
        cr.newPath();
        if (wet) {
            cr.setLineWidth(h * 0.022);
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.moveTo(x, y);
            cr.lineTo(x - h * 0.03, y + h * 0.12);
            paint(cr, [190, 222, 255], 0.75);
            cr.stroke();
        } else {
            cr.arc(x + h * 0.04 * p.sway(3, i * 0.3), y, h * (0.02 + i % 3 * 0.007), 0, TURN);
            paint(cr, WHITE, 0.9);
            cr.fill();
        }
    }
    if (kind === 'storm') {
        cr.newPath();
        [[0.62, 0.5], [0.46, 0.78], [0.56, 0.78], [0.5, 1], [0.72, 0.7], [0.61, 0.7],
            [0.7, 0.5]].forEach(([dx, dy]) => cr.lineTo(w - h * (1.12 - dx), h * dy));
        cr.closePath();
        paint(cr, [255, 222, 90], p.time && !p.now(2.6, 0.12) && !p.now(2.6, 0.3, -0.1) ? 0.12 : 1);
        cr.fill();
    }
}
