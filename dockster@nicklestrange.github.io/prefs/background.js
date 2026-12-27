// SPDX-License-Identifier: GPL-2.0-or-later
//
// The colours of the dock, of its icons, and of the lines between them.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {_} from '../shared/language.js';
import {blurSubtitle} from './blur.js';
import {FILLS, ICON_TINTS, SEPARATORS} from './choices.js';
import {colourRow, gradientRows} from './colours.js';
import {comboRow, sliderRow, switchRow} from './rows.js';

const COLOUR_KEYS = ['dock-colour', 'dock-accent', 'dock-fill', 'gradient-colours', 'gradient-angle'];

/** Back to the colour the dock came with. */
function defaultColourRow(settings) {
    const row = new Adw.ActionRow({title: _('Default colour'),
        subtitle: _('Puts the dock back to the dark grey it came with, without a gradient.')});
    const button = new Gtk.Button({label: _('Restore'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => COLOUR_KEYS.forEach(key => settings.reset(key)));
    row.add_suffix(button);
    row.activatable_widget = button;
    const sync = () => (row.sensitive = COLOUR_KEYS.some(key => settings.get_user_value(key) !== null));
    sync();
    COLOUR_KEYS.forEach(key => settings.connect(`changed::${key}`, sync));
    return row;
}

/** The line around the dock. */
function borderRows(settings) {
    const width = sliderRow(settings, 'border-width', _('Border'),
        _('How thick the line around the dock is, in pixels. 0: no line.'),
        {lower: 0, upper: 8, step: 1, format: px => `${Math.round(px)}`});
    const colour = colourRow(settings, 'border-colour', _('Border colour'), _('The colour of that line.'));
    const sync = () => (colour.sensitive = settings.get_int('border-width') > 0);
    sync();
    settings.connect('changed::border-width', sync);
    return [width, colour];
}

export function backgroundGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Dock colour'), description: _('How the dock looks.')});
    const colour = colourRow(settings, 'dock-colour', _('Dock colour'),
        _('The colour of the dock’s background. Turn Transparency down to make it stronger.'));
    settings.bind('dock-accent', colour, 'sensitive', Gio.SettingsBindFlags.GET | Gio.SettingsBindFlags.INVERT_BOOLEAN);
    group.add(colour);
    group.add(switchRow(settings, 'dock-accent', _('Use the accent colour'),
        _('Gives the dock the accent colour you chose in GNOME’s settings, and follows it when you change it.')));
    group.add(comboRow(settings, 'dock-fill', _('Gradient'),
        _('Several colours that run into each other, instead of one.'), FILLS));
    gradientRows(settings,
        {fill: 'dock-fill', colours: 'gradient-colours', angle: 'gradient-angle'}).rows.forEach(row => group.add(row));
    group.add(defaultColourRow(settings));
    group.add(switchRow(settings, 'transparent', _('Transparent background'),
        _('Lets you see your wallpaper and windows through the dock. Off: the dock has a solid background.')));
    const level = sliderRow(settings, 'transparency', _('Transparency'),
        _('How see-through the dock is. 0% is solid; at 100% only the icons are left.'), {
            lower: 0,
            upper: 100,
            step: 5,
        });
    settings.bind('transparent', level, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(level);
    group.add(switchRow(settings, 'blur-my-shell', _('Blur my Shell'), blurSubtitle(_('the dock'))));
    group.add(sliderRow(settings, 'corner-roundness', _('Rounded corners'),
        _('How round the dock’s corners are. 0% is square; at 100% the ends are half circles.'),
        {lower: 0, upper: 100, step: 5, marks: [50]}));
    borderRows(settings).forEach(row => group.add(row));
    return group;
}

/** The colours of the apps' icons. */
export function iconColoursGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Icon colours'),
        description: _('Give all your apps and folders the same look, on the dock and on the desktop. Widgets keep their own colours.')});
    group.add(comboRow(settings, 'icon-tint', _('Colours of icons'), _('What colour the icons are.'), ICON_TINTS));
    const colour = colourRow(settings, 'icon-tint-colour', _('Your icon colour'),
        _('Used when Colours of icons above is set to “Your colour”.'));
    const sync = () => (colour.sensitive = settings.get_string('icon-tint') === 'colour');
    sync();
    settings.connect('changed::icon-tint', sync);
    group.add(colour);
    return group;
}

/** The lines between the kinds of things on it. */
export function separatorsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Separators')});
    group.add(switchRow(settings, 'separators', _('Separators'),
        _('Small dividers on the dock that keep your pinned apps, other open apps and folders apart.')));
    for (const row of [
        switchRow(settings, 'separator-running', _('Separator before other open apps'),
            _('The divider between your pinned apps and the apps that are only there because they’re open. Off: they stand next to each other.')),
        comboRow(settings, 'separator-style', _('Separator style'), _('What those dividers look like.'), SEPARATORS),
    ]) {
        settings.bind('separators', row, 'sensitive', Gio.SettingsBindFlags.GET);
        group.add(row);
    }
    return group;
}
