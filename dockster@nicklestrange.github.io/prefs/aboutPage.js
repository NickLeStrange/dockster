// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page About: what this is, which version, whose, and where it comes from.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {_, listText} from '../shared/language.js';

const WIDTH = 520; // px
const LICENCE = 'https://www.gnu.org/licenses/old-licenses/gpl-2.0.html';

const centred = (label, classes, props = {}) => new Gtk.Label({
    label,
    css_classes: classes,
    wrap: true,
    justify: Gtk.Justification.CENTER,
    ...props,
});

function heading(metadata) {
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 12, margin_bottom: 12});
    box.append(centred(metadata.name, ['title-1']));
    box.append(new Gtk.Label({
        label: _('Version {version}', {version: metadata['version-name']}),
        css_classes: ['accent', 'heading'],
        halign: Gtk.Align.CENTER,
    }));
    box.append(centred(_('A dock for GNOME that does more than look good.'), ['title-4']));
    box.append(centred(_('Your apps, folders, browser tabs, notes and more, all in one bar at the edge of your screen.'),
        ['body']));
    return box;
}

function fact(title, subtitle) {
    return new Adw.ActionRow({title, subtitle, css_classes: ['property'], subtitle_selectable: true});
}

function link(title, subtitle, uri) {
    const row = new Adw.ActionRow({title, subtitle, activatable: true});
    row.add_suffix(new Gtk.Image({icon_name: 'adw-external-link-symbolic'}));
    row.connect('activated', () => new Gtk.UriLauncher({uri}).launch(row.get_root(), null, null));
    return row;
}

export function aboutPage(metadata) {
    const page = new Adw.PreferencesPage({title: _('About'), icon_name: 'help-about-symbolic'});
    const about = new Adw.PreferencesGroup();
    const facts = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list']});
    const versions = metadata['shell-version'].map(String);
    for (const row of [
        fact(_('Works with'), _('GNOME {versions}, on Wayland', {versions: listText(versions)})),
        fact(_('Copyright'), '© 2026 NickLeStrange'),
        link(_('Licence'), _('GPL 2.0 or later: free to use, change and share.'), LICENCE),
        link(_('Dockster on GitHub'), _('The code, the guide, and where to report a problem.'), metadata.url),
    ])
        facts.append(row);
    const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 12});
    box.append(heading(metadata));
    box.append(facts);
    about.add(new Adw.Clamp({child: box, maximum_size: WIDTH}));
    page.add(about);
    return page;
}
