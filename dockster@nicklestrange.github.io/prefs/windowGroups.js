// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Apps: windows that go with another app's icon.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {classOf, GROUPS, OPENERS, readRules, setOpener, ungroup} from '../shared/windowGroups.js';
import {chooseApp, FALLBACK_ICON} from './apps.js';
import {listRows, removeButton} from './rows.js';

const appWith = id => Gio.AppInfo.get_all().find(app => app.get_id() === id) ?? null;
const nameOf = who => classOf(who) ?? appWith(who)?.get_display_name() ?? who.replace(/\.desktop$/, '');

function appRow(who, title, subtitle, tooltip, removed) {
    const row = new Adw.ActionRow({title: GLib.markup_escape_text(title, -1),
        subtitle: GLib.markup_escape_text(subtitle, -1)});
    row.add_prefix(new Gtk.Image({gicon: appWith(who)?.get_icon() ?? FALLBACK_ICON, pixel_size: 32}));
    row.add_suffix(removeButton(tooltip, removed));
    return row;
}

export function windowGroupsGroup(settings, window) {
    const group = new Adw.PreferencesGroup({title: _('Windows that belong together'),
        description: _('Some apps open windows that get an icon of their own, such as an extension’s settings opened from Extension Manager. ' +
            'Here they can share the app’s icon. Apps you’ve pinned always keep their own icon.')});
    const add = new Adw.ActionRow({
        title: _('Group what an app opens…'),
        activatable: true,
        subtitle: _('Choose an app. From then on, windows that open while you’re using it go under its icon, and Dockster remembers them.'),
    });
    add.add_suffix(new Gtk.Image({icon_name: 'list-add-symbolic'}));
    add.connect('activated',
        () => chooseApp(window, _('Group what this app opens'), '', app => setOpener(settings, app.get_id(), true)));
    group.add(add);
    listRows(settings, OPENERS, group,
        () => settings.get_strv(OPENERS).map(id => appRow(id, nameOf(id), _('Windows it opens go under its icon.'),
            _('Stop grouping what it opens'), () => setOpener(settings, id, false))));
    listRows(settings, GROUPS, group,
        () => Object.entries(readRules(settings)).map(([who, host]) => appRow(who, nameOf(who), _('Goes under {name}.',
            {name: nameOf(host)}),
            _('Give it its own icon again'), () => ungroup(settings, who))));
    return group;
}
