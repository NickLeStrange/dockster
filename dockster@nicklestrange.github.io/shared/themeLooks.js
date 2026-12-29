// SPDX-License-Identifier: GPL-2.0-or-later
//
// Every widget in every theme (themes.js): for each kind of widget, {the theme's name: a look (pen.js Looks)}.

import {drawHands} from './analogLooks.js';
import {bell, ringing, snoozing} from './bellLooks.js';
import {SIGNS} from './buttonLooks.js';
import {page} from './calendarLooks.js';
import {isLight, parseColour} from './colours.js';
import {grid} from './desktopCalendars.js';
import {words} from './desktopCards.js';
import {highLow, hoursRow} from './desktopWeather.js';
import {colon} from './digitalLooks.js';
import {own} from './meterLooks.js';
import {drawSound, isBehind, player, songWords} from './musicLooks.js';
import {roundedBox} from './shapes.js';
import {THEMES} from './themes.js';
import {bin, papers} from './trashLooks.js';
import {drawSign, palette} from './weatherSigns.js';

const WHITE = '#ffffff', DARK = '#15161d';
const RIM = 0.03, INSET = 0.13; // of the height: how thick the rim is, and how far from it the veil

const contrastTo = colour => isLight(parseColour(colour)) ? DARK : WHITE;

/** The outline of a theme's tiles, w wide and 1 high, as the path. by: this much smaller */
function outline(cr, shape, w, by = 0) {
    const [right, bottom] = [w - by, 1 - by];
    if (shape === 'cut') {
        const c = 0.2;
        [[by + c, by], [right, by], [right, bottom - c], [right - c, bottom], [by, bottom],
            [by, by + c]].forEach(point => cr.lineTo(...point));
        cr.closePath();
    } else if (shape === 'pixel') {
        const s = 0.0625;
        [[by + 2 * s, by], [right - 2 * s, by], [right - 2 * s, by + s], [right - s, by + s], [right - s, by + 2 * s],
            [right, by + 2 * s],
            [right, bottom - 2 * s], [right - s, bottom - 2 * s], [right - s, bottom - s], [right - 2 * s, bottom - s],
            [right - 2 * s, bottom],
            [by + 2 * s, bottom], [by + 2 * s, bottom - s], [by + s, bottom - s], [by + s, bottom - 2 * s],
            [by, bottom - 2 * s], [by, by + 2 * s],
            [by + s, by + 2 * s], [by + s, by + s], [by + 2 * s, by + s]].forEach(point => cr.lineTo(...point));
        cr.closePath();
    } else {
        const radius = r => Math.max(0, r - by);
        roundedBox(cr, by, by, w - 2 * by, 1 - 2 * by, Array.isArray(shape) ? shape.map(radius) : radius(shape));
    }
}

/**
 * A tile of a theme in a box; returns the box there is for what goes on it, [x, y, w, h]. veil: what is behind that, if
 * anything
 */
function plate(p, theme, x, y, w, h, {shape = theme.shape, veil = theme.veil} = {}) {
    const top = theme.over ? h * theme.top : 0, high = h - top, wide = w / high;
    p.at(x, y + top, {size: high}, () => {
        if (theme.over && theme.top > 0.1)
            theme.over(p, wide); // ears are behind it
        p.clipped(cr => outline(cr, shape, wide), () => {
            theme.art(p, wide);
            if (veil) {
                const [colour, alpha] = veil;
                const r = typeof shape === 'number' ? Math.max(0.04, shape - INSET) : 0.05;
                p.box(INSET, INSET, wide - 2 * INSET, 1 - 2 * INSET, r, colour, {alpha});
            }
        });
        if (theme.rim)
            p.traced(cr => outline(cr, shape, wide, RIM / 2), theme.rim, {line: RIM});
        if (theme.over && theme.top <= 0.1)
            theme.over(p, wide);
    });
    return [x, y + top, w, high];
}

/** The veil behind small things, which every theme needs. */
const calm = theme => theme.veil ?? (theme.light ? [WHITE, 0.62] : ['#0b0d16', 0.6]);

/** A part of a box, all in parts of its height from its edges. */
const inner = ([x, y, w, h], side, top = side, bottom = top) =>
    [x + side * h, y + top * h, w - 2 * side * h, h * (1 - top - bottom)];

