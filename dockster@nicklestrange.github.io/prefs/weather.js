// SPDX-License-Identifier: GPL-2.0-or-later
//
// The weather. Nothing is looked up from here: the dock does that (dock/weather.js).

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {findCities} from '../shared/cities.js';
import {_} from '../shared/language.js';
import {widgetInUse} from '../shared/layout.js';
import {weatherFrom} from '../shared/weather.js';
import {WEATHER_FROM, WEATHER_UNITS} from './choices.js';
import {lookRow} from './lookRow.js';
import {comboRow, withNow} from './rows.js';

/** A list of cities that gets shorter while a name is typed; calls back with the one picked. */
function chooseCity(window, picked) {
    const dialog = new Adw.Dialog({title: _('City'), content_width: 420, content_height: 480});
    const search = new Gtk.SearchEntry({placeholder_text: _('Name of a city'), hexpand: true});
    const list = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.NONE,
        css_classes: ['boxed-list'],
        valign: Gtk.Align.START,
        visible: false,
        margin_start: 12,
        margin_end: 12,
        margin_top: 6,
        margin_bottom: 12,
    });
    let found = [];
    const choose = index => {
        if (!found[index])
            return;
        picked(found[index]);
        dialog.close();
    };
    search.connect('search-changed', () => {
        found = findCities(search.text);
        list.remove_all();
        for (const {name, where} of found) {
            const [title, subtitle] = [name, where].map(text => GLib.markup_escape_text(text, -1));
            list.append(new Adw.ActionRow({title, subtitle, activatable: true}));
        }
        list.visible = found.length > 0;
    });
    search.connect('activate', () => choose(0));
    list.connect('row-activated', (_l, row) => choose(row.get_index()));
    const view = new Adw.ToolbarView({content: new Gtk.ScrolledWindow({
        child: list,
        hscrollbar_policy: Gtk.PolicyType.NEVER,
        vexpand: true,
    })});
    view.add_top_bar(new Adw.HeaderBar());
    view.add_top_bar(new Adw.Clamp({child: search, margin_start: 12, margin_end: 12, margin_bottom: 6}));
    dialog.child = view;
    dialog.focus_widget = search;
    dialog.present(window);
}

function useCity(settings, {name, coords}) {
    settings.set_value('weather-city', new GLib.Variant('(sdd)', [name, ...coords]));
    settings.set_string('weather-from', 'city');
}

function cityRow(settings, window) {
    const key = 'weather-city';
    const row = new Adw.ActionRow({title: _('City')});
    const change = new Gtk.Button({label: _('Choose…'), valign: Gtk.Align.CENTER});
    change.connect('clicked', () => chooseCity(window, city => useCity(settings, city)));
    row.add_suffix(change);
    row.activatable_widget = change;
    const sync = () => {
        const [name] = settings.get_value(key).deepUnpack();
        row.subtitle = withNow(_('The city the weather is for. If yours isn’t in the list, choose a larger one nearby.'),
            GLib.markup_escape_text(name || _('none'), -1));
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** Asks where the weather should be for, then calls back; not if they change their mind. */
function choosePlace(settings, window, chosen) {
    const isNew = !widgetInUse(settings, 'show-weather') && !settings.get_boolean('locked');
    const dialog = new Adw.AlertDialog({
        heading: _('Weather'),
        body: [_('Where should it be for? The forecast comes from the Norwegian Meteorological Institute, which is told the place.'),
            isNew && _('The weather will be on your dock too.')].filter(Boolean).join('\n\n'),
        close_response: 'cancel',
        prefer_wide_layout: true,
    });
    dialog.add_response('cancel', _('Cancel'));
    dialog.add_response('city', _('Choose a City'));
    dialog.add_response('here', _('Use My Location'));
    const done = () => {
        if (isNew)
            settings.set_boolean('show-weather', true);
        chosen();
    };
    dialog.connect('response', (_d, response) => {
        if (response === 'here') {
            settings.set_string('weather-from', 'here');
            done();
        } else if (response === 'city') {
            chooseCity(window, city => {
                useCity(settings, city);
                done();
            });
        }
    });
    dialog.present(window);
}

/** The weather in the calendar. Without a place for it yet, that is asked first, and the weather widget comes too. */
export function calendarWeatherRow(settings, window) {
    const key = 'calendar-weather', isOn = () => settings.get_boolean(key) && weatherFrom(settings) !== 'ask';
    const row = new Adw.SwitchRow({title: _('Weather'),
        subtitle: _('Shows each day’s weather when you look at a day or a week, as far ahead as the forecast goes.')});
    const sync = () => (row.active = isOn());
    sync();
    row.connect('notify::active', () => {
        if (row.active === isOn())
            return;
        if (!row.active || weatherFrom(settings) !== 'ask') {
            settings.set_boolean(key, row.active);
            return;
        }
        row.active = false; // (until there is a place)
        choosePlace(settings, window, () => settings.set_boolean(key, true));
    });
    [key, 'weather-from', 'weather-city'].forEach(name => settings.connect(`changed::${name}`, sync));
    return row;
}

export function weatherRows(settings, window) {
    return [
        lookRow(settings, 'weather-look', _('Weather look'), _('What the weather looks like on the dock.'),
            ['weather-unit']),
        comboRow(settings, 'weather-from', _('Weather for'),
            _('Nothing is looked up until you choose. The forecast comes from the Norwegian Meteorological Institute, which is told the place.'),
            WEATHER_FROM),
        cityRow(settings, window),
        comboRow(settings, 'weather-unit', _('Temperature in'), _('How temperatures are shown.'), WEATHER_UNITS),
    ];
}
