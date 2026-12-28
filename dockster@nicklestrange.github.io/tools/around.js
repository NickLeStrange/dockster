// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is around a screenshot once drawings beside it made it larger (editor.js): GNOME's own colour, the accent
// colour, one of the user's, or nothing. It stays chosen for the next one.

import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import Gtk from 'gi://Gtk?version=4.0';

import {_} from '../shared/language.js';
import {AROUND} from '../prefs/choices.js';
import {colourButton} from '../prefs/colours.js';

const KEY = 'screenshot-around', COLOUR = 'screenshot-around-colour';
const WINDOW = {light: '#fafafb', dark: '#222226'}; // the windows of GNOME's apps

export class Around {
    /** changed(): it is another */
    constructor(settings, changed) {
        this._settings = settings;
        const signals = [KEY, COLOUR].map(key => settings.connect(`changed::${key}`, changed));
        const style = Adw.StyleManager.get_default(), looks = ['notify::dark', 'notify::accent-color'].map(name =>
            style.connect(name, changed));
        this.stop = () => {
            signals.forEach(id => settings.disconnect(id));
            looks.forEach(id => style.disconnect(id));
        };
    }

    /** A Gdk.RGBA, or null for see-through. */
    get colour() {
        const kind = this._settings.get_string(KEY), style = Adw.StyleManager.get_default(), rgba = new Gdk.RGBA();
        if (kind === 'transparent')
            return null;
        if (kind === 'accent')
            return style.get_accent_color_rgba();
        rgba.parse(kind === 'own' ? this._settings.get_string(COLOUR) : WINDOW[style.dark ? 'dark' : 'light']);
        return rgba;
    }

    makeButton() {
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6, margin_top: 6, margin_bottom: 6,
            margin_start: 6, margin_end: 6});
        box.append(new Gtk.Label({label: _('Colour of the room around it'), css_classes: ['heading'], xalign: 0}));
        box.append(new Gtk.Label({label: _('Draw beside the picture, and it gets larger. This fills the new part.'),
            wrap: true, max_width_chars: 34, xalign: 0, css_classes: ['dimmed']}));
        let first = null;
        for (const [kind, name] of AROUND) {
            const check = new Gtk.CheckButton({label: _(name), group: first,
                active: this._settings.get_string(KEY) === kind});
            first ??= check;
            check.connect('toggled', () => check.active && this._settings.set_string(KEY, kind));
            if (kind !== 'own') {
                box.append(check);
                continue;
            }
            const line = new Gtk.Box({spacing: 12});
            check.hexpand = true;
            line.append(check);
            line.append(colourButton(_(name), this._settings.get_string(COLOUR), hex => {
                this._settings.set_string(COLOUR, hex);
                check.active = true;
            }));
            box.append(line);
        }
        return new Gtk.MenuButton({icon_name: 'preferences-desktop-wallpaper-symbolic',
            tooltip_text: _('Colour of the room around it'), popover: new Gtk.Popover({child: box})});
    }
}

/** The parts of the whole that are beside a picture this large: [[x, y, width, height], …] */
export function beside({x, y, width, height}, w, h) {
    return [[x, y, width, -y], [x, h, width, y + height - h], [x, 0, -x, h], [w, 0, x + width - w, h]]
        .filter(([, , wide, high]) => wide > 0 && high > 0);
}
