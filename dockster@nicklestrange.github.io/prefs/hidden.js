// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Apps: what doesn't show on the dock, everywhere or on some displays and workspaces, to bring it back.

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {togglePlace} from '../shared/layout.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';
import {FALLBACK_ICON} from './apps.js';
import {listRows, unlessLocked} from './rows.js';

const HIDDEN = 'hidden-icons', PLACES = 'item-places';
const FEWEST_WORKSPACES = 4; // to choose from: GNOME adds them as they are needed
const [DISPLAYS, WORKSPACES] = [0, 1]; // parts of a place (shared/layout.js)

const escape = text => GLib.markup_escape_text(text, -1);
const appWith = id => Gio.AppInfo.get_all().find(app => app.get_id() === id) ?? null;

/** What it is called and looks like, by its key (shared/layout.js). */
function describe(settings, key) {
    const app = appWith(key);
    if (app)
        return {name: app.get_display_name(), icon: app.get_icon() ?? FALLBACK_ICON};
    const named = (name, icon) => ({name, icon: new Gio.ThemedIcon({name: icon})});
    if (key === 'show-apps')
        return named('Show Apps', 'view-app-grid-symbolic');
    if (key === 'fly-out')
        return named('The fly-out’s arrow', 'pan-up-symbolic');
    if (key.startsWith('folder:'))
        return named(decodeURIComponent(key.split('/').at(-1)), 'folder');
    if (key.startsWith('widget:'))
        return named(`${WIDGET_NAMES[key.slice('widget:'.length)] ?? key} (widget)`, 'applications-utilities-symbolic');
    const group = settings.get_value('app-groups').deepUnpack().find(([id]) => key === `group:${id}`);
    return group ? named(`${group[1]} (app folder)`, 'folder') : {name: key, icon: FALLBACK_ICON};
}

/** 'A', 'A and B', 'A, B and C' */
const list = names => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '';

function displays() {
    const monitors = Gdk.Display.get_default().get_monitors();
    return Array.from({length: monitors.get_n_items()}, (_v, i) => monitors.get_item(i)).filter(monitor => monitor.get_connector())
        .map(monitor => ({connector: monitor.get_connector(), name: monitor.get_description() ?? monitor.get_connector()}));
}

function pictureOf(icon) {
    return new Gtk.Image({gicon: icon, pixel_size: 32});
}

function button(label, clicked) {
    const made = new Gtk.Button({label, valign: Gtk.Align.CENTER});
    made.connect('clicked', clicked);
    return made;
}

function hiddenRow(settings, key) {
    const {name, icon} = describe(settings, key);
    const row = new Adw.ActionRow({title: escape(name), subtitle: 'Hidden everywhere.'});
    row.add_prefix(pictureOf(icon));
    const show = button('Show', () => settings.set_strv(HIDDEN, settings.get_strv(HIDDEN).filter(k => k !== key)));
    row.add_suffix(show);
    row.activatable_widget = show;
    return unlessLocked(settings, row);
}

export function hiddenGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Hidden icons', description: 'What you’ve hidden from the dock. Bring any of it back here.'});
    listRows(settings, HIDDEN, group, () => {
        const hidden = settings.get_strv(HIDDEN);
        return hidden.length ? hidden.map(key => hiddenRow(settings, key))
            : [new Adw.ActionRow({title: 'Nothing is hidden', subtitle: 'To hide an app’s icon, right-click it on the dock and choose Hide Icon.'})];
    });
    return group;
}

/** Where it isn't, in words. */
function whereNot([, on, workspaces], connected) {
    const lines = [];
    const away = connected.filter(({connector}) => !on.includes(connector)).map(({name}) => name);
    if (on.length && away.length === connected.length)
        lines.push('Only for a display that isn’t connected now, so it’s on all of them');
    else if (away.length)
        lines.push(`Hidden on ${list(away)}`);
    else if (on.length)
        lines.push(`Only on ${list(connected.map(({name}) => name))}`);
    if (workspaces.length)
        lines.push(`Hidden on every workspace but ${list([...workspaces].sort((a, b) => a - b).map(i => `${i + 1}`))}`);
    return escape(lines.join('\n'));
}

/** One thing, with a switch for each display and workspace. opened: the keys of the rows that are open */
function placeRow(settings, place, opened) {
    const [key, on, workspaces] = place, connected = displays(), {name, icon} = describe(settings, key);
    const row = new Adw.ExpanderRow({title: escape(name), subtitle: whereNot(place, connected), expanded: opened.has(key)});
    row.connect('notify::expanded', () => row.expanded ? opened.add(key) : opened.delete(key));
    row.add_prefix(pictureOf(icon));
    const read = () => settings.get_value(PLACES).deepUnpack(), write = places => settings.set_value(PLACES, new GLib.Variant('a(sasai)', places));
    row.add_suffix(button('Show Everywhere', () => write(read().filter(([k]) => k !== key))));
    const add = (title, part, value, all) => {
        const chosen = place[part + 1];
        const shown = new Adw.SwitchRow({title: escape(title), active: !chosen.length || chosen.includes(value)});
        // (once it is done: the row goes with it)
        shown.connect('notify::active', () => GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            const before = read(), after = togglePlace(before, key, part, value, all);
            if (after === before)
                shown.active = true; // it has to be somewhere
            else
                write(after);
            return GLib.SOURCE_REMOVE;
        }));
        row.add_row(shown);
    };
    if (connected.length > 1 || on.length) {
        const all = [...new Set([...connected.map(({connector}) => connector), ...on])];
        const nameOf = connector => connected.find(d => d.connector === connector)?.name ?? `${connector} (not connected)`;
        all.forEach(connector => add(`Display: ${nameOf(connector)}`, DISPLAYS, connector, all));
    }
    const count = Math.max(FEWEST_WORKSPACES, ...workspaces.map(i => i + 1)), every = Array.from({length: count}, (_v, i) => i);
    every.forEach(i => add(`Workspace ${i + 1}`, WORKSPACES, i, every));
    return unlessLocked(settings, row);
}

export function placesGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Hidden on some screens or workspaces',
        description: 'Things that only show on some of your displays or workspaces. Open one to choose where it shows, or press Show Everywhere.'});
    const opened = new Set();
    listRows(settings, PLACES, group, () => {
        const places = settings.get_value(PLACES).deepUnpack();
        return places.length ? places.map(place => placeRow(settings, place, opened))
            : [new Adw.ActionRow({title: 'Everything shows everywhere',
                subtitle: 'To have something on some displays or workspaces only, right-click it on the dock and choose Show On. ' +
                    'You need more than one display or workspace for that.'})];
    });
    return group;
}
