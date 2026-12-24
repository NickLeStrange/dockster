// SPDX-License-Identifier: GPL-2.0-or-later
//
// How the calendar, the clocks and the meters look: each a drawing in the size asked for, so it is sharp at any size.
// The dock (widgets.js, meters.js) and the settings window (prefs.js) both use these, so nothing of either is in here.
//
// ink: the colour of what is straight on the dock, [r, g, b]: light on a dark dock, dark on a light one.

import Cairo from 'cairo';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';

import {roundedBox} from './shapes.js';

const WHITE = [255, 255, 255], BLACK = [30, 30, 34], RED = [224, 27, 36];

function colour(cr, [r, g, b], alpha = 1) {
    cr.setSourceRGBA(r / 255, g / 255, b / 255, alpha);
}

/** Text as large as fits in the box, in its middle. like: a text to go by for the size, so that it stays the same. */
export function write(cr, text, x, y, w, h, ink, {alpha = 1, weight = 700, like = text} = {}) {
    const layout = PangoCairo.create_layout(cr);
    const font = Pango.FontDescription.from_string('Sans');
    font.set_weight(weight);
    font.set_absolute_size(100 * Pango.SCALE);
    layout.set_font_description(font);
    layout.set_text(like, -1);
    const [room] = layout.get_pixel_extents();
    layout.set_text(text, -1);
    const [own] = layout.get_pixel_extents();
    if (!room.width || !own.width)
        return;
    const scale = Math.min(w / Math.max(room.width, own.width), h / Math.max(room.height, own.height));
    cr.save();
    cr.translate(x + (w - own.width * scale) / 2 - own.x * scale, y + (h - own.height * scale) / 2 - own.y * scale);
    cr.scale(scale, scale);
    colour(cr, ink, alpha);
    PangoCairo.show_layout(cr, layout);
    cr.restore();
}

// ---- Calendar ----

/** A page of a calendar. text: as dates.js pageText() gives it. */
export function drawCalendar(cr, w, h, {head, body, foot, lines}) {
    const m = h * 0.06, r = h * 0.16, top = h * 0.29;
    const [x, y, pw, ph] = [m, m, w - 2 * m, h - 2 * m];
    roundedBox(cr, x, y, pw, ph, r);
    colour(cr, WHITE);
    cr.fillPreserve();
    cr.save();
    cr.clip();
    cr.rectangle(x, y, pw, top);
    colour(cr, RED);
    cr.fill();
    cr.restore();
    const line = (text, from, height, ink, options) =>
        write(cr, text, x + pw * 0.09, y + from, pw * 0.82, height, ink, options);
    if (head) {
        line(head, top * 0.2, top * 0.6, WHITE);
    } else {
        // The rings it hangs from.
        for (const at of [0.3, 0.7]) {
            cr.newPath();
            cr.arc(x + pw * at, y + top / 2, top * 0.17, 0, 2 * Math.PI);
            colour(cr, WHITE, 0.9);
            cr.fill();
        }
    }
    const room = ph - top;
    if (lines?.length > 1) {
        lines.forEach((text, i) => line(text, top + room * (0.13 + i * 0.41), room * 0.32, BLACK));
    } else if (lines) {
        line(lines[0], top + room * 0.24, room * 0.52, BLACK);
    } else if (foot) {
        line(body, top + room * 0.1, room * 0.46, BLACK, {like: '28'});
        line(foot, top + room * 0.67, room * 0.21, BLACK, {alpha: 0.75});
    } else {
        line(body, top + room * 0.16, room * 0.68, BLACK, {like: '28'});
    }
}

// ---- Digital clocks ----

/** Hours and minutes with AM or PM small beside them. */
function writeTime(cr, x, y, w, h, {hours, minutes, half}, ink, options) {
    const side = half ? w * 0.26 : 0;
    write(cr, `${hours}:${minutes}`, x, y, w - side, h, ink, {like: '08:08', ...options});
    if (half)
        write(cr, half, x + w - side * 0.86, y + h * 0.32, side * 0.86, h * 0.36, ink, {alpha: 0.75, like: 'PM'});
}

const SEGMENTS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];

