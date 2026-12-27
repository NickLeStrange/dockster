// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the weather widget looks, in twenty ways (ten are in weatherScenes.js), for the dock and the settings window.
// Each shows a view (weather.js viewOf). Where there is no room beside each other, as on a dock at the side, things go
// under each other.

import Cairo from 'cairo';

import {isLight} from './colours.js';
import {Looks, Pen, write} from './pen.js';
import {roundedBox} from './shapes.js';
import {degrees} from './weather.js';
import {SCENES} from './weatherScenes.js';
import {drawSign, oneColour, palette} from './weatherSigns.js';
import {drawScene, shade, warmth} from './weatherSky.js';

const WHITE = [255, 255, 255], BLACK = [30, 30, 34], TURN = 2 * Math.PI;
const LIKE = '28°';

const paint = (cr, [r, g, b], alpha = 1) => cr.setSourceRGBA(r / 255, g / 255, b / 255, alpha);
const fits = (w, h) => w > h * 1.3; // beside each other
/** The signs that show on what ink shows on. */
const on = ink => palette(!isLight(ink));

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

// ---- Lines ----

/** A smooth line through the points, as the path. */
function through(cr, points) {
    const at = i => points[Math.min(Math.max(i, 0), points.length - 1)];
    cr.moveTo(...points[0]);
    // at each point it goes in the direction from the one before to the one after
    for (let i = 1; i < points.length; i++) {
        const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = [at(i - 2), at(i - 1), at(i), at(i + 1)];
        cr.curveTo(bx + (cx - ax) / 6, by + (cy - ay) / 6, cx - (dx - bx) / 6, cy - (dy - by) / 6, cx, cy);
    }
}

const HOURS = 12;

/** Each: how wide it is for its height, and how to draw it. ink: the colour for what is straight on the dock */
const OWN = {
    // ---- To go with the clocks and the meters ----
    plain: {
        aspect: 1.75,
        draw: (cr, w, h, view, ink) => drawPair(cr, view, [w * 0.02, h * 0.06, w * 0.96, h * 0.88], on(ink), ink,
            {big: 0.92, text: 0.5}),
    },
    card: {
        aspect: 1.75,
        draw(cr, w, h, view) {
            const wide = fits(w, h);
            const [x, y, cw, ch] = wide
                ? [w * 0.02, h * 0.1, w * 0.96, h * 0.8]
                : [w * 0.06, h * 0.06, w * 0.88, h * 0.88];
            roundedBox(cr, x, y, cw, ch, h * 0.17);
            paint(cr, WHITE);
            cr.fill();
            drawPair(cr, view, [x + cw * 0.05, y + ch * 0.06, cw * 0.88, ch * 0.88], palette(true), BLACK,
                {big: 0.94, text: 0.5});
        },
    },
    /** As the meters' ring: how far the temperature is between the day's lowest and highest. */
    ring: {
        aspect: 1,
        draw(cr, w, h, view, ink) {
            const r = h * 0.39;
            const [x, y] = [w / 2, h * 0.47];
            const from = Math.PI * 0.75;
            const turn = Math.PI * 1.5;
            const part = view.high > view.low
                ? Math.min(1, Math.max(0, (view.value - view.low) / (view.high - view.low)))
                : 0;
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
            const text = wide
                ? [sw * 0.06, sh * 0.42, sw * 0.44, sh * 0.44]
                : [sw * 0.1, sh * 0.6, sw * 0.8, sh * 0.32];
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
            const wide = fits(w, h);
            const [x, y, gw, gh] = [w * 0.03, h * 0.2, w * 0.94, h * 0.7];
            const over = gw * 0.35 * new Pen(cr, 0, 0, 1, view.time).sway(5);
            roundedBox(cr, x, y, gw, gh, h * 0.2);
            const sheen = new Cairo.LinearGradient(x + over, y, x + over + gw * 0.5, y + gh);
            const tint = warmth(view.celsius).map(c => c / 255);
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
                write(cr, `${degrees(view.high)}  ${degrees(view.low)}`, w * 0.49, h * 0.67, w * 0.42, h * 0.14, ink,
                    {like: '28°  28°', alpha: 0.75});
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
            const colours = up
                ? [[255, 120, 70], [255, 200, 60], [255, 120, 70]]
                : [[110, 110, 220], [180, 180, 255], [110, 110, 220]];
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
            drawSign(cr, {kind: 'clear', day: up, time: view.time}, sx - size / 2, sy - size / 2, size, on(ink));
            write(cr, view.temp, x - w * 0.2, h * 0.39, w * 0.4, h * 0.28, ink, {like: LIKE});
            write(cr, `↑${degrees(view.high)}  ↓${degrees(view.low)}`, w * 0.1, h * 0.79, w * 0.8, h * 0.16, ink,
                {like: '↑28°  ↓28°', alpha: 0.8});
        },
    },
    /** The temperature in the next twelve hours. */
    curve: {
        aspect: 1.75,
        draw(cr, w, h, view, ink) {
            const [x, y, cw, ch] = [w * 0.02, h * 0.06, w * 0.96, h * 0.88];
            const hours = view.hours.slice(0, HOURS + 1);
            roundedBox(cr, x, y, cw, ch, h * 0.16);
            paint(cr, ink, 0.12);
            cr.fillPreserve();
            cr.save();
            cr.clip();
            if (hours.length > 1) {
                const values = hours.map(({value}) => value);
                const low = Math.min(...values);
                const room = Math.max(3, Math.max(...values) - low);
                const points = values.map((value, i) =>
                    [x + cw * i / (values.length - 1), y + ch * (0.86 - (value - low) / room * 0.34)]);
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
        draw: (cr, w, h, view, ink) => drawPair(cr, view, [w * 0.06, h * 0.1, w * 0.88, h * 0.8], oneColour(ink), ink,
            {big: 0.72, text: 0.36}),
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
            const count = fits(w, h) ? 3 : 1;
            const days = view.days.slice(0, count);
            const each = w * 0.98 / count;
            roundedBox(cr, w * 0.01, h * 0.05, w * 0.98, h * 0.9, h * 0.16);
            shade(cr, [0, 0, 0, h], view.day ? [[53, 132, 228], [26, 95, 180]] : [[61, 56, 70], [36, 31, 49]]);
            cr.fill();
            for (let i = 0; i < count; i++) {
                const {kind, high, short: name = ''} = days[i] ?? view, x = w * 0.01 + each * i;
                write(cr, name, x + each * 0.1, h * 0.13, each * 0.8, h * 0.16, WHITE, {like: 'Wed', alpha: 0.85});
                drawSign(cr, {kind, day: i > 0 || view.day, time: view.time}, x + each / 2 - h * 0.21, h * 0.29,
                    h * 0.42, palette(false));
                write(cr, i ? degrees(high) : view.temp, x + each * 0.1, h * 0.71, each * 0.8, h * 0.18, WHITE,
                    {like: LIKE});
            }
        },
    },
};

/** The older ones draw with Cairo itself, in all of the room there is. */
class WeatherLooks extends Looks {
    draw(cr, w, h, name, data, ink, time = 0) {
        const view = {...data, time};
        if (!(name in OWN))
            super.draw(cr, w, h, name, view, ink, time);
        else
            this.get(name).draw(cr, w, h, view, ink);
    }
}

export const WEATHER = new WeatherLooks({...OWN, ...SCENES}).rocking({
    balloon: {up: 0.035, over: 0.02, seconds: 4.4}, friend: {turn: 0.008, up: 0.012, seconds: 3},
});
