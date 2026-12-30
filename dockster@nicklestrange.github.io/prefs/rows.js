// SPDX-License-Identifier: GPL-2.0-or-later
//
// The kinds of rows the settings window is made of, each tied to its setting.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';

/** An explanation, and under it what there is now. */
export const withNow = (help, now) => `${help}\n${_('Now: {what}', {what: now})}`;

/**
 * A list of choices: [value (a text, a number, or on and off), name, what it does]. Under its title: what the setting
 * is for, then what the choice made does.
 */
export function comboRow(settings, key, title, help, choices) {
    // (Adw.ComboRow cuts its choice short beside a long explanation)
    const row = new Adw.ActionRow({title});
    const menu = new Gtk.DropDown({model: Gtk.StringList.new(choices.map(([, name]) => _(name))),
        valign: Gtk.Align.CENTER});
    row.add_suffix(menu);
    row.activatable_widget = menu;
    const type = {number: 'int', boolean: 'boolean', string: 'string'}[typeof choices[0][0]];
    const now = () => settings[`get_${type}`](key);
    const sync = () => {
        menu.selected = Math.max(0, choices.findIndex(c => c[0] === now()));
        const [, name, does] = choices[menu.selected];
        row.subtitle = does ? `${help}\n${_(name)}: ${_(does)}` : help;
    };
    sync();
    menu.connect('notify::selected', () => {
        const [value] = choices[menu.selected];
        if (value !== now())
            settings[`set_${type}`](key, value);
    });
    settings.connect(`changed::${key}`, sync);
    return row;
}

export function switchRow(settings, key, title, subtitle) {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

export function sliderRow(settings, key, title, subtitle, {lower, upper, step, marks = [],
    format = value => `${Math.round(value)}%`}) {
    const row = new Adw.ActionRow({title, subtitle});
    const scale = new Gtk.Scale({
        adjustment: new Gtk.Adjustment({lower, upper, step_increment: step, page_increment: step * 2}),
        draw_value: true,
        value_pos: Gtk.PositionType.RIGHT,
        digits: step < 1 ? 2 : 0, // (it rounds to them)
        width_request: 200,
        valign: Gtk.Align.CENTER,
    });
    scale.set_format_value_func((_s, value) => format(value));
    for (const mark of marks)
        scale.add_mark(mark, Gtk.PositionType.BOTTOM, null);
    settings.bind(key, scale.adjustment, 'value', Gio.SettingsBindFlags.DEFAULT);
    row.add_suffix(scale);
    row.activatable_widget = scale;
    return row;
}

/** A distance in pixels. */
export function distanceRow(settings, key, title, subtitle, upper = 300) {
    const row = new Adw.SpinRow({
        title,
        subtitle,
        adjustment: new Gtk.Adjustment({lower: 0, upper, step_increment: 1, page_increment: 10}),
    });
    settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

/** Can't be used while the dock is locked. */
export function unlessLocked(settings, widget) {
    settings.bind('locked', widget, 'sensitive', Gio.SettingsBindFlags.GET | Gio.SettingsBindFlags.INVERT_BOOLEAN);
    return widget;
}

/** Across the top of a page while the dock is locked. */
export function lockedBanner(settings) {
    const banner = new Adw.Banner({title: _('The dock is locked, so you can’t add or remove anything.'),
        button_label: _('Unlock')});
    settings.bind('locked', banner, 'revealed', Gio.SettingsBindFlags.GET);
    banner.connect('button-clicked', () => settings.set_boolean('locked', false));
    return banner;
}

/** A button without a frame. */
export function iconButton(icon, tooltip, clicked) {
    const button = new Gtk.Button({
        icon_name: icon,
        tooltip_text: tooltip,
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
    });
    button.connect('clicked', clicked);
    return button;
}

export const resetButton = (settings, key, tooltip = _('Use the default')) =>
    iconButton('edit-undo-symbolic', tooltip, () => settings.reset(key));

export const removeButton = (tooltip, clicked) => iconButton('user-trash-symbolic', tooltip, clicked);

/** Rows that are made again each time a setting changes: make() gives them. */
export function listRows(settings, key, group, make) {
    let rows = [];
    const sync = () => {
        rows.forEach(row => group.remove(row));
        rows = make();
        rows.forEach(row => group.add(row));
    };
    sync();
    settings.connect(`changed::${key}`, sync);
}