/** A digit of an old digital watch. */
function drawSegments(cr, digit, x, y, w, h, ink) {
    const t = h * 0.13, half = h / 2, gap = t * 0.18;
    const flat = at => [x + t / 2 + gap, at, w - t - 2 * gap, 0];
    const tall = (at, from) => [at, from + t / 2 + gap, 0, half - t - 2 * gap + t / 2];
    const lines = {
        a: flat(y + t / 2), g: flat(y + half), d: flat(y + h - t / 2),
        f: tall(x + t / 2, y), b: tall(x + w - t / 2, y),
        e: tall(x + t / 2, y + half - t / 2), c: tall(x + w - t / 2, y + half - t / 2),
    };
    cr.setLineWidth(t);
    cr.setLineCap(Cairo.LineCap.BUTT);
    for (const [name, [lx, ly, dx, dy]] of Object.entries(lines)) {
        colour(cr, ink, SEGMENTS[digit]?.includes(name) ? 1 : 0.08);
        cr.moveTo(lx, ly);
        cr.relLineTo(dx, dy);
        cr.stroke();
    }
}

/** Each: how wide it is for its height, and how to draw it. */
export const DIGITAL = {
    plain: {
        aspect: 1.75,
        draw: (cr, w, h, time, ink) => writeTime(cr, w * 0.04, h * 0.26, w * 0.92, h * 0.48, time, ink),
    },
    card: {
        aspect: 1.75,
        draw(cr, w, h, time) {
            roundedBox(cr, w * 0.02, h * 0.12, w * 0.96, h * 0.76, h * 0.17);
            colour(cr, WHITE);
            cr.fill();
            writeTime(cr, w * 0.1, h * 0.3, w * 0.8, h * 0.4, time, BLACK);
        },
    },
    stacked: {
        aspect: 1,
        draw(cr, w, h, {hours, minutes, half}, ink) {
            const width = half ? w * 0.66 : w * 0.84, x = half ? w * 0.02 : w * 0.08;
            write(cr, hours, x, h * 0.08, width, h * 0.39, ink, {weight: 800, like: '08'});
            write(cr, minutes, x, h * 0.54, width, h * 0.39, ink, {weight: 300, like: '08', alpha: 0.9});
            if (half)
                write(cr, half, w * 0.7, h * 0.74, w * 0.28, h * 0.19, ink, {alpha: 0.75, like: 'PM'});
        },
    },
    /** As on a taskbar: the date under it. */
    date: {
        aspect: 1.75,
        draw(cr, w, h, time, ink) {
            writeTime(cr, w * 0.1, h * 0.13, w * 0.8, h * 0.36, time, ink);
            write(cr, time.date ?? '', w * 0.04, h * 0.6, w * 0.92, h * 0.25, ink, {like: '08/08/2028', alpha: 0.9});
        },
    },
    flip: {
        aspect: 1.75,
        draw(cr, w, h, {hours, minutes, half}) {
            const [cw, ch, y] = [w * 0.47, h * 0.8, h * 0.1];
            [[hours, w * 0.02], [minutes, w * 0.51]].forEach(([text, x], i) => {
                roundedBox(cr, x, y, cw, ch, h * 0.12);
                const shade = new Cairo.LinearGradient(0, y, 0, y + ch);
                shade.addColorStopRGBA(0, 0.27, 0.27, 0.3, 1);
                shade.addColorStopRGBA(0.5, 0.2, 0.2, 0.22, 1);
                shade.addColorStopRGBA(0.5, 0.13, 0.13, 0.15, 1);
                shade.addColorStopRGBA(1, 0.1, 0.1, 0.12, 1);
                cr.setSource(shade);
                cr.fill();
                write(cr, text, x + cw * 0.12, y + ch * 0.2, cw * 0.76, ch * 0.6, WHITE, {like: '08'});
                // The gap the cards turn at.
                cr.rectangle(x, y + ch / 2 - h * 0.012, cw, h * 0.024);
                colour(cr, [0, 0, 0], 0.65);
                cr.fill();
                if (half && i === 0)
                    write(cr, half, x + cw * 0.08, y + ch * 0.04, cw * 0.26, ch * 0.13, WHITE, {alpha: 0.75, like: 'PM'});
            });
        },
    },
    lcd: {
        aspect: 1.75,
        draw(cr, w, h, {hours, minutes, half}) {
            const ink = [34, 44, 30];
            roundedBox(cr, w * 0.02, h * 0.1, w * 0.96, h * 0.8, h * 0.1);
            colour(cr, [70, 74, 72]);
            cr.fill();
            roundedBox(cr, w * 0.05, h * 0.16, w * 0.9, h * 0.68, h * 0.06);
            colour(cr, [178, 196, 158]);
            cr.fill();
            const [dw, dh, y] = [w * 0.155, h * 0.42, half ? h * 0.35 : h * 0.29];
            const digits = [...hours.padStart(2, ' '), ...minutes];
            [0.1, 0.285, 0.555, 0.74].forEach((x, i) => drawSegments(cr, digits[i].trim(), w * x, y, dw, dh, ink));
            colour(cr, ink);
            for (const at of [0.3, 0.7]) {
                cr.rectangle(w * 0.4975 - h * 0.03, y + dh * at - h * 0.03, h * 0.06, h * 0.06);
                cr.fill();
            }
            if (half)
                write(cr, half, w * 0.1, h * 0.2, w * 0.14, h * 0.1, ink, {like: 'PM'});
        },
    },
};

