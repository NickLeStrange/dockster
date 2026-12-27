// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Dock: the folders and drives on the dock, and the app folders.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {DRIVE_CHOICES, DROP_ACTIONS} from './choices.js';
import {comboRow, listRows, removeButton, unlessLocked} from './rows.js';

/** Folders: those pinned, each with a remove button; Add Folder… (any folder); items shown before scrolling. */
export function foldersGroup(settings, window) {
    const group = new Adw.PreferencesGroup({
        title: _('Folders'),
        description: _('Folders you’ve put on the dock. Click one there to see what’s in it, without opening Files.'),
    });
    const add = new Gtk.Button({label: _('Add Folder…'), valign: Gtk.Align.CENTER, css_classes: ['flat']});
    add.connect('clicked', () => {
        const dialog = new Gtk.FileDialog({title: _('Add a Folder to the Dock'), modal: true});
        dialog.select_folder(window, null, (_d, res) => {
            let folder;
            try {
                folder = dialog.select_folder_finish(res);
            } catch {
                return; // cancelled
            }
            const pinned = settings.get_strv('folders');
            if (folder && !pinned.includes(folder.get_uri()))
                settings.set_strv('folders', [...pinned, folder.get_uri()]);
        });
    });
    group.set_header_suffix(unlessLocked(settings, add));

    const items = new Adw.SpinRow({
        title: _('Items shown before scrolling'),
        subtitle: _('How many files or apps you see at once when you click a folder on the dock. Scroll to see the rest.'),
        adjustment: new Gtk.Adjustment({lower: 1, upper: 60, step_increment: 1}),
    });
    settings.bind('folder-items', items, 'value', Gio.SettingsBindFlags.DEFAULT);
    group.add(items);
    group.add(comboRow(settings, 'drop-action', _('Dropping files on a folder'),
        _('Drag files from the Files app onto a folder on the dock to put them there. Hold Ctrl to copy or Shift to move, whatever you choose here.'),
        DROP_ACTIONS));
    group.add(comboRow(settings, 'show-drives', _('USB sticks and drives'),
        _('A drive you connect shows up on the dock until you take it out. Click it to see what’s on it. ' +
        'Right-click it and choose “Eject” before you unplug it.'),
        DRIVE_CHOICES));

    listRows(settings, 'folders', group, () => {
        const uris = settings.get_strv('folders');
        if (!uris.length) {
            return [new Adw.ActionRow({title: _('No folders yet'),
                subtitle: _('Choose “Add Folder…” above to put one on the dock, such as Downloads.')})];
        }
        return uris.map(uri => {
            const file = Gio.File.new_for_uri(uri);
            const [title, subtitle] = [file.get_basename(),
                file.get_path() ?? uri].map(text => GLib.markup_escape_text(text, -1));
            const row = new Adw.ActionRow({title, subtitle});
            row.add_prefix(new Gtk.Image({icon_name: 'folder-symbolic'}));
            row.add_suffix(unlessLocked(settings, removeButton(_('Remove from Dock'), () =>
                settings.set_strv('folders', settings.get_strv('folders').filter(other => other !== uri)))));
            return row;
        });
    });
    return group;
}

/** App folders: each one's name, to change, and a button to take it apart. They are made on the dock. */
export function appFoldersGroup(settings) {
    const key = 'app-groups';
    const group = new Adw.PreferencesGroup({title: _('App folders'),
        description: _('Several apps under one icon. To make one, drag an app on the dock onto the middle of another. ' +
            'Drag more apps onto it to add them.')});
    const read = () => settings.get_value(key).deepUnpack();
    const write = groups => settings.set_value(key, new GLib.Variant('a(ssas)', groups));
    listRows(settings, key, group, () => {
        const groups = read(), apps = Gio.AppInfo.get_all();
        if (!groups.length) {
            return [new Adw.ActionRow({title: _('No app folders yet'),
                subtitle: _('Once you’ve made one on the dock, you can rename or remove it here.')})];
        }
        return groups.map(([id, name, ids]) => {
            const names = ids.map(i => apps.find(a => a.get_id() === i)?.get_display_name()).filter(Boolean);
            const row = new Adw.EntryRow({
                title: _('Name of the folder with {names}', {names: GLib.markup_escape_text(names.join(', '), -1)}),
                text: name,
                show_apply_button: true,
            });
            row.add_prefix(new Gtk.Image({icon_name: 'view-grid-symbolic'}));
            row.connect('apply', () => {
                const text = row.text.trim();
                if (text)
                    write(read().map(g => g[0] === id ? [id, text, g[2]] : g));
                else
                    row.text = name;
            });
            row.add_suffix(unlessLocked(settings, removeButton(_('Remove the folder; its apps stay on the dock'), () =>
                write(read().filter(g => g[0] !== id)))));
            return row;
        });
    });
    return group;
}
