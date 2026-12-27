// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Widgets: the weather. Nothing is looked up from here: the dock does that (dock/weather.js).

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {findCities} from '../shared/cities.js';
import {_} from '../shared/language.js';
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

function cityRow(settings, window) {
    const key = 'weather-city';
    const row = new Adw.ActionRow({title: _('City')});
    const change = new Gtk.Button({label: _('Choose…'), valign: Gtk.Align.CENTER});
    change.connect('clicked', () => chooseCity(window, ({name, coords}) => {
        settings.set_value(key, new GLib.Variant('(sdd)', [name, ...coords]));
        settings.set_string('weather-from', 'city');
    }));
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
