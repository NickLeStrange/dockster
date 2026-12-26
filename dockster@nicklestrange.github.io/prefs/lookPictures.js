// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pictures of the widgets' looks for the settings window: the dock's own drawings (shared/looks.js), with something to show.
// Where the dock has icons in a look, these have a simple sign.

import Gio from 'gi://Gio';

import {isTogether} from '../shared/backgroundLooks.js';
import {dayText, monthPage, numericDate, pageText, timeText} from '../shared/dates.js';
import {_, n_} from '../shared/language.js';
import {LOOKS} from '../shared/looks.js';
import {Pen} from '../shared/pen.js';
import {sampleView} from '../shared/weather.js';

const LIGHT = [255, 255, 255];
const APPS = ['#e8574c', '#3f7fd9', '#38a355', '#8a5ad1']; // stand for apps' icons
const METER = {name: 'CPU', text: '42%', fraction: 0.42, colour: [53, 132, 228], history: Array.from({length: 30}, (_v, i) => 0.4 + 0.25 * Math.sin(i / 4))};
const SHOWN_WORKSPACES = 3;
const MANY = 2; // apps side by side
/** What a look for the desktop is of: the same as on the dock. */
const ON_DOCK = {
    'desktop-digital-look': 'digital-clock-look', 'desktop-analog-look': 'analog-clock-look', 'desktop-calendar-look': 'calendar-look',
    'desktop-weather-look': 'weather-look', 'desktop-meter-look': 'meter-look', 'desktop-card-look': 'notifications-look',
};

