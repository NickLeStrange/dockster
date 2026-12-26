// SPDX-License-Identifier: GPL-2.0-or-later
//
// Rows for a colour, and for the colours of a gradient.

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';

import {parseColour} from '../shared/colours.js';
import {drawGradient, MAX_COLOURS, MIN_COLOURS, PRESETS} from '../shared/gradients.js';
import {_} from '../shared/language.js';
import {roundedBox} from '../shared/shapes.js';
import {iconButton, resetButton} from './rows.js';

const SAMPLE = {width: 200, height: 40};

const toHex = ({red, green, blue}) =>
    `#${[red, green, blue].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;

function toRgba(hex) {
    const colour = new Gdk.RGBA();
    colour.parse(hex);
    return colour;
}

/** A button that shows a colour and opens GNOME's colour chooser. */
function colourButton(title, hex, chosen) {
    const button = new Gtk.ColorDialogButton({
        dialog: new Gtk.ColorDialog({title, with_alpha: false}),
        rgba: toRgba(hex),
        valign: Gtk.Align.CENTER,
    });
    button.connect('notify::rgba', () => chosen(toHex(button.rgba)));
    return button;
}

/** A colour to choose, and a button back to the default. */
export function colourRow(settings, key, title, subtitle) {
    const row = new Adw.ActionRow({title, subtitle});
    const reset = resetButton(settings, key);
    const button = colourButton(title, settings.get_string(key), hex => {
        if (hex !== settings.get_string(key))
            settings.set_string(key, hex);
    });
    row.add_suffix(reset);
    row.add_suffix(button);
    row.activatable_widget = button;
    const sync = () => {
        const hex = settings.get_string(key);
        if (hex !== toHex(button.rgba))
            button.rgba = toRgba(hex);
        reset.visible = settings.get_user_value(key) !== null;
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** A picture of a gradient; gradient() gives it as gradients.js has them. */
function sample({width, height}, gradient) {
    const area = new Gtk.DrawingArea({content_width: width, content_height: height, valign: Gtk.Align.CENTER});
    area.set_draw_func((_area, cr, w, h) => {
        roundedBox(cr, 0, 0, w, h, Math.min(10, h / 3));
        cr.clip();
        drawGradient(cr, w, h, gradient());
        cr.$dispose();
    });
    return area;
}

/** The colours of a gradient, in order: change, add or remove them. */
export function gradientRow(settings, key, title, subtitle) {
    const row = new Adw.ActionRow({title, subtitle});
    const box = new Gtk.Box({spacing: 4, valign: Gtk.Align.CENTER});
    row.add_suffix(box);
    const read = () => settings.get_strv(key);
    const write = colours => settings.set_strv(key, colours);
    let shown = null;
    const sync = () => {
        const colours = read();
        if (colours.join() === shown)
            return; // the button that was used shows it already
        shown = colours.join();
        for (let child = box.get_first_child(); child; child = box.get_first_child())
            box.remove(child);
        colours.forEach((hex, i) => box.append(colourButton(_('Colour {number}', {number: i + 1}), hex, changed => {
            const next = read().with(i, changed);
            shown = next.join();
            write(next);
        })));
        const fewer = iconButton('list-remove-symbolic', _('Remove the last colour'), () => write(read().slice(0, -1)));
        const more = iconButton('list-add-symbolic', _('Add a colour'), () => write([...read(), read()[0]]));
        fewer.sensitive = colours.length > MIN_COLOURS;
        more.sensitive = colours.length < MAX_COLOURS;
        box.append(fewer);
        box.append(more);
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** Ready-made gradients: click one to use its colours. */
export function presetsRow(settings, key) {
    const row = new Adw.ActionRow({title: _('Ready-made colours'), subtitle: _('Click one to use it. You can change its colours above.')});
    const grid = new Gtk.Grid({column_spacing: 6, row_spacing: 6, margin_top: 8, margin_bottom: 8, valign: Gtk.Align.CENTER});
    PRESETS.forEach(([english, colours], i) => {
        const name = _(english);
        const gradient = {style: 'linear', angle: 0, colours: colours.map(parseColour)};
        const button = new Gtk.Button({child: sample({width: 44, height: 24}, () => gradient), tooltip_text: name, css_classes: ['flat']});
        button.update_property([Gtk.AccessibleProperty.LABEL], [name]);
        button.connect('clicked', () => settings.set_strv(key, colours));
        grid.attach(button, i % 4, Math.floor(i / 4), 1, 1);
    });
    row.add_suffix(grid);
    return row;
}

/** What the dock's gradient looks like, wide as a dock. */
export function dockSample(settings) {
    const area = sample(SAMPLE, () => ({
        style: settings.get_string('dock-fill') === 'solid' ? 'linear' : settings.get_string('dock-fill'),
        angle: settings.get_int('gradient-angle'),
        colours: settings.get_strv('gradient-colours').map(parseColour),
    }));
    for (const key of ['dock-fill', 'gradient-angle', 'gradient-colours'])
        settings.connect(`changed::${key}`, () => area.queue_draw());
    return area;
}
