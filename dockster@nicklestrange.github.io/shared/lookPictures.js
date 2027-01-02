// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures of the widgets' looks for the settings window: the dock's own drawings (shared/looks.js), with something to
// show. Where the dock has icons in a look, these have a simple sign.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {isTogether} from './backgroundLooks.js';
import {dateWords, dayText, monthPage, numericDate, pageText, timeText} from './dates.js';
import {_, n_} from './language.js';
import {LOOKS} from './looks.js';
import {isAnimated} from './moving.js';
import {inOrder, note, withSound} from './musicLooks.js';
import {lookName, ownId} from './ownLooks.js';
import {drawPart, Looks, Pen, placed} from './pen.js';
import {sampleLevels} from './soundLooks.js';
import {sampleView} from './weather.js';
import {PLAIN_MOVES} from './workspaceLooks.js';

const LIGHT = [255, 255, 255];
const APPS = ['#e8574c', '#3f7fd9', '#38a355', '#8a5ad1']; // stand for apps' icons
const METER = {name: 'CPU', text: '42%', fraction: 0.42, colour: [53, 132, 228],
    history: Array.from({length: 30}, (_v, i) => 0.4 + 0.25 * Math.sin(i / 4))};
const SHOWN_WORKSPACES = 3;
const MANY = 2; // apps side by side
/** What a look for the desktop is of: the same as on the dock. */
export const ON_DOCK = {
    'desktop-digital-look': 'digital-clock-look', 'desktop-analog-look': 'analog-clock-look',
    'desktop-calendar-look': 'calendar-look',
    'desktop-weather-look': 'weather-look', 'desktop-meter-look': 'meter-look',
    'desktop-music-look': 'music-look', 'desktop-card-look': 'notifications-look',
};

/** The workspace switcher's plain looks, [aspect of one, how to draw it]: the dock makes those of actors. */
const PLAIN_WORKSPACES = {
    dots: [0.5,
        (p, {current}) => p.box(current ? 0.02 : 0.15, 0.4, current ? 0.46 : 0.2, 0.2, 0.1, '#ffffff',
            {alpha: current ? 1 : 0.45})],
    bars: [0.28,
        (p, {current}) => p.box(current ? 0.04 : 0.09, 0.2, current ? 0.2 : 0.1, 0.6, 0.05, '#ffffff',
            {alpha: current ? 1 : 0.45})],
    numbers: [0.7, (p, {index, current}) => {
        p.box(0.05, 0.2, 0.6, 0.6, 0.12, current ? '#3584e4' : '#ffffff', {alpha: current ? 1 : 0.18});
        p.text(index + 1, 0.05, 0.33, 0.6, 0.34, '#ffffff');
    }],
    names: [1.15, (p, {index, current}) => {
        p.box(0.05, 0.2, 1.05, 0.6, 0.12, current ? '#3584e4' : '#ffffff', {alpha: current ? 1 : 0.18});
        p.text([_('workspace|Work'), _('workspace|Mail'), _('workspace|Play')][index], 0.12, 0.35, 0.91, 0.3, '#ffffff',
            {like: 'Work'});
    }],
    screens: [1.1, (p, {index, current}) => {
        p.box(0.04, 0.2, 1.02, 0.6, 0.1, current ? '#3584e4' : '#ffffff', {alpha: current ? 1 : 0.18});
        p.box(0.16 + index * 0.1, 0.32, 0.42, 0.32, 0.03, '#ffffff', {alpha: 0.6});
    }],
    single: [0.34, (p, {current}) => {
        if (!current)
            return;
        p.box(-0.26, 0.07, 0.86, 0.86, 0.14, '#3584e4');
        p.text('2', -0.26, 0.28, 0.86, 0.46, '#ffffff');
    }],
};

const TRAY_SIGNS = {
    network(p, colour) {
        for (const r of [0.34, 0.62])
            p.arc(0.5, 0.78, r, -0.125, 0.125, 0.12, colour);
        p.disc(0.5, 0.76, 0.09, colour);
    },
    volume(p, colour) {
        p.path('M0.1 0.38 L0.27 0.38 L0.5 0.18 L0.5 0.82 L0.27 0.62 L0.1 0.62 Z', colour);
        p.arc(0.5, 0.5, 0.22, 0.12, 0.38, 0.09, colour);
        p.arc(0.5, 0.5, 0.4, 0.12, 0.38, 0.09, colour);
    },
    battery(p, colour) {
        p.box(0.3, 0.2, 0.4, 0.68, 0.08, colour, {line: 0.09});
        p.box(0.39, 0.45, 0.22, 0.34, 0.03, colour);
        p.box(0.41, 0.09, 0.18, 0.08, 0.02, colour);
    },
};
const TRAY_ICONS = [TRAY_SIGNS.network, TRAY_SIGNS.volume, TRAY_SIGNS.battery];