function write(p, {font, weight = 700, ghosts}, text, [x, y, w, h], colour, options) {
    ghosts?.forEach((ghost, i) => p.text(text, x + (i ? 1 : -1) * h * 0.05, y, w, h, ghost,
        {font, weight, ...options}));
    p.text(text, x, y, w, h, colour, {font, weight, ...options});
}

/** Its sign; one that is faint is so as a whole, as its parts lie over each other. */
function mark(p, theme, x, y, size, colour, {alpha = 1} = {}) {
    const {cr} = p;
    cr.pushGroup();
    p.at(x, y, {size: size * (1 + 0.09 * p.sway(1.9, -x * 0.4)), turn: 0.01 * p.sway(3.1, x)},
        () => theme.mark(p, colour));
    cr.popGroupToSource();
    cr.paintWithAlpha(alpha);
}

function clockTime(p, theme, {hours, minutes, half}, [x, y, w, h], colour) {
    const side = half ? w * 0.22 : 0, room = w - side;
    if (theme.digits === 'dots') {
        const text = `${hours}:${minutes}`;
        const wide = [...text].reduce((sum, c) => sum + (c === ':' ? 2 : 4), -1);
        const cell = Math.min(room / wide, h / 5);
        p.dots(text, x + (room - wide * cell) / 2, y + (h - 5 * cell) / 2, cell, colour);
    } else {
        write(p, theme, `${hours}:${minutes}`, [x, y, room, h], colour, {like: '08:08', colon: colon(p)});
    }
    if (half)
        write(p, theme, half, [x + room + side * 0.12, y + h * 0.5, side * 0.88, h * 0.42], theme.accent, {like: 'PM'});
}

const isSquare = ({shape}) => typeof shape === 'string' || shape <= 0.12;

/** A dial round (0.5, 0.5), or on a square tile. numbers: of the hours too */
function dial(p, theme, now, numbers) {
    const box = plate(p, theme, 0.02, 0.02, 0.96, 0.96, {shape: isSquare(theme) ? theme.shape : 0.5, veil: null});
    const [x, y, , size] = box;
    const r = size / 2;
    const middle = theme.over && theme.top > 0.1 ? size / 2 * 1.02 : r;
    p.at(x + 0.48, y + middle, {size: r}, () => {
        if (theme.veil)
            p.disc(0, 0, 0.74, theme.veil[0], {alpha: Math.max(0.8, theme.veil[1])});
        else if (numbers)
            p.disc(0, 0, 0.91, calm(theme)[0], {alpha: calm(theme)[1]});
        const far = theme.veil ? 0.62 : numbers ? 0.76 : 0.8;
        p.round(12, far).forEach(([dx, dy], i) => {
            if (numbers && !theme.veil)
                write(p, theme, i || 12, [dx - 0.13, dy - 0.085, 0.26, 0.17], i % 3 ? theme.ink : theme.accent,
                    {like: '8'});
            else if (i % 3)
                p.disc(dx, dy, 0.03, theme.ink);
            else
                mark(p, theme, dx, dy, 0.2, theme.accent);
        });
        p.at(0, 0, {size: theme.veil ? 0.82 : 0.92}, () => drawHands(p, parseColour(theme.ink), now, theme.ink));
        p.disc(0, 0, 0.075, theme.accent);
    });
}

const GAUGES = {
    bar(p, theme, [x, y, w, h], fraction, colour) {
        p.box(x, y, w, h, h * 0.3, theme.ink, {alpha: 0.22});
        if (fraction > 0)
            p.glint(() => p.box(x, y, Math.max(h * 0.6, w * fraction), h, h * 0.3, colour), {seconds: 2.4, alpha: 0.8});
    },
    blocks(p, theme, [x, y, w, h], fraction, colour) {
        for (let i = 0; i < 8; i++)
            p.box(x + i * w / 8, y, w / 8 * 0.76, h, h * 0.12, i < Math.round(fraction * 8) ? colour : theme.ink,
                {alpha: i < Math.round(fraction * 8) ? p.pulse(1.8, -i / 8, 0.5) : 0.22});
    },
    marks(p, theme, [x, y, w, h], fraction, colour) {
        for (let i = 0; i < 5; i++) {
            const isFull = i < Math.round(fraction * 5);
            mark(p, theme, x + (i + 0.5) * w / 5, y + h / 2, Math.min(w / 5, h * 1.35), isFull ? colour : theme.ink,
                {alpha: isFull ? 1 : 0.25});
        }
    },
};

