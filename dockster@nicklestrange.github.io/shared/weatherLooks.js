// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the weather widget looks, in ten ways: drawings as in faces.js, for the dock and the settings window. Each shows a
// view (weather.js viewOf). Where there is no room beside each other, as on a dock at the side, things go under each other.

import Cairo from 'cairo';

import {isLight, mix} from './colours.js';
import {write} from './faces.js';
import {roundedBox} from './shapes.js';
import {degrees} from './weather.js';
import {drawCloud, drawSign, oneColour, palette} from './weatherSigns.js';

const WHITE = [255, 255, 255], BLACK = [30, 30, 34], TURN = 2 * Math.PI;
const LIKE = '28°';

const paint = (cr, [r, g, b], alpha = 1) => cr.setSourceRGBA(r / 255, g / 255, b / 255, alpha);
const fits = (w, h) => w > h * 1.3; // beside each other
/** The signs that show on what ink shows on. */
const on = ink => palette(!isLight(ink));

function shade(cr, [x0, y0, x1, y1], colours, alpha = 1) {
    const gradient = new Cairo.LinearGradient(x0, y0, x1, y1);
    colours.forEach(([r, g, b], i) => gradient.addColorStopRGBA(i / (colours.length - 1), r / 255, g / 255, b / 255, alpha));
    cr.setSource(gradient);
}

/** From freezing to hot: [°C, colour]. */
const WARMTH = [
    [-10, [120, 110, 240]], [0, [64, 140, 255]], [10, [38, 190, 210]], [18, [82, 200, 110]], [25, [250, 196, 40]], [31, [255, 130, 40]], [38, [235, 50, 50]],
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

/** The sign and the temperature, beside or under each other in a box. big: how large the sign is, of the height */
function drawPair(cr, view, [x, y, w, h], colours, ink, {big = 0.8, text = 0.42, weight = 700} = {}) {
    if (fits(w, h)) {
        const size = h * big, room = w - size - h * 0.06;
        drawSign(cr, view, x, y + (h - size) / 2, size, colours);
        write(cr, view.temp, x + size + h * 0.06, y + h * (1 - text) / 2, room, h * text, ink, {like: LIKE, weight});
    } else {
        const size = h * 0.62;
        drawSign(cr, view, x + (w - size) / 2, y, size, colours);
        write(cr, view.temp, x, y + h * 0.67, w, h * 0.31, ink, {like: LIKE, weight});
    }
}

// ---- The sky ----

const SKIES = {
    clear: [[28, 113, 216], [98, 176, 246]], partly: [[45, 120, 205], [140, 190, 235]], cloudy: [[92, 112, 138], [158, 174, 192]],
    fog: [[128, 140, 152], [188, 196, 204]], showers: [[62, 104, 158], [134, 164, 196]], rain: [[52, 72, 104], [98, 122, 152]],
    snow: [[116, 144, 184], [200, 216, 234]], storm: [[38, 38, 66], [88, 84, 122]], wind: [[74, 118, 150], [150, 186, 200]],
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
    const {kind, day} = view, grey = !['clear', 'partly', 'showers'].includes(kind);
    cr.save();
    roundedBox(cr, 0, 0, w, h, radius);
    cr.clip();
    shade(cr, [0, 0, 0, h], skyOf(view));
    cr.paint();
    if (!day && !grey) {
        for (const [i, [sx, sy]] of STARS.entries()) {
            cr.newPath();
            cr.arc(w * sx, h * sy, h * (0.013 + i % 3 * 0.006), 0, TURN);
            paint(cr, WHITE, 0.85);
            cr.fill();
        }
    }
    const [x, y, r] = [w - h * 0.36, h * 0.35, h * 0.2];
    if (!grey) {
        const glow = new Cairo.RadialGradient(x, y, r * 0.5, x, y, h * 0.75), colour = day ? [1, 0.93, 0.65] : [0.8, 0.82, 1];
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
            drawSign(cr, {kind: 'clear', day}, x - r * 1.35, y - r * 1.35, r * 2.7, palette(false));
        }
    }
    const cloud = day ? [[255, 255, 255], [214, 226, 240]] : [[126, 134, 176], [78, 86, 130]], dark = [[176, 188, 206], [122, 136, 160]];
    if (kind === 'partly' || kind === 'showers')
        drawCloud(cr, cloud, w - h * 0.42, h * 0.72, h * 0.66, {alpha: 0.95});
    if (grey && kind !== 'fog') {
        const own = ['rain', 'storm'].includes(kind) ? dark : cloud;
        drawCloud(cr, own, w - h * 0.16, h * 0.4, h * 0.6, {alpha: 0.6});
        drawCloud(cr, own, w - h * 0.44, h * 0.57, h * 0.72, {alpha: 0.92});
    }
    if (kind === 'fog') {
        for (const [at, alpha] of [[0.18, 0.35], [0.4, 0.5], [0.62, 0.35], [0.84, 0.5]]) {
            roundedBox(cr, w * (at * 0.3 - 0.05), h * at - h * 0.045, w * 0.95, h * 0.09, h * 0.045);
            paint(cr, WHITE, alpha);
            cr.fill();
        }
    }
    drawFalling(cr, w, h, kind);
    cr.restore();
}

