// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for single apps: their icons, what they start with, whose windows go together, the terminal to open them in,
// and icons that are hidden.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {chosenFor, choose, ICONS, OPTIONS, ownIcon, splitOptions} from '../shared/perApp.js';
import {terminals} from '../shared/terminals.js';
import {chooseApp, FALLBACK_ICON, pictureAt} from './apps.js';
import {hiddenGroup, placesGroup} from './hidden.js';
import {chooseImage} from './images.js';
import {comboRow, iconButton, listRows, removeButton} from './rows.js';
import {windowGroupsGroup} from './windowGroups.js';

const appWith = id => Gio.AppInfo.get_all().find(app => app.get_id() === id) ?? null;
const nameOf = id => appWith(id)?.get_display_name() ?? id;
const byName = (a, b) => nameOf(a).localeCompare(nameOf(b));

function addRow(title, subtitle, clicked) {
    const row = new Adw.ActionRow({title, subtitle, activatable: true});
    row.add_suffix(new Gtk.Image({icon_name: 'list-add-symbolic'}));
    row.connect('activated', clicked);
    return row;
}

function iconsGroup(settings, window) {
    const group = new Adw.PreferencesGroup({title: _('App icons'),
        description: _('Give an app another picture on the dock. You can also right-click it there and choose Change Icon.')});
    const change = id => chooseImage(window, _('Icon for {name}', {name: nameOf(id)}),
        uri => choose(settings, ICONS, id, uri));
    group.add(addRow(_('Change an app’s icon…'), _('Choose the app, then any picture on your PC.'),
        () => chooseApp(window, _('Change the icon of'), '', app => change(app.get_id()))));
    listRows(settings, ICONS, group, () => Object.keys(chosenFor(settings, ICONS)).sort(byName).map(id => {
        const icon = ownIcon(settings, id, pictureAt);
        const row = new Adw.ActionRow({title: GLib.markup_escape_text(nameOf(id), -1),
            subtitle: icon ? _('Has your own picture.') : _('Your picture is gone, so it has its own icon.')});
        row.add_prefix(new Gtk.Image({gicon: icon ?? appWith(id)?.get_icon() ?? FALLBACK_ICON, pixel_size: 32}));
        row.add_suffix(iconButton('edit-undo-symbolic', _('Use its own icon'), () => choose(settings, ICONS, id, '')));
        const other = new Gtk.Button({label: _('Choose…'), valign: Gtk.Align.CENTER});
        other.connect('clicked', () => change(id));
        row.add_suffix(other);
        return row;
    }));
    return group;
}

function optionsRow(settings, id) {
    const row = new Adw.EntryRow({
        title: GLib.markup_escape_text(nameOf(id), -1),
        text: chosenFor(settings, OPTIONS)[id] ?? '',
        show_apply_button: true,
    });
    row.add_prefix(new Gtk.Image({gicon: appWith(id)?.get_icon() ?? FALLBACK_ICON, pixel_size: 32}));
    row.connect('apply', () => {
        try {
            splitOptions(row.text);
            row.remove_css_class('error');
            choose(settings, OPTIONS, id, row.text.trim());
        } catch {
            row.add_css_class('error'); // a quotation mark is missing
        }
    });
    row.add_suffix(removeButton(_('Start it without options'), () => choose(settings, OPTIONS, id, '')));
    return row;
}

function optionsGroup(settings, window) {
    const group = new Adw.PreferencesGroup({title: _('Start options'),
        description: _('Extra words an app is given when the dock starts it, also known as command line arguments. ' +
            'For example, --private-window opens Firefox in a private window.')});
    const added = new Set(); // not filled in yet
    let refresh = null;
    group.add(addRow(_('Add start options…'), _('Choose an app, then type its options.'),
        () => chooseApp(window, _('Start options for'), '', app => {
            added.add(app.get_id());
            refresh();
        })));
    let rows = [];
    refresh = () => {
        const chosen = Object.keys(chosenFor(settings, OPTIONS));
        chosen.forEach(id => added.delete(id));
        rows.forEach(row => group.remove(row));
        rows = [...chosen, ...added].sort(byName).map(id => optionsRow(settings, id));
        rows.forEach(row => group.add(row));
    };
    refresh();
    settings.connect(`changed::${OPTIONS}`, refresh);
    return group;
}

export function appsPage(settings, window) {
    const page = new Adw.PreferencesPage({title: _('Apps'), icon_name: 'view-app-grid-symbolic'});
    page.add(iconsGroup(settings, window));
    page.add(optionsGroup(settings, window));
    page.add(windowGroupsGroup(settings, window));
    const terminal = new Adw.PreferencesGroup({title: _('Terminal'),
        description: _('For opening an app in a terminal, from its right-click menu.')});
    terminal.add(comboRow(settings, 'terminal', _('Terminal to use'),
        _('The window with the text where you can read what an app says.'), [
            ['', _('Automatic'), _('your PC’s usual terminal, or else the first one found.')],
            ...terminals().filter(({program}) => program !== 'xdg-terminal-exec')
                .map(({program, name}) => [program, name, _('always this one.')]),
        ]));
    page.add(terminal);
    page.add(hiddenGroup(settings));
    page.add(placesGroup(settings));
    return page;
}
