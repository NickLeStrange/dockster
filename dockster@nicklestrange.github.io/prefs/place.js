// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where the dock is, how large, when it hides, and what makes it easy and safe to use.

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {isFree, isUpright, setFree} from '../shared/dockPlace.js';
import {_} from '../shared/language.js';
import {ALIGNED_ACROSS, ALIGNED_DOWN, CONTRAST_CHOICES, DISPLAY_CHOICES, HIDE_ANIMATIONS, HIDE_MODES,
    POSITIONS} from './choices.js';
import {comboRow, distanceRow, sliderRow, switchRow} from './rows.js';

/** Its edge, where along that, or free. */
function placeRows(settings) {
    const title = _('Alignment');
    const help = _('Where along that edge the dock is. A taskbar takes all of it.');
    const position = comboRow(settings, 'position', _('Position'),
        _('Which edge of the screen the dock is on.'), POSITIONS);
    const across = comboRow(settings, 'dock-alignment', title, help, ALIGNED_ACROSS);
    const down = comboRow(settings, 'dock-alignment', title, help, ALIGNED_DOWN);
    const free = new Adw.SwitchRow({title: _('Free-floating dock'),
        subtitle: _('Puts the dock wherever you like. Drag it by the dots at its start, or any other empty part. ' +
            'It remembers where you put it, on each display.')});
    free.connect('notify::active',
        () => free.active !== settings.get_boolean('dock-free') && setFree(settings, free.active));
    const upright = switchRow(settings, 'dock-upright', _('Upright'),
        _('The free-floating dock stands up, instead of lying down.'));
    const back = new Adw.ActionRow({title: _('Usual place'),
        subtitle: _('Puts the free-floating dock near the edge chosen above, in case you lost it.')});
    const button = new Gtk.Button({label: _('Put Back'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => settings.reset('dock-places'));
    back.add_suffix(button);
    const sync = () => {
        const isDock = !settings.get_boolean('taskbar');
        const floats = isFree(settings);
        const isSide = isUpright(settings.get_string('position'));
        position.sensitive = !floats;
        [[across, !isSide],
            [down, isSide]].forEach(([row, visible]) => row.set({visible, sensitive: isDock && !floats}));
        free.active = settings.get_boolean('dock-free');
        free.sensitive = isDock;
        upright.visible = back.visible = floats;
        button.sensitive = settings.get_value('dock-places').n_children() > 0;
    };
    sync();
    ['position', 'taskbar', 'dock-free', 'dock-places'].forEach(key => settings.connect(`changed::${key}`, sync));
    return [position, across, down, free, upright, back];
}

/** Which displays have a dock. */
function displayRows(settings) {
    const rows = [comboRow(settings, 'displays', _('Show the dock on'), _('Which of your screens have a dock.'),
        DISPLAY_CHOICES)];
    const key = 'chosen-displays';
    const monitors = Gdk.Display.get_default().get_monitors();
    for (let i = 0; i < monitors.get_n_items(); i++) {
        const monitor = monitors.get_item(i), connector = monitor.get_connector();
        if (!connector) // it can't be told from others
            continue;
        const row = new Adw.SwitchRow({title: GLib.markup_escape_text(monitor.get_description() ?? connector, -1),
            subtitle: _('Have a dock on this display ({name}).', {name: connector})});
        const sync = () => {
            row.visible = settings.get_string('displays') === 'chosen';
            row.active = settings.get_strv(key).includes(connector);
        };
        sync();
        settings.connect('changed::displays', sync);
        settings.connect(`changed::${key}`, sync);
        row.connect('notify::active', () => {
            const others = settings.get_strv(key).filter(c => c !== connector);
            if (row.active !== settings.get_strv(key).includes(connector))
                settings.set_strv(key, row.active ? [...others, connector] : others);
        });
        rows.push(row);
    }
    return rows;
}

/** Which edge or display it is on. */
export function placeGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Place'),
        description: _('Where the dock is, and on which of your screens.')});
    [...placeRows(settings), ...displayRows(settings)].forEach(row => group.add(row));
    return group;
}