function drawFalling(cr, w, h, kind) {
    const wet = ['rain', 'showers', 'storm'].includes(kind);
    if (!wet && kind !== 'snow')
        return;
    for (let i = 0, count = Math.round(w / h * 9); i < count; i++) {
        const x = w * ((i * 0.381966) % 1), y = h * (0.5 + (i * 0.617) % 0.46); // (spread evenly, but not in rows)
        cr.newPath();
        if (wet) {
            cr.setLineWidth(h * 0.022);
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.moveTo(x, y);
            cr.lineTo(x - h * 0.03, y + h * 0.12);
            paint(cr, [190, 222, 255], 0.75);
            cr.stroke();
        } else {
            cr.arc(x, y, h * (0.02 + i % 3 * 0.007), 0, TURN);
            paint(cr, WHITE, 0.9);
            cr.fill();
        }
    }
    if (kind === 'storm') {
        cr.newPath();
        [[0.62, 0.5], [0.46, 0.78], [0.56, 0.78], [0.5, 1], [0.72, 0.7], [0.61, 0.7], [0.7, 0.5]].forEach(([dx, dy]) => cr.lineTo(w - h * (1.12 - dx), h * dy));
        cr.closePath();
        paint(cr, [255, 222, 90]);
        cr.fill();
    }
}

// ---- Lines ----

/** A smooth line through the points, as the path. */
function through(cr, points) {
    const at = i => points[Math.min(Math.max(i, 0), points.length - 1)];
    cr.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) { // at each point it goes in the direction from the one before to the one after
        const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = [at(i - 2), at(i - 1), at(i), at(i + 1)];
        cr.curveTo(bx + (cx - ax) / 6, by + (cy - ay) / 6, cx - (dx - bx) / 6, cy - (dy - by) / 6, cx, cy);
    }
}

const HOURS = 12;

