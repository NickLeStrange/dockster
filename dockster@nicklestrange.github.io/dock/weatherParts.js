// SPDX-License-Identifier: GPL-2.0-or-later
//
// Parts of a forecast, for the fly-outs of the weather (weatherPanel.js) and of the calendar (calendarViews.js).

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {degrees} from '../shared/weather.js';
import {drawSign, palette} from '../shared/weatherSigns.js';
import {column} from './controls.js';
import {Face} from './face.js';

const {CENTER} = Clutter.ActorAlign;

export const row = (params = {}) => new St.BoxLayout({x_expand: true, ...params});
export const label = (text, styleClass = '', params = {}) => new St.Label({
    text,
    style_class: styleClass,
    y_align: CENTER,
    ...params,
});

/** A sun, a cloud and so on. what: {kind, day}; size: px of CSS */
export function makeSign(what, size, isLight) {
    const colours = palette(isLight);
    return new Face(size, size, (cr, w, h) => drawSign(cr, what, 0, 0, Math.min(w, h), colours));
}

/** Hours beside each other: when, its sign and how warm. */
export function makeHours(hours, isLight) {
    const box = row({style_class: 'dockster-weather-part'});
    box.layout_manager.homogeneous = true;
    for (const hour of hours) {
        const cell = column('dockster-weather-hour', {x_expand: true});
        cell.add_child(label(hour.name, 'dockster-copy-note', {x_align: CENTER}));
        cell.add_child(new St.Bin({child: makeSign(hour, 30, isLight), x_align: CENTER}));
        cell.add_child(label(degrees(hour.value), '', {x_align: CENTER}));
        box.add_child(cell);
    }
    return box;
}
