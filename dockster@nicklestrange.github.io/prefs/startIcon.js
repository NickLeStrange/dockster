// SPDX-License-Identifier: GPL-2.0-or-later
//
// The row for the start menu's icon: GNOME's own, this system's logo, one of those in logos/, or any image.

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {logos, startIcon, systemIcon} from '../shared/startIcons.js';
import {pictureAt} from './apps.js';
import {chooseImage} from './images.js';
import {withNow} from './rows.js';

const KEY = 'start-menu-icon';

export function startIconRow(settings, window) {
    const row = new Adw.ExpanderRow({title: _('Icon')});
    const preview = new Gtk.Image({pixel_size: 32});
    row.add_prefix(preview);
    const system = GLib.get_os_info('NAME') ?? _('your system');
    const choices = [['', _('GNOME’s own')], ['system', _('Your system’s ({name})', {name: system})], ...logos()];
    const box = new Gtk.FlowBox({
        selection_mode: Gtk.SelectionMode.NONE,
        homogeneous: true,
        min_children_per_line: 4,
        max_children_per_line: 9,
        margin_top: 8,
        margin_bottom: 8,
        margin_start: 8,
        margin_end: 8,
    });
    const buttons = new Map();
    const show = (image, value) => {
        if (value)
            image.set_from_gicon(value === 'system' ? systemIcon() : startIcon({get_string: () => value}, pictureAt));
        else
            image.set_from_icon_name('start-here-symbolic');
    };
    for (const [value, name] of choices) {
        const image = new Gtk.Image({pixel_size: 36});
        show(image, value);
        const button = new Gtk.ToggleButton({child: image, tooltip_text: name, css_classes: ['flat']});
        button.update_property([Gtk.AccessibleProperty.LABEL], [name]);
        button.connect('clicked', () => {
            settings.set_string(KEY, value);
            sync();
        });
        buttons.set(value, button);
        box.append(button);
    }
    row.add_row(new Gtk.ListBoxRow({child: box, activatable: false}));
    const own = new Adw.ActionRow({title: _('Your own image'),
        subtitle: _('Any picture on your PC. A square one looks best.')});
    const choose = new Gtk.Button({label: _('Choose…'), valign: Gtk.Align.CENTER});
    choose.connect('clicked',
        () => chooseImage(window, _('Icon for the start menu'), uri => settings.set_string(KEY, uri)));
    own.add_suffix(choose);
    own.activatable_widget = choose;
    row.add_row(own);

    const sync = () => {
        const value = settings.get_string(KEY), known = choices.find(([v]) => v === value);
        buttons.forEach((button, v) => (button.active = v === value));
        const icon = startIcon(settings, pictureAt);
        if (icon)
            preview.set_from_gicon(icon);
        else
            preview.set_from_icon_name('start-here-symbolic');
        const now = known ? known[1] : icon ? _('your own image') : _('your image is gone, so GNOME’s own');
        row.subtitle = withNow(_('The picture on the button: your Linux system’s logo, or an image of your own.'),
            GLib.markup_escape_text(now, -1));
    };
    sync();
    settings.connect(`changed::${KEY}`, sync);
    return row;
}