/**
 * Where the dock has an icon, the i-th of a look: draws that, one by one. index: which of several looks side by side
 */
function inside(p, look, place, draw, i = 0, index = 0) {
    const {x, y, turn, size} = placed(look, place, i, p.time, index);
    p.at(x, y, {size: place[2] * size, turn}, () => p.at(-0.5, -0.5, {}, draw));
}

function drawTray(p, look) {
    drawPart(p, look, {}, LIGHT);
    const colour = look.colour ?? '#ffffff';
    if (look.only === 'gear') {
        inside(p, look, [0, 0, 1], () => {
            p.star(0.5, 0.5, 0.33, colour, {points: 9, inner: 0.76});
            p.disc(0.5, 0.5, 0.12, '#1f1f1f');
        });
    } else if (look.only) {
        inside(p, look, [0.15, 0.15, 0.7], () => TRAY_SIGNS.volume(p, colour));
    } else {
        look.places.forEach((place, i) => inside(p, look, place, () => TRAY_ICONS[i](p, colour), i));
    }
}

function drawStart(p, look) {
    drawPart(p, look, {}, LIGHT);
    inside(p, look, look.icon, () => {
        for (const [x, y] of [[0.16, 0.16], [0.54, 0.16], [0.16, 0.54], [0.54, 0.54]])
            p.box(x, y, 0.3, 0.3, 0.07, look.colour ?? '#ffffff');
    });
}

function drawBackground(p, look) {
    const app = (place, i, index) => inside(p, look, place,
        () => p.box(0, 0, 1, 1, 0.25, APPS[(i + index) % APPS.length]), i, index);
    const front = index => look.front && drawPart(p, look, index, LIGHT, 'front');
    if (look.places) {
        drawPart(p, look, 0, LIGHT);
        look.places.forEach((place, i) => app(place, i, 0));
        front(0);
        return;
    }
    for (let i = 0; i < MANY; i++) {
        p.at(i * look.aspect, 0, {}, () => {
            drawPart(p, look, i, LIGHT);
            app(look.icon, 0, i);
            front(i);
        });
    }
}

function drawWorkspaces(p, name) {
    const look = workspaceLook(name);
    for (let index = 0; index < SHOWN_WORKSPACES; index++)
        p.at(index * look.aspect, 0, {},
            () => drawPart(p, look, {index, count: SHOWN_WORKSPACES, current: index === 1}, LIGHT));
}

function workspaceLook(name) {
    const [aspect, draw] = PLAIN_WORKSPACES[name] ?? [];
    return draw ? {aspect, draw, moves: PLAIN_MOVES[name]} : LOOKS['workspaces-look'].get(name);
}

/** With something in place of a cover, and of the sound. */
function drawMusic(p, look, data) {
    const now = {...data, levels: data.levels && sampleLevels(p.time)};
    if (!look.cover) { // one of the user's own
        drawPart(p, look, now, LIGHT);
        inside(p, look, look.icon, () => drawCover(p, 0.12));
        return;
    }
    inOrder(now, part => drawPart(p, look, now, LIGHT, part), () =>
        inside(p, look, look.cover, () => drawCover(p, look.isRound ? 0.5 : 0.12)));
}

function drawCover(p, round) {
    p.box(0, 0, 1, 1, round, ['#ff8a5c', '#5b34c4']);
    note(p, 0.42, 0.72, 0.58, '#ffffff');
}

function timeFormat(settings) {
    const chosen = settings.get_string('digital-clock-format');
    if (chosen !== 'system')
        return chosen;
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    return desktop.get_string('clock-format') === '12h' ? '12-ampm' : '24';
}

/** What each shows, given the settings. */
const DATA = {
    'digital-clock-look': settings => {
        const region = settings.get_string('calendar-region'), now = new Date();
        return {...timeText(now, timeFormat(settings)), ...dayText(now, region), date: numericDate(now, region), now};
    },
    'analog-clock-look': settings => ({time: new Date(), seconds: settings.get_boolean('analog-clock-seconds')}),
    'calendar-look': settings => pageText(new Date(), settings.get_string('calendar-shows'),
        settings.get_string('calendar-region')),
    'desktop-calendar-look': settings => monthPage(new Date(), settings.get_string('calendar-region')),
    'weather-look': settings => sampleView(settings.get_string('weather-unit')),
    'meter-look': () => METER,
    'notifications-look': () => ({waiting: true, quiet: false}),
    'trash-look': () => 'items',
    'music-look': settings => ({
        title: _('Song title'),
        artist: _('Artist'),
        playing: true,
        sound: settings.get_string('music-sound-look'),
        levels: settings.get_boolean('music-sound') ? sampleLevels() : null,
    }),
    'desktop-card-look': () => ({name: _('Notifications'), detail: n_('1 waiting', '{count} waiting', 2), extra: 0}),
};