/** The workspace switcher's plain looks, [aspect of one, how to draw it]: the dock makes those of actors. */
const PLAIN_WORKSPACES = {
    dots: [0.5, (p, {current}) => p.box(current ? 0.02 : 0.15, 0.4, current ? 0.46 : 0.2, 0.2, 0.1, '#ffffff', {alpha: current ? 1 : 0.45})],
    bars: [0.28, (p, {current}) => p.box(current ? 0.04 : 0.09, 0.2, current ? 0.2 : 0.1, 0.6, 0.05, '#ffffff', {alpha: current ? 1 : 0.45})],
    numbers: [0.7, (p, {index, current}) => {
        p.box(0.05, 0.2, 0.6, 0.6, 0.12, current ? '#3584e4' : '#ffffff', {alpha: current ? 1 : 0.18});
        p.text(index + 1, 0.05, 0.33, 0.6, 0.34, '#ffffff');
    }],
    names: [1.15, (p, {index, current}) => {
        p.box(0.05, 0.2, 1.05, 0.6, 0.12, current ? '#3584e4' : '#ffffff', {alpha: current ? 1 : 0.18});
        p.text([_('workspace|Work'), _('workspace|Mail'), _('workspace|Play')][index], 0.12, 0.35, 0.91, 0.3, '#ffffff', {like: 'Work'});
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

const inside = (p, [x, y, size], draw) => p.at(x, y, {size}, draw);

function drawTray(p, look) {
    look.draw(p, {}, LIGHT);
    const colour = look.colour ?? '#ffffff';
    if (look.only === 'gear') {
        p.star(0.5, 0.5, 0.33, colour, {points: 9, inner: 0.76});
        p.disc(0.5, 0.5, 0.12, '#1f1f1f');
    } else if (look.only) {
        inside(p, [0.15, 0.15, 0.7], () => TRAY_SIGNS.volume(p, colour));
    } else {
        look.places.forEach((place, i) => inside(p, place, () => TRAY_ICONS[i](p, colour)));
    }
}

function drawStart(p, look) {
    look.draw(p, {}, LIGHT);
    inside(p, look.icon, () => {
        for (const [x, y] of [[0.16, 0.16], [0.54, 0.16], [0.16, 0.54], [0.54, 0.54]])
            p.box(x, y, 0.3, 0.3, 0.07, look.colour ?? '#ffffff');
    });
}

function drawBackground(p, look) {
    const app = ([x, y, size], i) => p.box(x, y, size, size, size * 0.25, APPS[i % APPS.length]);
    if (look.places) {
        look.draw(p, 0, LIGHT);
        look.places.forEach(app);
        look.front?.(p, 0, LIGHT);
        return;
    }
    for (let i = 0; i < MANY; i++) {
        p.at(i * look.aspect, 0, {}, () => {
            look.draw(p, i, LIGHT);
            app(look.icon, i);
            look.front?.(p, i, LIGHT);
        });
    }
}

function drawWorkspaces(p, name) {
    const {aspect, draw} = workspaceLook(name);
    for (let index = 0; index < SHOWN_WORKSPACES; index++)
        p.at(index * aspect, 0, {}, () => draw(p, {index, count: SHOWN_WORKSPACES, current: index === 1}, LIGHT));
}

function workspaceLook(name) {
    const [aspect, draw] = PLAIN_WORKSPACES[name] ?? [];
    return draw ? {aspect, draw} : LOOKS['workspaces-look'].get(name);
}

const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});

/** What each shows, given the settings. */
const DATA = {
    'digital-clock-look': settings => {
        const chosen = settings.get_string('digital-clock-format'), region = settings.get_string('calendar-region'), now = new Date();
        const format = chosen !== 'system' ? chosen : desktop.get_string('clock-format') === '12h' ? '12-ampm' : '24';
        return {...timeText(now, format), ...dayText(now, region), date: numericDate(now, region), now};
    },
    'analog-clock-look': settings => ({time: new Date(), seconds: settings.get_boolean('analog-clock-seconds')}),
    'calendar-look': settings => pageText(new Date(), settings.get_string('calendar-shows'), settings.get_string('calendar-region')),
    'desktop-calendar-look': settings => monthPage(new Date(), settings.get_string('calendar-region')),
    'weather-look': settings => sampleView(settings.get_string('weather-unit')),
    'meter-look': () => METER,
    'notifications-look': () => ({waiting: true, quiet: false}),
    'trash-look': () => 'items',
    'desktop-card-look': () => ({name: _('Notifications'), detail: n_('1 waiting', '{count} waiting', 2), extra: 0}),
};

/** The look a setting has when its value is `name`: {key, name}. */
const shown = (settings, key, name) => name === 'same' ? {key: ON_DOCK[key], name: settings.get_string(ON_DOCK[key])} : {key, name};

/** How wide a look's picture is for its height. */
export function lookAspect(settings, wantedKey, wantedName) {
    const {key, name} = shown(settings, wantedKey, wantedName);
    if (key === 'workspaces-look')
        return workspaceLook(name).aspect * SHOWN_WORKSPACES;
    return LOOKS[key].get(name).aspect * (key === 'background-apps-look' && !isTogether(name) ? MANY : 1);
}

export function drawLook(cr, w, h, settings, wantedKey, wantedName) {
    const {key, name} = shown(settings, wantedKey, wantedName), looks = LOOKS[key], look = key === 'workspaces-look' ? name : looks.get(name);
    const special = {'workspaces-look': drawWorkspaces, 'tray-look': drawTray, 'start-menu-look': drawStart, 'background-apps-look': drawBackground}[key];
    if (special) {
        special(new Pen(cr, w, h, lookAspect(settings, wantedKey, wantedName)), look);
        return;
    }
    cr.save();
    looks.draw(cr, w, h, name, (DATA[key] ?? DATA[ON_DOCK[key]])?.(settings) ?? {}, LIGHT);
    cr.restore();
    if (key === 'desktop-card-look') {
        const [x, y, size] = look.icon.map(part => part * h);
        cr.translate(x, y);
        LOOKS['notifications-look'].draw(cr, size, size, settings.get_string('notifications-look'), DATA['notifications-look'](), look.colour ?? LIGHT);
    }
}