export function iconSizeRow(settings) {
    const row = new Adw.SpinRow({
        title: _('Icon size'),
        subtitle: _('How big the icons are. A higher number makes the icons, and the dock, bigger.'),
        adjustment: new Gtk.Adjustment({lower: 24, upper: 96, step_increment: 4}),
    });
    settings.bind('icon-size', row, 'value', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

/** How much room there is round and between what is on the dock or taskbar. */
export function spacingGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Size and spacing'),
        description: _('How big the icons are, and how much empty room there is, in pixels (the tiny dots your screen is made of).')});
    group.add(iconSizeRow(settings));
    group.add(switchRow(settings, 'fit-icons', _('Make everything fit'),
        _('When there are too many apps for your screen, some go under a button: first those you haven’t pinned. Off: some may not fit.')));
    const shrink = switchRow(settings, 'shrink-icons', _('Make the icons smaller instead'),
        _('All icons shrink until they fit, and grow again when there’s room. Off: they keep their size.'));
    settings.bind('fit-icons', shrink, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(shrink);
    for (const row of [
        switchRow(settings, 'floating', _('Float above the edge'),
            _('Leaves a small gap between the dock and the edge of the screen. Off: the dock touches the edge.')),
        switchRow(settings, 'stretch', _('Stretch when a window is maximised'),
            _('When a window fills the screen, the dock becomes a bar along the whole edge. It goes back when the window does.')),
    ]) {
        // else it has no edge, or all of it
        const sync = () => (row.sensitive = !settings.get_boolean('taskbar') && !settings.get_boolean('dock-free'));
        sync();
        ['taskbar', 'dock-free'].forEach(key => settings.connect(`changed::${key}`, sync));
        group.add(row);
    }
    group.add(switchRow(settings, 'skinny-dock', _('Skinny dock'),
        _('Makes the dock as thin as it can be, hardly thicker than its icons, all at once. ' +
            'The taskbar has a switch of its own for this.')));
    const slider = (key, title, subtitle, upper, mark) => sliderRow(settings, key, title, subtitle,
        {lower: 0, upper, step: 1, marks: [mark], format: px => `${Math.round(px)}`});
    group.add(slider('item-spacing', _('Between the icons'),
        _('The room between apps, the start menu, widgets and everything else.'), 60, 12));
    const sides = [['top', _('Above the icons'), _('The room above the icons.')],
        ['bottom', _('Below the icons'), _('The room below the icons.')],
        ['left', _('Left of the icons'), _('The room to the left of the first icon.')],
        ['right', _('Right of the icons'),
            _('The room to the right of the last icon.')]]
        .map(([side, title, help]) => [side, help, slider(`padding-${side}`, title, help, 40, 6)]);
    sides.forEach(([, , row]) => group.add(row));
    const keys = ['item-spacing', ...sides.map(([side]) => `padding-${side}`)];
    const row = new Adw.ActionRow({title: _('Usual spacing'), subtitle: _('Puts these five back to how they were.')});
    const button = new Gtk.Button({label: _('Usual Spacing'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => keys.forEach(key => settings.reset(key)));
    row.add_suffix(button);
    group.add(row);
    group.add(distanceRow(settings, 'panels-distance', _('Distance from the dock or taskbar'),
        _('How far away everything opens, in pixels.'), 100));
    // A skinny one has its own room above and below (or beside, on a side of the screen).
    const sync = () => {
        const isSide = ['left', 'right'].includes(settings.get_string('position'));
        const skinny = settings.get_boolean(settings.get_boolean('taskbar') ? 'skinny-taskbar' : 'skinny-dock');
        for (const [side, help, made] of sides) {
            made.sensitive = !(skinny && isSide === ['left', 'right'].includes(side));
            made.subtitle = made.sensitive ? help : `${help} ${_('It’s as small as it can be now, as it’s skinny.')}`;
        }
        button.sensitive = keys.some(key => settings.get_user_value(key));
    };
    sync();
    [...keys, 'position', 'taskbar', 'skinny-dock',
        'skinny-taskbar'].forEach(key => settings.connect(`changed::${key}`, sync));
    return group;
}

/**
 * How near a window may come, and how the dock goes and comes back: only those that count in the way of hiding chosen.
 */
function hideRows(settings) {
    const distance = distanceRow(settings, 'dodge-distance', _('Dodge distance'),
        _('How near a window may come before the dock gets out of its way, in pixels ' +
        '(the tiny dots your screen is made of). 0: only when it touches the dock.'));
    const time = (key, title, subtitle) => sliderRow(settings, key, title, subtitle,
        {lower: 0, upper: 2000, step: 50, marks: [200], format: ms => `${(ms / 1000).toFixed(2)} s`});
    const rows = [
        comboRow(settings, 'hide-animation', _('Hide animation'), _('How the dock goes out of sight and comes back.'),
            HIDE_ANIMATIONS),
        time('hide-time', _('Time to hide'), _('How long the dock takes to go out of sight. Shorter is faster.')),
        time('show-time', _('Time to come back'), _('How long the dock takes to appear again. Shorter is faster.')),
    ];
    const sync = () => {
        const mode = settings.get_string('hide-mode');
        distance.visible = mode === 'dodge';
        rows.forEach(row => (row.visible = mode !== 'fixed'));
    };
    sync();
    settings.connect('changed::hide-mode', sync);
    return [distance, ...rows];
}

/** Whether it goes out of sight, and how. */
export function hidingGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Hiding'),
        description: _('When the dock makes room for your windows.')});
    group.add(comboRow(settings, 'hide-mode', _('Auto-hide'),
        _('Whether the dock goes out of sight to leave more room for your windows.'), HIDE_MODES));
    for (const row of hideRows(settings))
        group.add(row);
    group.add(switchRow(settings, 'over-fullscreen', _('Over full-screen apps too'),
        _('Push the mouse against the dock’s edge to see it over a film, game or anything else that fills the whole screen. Off: it stays away there.')));
    return group;
}

export const lockRow = settings => switchRow(settings, 'locked', _('Lock the dock'),
    _('Keeps everything as it is: apps, folders and widgets can’t be moved, added or removed, on the dock or on the desktop. ' +
    'They still open as usual. You can also right-click an empty part of the dock to lock or unlock it.'));

/** For who can't see it well, or can't use a mouse. */
export function accessGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Safety and access'),
        description: _('To use the dock without a mouse, press Ctrl+Alt+Tab until Dock is chosen. Then the arrow keys go from icon to icon, Enter opens one, the Menu key opens its menu, and Escape goes back. A screen reader says what you’re on.')});
    group.add(lockRow(settings));
    group.add(comboRow(settings, 'contrast', _('High contrast'),
        _('Makes the dock and all that opens from it black, with white edges and clear marks. Your own colours come back when it’s off.'),
        CONTRAST_CHOICES));
    group.add(switchRow(settings, 'show-labels', _('Names on hover'),
        _('Shows the name of an app, folder or button when you point at it. Off: no name appears.')));
    group.add(sliderRow(settings, 'hover-delay', _('Time before a name appears'),
        _('How long to rest the pointer on something first. For the pictures of an app’s windows, see Window previews and stacks.'),
        {lower: 0, upper: 2000, step: 50, format: ms => `${(ms / 1000).toFixed(2)} s`}));
    return group;
}