// ---- Analogue clocks ----

function hand(cr, angle, from, to, width, ink, round = true) {
    cr.setLineWidth(width);
    cr.setLineCap(round ? Cairo.LineCap.ROUND : Cairo.LineCap.BUTT);
    colour(cr, ink);
    cr.moveTo(Math.sin(angle) * from, -Math.cos(angle) * from);
    cr.lineTo(Math.sin(angle) * to, -Math.cos(angle) * to);
    cr.stroke();
}

function disc(cr, radius, ink, alpha) {
    cr.newPath();
    cr.arc(0, 0, radius, 0, 2 * Math.PI);
    colour(cr, ink, alpha);
    cr.fill();
}

function ticks(cr, count, from, to, width, ink) {
    for (let i = 0; i < count; i++)
        hand(cr, i / count * 2 * Math.PI, from, to, width, ink, false);
}

function rim(cr, radius, width, ink, alpha = 1) {
    cr.newPath();
    cr.arc(0, 0, radius, 0, 2 * Math.PI);
    cr.setLineWidth(width);
    colour(cr, ink, alpha);
    cr.stroke();
}

const numbers = (cr, all, radius, size, ink) => all.forEach(n => {
    const angle = n / 12 * 2 * Math.PI;
    write(cr, `${n}`, Math.sin(angle) * radius - size * 0.75, -Math.cos(angle) * radius - size / 2, size * 1.5, size, ink, {like: '8'});
});

