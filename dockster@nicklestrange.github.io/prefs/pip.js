// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Dock: picture in picture.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {desktopInterface, isAccessible, setBrowserAccess} from '../shared/accessibility.js';
import {_} from '../shared/language.js';
import {SKIP_UNITS} from './choices.js';
import {comboRow, switchRow, withNow} from './rows.js';
import {hotkeyRow} from './shortcuts.js';

/** A time, kept in milliseconds and shown in the unit chosen. */
function timeRow(settings, key, title, subtitle) {
    const row = new Adw.SpinRow({title, adjustment: new Gtk.Adjustment()});
    let syncing = false;
    const seconds = () => settings.get_string('pip-skip-unit') === 's';
    const sync = () => {
        syncing = true; // the limits change the value too
        const one = seconds() ? 1000 : 1;
        row.digits = seconds() ? 1 : 0;
        row.adjustment.configure(settings.get_int(key) / one, 100 / one, 600000 / one, seconds() ? 1 : 100,
            seconds() ? 10 : 1000, 0);
        row.subtitle = `${subtitle} ${seconds() ? _('In seconds.') : _('In milliseconds.')}`;
        syncing = false;
    };
    sync();
    row.connect('notify::value', () => {
        const ms = Math.round(row.value * (seconds() ? 1000 : 1));
        if (!syncing && ms !== settings.get_int(key))
            settings.set_int(key, ms);
    });
    settings.connect(`changed::${key}`, sync);
    settings.connect('changed::pip-skip-unit', sync);
    return row;
}

/** Browsers only listen once GNOME's accessibility support is on; the row goes away then. */
function askRow(settings) {
    const row = new Adw.ActionRow({title: _('Let the dock open the browser’s video window'),
        subtitle: _('Browsers only let other apps do this through GNOME’s accessibility support, so this turns that on. ' +
            'It may make some apps use a little more power. Nothing leaves your computer. ' +
            'Close the browser and open it again afterwards.')});
    const button = new Gtk.Button({label: _('Turn On'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => setBrowserAccess(settings, 'pip-from-browser', true));
    row.add_suffix(button);
    row.activatable_widget = button;
    const desktop = desktopInterface();
    const sync = () => (row.visible = settings.get_boolean('pip-from-browser') && !isAccessible(desktop));
    sync();
    for (const [source, key] of [[settings, 'pip-from-browser'], [desktop, 'toolkit-accessibility']])
        source.connect(`changed::${key}`, sync);
    return row;
}

/** Switched together with what browsers need for it (accessibility.js), once that was turned on for it. */
function browserRow(settings) {
    const row = new Adw.SwitchRow({title: _('Use the browser’s own video window'),
        subtitle: _('For videos in Firefox, Chrome, Brave and browsers like them. The browser lifts the video out of its page into a small window, ' +
            'so it goes on when you scroll or go to another tab. Dockster keeps that window on top, and remembers where you put it.')});
    const sync = () => (row.active = settings.get_boolean('pip-from-browser'));
    sync();
    settings.connect('changed::pip-from-browser', sync);
    row.connect('notify::active', () => {
        if (row.active === settings.get_boolean('pip-from-browser'))
            return;
        if (row.active)
            settings.reset('pip-from-browser');
        else
            setBrowserAccess(settings, 'pip-from-browser', false);
    });
    return row;
}

export function pipGroup(settings, window, hotkeys) {
    const group = new Adw.PreferencesGroup({title: _('Picture in picture'),
        description: _('Keeps a video in view in a small picture on top of everything, also over games, while you do something else. ' +
            'To open it, right-click an app that’s playing a video on the dock and choose “Picture in Picture”.')});
    const [key, title, help] = hotkeys.find(([name]) => name === 'key-pip');
    const place = new Adw.ActionRow({title: _('Place and size')});
    const button = new Gtk.Button({label: _('Put Back'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => settings.reset('pip-place'));
    place.add_suffix(button);
    place.activatable_widget = button;
    const sync = () => {
        const moved = settings.get_user_value('pip-place') !== null;
        button.sensitive = moved;
        place.subtitle = withNow(_('Drag the picture to move it, and drag its edges to make it bigger or smaller. It opens again where you left it.'),
            moved ? _('where you left it') : _('above the dock'));
    };
    sync();
    settings.connect('changed::pip-place', sync);
    for (const row of [
        hotkeyRow(settings, window, key, title, help, hotkeys),
        browserRow(settings),
        askRow(settings),
        switchRow(settings, 'pip-only-video', _('Show only the video'),
            _('Finds the video in the window and leaves out the rest, such as the web page around it. Off: you see the whole window.')),
        comboRow(settings, 'pip-skip-unit', _('Set skipping in'), _('What the two times below are in.'), SKIP_UNITS),
        timeRow(settings, 'pip-skip-back', _('Skip back'), _('How far the button on the left of play goes back.')),
        timeRow(settings, 'pip-skip-ahead', _('Skip ahead'),
            _('How far the button on the right of play goes forward.')),
        place,
    ])
        group.add(row);
    return group;
}
