// SPDX-License-Identifier: GPL-2.0-or-later
//
// Choosing an app.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {resetButton, withNow} from './rows.js';

/** The picture at this address (a Gio.FileIcon), or null: there is none, or it is gone. */
export function pictureAt(uri) {
    const file = uri ? Gio.File.new_for_uri(uri) : null;
    return file?.query_exists(null) ? new Gio.FileIcon({file}) : null;
}

export const FALLBACK_ICON = Gio.ThemedIcon.new('application-x-executable');

/** A searchable list of every app; calls back with the one picked. current: the id of the one there is; first: which
 * apps go at the top. */
export function chooseApp(window, title, current, picked, first = () => false) {
    const apps = Gio.AppInfo.get_all().filter(a => a.should_show() && a.get_id());
    apps.sort((a, b) => first(b) - first(a) || a.get_display_name().localeCompare(b.get_display_name()));
    const dialog = new Adw.Dialog({title, content_width: 420, content_height: 560});
    const search = new Gtk.SearchEntry({placeholder_text: _('Search apps'), hexpand: true});
    const list = new Gtk.ListBox({
        selection_mode: Gtk.SelectionMode.NONE,
        css_classes: ['boxed-list'],
        valign: Gtk.Align.START,
        margin_start: 12,
        margin_end: 12,
        margin_top: 6,
        margin_bottom: 12,
    });
    for (const app of apps) {
        const row = new Adw.ActionRow({title: GLib.markup_escape_text(app.get_display_name(), -1), activatable: true});
        row.add_prefix(new Gtk.Image({gicon: app.get_icon(), pixel_size: 32}));
        if (app.get_id() === current)
            row.add_suffix(new Gtk.Image({icon_name: 'object-select-symbolic'}));
        row._app = app;
        list.append(row);
    }
    list.set_filter_func(row => row._app.get_display_name().toLowerCase().includes(search.text.trim().toLowerCase()));
    search.connect('search-changed', () => list.invalidate_filter());
    list.connect('row-activated', (_l, row) => {
        picked(row._app);
        dialog.close();
    });
    const view = new Adw.ToolbarView({
        content: new Gtk.ScrolledWindow({child: list, hscrollbar_policy: Gtk.PolicyType.NEVER, vexpand: true}),
    });
    view.add_top_bar(new Adw.HeaderBar());
    const bar = new Adw.Clamp({child: search, margin_start: 12, margin_end: 12, margin_bottom: 6});
    view.add_top_bar(bar);
    dialog.child = view;
    dialog.focus_widget = search;
    dialog.present(window);
    return dialog;
}

/** An app to choose, and a button back to the default. usual: the default, if that is no app the setting names; none:
 * what there is without one. */
export function appRow(settings, window, {key, title, dialog, help, first, usual = () => null, none = ''}) {
    const row = new Adw.ActionRow({title, activatable: true});
    const icon = new Gtk.Image({pixel_size: 32});
    row.add_prefix(icon);
    const reset = resetButton(settings, key);
    const change = new Gtk.Button({label: _('Change…'), valign: Gtk.Align.CENTER});
    change.connect('clicked', () => {
        const current = settings.get_string(key) || usual()?.get_id();
        chooseApp(window, dialog, current, app => settings.set_string(key, app.get_id()), first);
    });
    row.add_suffix(reset);
    row.add_suffix(change);
    row.activatable_widget = change;
    const sync = () => {
        const id = settings.get_string(key);
        const app = id ? Gio.AppInfo.get_all().find(a => a.get_id() === id) : usual();
        const name = app ? app.get_display_name() : id ? _('{name} (not installed)', {name: id}) : none;
        row.subtitle = withNow(help, GLib.markup_escape_text(name, -1));
        icon.set_from_gicon(app?.get_icon() ?? FALLBACK_ICON);
        reset.visible = settings.get_user_value(key) !== null;
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** Whether the app says it is of this kind (in its desktop file). */
export const isOfKind = kind => app => (app.get_categories() ?? '').split(';').includes(kind);
