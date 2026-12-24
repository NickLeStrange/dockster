// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for how the dock looks: its background, the marks on its icons, and how windows minimise into it.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {badgesGroup, soundGroup} from './badges.js';
import {FILLS, INDICATOR_COLOURS, INDICATORS, MINIMIZE_EFFECTS, SEPARATORS, SIDES} from './choices.js';
import {colourRow, dockSample, gradientRow, presetsRow} from './colours.js';
import {comboRow, sliderRow, switchRow} from './rows.js';

const AROUND = ['outline', 'highlight', 'glow']; // these marks have no side
const WITH_ANGLE = ['linear', 'reflected', 'sweep', 'bands'];
const COLOUR_KEYS = ['dock-colour', 'dock-fill', 'gradient-colours', 'gradient-angle'];

/** Whether Blur my Shell is there and on, said under its switch. */
function blurSubtitle() {
    const help = 'Blur my Shell is a separate extension that gives things a frosted-glass look.';
    const id = 'blur-my-shell@aunetx';
    const installed = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()].some(dir =>
        GLib.file_test(GLib.build_filenamev([dir, 'gnome-shell', 'extensions', id]), GLib.FileTest.IS_DIR));
    if (!installed)
        return `${help} You don’t have it installed, so this does nothing for now.`;
    const on = new Gio.Settings({schema_id: 'org.gnome.shell'}).get_strv('enabled-extensions').includes(id);
    return on ? `${help} On: it blurs what’s behind the dock. Transparency then only counts if you’ve picked a dock colour, which goes over the blur.`
        : `${help} You have it, but it’s turned off, so this does nothing for now.`;
}

function appearanceGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Appearance', description: 'How the dock looks.'});
    group.add(colourRow(settings, 'dock-colour', 'Dock colour',
        'The colour of the dock’s background. Turn Transparency down to make it stronger.'));
    group.add(comboRow(settings, 'dock-fill', 'Gradient',
        'Several colours that run into each other, instead of one.', FILLS));
    const sample = new Adw.ActionRow({title: 'Your gradient', subtitle: 'What it looks like without transparency.'});
    sample.add_suffix(dockSample(settings));
    const angle = sliderRow(settings, 'gradient-angle', 'Direction',
        'Which way the colours run. 0° is to the right, 90° is down.',
        {lower: 0, upper: 360, step: 15, marks: [90, 180, 270], format: value => `${Math.round(value)}°`});
    const gradientRows = [
        sample,
        gradientRow(settings, 'gradient-colours', 'Gradient colours',
            'Two to six colours, in order. Click one to change it; + adds one and − removes the last.'),
        presetsRow(settings, 'gradient-colours'),
        angle,
    ];
    gradientRows.forEach(row => group.add(row));
    group.add(defaultColourRow(settings));
    const sync = () => {
        const style = settings.get_string('dock-fill');
        gradientRows.forEach(row => (row.visible = style !== 'solid'));
        angle.visible = WITH_ANGLE.includes(style);
    };
    sync();
    settings.connect('changed::dock-fill', sync);
    group.add(switchRow(settings, 'transparent', 'Transparent background',
        'Lets you see your wallpaper and windows through the dock. Off: the dock has a solid background.'));
    const level = sliderRow(settings, 'transparency', 'Transparency',
        'How see-through the dock is. 0% is solid; at 100% only the icons are left.', {lower: 0, upper: 100, step: 5});
    settings.bind('transparent', level, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(level);
    group.add(switchRow(settings, 'blur-my-shell', 'Blur my Shell', blurSubtitle()));
    group.add(sliderRow(settings, 'corner-roundness', 'Rounded corners',
        'How round the dock’s corners are. 0% is square; at 100% the ends are half circles.',
        {lower: 0, upper: 100, step: 5, marks: [50]}));
    group.add(switchRow(settings, 'separators', 'Separators',
        'Small dividers on the dock that keep your pinned apps, other open apps and folders apart.'));
    const style = comboRow(settings, 'separator-style', 'Separator style', 'What those dividers look like.', SEPARATORS);
    settings.bind('separators', style, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(style);
    group.add(switchRow(settings, 'icon-zoom', 'Zoom icons', 'Icons get bigger as you move the mouse pointer over them, like under a magnifying glass.'));
    const zoom = sliderRow(settings, 'icon-zoom-size', 'Zoom size',
        'How big an icon gets when you point at it. 200% is twice its normal size.', {lower: 110, upper: 250, step: 10});
    settings.bind('icon-zoom', zoom, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(zoom);
    return group;
}

/** Back to the colour the dock came with. */
function defaultColourRow(settings) {
    const row = new Adw.ActionRow({title: 'Default colour', subtitle: 'Puts the dock back to the dark grey it came with, without a gradient.'});
    const button = new Gtk.Button({label: 'Restore', valign: Gtk.Align.CENTER});
    button.connect('clicked', () => COLOUR_KEYS.forEach(key => settings.reset(key)));
    row.add_suffix(button);
    row.activatable_widget = button;
    const sync = () => (row.sensitive = COLOUR_KEYS.some(key => settings.get_user_value(key) !== null));
    sync();
    COLOUR_KEYS.forEach(key => settings.connect(`changed::${key}`, sync));
    return row;
}

/** The marks that show an app is open. */
function indicatorGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Running indicator',
        description: 'The marks on an icon that show the app is open, or busy with something.'});
    group.add(comboRow(settings, 'indicator-style', 'Style', 'What the marks look like.', INDICATORS));
    const side = comboRow(settings, 'indicator-side', 'Side of the icon',
        'Where the marks go. Outline, Highlight and Glow go all the way round, so they don’t use this.', SIDES);
    group.add(side);
    group.add(comboRow(settings, 'indicator-colour', 'Colour', 'What colour the marks are.', INDICATOR_COLOURS));
    const own = colourRow(settings, 'indicator-custom-colour', 'Your colour',
        'Used when Colour above is set to “Your colour”.');
    group.add(own);
    const gradient = [
        gradientRow(settings, 'indicator-gradient-colours', 'Marks’ gradient', 'The colours that run along the marks, in order.'),
        presetsRow(settings, 'indicator-gradient-colours'),
    ];
    gradient.forEach(row => group.add(row));
    group.add(switchRow(settings, 'show-progress', 'Progress of tasks',
        'A bar under the icon fills up while an app is copying, downloading and so on. If the app doesn’t say how far it is, ' +
        'a light glides back and forth. Not every app reports this. It uses the colour above.'));
    const sync = () => {
        side.sensitive = !AROUND.includes(settings.get_string('indicator-style'));
        const colour = settings.get_string('indicator-colour');
        own.sensitive = colour === 'custom';
        gradient.forEach(row => (row.visible = colour === 'gradient'));
    };
    sync();
    settings.connect('changed::indicator-style', sync);
    settings.connect('changed::indicator-colour', sync);
    return group;
}

/** The minimise effect, and its speed and scale (which GNOME's own animation doesn't have). */
function effectsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Minimise effect',
        description: 'Minimising puts a window away without closing it. To try a change, minimise a window and bring it back.'});
    group.add(comboRow(settings, 'minimize-effect', 'Effect',
        'What a window looks like on its way to the dock. Coming back, it does the same in reverse.', MINIMIZE_EFFECTS));
    const rows = [
        sliderRow(settings, 'effect-speed', 'Animation speed',
            'How fast it plays. 100% is normal, 200% is twice as fast, 50% is half as fast.',
            {lower: 25, upper: 300, step: 5, marks: [100]}),
        sliderRow(settings, 'effect-scale', 'Animation scale',
            'How big and showy the movement is. 100% is normal; lower is calmer, higher is wilder.',
            {lower: 50, upper: 200, step: 5, marks: [100]}),
    ];
    const sync = () => rows.forEach(row => (row.sensitive = settings.get_string('minimize-effect') !== 'gnome'));
    settings.connect('changed::minimize-effect', sync);
    sync();
    rows.forEach(row => group.add(row));
    return group;
}

export function lookPage(settings) {
    const page = new Adw.PreferencesPage({title: 'Look', icon_name: 'applications-graphics-symbolic'});
    page.add(appearanceGroup(settings));
    page.add(indicatorGroup(settings));
    page.add(badgesGroup(settings));
    page.add(soundGroup(settings));
    page.add(effectsGroup(settings));
    return page;
}
