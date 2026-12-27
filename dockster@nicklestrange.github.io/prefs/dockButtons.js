// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Dock: the Show Apps button, and the dock's own menu.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {MAX_MENU_APPS} from '../shared/limits.js';
import {isSystemMonitor, systemMonitor} from '../shared/systemMonitors.js';
import {appRow, chooseApp, FALLBACK_ICON} from './apps.js';
import {chooseImage} from './images.js';
import {listRows, removeButton, resetButton, switchRow, unlessLocked, withNow} from './rows.js';

/** Show Apps: which end of the dock it is at, and its image (any image file, or GNOME's icon). */
export function showAppsGroup(settings, window) {
    const key = 'show-apps-image';
    const group = new Adw.PreferencesGroup({title: _('Show Apps button'),
        description: _('The button on the dock that shows all your apps. Right-click it to lock, restart or shut down your PC.')});
    group.add(unlessLocked(settings, switchRow(settings, 'show-apps', _('Show the button'),
        _('Off: the button isn’t on the dock. Your apps are still a press of the Super (Windows) key away.'))));
    group.add(unlessLocked(settings, switchRow(settings, 'show-apps-first', _('On the left'),
        _('Puts the button first on the dock instead of last. If the dock is on a side of the screen, that’s at the top. ' +
            'A taskbar has a setting of its own for this.'))));

    const row = new Adw.ActionRow({title: _('Image')});
    const preview = new Gtk.Image({pixel_size: 32});
    row.add_prefix(preview);
    const reset = resetButton(settings, key, _('Use GNOME’s icon'));
    const choose = new Gtk.Button({label: _('Choose…'), valign: Gtk.Align.CENTER});
    choose.connect('clicked',
        () => chooseImage(window, _('Image for Show Apps'), uri => settings.set_string(key, uri)));
    row.add_suffix(reset);
    row.add_suffix(choose);
    row.activatable_widget = choose;
    const sync = () => {
        const uri = settings.get_string(key);
        const file = uri ? Gio.File.new_for_uri(uri) : null;
        const there = Boolean(file?.query_exists(null));
        if (there)
            preview.set_from_gicon(new Gio.FileIcon({file}));
        else
            preview.set_from_icon_name('view-app-grid-symbolic');
        row.subtitle = withNow(_('The picture on the button. You can use one of your own.'), !file ? _('GNOME’s icon')
            : there ? GLib.markup_escape_text(file.get_basename(), -1)
                : _('{name} (not found)', {name: GLib.markup_escape_text(file.get_basename(), -1)}));
        reset.visible = Boolean(file);
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    group.add(row);
    return group;
}

/** The dock's menu: its resource manager, and up to five apps of the user's own. */
export function menuGroup(settings, window) {
    const key = 'menu-apps';
    const group = new Adw.PreferencesGroup({title: _('Dock menu'),
        description: _('The menu you get by right-clicking an empty part of the dock.')});
    group.add(appRow(settings, window, {
        key: 'resource-manager',
        title: _('Resource manager'),
        dialog: _('Resource Manager'),
        help: _('The app that shows how busy your computer is. It’s at the top of this menu, for when things feel slow.'),
        first: isSystemMonitor,
        usual: () => systemMonitor(Gio.AppInfo.get_all()),
        none: _('{name} (not installed)', {name: _('Resource Manager')}),
    }));
    const own = new Adw.ActionRow({title: _('Your own apps')});
    const add = new Gtk.Button({label: _('Add App…'), valign: Gtk.Align.CENTER});
    add.connect('clicked', () => chooseApp(window, _('Add an App to the Menu'), null, app => {
        const ids = settings.get_strv(key);
        if (!ids.includes(app.get_id()) && ids.length < MAX_MENU_APPS)
            settings.set_strv(key, [...ids, app.get_id()]);
    }));
    own.add_suffix(add);
    own.activatable_widget = add;
    group.add(own);

    listRows(settings, key, group, () => {
        const ids = settings.get_strv(key), apps = Gio.AppInfo.get_all();
        const full = ids.length >= MAX_MENU_APPS;
        add.sensitive = !full;
        own.subtitle = _('Add up to five apps you’d like to open from this menu.') +
            (full ? `\n${_('That’s all five. Remove one to add another.')}` : ids.length
                ? `\n${_('Now: {count} of 5', {count: ids.length})}`
                : '');
        return ids.map(id => {
            const app = apps.find(a => a.get_id() === id);
            const row = new Adw.ActionRow({
                title: GLib.markup_escape_text(app?.get_display_name() ?? id, -1),
                subtitle: app ? _('In the dock’s menu') : _('Not installed any more, so the menu leaves it out'),
            });
            row.add_prefix(new Gtk.Image({gicon: app?.get_icon() ?? FALLBACK_ICON, pixel_size: 32}));
            row.add_suffix(removeButton(_('Remove from the menu'), () =>
                settings.set_strv(key, settings.get_strv(key).filter(other => other !== id))));
            return row;
        });
    });
    return group;
}
