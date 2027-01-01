// SPDX-License-Identifier: GPL-2.0-or-later
//
// Super themes: on or off, which one, and a copy of one to make into your own.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {hasOwnSheets, restoreApps} from '../shared/appFiles.js';
import {_} from '../shared/language.js';
import {copyTheme, themeFile, themeNames, themeTitle, userFolder} from '../shared/superThemes.js';
import {switchRow} from './rows.js';

const KEY = 'super-theme';

function themeRow(settings) {
    const row = new Adw.ActionRow({title: _('Super theme'),
        subtitle: _('Which one your dock wears. Your own are in this list too.')});
    const menu = new Gtk.DropDown({valign: Gtk.Align.CENTER});
    let names = [], titles = [];
    const sync = () => {
        const now = themeNames(), nowTitles = now.map(themeTitle);
        names = null; // (what the list says meanwhile is no choice of the user's)
        if (!menu.model || nowTitles.join('\n') !== titles.join('\n'))
            menu.model = Gtk.StringList.new(nowTitles);
        menu.selected = Math.max(0, now.indexOf(settings.get_string(KEY)));
        [names, titles] = [now, nowTitles];
    };
    sync();
    menu.connect('notify::selected', () => {
        const name = names?.[menu.selected];
        if (name && name !== settings.get_string(KEY))
            settings.set_string(KEY, name);
    });
    // Later: GTK crashes if the list is replaced while it still deals with the click on it.
    settings.connect(`changed::${KEY}`, () => GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
        sync();
        return GLib.SOURCE_REMOVE;
    }));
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

/** What it dresses besides Dockster's own. */
function desktopRow(settings) {
    const row = new Adw.ExpanderRow({title: _('Theme the whole desktop'), show_enable_switch: true,
        subtitle: _('The rest of GNOME wears the theme too. Off: only what belongs to Dockster does.')});
    settings.bind('super-desktop', row, 'enable-expansion', Gio.SettingsBindFlags.DEFAULT);
    row.expanded = false;
    row.add_row(switchRow(settings, 'super-top-bar', _('The top bar'),
        _('The theme draws it, with its clock and buttons. It has to be shown for that: see “Show the top bar”.')));
    row.add_row(switchRow(settings, 'super-gnome', _('GNOME’s menus and messages'),
        _('The system menu, calendar, notifications, dialogs and the overview, in the theme’s colours.')));
    const apps = switchRow(settings, 'super-apps', _('Apps'), hasOwnSheets()
        ? _('You have a style of your own for apps already. Dockster leaves it as it is, so some apps may not change.')
        : _('Windows, title bars and buttons of apps in the theme’s colours. Open apps have to start again for that, and ' +
            'Dockster offers to do it. Some apps, such as web browsers and games, have a look of their own.'));
    const flatpak = switchRow(settings, 'super-apps-flatpak', _('Flatpak apps too'),
        _('Flatpak keeps apps apart from your files. This lets them read the theme’s two style files, and nothing else.'));
    settings.bind('super-apps', flatpak, 'sensitive', Gio.SettingsBindFlags.GET);
    row.add_row(apps);
    if (GLib.find_program_in_path('flatpak'))
        row.add_row(flatpak);
    return row;
}

/** One click, and nothing wears a theme any more. It also works while the dock itself doesn't. */
export function plainLookRow(settings) {
    const row = buttonRow(_('Back to GNOME’s look'),
        _('Takes super themes off the dock, GNOME and your apps at once. All your other settings stay as they are.'),
        _('Use GNOME’s Look'), () => {
            ['super-themes', 'super-apps', 'super-apps-flatpak'].forEach(key => settings.set_boolean(key, false));
            restoreApps();
            sync();
        });
    const sync = () => (row.sensitive = settings.get_boolean('super-themes') || settings.get_boolean('super-apps'));
    ['super-themes', 'super-apps'].forEach(key => settings.connect(`changed::${key}`, sync));
    sync();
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
        desktopRow(settings),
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
    group.add(plainLookRow(settings));
    return group;
}
