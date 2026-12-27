// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for how the dock looks: its background, the marks on its icons, and how windows minimise into it.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {drawnLook} from '../shared/indicatorLooks.js';
import {_} from '../shared/language.js';
import {badgesGroup, mediaGroup, soundGroup} from './badges.js';
import {blurSubtitle} from './blur.js';
import {
    FILLS, HOVER_EFFECTS, ICON_MOTIONS, ICON_TINTS, INDICATOR_ARRIVALS, INDICATOR_COLOURS, INDICATOR_MOTIONS,
    INDICATORS, LAUNCH_EFFECTS,
    MINIMIZE_EFFECTS, SEPARATORS, SIDES, WINDOW_EFFECTS,
} from './choices.js';
import {colourRow, gradientRow, gradientRows, presetsRow} from './colours.js';
import {arrivalPreview, hoverPreview, iconMotionPreview, indicatorPreview, launchPreview,
    markMotionPreview} from './motionPreview.js';
import {panelsGroup} from './panels.js';
import {withPreview} from './preview.js';
import {comboRow, sliderRow, switchRow} from './rows.js';
import {solidGroup} from './solid.js';

const AROUND = ['outline', 'highlight', 'glow']; // these simple marks have no side
const COLOUR_KEYS = ['dock-colour', 'dock-accent', 'dock-fill', 'gradient-colours', 'gradient-angle'];

function appearanceGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Appearance'), description: _('How the dock looks.')});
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

/** The colours of the apps' icons. */
function iconsGroup(settings) {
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

/** What icons do under the pointer, and while their app starts. */
function movingGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Moving icons'),
        description: _('What an icon does when you point at it, while its app is starting, and all the time. ' +
            'Icons stand still if animations are switched off in GNOME’s own settings.')});
    group.add(withPreview(comboRow(settings, 'launch-effect', _('When an app starts'),
        _('It goes on until the app’s window is there.'), LAUNCH_EFFECTS), launchPreview(settings)));
    const hover = withPreview(comboRow(settings, 'hover-effect', _('When you point at an icon'),
        _('Not used while Zoom icons, below, is on.'), HOVER_EFFECTS), hoverPreview(settings));
    group.add(hover);
    group.add(switchRow(settings, 'icon-zoom', _('Zoom icons'),
        _('Icons get bigger as you move the mouse pointer over them, like under a magnifying glass. It suits a dock better than a taskbar.')));
    const zoom = sliderRow(settings, 'icon-zoom-size', _('Zoom size'),
        _('How big an icon gets when you point at it. 200% is twice its normal size.'), {
            lower: 110,
            upper: 250,
            step: 10,
        });
    settings.bind('icon-zoom', zoom, 'sensitive', Gio.SettingsBindFlags.GET);
    settings.bind('icon-zoom', hover, 'sensitive', Gio.SettingsBindFlags.GET | Gio.SettingsBindFlags.INVERT_BOOLEAN);
    group.add(zoom);
    group.add(withPreview(comboRow(settings, 'icon-motion', _('All the time'),
        _('What the icons of your apps and folders do by themselves, to go with widgets that move.'), ICON_MOTIONS),
        iconMotionPreview(settings)));
    group.add(switchRow(settings, 'looks-pause', _('Pause while you point at something'),
        _('Everything that moves by itself, such as animated widgets, waits while the mouse pointer is on the dock or on something on your desktop.')));
    group.add(switchRow(settings, 'looks-save-battery', _('Battery saving'),
        _('On battery, everything that moves by itself is drawn less often. It looks a little less smooth, and your battery lasts longer.')));
    return group;
}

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

/** The marks that show an app is open. */
function indicatorGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Running indicator'),
        description: _('The marks on an icon that show the app is open, or busy with something.')});
    group.add(withPreview(comboRow(settings, 'indicator-style', _('Style'),
        _('What the marks look like. The picture shows an app with two windows, in use and not in use.'), INDICATORS),
        indicatorPreview(settings)));
    const side = comboRow(settings, 'indicator-side', _('Side of the icon'),
        _('Where the marks go. Those that go around the icon, or on it, don’t use this.'), SIDES);
    group.add(side);
    group.add(comboRow(settings, 'indicator-colour', _('Colour'), _('What colour the marks are.'), INDICATOR_COLOURS));
    const own = colourRow(settings, 'indicator-custom-colour', _('Your colour'),
        _('Used when Colour above is set to “Your colour”.'));
    group.add(own);
    const gradient = [
        gradientRow(settings, 'indicator-gradient-colours', _('Marks’ gradient'),
            _('The colours that run along the marks, in order.')),
        presetsRow(settings, 'indicator-gradient-colours'),
    ];
    gradient.forEach(row => group.add(row));
    group.add(withPreview(comboRow(settings, 'indicator-arrival', _('When an app opens'), _('How its marks appear.'),
        INDICATOR_ARRIVALS),
        arrivalPreview(settings)));
    group.add(withPreview(comboRow(settings, 'indicator-motion', _('While an app is running'),
        _('What the marks do by themselves.'), INDICATOR_MOTIONS),
        markMotionPreview(settings)));
    group.add(switchRow(settings, 'show-progress', _('Progress of tasks'),
        _('A bar under the icon fills up while an app is copying, downloading and so on. If the app doesn’t say how far it is, ' +
        'a light glides back and forth. Not every app reports this. It uses the colour above.')));
    const sync = () => {
        const style = settings.get_string('indicator-style');
        side.sensitive = !AROUND.includes(style) && !drawnLook(style)?.around;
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
    const group = new Adw.PreferencesGroup({title: _('Window animations'),
        description: _('How windows come and go. Minimising puts a window away without closing it.')});
    group.add(comboRow(settings, 'open-effect', _('Opening a window'),
        _('What a window does when it first appears: this in reverse.'), WINDOW_EFFECTS));
    group.add(comboRow(settings, 'close-effect', _('Closing a window'), _('What a window does when you close it.'),
        WINDOW_EFFECTS));
    group.add(comboRow(settings, 'minimize-effect', _('Minimising a window'),
        _('What a window does on its way to the dock. Coming back, it does the same in reverse.'), MINIMIZE_EFFECTS));
    const rows = [
        sliderRow(settings, 'effect-speed', _('Animation speed'),
            _('How fast it plays. 100% is normal, 200% is twice as fast, 50% is half as fast.'),
            {lower: 25, upper: 300, step: 5, marks: [100]}),
        sliderRow(settings, 'effect-scale', _('Animation scale'),
            _('How big and showy the movement is. 100% is normal; lower is calmer, higher is wilder.'),
            {lower: 50, upper: 200, step: 5, marks: [100]}),
    ];
    const keys = ['open-effect', 'close-effect', 'minimize-effect'];
    const sync = () => rows.forEach(row => (row.sensitive = keys.some(key => settings.get_string(key) !== 'gnome')));
    keys.forEach(key => settings.connect(`changed::${key}`, sync));
    sync();
    rows.forEach(row => group.add(row));
    return group;
}

export function lookPage(settings) {
    const page = new Adw.PreferencesPage({title: _('Look'), icon_name: 'applications-graphics-symbolic'});
    page.add(appearanceGroup(settings));
    page.add(solidGroup(settings));
    page.add(iconsGroup(settings));
    page.add(panelsGroup(settings));
    page.add(movingGroup(settings));
    page.add(indicatorGroup(settings));
    page.add(badgesGroup(settings));
    page.add(soundGroup(settings));
    page.add(mediaGroup(settings));
    page.add(effectsGroup(settings));
    return page;
}
