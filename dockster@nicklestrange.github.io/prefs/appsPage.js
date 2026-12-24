// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for single apps: their icons, what they start with, the terminal to open them in, and icons that are hidden.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {chosenFor, choose, ICONS, OPTIONS, ownIcon, splitOptions} from '../shared/perApp.js';
import {terminals} from '../shared/terminals.js';
import {chooseApp, FALLBACK_ICON} from './apps.js';
import {chooseImage} from './images.js';
import {comboRow, iconButton, listRows, removeButton, unlessLocked} from './rows.js';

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
    const group = new Adw.PreferencesGroup({title: 'App icons',
        description: 'Give an app another picture on the dock. You can also right-click it there and choose Change Icon.'});
    const change = id => chooseImage(window, `Icon for ${nameOf(id)}`, uri => choose(settings, ICONS, id, uri));
    group.add(addRow('Change an app’s icon…', 'Choose the app, then any picture on your PC.',
        () => chooseApp(window, 'Change the icon of', '', app => change(app.get_id()))));
    listRows(settings, ICONS, group, () => Object.keys(chosenFor(settings, ICONS)).sort(byName).map(id => {
        const icon = ownIcon(settings, id);
        const row = new Adw.ActionRow({title: GLib.markup_escape_text(nameOf(id), -1),
            subtitle: icon ? 'Has your own picture.' : 'Your picture is gone, so it has its own icon.'});
        row.add_prefix(new Gtk.Image({gicon: icon ?? appWith(id)?.get_icon() ?? FALLBACK_ICON, pixel_size: 32}));
        row.add_suffix(iconButton('edit-undo-symbolic', 'Use its own icon', () => choose(settings, ICONS, id, '')));
        const other = new Gtk.Button({label: 'Choose…', valign: Gtk.Align.CENTER});
        other.connect('clicked', () => change(id));
        row.add_suffix(other);
        return row;
    }));
    return group;
}

function optionsRow(settings, id) {
    const row = new Adw.EntryRow({title: GLib.markup_escape_text(nameOf(id), -1), text: chosenFor(settings, OPTIONS)[id] ?? '', show_apply_button: true});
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
    row.add_suffix(removeButton('Start it without options', () => choose(settings, OPTIONS, id, '')));
    return row;
}

function optionsGroup(settings, window) {
    const group = new Adw.PreferencesGroup({title: 'Start options',
        description: 'Extra words an app is given when the dock starts it, also known as command line arguments. ' +
            'For example, --private-window opens Firefox in a private window.'});
    const added = new Set(); // not filled in yet
    let refresh = null;
    group.add(addRow('Add start options…', 'Choose an app, then type its options.', () => chooseApp(window, 'Start options for', '', app => {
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

function hiddenGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Hidden icons', description: 'What you’ve hidden from the dock. Bring any of it back here.'});
    listRows(settings, 'hidden-icons', group, () => {
        const hidden = settings.get_strv('hidden-icons');
        if (!hidden.length)
            return [new Adw.ActionRow({title: 'Nothing is hidden', subtitle: 'To hide an app’s icon, right-click it on the dock and choose Hide Icon.'})];
        return hidden.map(key => {
            const app = appWith(key);
            const name = app?.get_display_name() ?? describe(settings, key);
            const row = new Adw.ActionRow({title: GLib.markup_escape_text(name, -1), subtitle: 'Hidden from the dock.'});
            row.add_prefix(new Gtk.Image({gicon: app?.get_icon() ?? FALLBACK_ICON, pixel_size: 32}));
            const show = new Gtk.Button({label: 'Show', valign: Gtk.Align.CENTER});
            show.connect('clicked', () => settings.set_strv('hidden-icons', settings.get_strv('hidden-icons').filter(k => k !== key)));
            row.add_suffix(show);
            row.activatable_widget = show;
            return unlessLocked(settings, row);
        });
    });
    return group;
}

/** What isn't an app, by its key (shared/layout.js). */
function describe(settings, key) {
    if (key === 'show-apps')
        return 'Show Apps';
    if (key.startsWith('folder:'))
        return decodeURIComponent(key.split('/').at(-1));
    if (key.startsWith('widget:show-'))
        return `Widget: ${key.slice('widget:show-'.length).replaceAll('-', ' ')}`;
    const group = settings.get_value('app-groups').deepUnpack().find(([id]) => key === `group:${id}`);
    return group ? `App folder: ${group[1]}` : key;
}

export function appsPage(settings, window) {
    const page = new Adw.PreferencesPage({title: 'Apps', icon_name: 'view-app-grid-symbolic'});
    page.add(iconsGroup(settings, window));
    page.add(optionsGroup(settings, window));
    const terminal = new Adw.PreferencesGroup({title: 'Terminal', description: 'For opening an app in a terminal, from its right-click menu.'});
    terminal.add(comboRow(settings, 'terminal', 'Terminal to use', 'The window with the text where you can read what an app says.', [
        ['', 'Automatic', 'your PC’s usual terminal, or else the first one found.'],
        ...terminals().filter(({program}) => program !== 'xdg-terminal-exec').map(({program, name}) => [program, name, 'always this one.']),
    ]));
    page.add(terminal);
    page.add(hiddenGroup(settings));
    return page;
}
