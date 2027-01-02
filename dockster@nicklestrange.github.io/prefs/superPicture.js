// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures of the widgets of super themes in the settings: made by the same program as those on the dock, and painted
// as they stand still.

import Cairo from 'cairo';

import {sampleLevels} from '../shared/soundLooks.js';
import {SuperPictures} from '../shared/superPictures.js';
import {paintSound, partOf, placesIn, rgb, write} from '../shared/superText.js';
import {readTheme} from '../shared/superThemes.js';

/** What a widget shows in its picture: [states, fields] */
const LIKE = {
    'start-menu': [['no-logo'], {}],
    'trash': [['items'], {}],
    'weather': [['partly', 'day'], {temp: '19°'}],
    'calendar': [[], {weekday: 'Mon', day: '14', month: 'Jun'}],
    'analog-clock': [[], {hour: 10.15 / 12, minute: 0.15}],
    'digital-clock': [[], {time: '10:09', hours: '10', minutes: '09', date: 'Mon 14 Jun'}],
    'workspaces': [['current'], {number: '1'}],
    'meter': [['over-0', 'over-10', 'over-20', 'over-30', 'over-40', 'over-50'], {name: 'CPU', value: '58%', gauge: 0.06}],
};
const APPS = [[74, 157, 255], [255, 181, 46], [79, 201, 127], [255, 107, 129]]; // stand for icons
const LEVEL = 0.6; // of a meter's liquid

const themes = new Map(); // name -> {theme, pictures}, or null: it can't be read

function themeNamed(name) {
    if (!themes.has(name)) {
        let found = null;
        try {
            const {theme, path} = readTheme(name);
            const failed = message => console.warn(`dockster: super theme ${name}: ${message}`);
            found = {theme, pictures: new SuperPictures(path, theme, {failed})};
        } catch (e) {
            console.warn(`dockster: super theme ${name}: ${e.message}`);
        }
        themes.set(name, found);
    }
    return themes.get(name);
}

const widgetOf = lookKey => lookKey.replace(/-look$/, '');

/** What this theme has for the widget with this setting, or null. shape: another look than the usual one */
function elementFor(name, lookKey, shape) {
    const {theme} = themeNamed(name) ?? {}, kind = widgetOf(lookKey), other = shape && theme?.look(kind, shape);
    if (other)
        return other;
    if (kind === 'digital-clock')
        return theme?.slot('clock', 'dock') ?? null;
    return theme?.widget(kind === 'meter' ? 'cpu' : kind) ?? null;
}

export const hasLookFor = (name, lookKey) => Boolean(elementFor(name, lookKey));

/** SuperTheme.styles of this one */
export const stylesOf = name => themeNamed(name)?.theme.styles ?? [];

/** Whether it shows the sound of the music. */
export function showsSound(name, lookKey, shape) {
    const element = elementFor(name, lookKey, shape);
    return Boolean(element && themeNamed(name).theme.find(element, 'sound'));
}

/** The other looks it has for it: [name, what the theme calls it or null] */
export const shapesFor = (name, lookKey) => [...themeNamed(name)?.theme.looksOf(widgetOf(lookKey)) ?? []]
    .map(([look, e]) => [look, e.get('name')]);

export function aspectOf(name, lookKey, shape) {
    const {width, height} = themeNamed(name).theme.sizeOf(elementFor(name, lookKey, shape));
    return width / height;
}

const surfaces = new Map(); // path -> picture

function paintFile(cr, path, bleed, opacity = 1, x = 0, y = 0) {
    if (!surfaces.has(path))
        surfaces.set(path, Cairo.ImageSurface.createFromPNG(path));
    cr.setSourceSurface(surfaces.get(path), x - bleed, y - bleed);
    cr.paintWithAlpha(opacity);
}

function paintLiquid(cr, {x, y, r, look: {deep, colour, bright}}) {
    const top = y + r - 2 * r * LEVEL, fill = new Cairo.LinearGradient(0, top, 0, y + r);
    [bright, colour, deep].forEach((c, i) => fill.addColorStopRGBA([0, 0.12, 1][i], ...c, 1));
    cr.arc(x, y, r, 0, 2 * Math.PI);
    cr.clip();
    cr.setSource(fill);
    cr.rectangle(x - r, top, 2 * r, 2 * r);
    cr.fill();
}

