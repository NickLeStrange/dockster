// SPDX-License-Identifier: GPL-2.0-or-later
//
// The language, and starting again.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {restoreDefaults} from '../shared/defaults.js';
import {_, LANGUAGES} from '../shared/language.js';
import {comboRow} from './rows.js';
import {plainLookRow} from './superThemes.js';

export function languageGroup(settings) {
    const group = new Adw.PreferencesGroup();
    const row = comboRow(settings, 'language', _('Language'),
        _('The language of the dock and of this window. If your PC’s own isn’t in the list, that is British English.'),
        [['', _('Same as this PC')], ...LANGUAGES]);
    row.add_prefix(new Gtk.Image({icon_name: 'preferences-desktop-locale-symbolic'}));
    group.add(row);
    return group;
}

function askReset(settings, window) {
    const keep = new Adw.SwitchRow({title: _('Keep my folders, app folders and what’s on the desktop'), active: true});
    const list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list']});
    list.append(keep);
    const dialog = new Adw.AlertDialog({
        heading: _('Restore default settings?'),
        body: _('Everything you’ve changed in Dockster goes back to how it was when you installed it. This can’t be undone. Your pinned apps stay.'),
        extra_child: list,
        default_response: 'cancel',
        close_response: 'cancel',
    });
    dialog.add_response('cancel', _('Cancel'));
    dialog.add_response('reset', _('Restore'));
    dialog.set_response_appearance('reset', Adw.ResponseAppearance.DESTRUCTIVE);
    dialog.connect('response::reset', () => restoreDefaults(settings, {keepFolders: keep.active}));
    dialog.present(window);
}

/** Everything back to how the dock came. */
export function resetGroup(settings, window) {
    const group = new Adw.PreferencesGroup({title: _('Start again'),
        description: _('If you’ve changed so much that you’d rather have the dock as it was when you installed it.')});
    group.add(plainLookRow(settings));
    const row = new Adw.ActionRow({title: _('Restore default settings'),
        subtitle: _('Undoes all your changes on all pages. You’re asked first.')});
    const button = new Gtk.Button({
        label: _('Restore…'),
        valign: Gtk.Align.CENTER,
        css_classes: ['destructive-action'],
    });
    button.connect('clicked', () => askReset(settings, window));
    row.add_suffix(button);
    row.activatable_widget = button;
    group.add(row);
    return group;
}