/** The look a setting has when its value is `name`: {key, name}. */
const shown = (settings, key, name) => name === 'same'
    ? {key: ON_DOCK[key], name: lookName(settings, ON_DOCK[key])}
    : {key, name};

/** With as many beside each other as it is shown with. */
const lookWidth = (key, {aspect}, name = '') =>
    aspect * (key === 'workspaces-look'
        ? SHOWN_WORKSPACES
        : key === 'background-apps-look' && !isTogether(name) ? MANY : 1);

/** How wide a look's picture is for its height. */
export function lookAspect(settings, wantedKey, wantedName) {
    const {key, name} = shown(settings, wantedKey, wantedName);
    return lookWidth(key, key === 'workspaces-look' ? workspaceLook(name) : LOOKS[key].get(name), name);
}

const kept = new Map(); // for what moves: many a time each second is too often to ask what day it is
const KEPT_US = 5e5;

/** For one of the user's own: all there is to show, in each state. */
export function sampleData(settings, key) {
    switch (key) {
    case 'digital-clock-look': case 'analog-clock-look': case 'desktop-digital-look': case 'desktop-analog-look':
    case 'calendar-look': case 'desktop-calendar-look': {
        const now = new Date();
        return [{
            ...dateWords(now, settings.get_string('calendar-region')),
            ...timeText(now, timeFormat(settings)),
            seconds: true,
        }];
    }
    case 'notifications-look':
        return [{waiting: false, quiet: false}, {waiting: true, quiet: false}, {waiting: false, quiet: true}];
    case 'trash-look':
        return ['items', 'empty', 'full'];
    default:
        return [DATA[key]?.(settings) ??
            (key === 'desktop-meter-look'
                ? METER
                : DATA[ON_DOCK[key]]?.(settings) ?? {})];
    }
}

function dataFor(settings, key, isMoving) {
    const now = GLib.get_monotonic_time(), old = kept.get(key);
    if (isMoving && old && now - old.at < KEPT_US)
        return old.data;
    const data = (DATA[key] ?? DATA[ON_DOCK[key]])?.(settings) ?? {};
    kept.set(key, {at: now, data});
    return data;
}

export const forgetData = () => kept.clear();

/** Whether the look a setting has moves; one that is the same as on the dock does what that does. */
export const lookMoves = (settings, key, name) => isAnimated(settings, name === 'same' ? ON_DOCK[key] : key);

/** A look that is still being made. */
export function drawReady(cr, w, h, settings, key, look, time, data) {
    const name = 'own:draft', high = Math.min(h, w / lookWidth(key, look));
    Looks.added.set(name, look);
    cr.translate((w - high * lookWidth(key, look)) / 2, (h - high) / 2);
    drawLook(cr, high * lookWidth(key, look), high, settings, key, name, time, data);
    Looks.added.delete(name);
}

/** time: in seconds, if it moves; data: what it shows, if not what is usual */
export function drawLook(cr, w, h, settings, wantedKey, wantedName, time = 0, data = null) {
    const {key, name} = shown(settings, wantedKey, wantedName);
    const looks = LOOKS[key];
    const look = key === 'workspaces-look' ? name : looks.get(name);
    const special = {'workspaces-look': drawWorkspaces, 'tray-look': drawTray, 'start-menu-look': drawStart,
        'background-apps-look': drawBackground}[key];
    if (special) {
        special(new Pen(cr, w, h, lookAspect(settings, wantedKey, wantedName), time), look);
        return;
    }
    const shows = data ?? (ownId(name) ? sampleData(settings, key).at(-1) : dataFor(settings, key, time > 0));
    if (ON_DOCK[key] === 'music-look' || key === 'music-look') {
        drawMusic(new Pen(cr, w, h, lookAspect(settings, key, name), time), look, withSound(look, shows));
        return;
    }
    cr.save();
    looks.draw(cr, w, h, name, shows, LIGHT, time);
    cr.restore();
    if (key === 'desktop-card-look') {
        const bell = 'notifications-look', bellTime = isAnimated(settings, bell) ? time : 0;
        inside(new Pen(cr, w, h, look.aspect, time), look, look.icon, () =>
            LOOKS[bell].draw(cr, 1, 1, lookName(settings, bell), DATA[bell](), look.colour ?? LIGHT, bellTime));
    }
}

/** Draws a look as large as fits in w by h, in the middle. */
export function drawFitting(cr, w, h, settings, key, name, time) {
    const aspect = lookAspect(settings, key, name), high = Math.min(h, w / aspect);
    cr.translate((w - high * aspect) / 2, (h - high) / 2);
    drawLook(cr, high * aspect, high, settings, key, name, time);
}
