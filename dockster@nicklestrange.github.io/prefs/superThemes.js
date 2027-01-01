// SPDX-License-Identifier: GPL-2.0-or-later
//
// Super themes: on or off, which one, and a copy of one to make into your own.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {copyTheme, themeFile, themeNames, themeTitle, userFolder} from '../shared/superThemes.js';
import {switchRow} from './rows.js';

const KEY = 'super-theme';

function themeRow(settings) {
    const row = new Adw.ActionRow({title: _('Super theme'),
        subtitle: _('Which one your dock wears. Your own are in this list too.')});
    const menu = new Gtk.DropDown({valign: Gtk.Align.CENTER});
    let names = [];
    const sync = () => {
        names = null; // (what the list says meanwhile is no choice of the user's)
        const now = themeNames();
        menu.model = Gtk.StringList.new(now.map(themeTitle));
        menu.selected = Math.max(0, now.indexOf(settings.get_string(KEY)));
        names = now;
    };
    sync();
    menu.connect('notify::selected', () => {
        const name = names?.[menu.selected];
        if (name && name !== settings.get_string(KEY))
            settings.set_string(KEY, name);
    });
    settings.connect(`changed::${KEY}`, sync);
    row.add_suffix(menu);
    row.activatable_widget = menu;
    return row;
}

const open = (file, widget) => new Gtk.FileLauncher({file}).launch(widget.get_root(), null, (launcher, result) => {
    try {
        launcher.launch_finish(result);
    } catch {} // the user chose no app for it
});

function buttonRow(title, subtitle, label, clicked) {
    const row = new Adw.ActionRow({title, subtitle}), button = new Gtk.Button({label, valign: Gtk.Align.CENTER});
    button.connect('clicked', () => clicked(row));
    row.add_suffix(button);
    row.activatable_widget = button;
    return row;
}

export function superThemesGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Super themes'),
        description: `${_('Turn the whole dock into something else, with slots, orbs and moving light. Off: the dock looks as GNOME does.')} ` +
            _('Super themes are experimental: they are still being tested, and themes made now may need small changes later.')});
    group.add(switchRow(settings, 'super-themes', _('Use a super theme'),
        _('For a dock or taskbar at the bottom of the screen. It takes the place of the colours below.')));
    const rows = [
        themeRow(settings),
        switchRow(settings, 'super-brings', _('Bring its widgets'),
            _('Shows the widgets the theme was made with, such as the meters in its orbs. They go again when you take the theme off.')),
        switchRow(settings, 'super-lower', _('Make room for windows'),
            _('While a window is maximised, or over them, tall corners and orbs shrink down into the bar. They rise again after it.')),
        buttonRow(_('Make your own'),
            _('Makes a copy of the theme above, wears it, and opens it for you to change. The dock follows each time you save.'),
            _('Copy and Edit'), row => {
                const name = copyTheme(settings.get_string(KEY));
                settings.set_string(KEY, name);
                open(themeFile(name), row);
            }),
        buttonRow(_('Your themes'), _('The folder your own themes are in. Put themes from others there too.'),
            _('Open Folder'), row => {
                GLib.mkdir_with_parents(userFolder().get_path(), 0o755);
                open(userFolder(), row);
            }),
    ];
    for (const row of rows) {
        settings.bind('super-themes', row, 'sensitive', Gio.SettingsBindFlags.GET);
        group.add(row);
    }
    return group;
}