function meter(p, theme, data) {
    const box = plate(p, theme, 0.03, 0.03, 0.94, 0.94);
    const fraction = Math.min(1, data.fraction ?? 0);
    const colour = own({...data, colour: theme.accent});
    const [x, y, w, h] = box, value = {like: '88%'}, title = {like: 'CPU', alpha: 0.9};
    if (theme.gauge === 'ring') {
        const [cx, cy, r] = [x + w / 2, y + h / 2, h * 0.335];
        p.arc(cx, cy, r, 0, 1, h * 0.075, theme.ink, {alpha: 0.2});
        if (fraction > 0.005)
            p.arc(cx, cy, r, 0, fraction, h * 0.075, colour);
        const [far, strong] = p.passing(2.6);
        const angle = fraction * far * 2 * Math.PI; // a light runs to where it is
        if (strong)
            p.disc(cx + r * Math.sin(angle), cy - r * Math.cos(angle), h * 0.05, theme.ink, {alpha: strong});
        write(p, theme, data.text, [cx - r * 0.72, cy - h * 0.13, r * 1.44, h * 0.2], theme.ink, value);
        write(p, theme, data.name, [cx - r * 0.72, cy + h * 0.1, r * 1.44, h * 0.12], theme.ink, title);
        return;
    }
    const [ix, iy, iw, ih] = inner(box, 0.18, 0.2);
    write(p, theme, data.name, [ix, iy, iw, ih * 0.24], theme.ink, title);
    write(p, theme, data.text, [ix, iy + ih * 0.32, iw, ih * 0.36], theme.ink, value);
    GAUGES[theme.gauge](p, theme, [ix, iy + ih * 0.78, iw, ih * 0.22], fraction, colour);
}

/** What is made of a theme's stuff in another shape: art fills the box round it. */
function madeOf(p, theme, path, [x, y, w, h]) {
    p.clipped(() => p.trace(path), () => p.at(x, y, {size: h}, () => theme.art(p, w / h)));
}

const rimOf = theme => theme.rim ?? theme.accent;

function drawBell(p, theme, {waiting}) {
    if (theme.over)
        p.at(0.2, theme.top > 0.1 ? 0.12 : 0.24, {size: 0.6}, () => theme.over(p, 1));
    p.arc(0.5, 0.79, 0.055, 0.25, 0.75, 0.09, theme.colours?.[0] ?? theme.accent);
    p.path(bell(1.12), WHITE, {line: 0.09, alpha: 0.9});
    madeOf(p, theme, bell(1.12), [0.13, 0.13, 0.74, 0.62]);
    p.path(bell(1.12), rimOf(theme), {line: 0.035});
    if (!theme.colours)
        mark(p, theme, 0.5, 0.46, 0.3, theme.accent);
    if (waiting) {
        p.disc(0.79, 0.24, 0.17, contrastTo(theme.accent));
        p.disc(0.79, 0.24, 0.14, theme.accent);
        mark(p, theme, 0.79, 0.24, 0.18, contrastTo(theme.accent));
    }
}

function drawTrash(p, theme, state) {
    papers(p, 0.5, 0.31, 0.5, state, [WHITE, theme.accent, '#dfe7f2']);
    const path = bin(0.32);
    madeOf(p, theme, path, [0.18, 0.3, 0.64, 0.66]);
    p.path(path, rimOf(theme), {line: 0.03});
    if (!theme.colours)
        mark(p, theme, 0.5, 0.65, 0.3, theme.accent);
    p.at(state === 'empty' ? 0.5 : 0.66, state === 'empty' ? 0.26 : 0.17, {turn: state === 'empty' ? 0 : 0.06}, () => {
        p.box(-0.09, -0.12, 0.18, 0.1, 0.04, rimOf(theme), {line: 0.035});
        p.box(-0.36, -0.06, 0.72, 0.11, 0.04, theme.colours ?? rimOf(theme));
        p.box(-0.36, -0.06, 0.72, 0.11, 0.04, DARK, {line: 0.012, alpha: 0.35});
    });
}