/** Each: face(cr, ink) draws all but the hands, on a circle of radius 1; hands: their colour, or how to get it. */
const ANALOG = {
    classic: {
        face(cr) {
            disc(cr, 0.96, WHITE);
            rim(cr, 0.92, 0.08, [60, 60, 66]);
            ticks(cr, 12, 0.68, 0.8, 0.05, BLACK);
        },
        hands: () => BLACK,
    },
    numbers: {
        face(cr) {
            disc(cr, 0.96, [250, 246, 236]);
            rim(cr, 0.93, 0.06, [166, 132, 82]);
            numbers(cr, [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 0.7, 0.2, [70, 52, 30]);
        },
        hands: () => [70, 52, 30],
    },
    minimal: {
        face(cr, ink) {
            rim(cr, 0.88, 0.09, ink, 0.9);
        },
        hands: ink => ink,
    },
    night: {
        face(cr) {
            disc(cr, 0.96, [22, 24, 34]);
            rim(cr, 0.94, 0.04, [90, 98, 130]);
            ticks(cr, 12, 0.76, 0.84, 0.05, [110, 200, 255]);
            numbers(cr, [12, 3, 6, 9], 0.58, 0.25, [225, 235, 255]);
        },
        hands: () => [110, 200, 255],
    },
    station: {
        face(cr) {
            disc(cr, 0.96, WHITE);
            rim(cr, 0.95, 0.03, [150, 150, 156]);
            ticks(cr, 60, 0.82, 0.88, 0.022, BLACK);
            ticks(cr, 12, 0.64, 0.88, 0.075, BLACK);
        },
        hands: () => BLACK,
        square: true, // the ends of its hands
    },
};

/** time: a Date; seconds: with a hand for them */
export function drawAnalog(cr, w, h, look, time, seconds, ink) {
    const {face, hands, square} = ANALOG[look] ?? ANALOG.classic;
    const turn = 2 * Math.PI, minutes = time.getMinutes() + (seconds ? time.getSeconds() / 60 : 0);
    cr.save();
    cr.translate(w / 2, h / 2);
    cr.scale(Math.min(w, h) / 2, Math.min(w, h) / 2);
    face(cr, ink);
    const own = hands(ink), back = square ? -0.16 : 0;
    hand(cr, (time.getHours() % 12 + minutes / 60) / 12 * turn, back, 0.46, square ? 0.14 : 0.11, own, !square);
    hand(cr, minutes / 60 * turn, back, 0.7, square ? 0.1 : 0.08, own, !square);
    if (seconds) {
        const angle = time.getSeconds() / 60 * turn;
        hand(cr, angle, -0.18, 0.72, 0.035, RED);
        disc(cr, 0.07, RED);
    } else {
        disc(cr, 0.07, own);
    }
    cr.restore();
}

// ---- Meters ----

const HIGH = 0.9; // from here on in red

/** Each draws {name, text, fraction (0..1, or null if not known), history (of fractions), colour, alarm}. */
const METERS = {
    ring(cr, w, h, meter, ink, own) {
        const r = h * 0.35, y = h * 0.4;
        cr.setLineWidth(h * 0.085);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.newPath();
        cr.arc(w / 2, y, r, 0, 2 * Math.PI);
        colour(cr, ink, 0.2);
        cr.stroke();
        if (meter.fraction > 0.005) {
            cr.arc(w / 2, y, r, -Math.PI / 2, -Math.PI / 2 + meter.fraction * 2 * Math.PI);
            colour(cr, own);
            cr.stroke();
        }
        write(cr, meter.text, w / 2 - r * 0.68, y - r * 0.36, r * 1.36, r * 0.72, ink, {like: '88%'});
        write(cr, meter.name, w * 0.05, h * 0.84, w * 0.9, h * 0.15, ink, {alpha: 0.85, like: 'CPU'});
    },
    bar(cr, w, h, meter, ink, own) {
        write(cr, meter.name, w * 0.06, h * 0.12, w * 0.88, h * 0.18, ink, {alpha: 0.85, like: 'CPU'});
        write(cr, meter.text, w * 0.06, h * 0.4, w * 0.88, h * 0.26, ink, {like: '88%'});
        const [x, y, bw, bh] = [w * 0.06, h * 0.77, w * 0.88, h * 0.13];
        roundedBox(cr, x, y, bw, bh, bh / 2);
        colour(cr, ink, 0.2);
        cr.fill();
        if (meter.fraction !== null) {
            roundedBox(cr, x, y, Math.max(bh, bw * meter.fraction), bh, bh / 2);
            colour(cr, own);
            cr.fill();
        }
    },
    graph(cr, w, h, meter, ink, own) {
        const [x, y, gw, gh] = [w * 0.03, h * 0.06, w * 0.94, h * 0.88];
        roundedBox(cr, x, y, gw, gh, h * 0.14);
        colour(cr, ink, 0.14);
        cr.fillPreserve();
        cr.save();
        cr.clip();
        // The newest at the right.
        const step = gw / (HISTORY - 1), first = HISTORY - meter.history.length;
        if (meter.history.length > 1) {
            cr.newPath();
            cr.moveTo(x + first * step, y + gh);
            meter.history.forEach((f, i) => cr.lineTo(x + (first + i) * step, y + gh * (1 - f * 0.94)));
            cr.lineTo(x + gw, y + gh);
            cr.closePath();
            colour(cr, own, 0.85);
            cr.fill();
        }
        cr.restore();
        write(cr, meter.name, w * 0.1, h * 0.17, w * 0.8, h * 0.17, ink, {alpha: 0.85, like: 'CPU'});
        write(cr, meter.text, w * 0.1, h * 0.44, w * 0.8, h * 0.27, ink, {like: '88%'});
    },
};
export const HISTORY = 30; // how many of the last values the graph shows

export function drawMeter(cr, w, h, look, meter, ink) {
    const own = meter.alarm && meter.fraction >= HIGH ? RED : meter.colour;
    (METERS[look] ?? METERS.ring)(cr, w, h, meter, ink, own);
}