/** at: px that were cropped from its left and top, as they were empty */
const paintWhole = (cr, {file, at: [left, top] = [0, 0]}, {folder, bleed}, opacity) =>
    paintFile(cr, `${folder}/${file}`, bleed, opacity, left, top);

const PAINT = {
    still: paintWhole,
    glow: (cr, layer, look) => paintWhole(cr, layer, look, layer.opacity * 0.8),
    image: (cr, {file, x, y, w, h, field, from, opacity}, {folder}) => {
        const [left, top, wide, high] = partOf(field ? LEVEL : 1, from, w, h);
        cr.rectangle(x + left, y + top, wide, high);
        cr.clip();
        paintFile(cr, `${folder}/${file}`, 0, opacity, x, y);
    },
    group: (cr, {layers}, look) => paintLayers(cr, layers, look),
    shader: (cr, {file, x, y, w, h, colours, opacity}, {folder}) => { // (its lines are only for the dock)
        if (file) {
            paintFile(cr, `${folder}/${file}`, 0, opacity, x, y);
            return;
        }
        cr.setSourceRGBA(...colours[0], 0.35 * opacity);
        cr.rectangle(x, y, w, h);
        cr.fill();
    },
    state: (cr, {when, layers}, look) => look.states.includes(when) && paintLayers(cr, layers, look),
    liquid: paintLiquid,
    hand: (cr, layer, look) => {
        const {field, x, y} = layer;
        cr.translate(x, y);
        cr.rotate(2 * Math.PI * (look.fields[field] ?? 0));
        cr.translate(-x, -y);
        paintWhole(cr, layer, look);
    },
    text: (cr, layer, {fields}) => {
        const words = layer.field ? fields[layer.field] ?? '' : layer.text;
        cr.translate(layer.x - layer.room, layer.y - layer.room);
        if (words !== '')
            write(cr, words, layer);
    },
    sound: (cr, layer) => {
        cr.translate(layer.x, layer.y);
        cr.rectangle(0, 0, layer.w, layer.h);
        cr.clip();
        paintSound(cr, layer, sampleLevels());
    },
    apps: (cr, layer, {together}) => placesIn(together ? APPS.length : 1, layer).forEach(([x, y, size], i) => {
        const round = size * 0.24;
        cr.newSubPath();
        for (const [cx, cy, turn] of [[x + size - round, y + round, -1], [x + size - round, y + size - round, 0],
            [x + round, y + size - round, 1], [x + round, y + round, 2]])
            cr.arc(cx, cy, round, turn * Math.PI / 2, (turn + 1) * Math.PI / 2);
        cr.closePath();
        cr.setSourceRGB(...rgb(APPS[i]));
        cr.fill();
    }),
    bar: (cr, {x, y, w, h, colours}) => {
        cr.setSourceRGB(...rgb(colours[0]));
        cr.rectangle(x, y, w, h);
        cr.fill();
    },
};

function paintLayers(cr, layers, look) {
    for (const layer of layers) {
        cr.save();
        PAINT[layer.kind]?.(cr, layer, look);
        cr.restore();
    }
}

/**
 * Paints the look as large as fits in w by h, in the middle. Says whether it could; if not, ready() is called once it
 * can.
 */
export function paintWidget(cr, w, h, name, lookKey, shape, ready) {
    const element = elementFor(name, lookKey, shape);
    if (!element)
        return true; // nothing to wait for
    const {theme, pictures} = themeNamed(name), {width, height} = theme.sizeOf(element);
    const scale = Math.round(Math.min(w / width, h / height) * 100) / 100;
    const look = pictures.get({element: theme.idOf(element), w: width, h: height, scale, layout: 'dock'});
    if (!look) {
        const stop = pictures.follow(() => {
            stop();
            ready();
        });
        return false;
    }
    const [states, fields] = LIKE[widgetOf(lookKey)] ?? [[], {}];
    cr.save();
    cr.translate((w - width * scale) / 2, (h - height * scale) / 2);
    paintLayers(cr, look.layers, {...look, states, fields, together: element.get('together') === 'yes'});
    cr.restore();
    return true;
}