/** Each: how wide it is for its height, and how to draw it. ink: the colour for what is straight on the dock */
const LOOKS = {
    // ---- To go with the clocks and the meters ----
    plain: {
        aspect: 1.75,
        draw: (cr, w, h, view, ink) => drawPair(cr, view, [w * 0.02, h * 0.06, w * 0.96, h * 0.88], on(ink), ink, {big: 0.92, text: 0.5}),
    },
    card: {
        aspect: 1.75,
        draw(cr, w, h, view) {
            const wide = fits(w, h), [x, y, cw, ch] = wide ? [w * 0.02, h * 0.1, w * 0.96, h * 0.8] : [w * 0.06, h * 0.06, w * 0.88, h * 0.88];
            roundedBox(cr, x, y, cw, ch, h * 0.17);
            paint(cr, WHITE);
            cr.fill();
            drawPair(cr, view, [x + cw * 0.05, y + ch * 0.06, cw * 0.88, ch * 0.88], palette(true), BLACK, {big: 0.94, text: 0.5});
        },
    },
    /** As the meters' ring: how far the temperature is between the day's lowest and highest. */
    ring: {
        aspect: 1,
        draw(cr, w, h, view, ink) {
            const r = h * 0.39, [x, y] = [w / 2, h * 0.47], from = Math.PI * 0.75, turn = Math.PI * 1.5;
            const part = view.high > view.low ? Math.min(1, Math.max(0, (view.value - view.low) / (view.high - view.low))) : 0;
            cr.setLineWidth(h * 0.085);
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.newPath();
            cr.arc(x, y, r, from, from + turn);
            paint(cr, ink, 0.2);
            cr.stroke();
            if (Number.isFinite(view.value)) {
                cr.arc(x, y, r, from, from + Math.max(0.02, part) * turn);
                paint(cr, warmth(view.celsius));
                cr.stroke();
            }
            write(cr, view.temp, x - r * 0.68, y - r * 0.5, r * 1.36, r * 0.78, ink, {like: LIKE});
            drawSign(cr, view, x - h * 0.17, h * 0.63, h * 0.34, on(ink));
        },
    },

    // ---- Modern ----
    /** The sky as it is now. */
    sky: {
        aspect: 1.75,
        draw(cr, w, h, view) {
            const [x, y, sw, sh] = [w * 0.02, h * 0.06, w * 0.96, h * 0.88], wide = fits(w, h);
            cr.save();
            cr.translate(x, y);
            drawScene(cr, sw, sh, view, h * 0.2);
            const text = wide ? [sw * 0.06, sh * 0.42, sw * 0.44, sh * 0.44] : [sw * 0.1, sh * 0.6, sw * 0.8, sh * 0.32];
            const [tx, ty, tw, th] = text;
            write(cr, view.temp, tx + h * 0.012, ty + h * 0.02, tw, th, [10, 20, 50], {like: LIKE, alpha: 0.4});
            write(cr, view.temp, tx, ty, tw, th, WHITE, {like: LIKE});
            cr.restore();
        },
    },
    /** A pane of glass, with the sign larger than the pane. */
    glass: {
        aspect: 1.9,
        draw(cr, w, h, view, ink) {
            const wide = fits(w, h), [x, y, gw, gh] = [w * 0.03, h * 0.2, w * 0.94, h * 0.7];
            roundedBox(cr, x, y, gw, gh, h * 0.2);
            const sheen = new Cairo.LinearGradient(x, y, x + gw * 0.5, y + gh), tint = warmth(view.celsius).map(c => c / 255);
            sheen.addColorStopRGBA(0, ...ink.map(c => c / 255), 0.3);
            sheen.addColorStopRGBA(0.55, ...ink.map(c => c / 255), 0.1);
            sheen.addColorStopRGBA(1, ...tint, 0.38);
            cr.setSource(sheen);
            cr.fillPreserve();
            cr.setLineWidth(Math.max(1, h * 0.022));
            paint(cr, ink, 0.38);
            cr.stroke();
            if (wide) {
                drawSign(cr, view, x - w * 0.005, h * 0.02, h * 0.86, on(ink));
                write(cr, view.temp, w * 0.49, h * 0.3, w * 0.42, h * 0.32, ink, {like: LIKE, weight: 400});
                write(cr, `${degrees(view.high)}  ${degrees(view.low)}`, w * 0.49, h * 0.67, w * 0.42, h * 0.14, ink, {like: '28°  28°', alpha: 0.75});
            } else {
                drawSign(cr, view, w * 0.18, 0, h * 0.64, on(ink));
                write(cr, view.temp, w * 0.12, h * 0.59, w * 0.76, h * 0.26, ink, {like: LIKE, weight: 400});
            }
        },
    },
    /** The sun on its way from where it rises to where it sets; at night the moon. */
    sunpath: {
        aspect: 1.75,
        draw(cr, w, h, view, ink) {
            const wide = fits(w, h), {up, way} = view.sun ?? {up: view.day, way: 0.5};
            const [x, base, rx, ry] = [w / 2, h * 0.72, w * (wide ? 0.4 : 0.38), h * 0.52];
            const at = part => [x - Math.cos(part * Math.PI) * rx, base - Math.sin(part * Math.PI) * ry];
            const arc = (from, to) => {
                cr.newPath();
                for (let i = 0; i <= 30; i++)
                    cr.lineTo(...at(from + (to - from) * i / 30));
            };
            const colours = up ? [[255, 120, 70], [255, 200, 60], [255, 120, 70]] : [[110, 110, 220], [180, 180, 255], [110, 110, 220]];
            arc(0, 1);
            cr.setLineCap(Cairo.LineCap.ROUND);
            cr.setLineWidth(h * 0.045);
            paint(cr, ink, 0.22);
            cr.stroke();
            arc(0, way);
            shade(cr, [x - rx, 0, x + rx, 0], colours);
            cr.stroke();
            cr.setLineWidth(h * 0.03);
            cr.moveTo(w * 0.03, base);
            cr.lineTo(w * 0.97, base);
            paint(cr, ink, 0.35);
            cr.stroke();
            const [sx, sy] = at(way), size = h * 0.4;
            drawSign(cr, {kind: 'clear', day: up}, sx - size / 2, sy - size / 2, size, on(ink));
            write(cr, view.temp, x - w * 0.2, h * 0.39, w * 0.4, h * 0.28, ink, {like: LIKE});
            write(cr, `↑${degrees(view.high)}  ↓${degrees(view.low)}`, w * 0.1, h * 0.79, w * 0.8, h * 0.16, ink, {like: '↑28°  ↓28°', alpha: 0.8});
        },
    },
    /** The temperature in the next twelve hours. */
    curve: {
        aspect: 1.75,
        draw(cr, w, h, view, ink) {
            const [x, y, cw, ch] = [w * 0.02, h * 0.06, w * 0.96, h * 0.88], hours = view.hours.slice(0, HOURS + 1);
            roundedBox(cr, x, y, cw, ch, h * 0.16);
            paint(cr, ink, 0.12);
            cr.fillPreserve();
            cr.save();
            cr.clip();
            if (hours.length > 1) {
                const values = hours.map(({value}) => value), low = Math.min(...values), room = Math.max(3, Math.max(...values) - low);
                const points = values.map((value, i) => [x + cw * i / (values.length - 1), y + ch * (0.86 - (value - low) / room * 0.34)]);
                const colours = hours.map(({celsius}) => warmth(celsius));
                cr.newPath();
                through(cr, points);
                cr.lineTo(x + cw, y + ch);
                cr.lineTo(x, y + ch);
                cr.closePath();
                shade(cr, [x, 0, x + cw, 0], colours, 0.42);
                cr.fill();
                through(cr, points);
                cr.setLineWidth(h * 0.055);
                shade(cr, [x, 0, x + cw, 0], colours);
                cr.stroke();
            }
            cr.restore();
            if (fits(w, h)) {
                write(cr, view.temp, x + cw * 0.06, y + ch * 0.1, cw * 0.4, ch * 0.33, ink, {like: LIKE});
                drawSign(cr, view, x + cw - ch * 0.58, y + ch * 0.02, ch * 0.5, on(ink));
            } else {
                write(cr, view.temp, x + cw * 0.12, y + ch * 0.1, cw * 0.76, ch * 0.34, ink, {like: LIKE});
            }
        },
    },

    // ---- GNOME's own style ----
    /** As in the top bar. */
    gnome: {
        aspect: 1.75,
        draw: (cr, w, h, view, ink) => drawPair(cr, view, [w * 0.06, h * 0.1, w * 0.88, h * 0.8], oneColour(ink), ink, {big: 0.72, text: 0.36}),
    },
    /** As a button in the top bar that is in use. */
    pill: {
        aspect: 1.9,
        draw(cr, w, h, view, ink) {
            const wide = fits(w, h), [y, ph] = wide ? [h * 0.18, h * 0.64] : [h * 0.03, h * 0.94];
            roundedBox(cr, w * 0.02, y, w * 0.96, ph, Math.min(w * 0.48, ph / 2) * (wide ? 1 : 0.7));
            paint(cr, ink, 0.17);
            cr.fill();
            const box = wide ? [w * 0.13, y, w * 0.74, ph] : [w * 0.14, y + ph * 0.09, w * 0.72, ph * 0.82];
            drawPair(cr, view, box, oneColour(ink), ink, {big: 0.8, text: 0.45});
        },
    },
    /** Three days, as in GNOME's Weather app. */
    days: {
        aspect: 2.3,
        draw(cr, w, h, view) {
            const count = fits(w, h) ? 3 : 1, days = view.days.slice(0, count), each = w * 0.98 / count;
            roundedBox(cr, w * 0.01, h * 0.05, w * 0.98, h * 0.9, h * 0.16);
            shade(cr, [0, 0, 0, h], view.day ? [[53, 132, 228], [26, 95, 180]] : [[61, 56, 70], [36, 31, 49]]);
            cr.fill();
            for (let i = 0; i < count; i++) {
                const {kind, high, short: name = ''} = days[i] ?? view, x = w * 0.01 + each * i;
                write(cr, name, x + each * 0.1, h * 0.13, each * 0.8, h * 0.16, WHITE, {like: 'Wed', alpha: 0.85});
                drawSign(cr, {kind, day: i > 0 || view.day}, x + each / 2 - h * 0.21, h * 0.29, h * 0.42, palette(false));
                write(cr, i ? degrees(high) : view.temp, x + each * 0.1, h * 0.71, each * 0.8, h * 0.18, WHITE, {like: LIKE});
            }
        },
    },
};


export const weatherLook = name => LOOKS[name] ?? LOOKS.plain;