const WIDE = 1.75, top = theme => theme.over ? theme.top : 0;
/** How high the middle of a tile is, below its ears. */
const middleOf = (theme, y = 0.03, h = 0.94) => y + h * (top(theme) + (1 - top(theme)) / 2);

const signed = sign => theme => ({
    draw(p) {
        const [x, y, w, h] = plate(p, theme, 0.03, 0.03, 0.94, 0.94), size = h * 0.78;
        p.moving(x + w / 2, y + h / 2, {size: 0.06, turn: 0.008, seconds: 1.9}, () =>
            p.at(x + (w - size) / 2, y + (h - size) / 2, {size}, () => sign(p, theme.ink, 0.075)));
    },
});

/** For each setting, the look of a theme. */
const MADE = {
    'digital-clock-look': theme => ({
        aspect: WIDE,
        draw: (p, now) => clockTime(p, theme, now,
            inner(plate(p, theme, 0.03, 0.09, WIDE - 0.06, 0.82), 0.24, 0.28), theme.ink),
    }),
    'analog-clock-look': theme => (p, now) => dial(p, theme, now, false),
    'calendar-look': theme => (p, text) => {
        const [x, y, w, h] = inner(plate(p, theme, 0.03, 0.03, 0.94, 0.94), 0.19, 0.18);
        page(p, text, {head: [x, y, w, h * 0.24], body: [x, y + h * 0.33, w, h * 0.67], ink: theme.ink,
            headInk: theme.accent, options: {font: theme.font}});
    },
    'weather-look': theme => ({
        aspect: WIDE,
        draw(p, view) {
            const [x, y, w, h] = inner(plate(p, theme, 0.03, 0.07, WIDE - 0.06, 0.86), 0.2, 0.16);
            drawSign(p.cr, {...view, time: p.time}, x, y + h * 0.02, h, palette(Boolean(theme.light)));
            write(p, theme, view.temp, [x + h * 1.08, y + h * 0.2, w - h * 1.08, h * 0.6], theme.ink, {like: '28°'});
        },
    }),
    'meter-look': theme => (p, data) => meter(p, theme, data),
    'notifications-look': theme =>
        (p, state, ink) => snoozing(p, state, ink, () => ringing(p, state, () => drawBell(p, theme, state))),
    'trash-look': theme => (p, state) => drawTrash(p, theme, state),
    'tray-look': theme => ({
        aspect: WIDE, colour: theme.ink, places: [0.47, 0.875,
            1.28].map(x => [x - 0.16, middleOf(theme, 0.09, 0.82) - 0.16, 0.32]),
        draw: p => plate(p, theme, 0.03, 0.09, WIDE - 0.06, 0.82),
    }),
    'start-menu-look': theme => ({
        colour: theme.ink, icon: [0.27, middleOf(theme) - 0.23, 0.46],
        draw: p => plate(p, theme, 0.03, 0.03, 0.94, 0.94),
    }),
    'workspaces-look': theme => ({
        aspect: 0.72,
        draw(p, {current}, ink) {
            if (!current) {
                mark(p, theme, 0.36, 0.5, 0.36, ink, {alpha: 0.5});
                return;
            }
            const [x, y, w, h] = plate(p, theme, 0.02, 0.16, 0.68, 0.68);
            mark(p, theme, x + w / 2, y + h / 2, h * 0.52, theme.accent);
        },
    }),
    'background-apps-look': theme => ({
        aspect: 0.86, icon: [0.23, middleOf(theme, 0.1, 0.8) - 0.2, 0.4],
        draw: p => plate(p, theme, 0.03, 0.1, 0.8, 0.8),
    }),
    'notes-look': signed(SIGNS.note),
    'mindmaps-look': signed(SIGNS.map),
    'clipboard-look': signed(SIGNS.clipboard),
    'passwords-look': signed(SIGNS.key),
    'screenshot-look': signed(SIGNS.camera),
    'magnifier-look': signed(SIGNS.lens),
    'startup-look': signed(SIGNS.rocket),
    'pet-look': signed(SIGNS.paw),
    'music-look': theme => {
        const over = top(theme), size = (1 - over) * 0.66;
        return player({
            ink: theme.ink, accent: theme.accent, cover: [0.5 - size / 2, middleOf(theme) - size / 2, size],
            top: over + (1 - over) * 0.22, bottom: (1 - over) * 0.22, left: 1, right: 0.26,
            options: {font: theme.font}, art: (p, w) => plate(p, theme, 0.03, 0.03, w - 0.06, 0.94),
        });
    },

    'desktop-digital-look': theme => ({
        aspect: 2.1, size: 2.2,
        draw(p, now) {
            const [x, y, w, h] = inner(plate(p, theme, 0.02, 0.02, 2.06, 0.96), 0.3, 0.2);
            clockTime(p, theme, now, [x, y, w, h * 0.62], theme.ink);
            write(p, theme, `${now.weekday}, ${now.day}`, [x, y + h * 0.8, w, h * 0.19], theme.accent,
                {weight: 600, like: 'Wednesday, 28 September'});
        },
    }),
    'desktop-analog-look': theme => ({size: 3, draw: (p, now) => dial(p, theme, now, true)}),
    'desktop-calendar-look': theme => ({
        aspect: 1.2, size: 3.3,
        draw(p, month) {
            const [x, y, w, h] = inner(plate(p, theme, 0.02, 0.02, 1.16, 0.96, {veil: calm(theme)}), 0.17, 0.16);
            const {ink, accent, font} = theme;
            write(p, theme, `${month.month} ${month.year}`, [x, y, w, h * 0.12], accent, {like: 'September 2028'});
            grid(p, month, [x, y + h * 0.14, w, h * 0.86], ink,
                {options: {font}, today: contrastTo(accent), mark: (cx, cy, r) => p.disc(cx, cy, r, accent)});
        },
    }),
    'desktop-weather-look': theme => ({
        aspect: 1.75, size: 2.8,
        draw(p, view) {
            const [x, y, w, h] = inner(plate(p, theme, 0.02, 0.02, 1.71, 0.96, {veil: calm(theme)}), 0.2, 0.17);
            const {ink, accent} = theme;
            const light = Boolean(theme.light);
            drawSign(p.cr, {...view, time: p.time}, x, y, h * 0.52, palette(light));
            write(p, theme, view.temp, [x + h * 0.58, y + h * 0.04, h * 0.6, h * 0.36], ink, {left: true, like: '28°'});
            write(p, theme, view.place, [x + h * 1.2, y + h * 0.08, w - h * 1.2, h * 0.13], accent, {like: 'Londong'});
            write(p, theme, highLow(view), [x + h * 1.2, y + h * 0.27, w - h * 1.2, h * 0.11], ink,
                {like: '↑28°  ↓28°'});
            hoursRow(p, view, x, y + h * 0.56, w, h * 0.44, 6, 2, ink, light);
        },
    }),
    'desktop-music-look': theme => {
        const over = top(theme), high = 1 - over, cover = [0.2, over + high * 0.17, high * 0.66];
        const left = cover[0] + cover[2] + 0.12;
        return {
            aspect: 2.5, size: 2.2, colour: theme.ink, cover,
            draw: p => plate(p, theme, 0.02, 0.02, 2.46, 0.96, {veil: calm(theme)}),
            sound: (p, d) => drawSound(p, d, [left, over + high * 0.62, 2.3 - left, high * 0.2], theme.accent, cover),
            front: (p, d) => songWords(p, d, [left, over + high * (d.levels && !isBehind(d) ? 0.2 : 0.3), 2.3 - left,
                high * 0.36], theme.ink, {second: theme.accent, font: theme.font}),
        };
    },
    'desktop-card-look': theme => ({
        aspect: 2.85, size: 1.35, colour: theme.ink, icon: [0.24, middleOf(theme, 0.03, 0.94) - 0.27, 0.54],
        draw(p, data) {
            const [, y, , h] = plate(p, theme, 0.02, 0.03, 2.81 + data.extra, 0.94);
            words(p, data, theme.ink, {x: 0.92, w: 1.58, y: y + h * 0.25, h: h * 0.48, font: theme.font});
        },
    }),
};

/** A widget's looks in all themes, by the setting that chooses its look. */
export const themed = key =>
    Object.fromEntries(Object.entries(THEMES).map(([name, theme]) => [name, MADE[key](theme)]));
