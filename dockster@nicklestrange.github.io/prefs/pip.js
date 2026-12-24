// SPDX-License-Identifier: GPL-2.0-or-later
//
// On the page Dock: picture in picture.

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {SKIP_UNITS} from './choices.js';
import {comboRow, switchRow} from './rows.js';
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
        row.adjustment.configure(settings.get_int(key) / one, 100 / one, 600000 / one, seconds() ? 1 : 100, seconds() ? 10 : 1000, 0);
        row.subtitle = `${subtitle} In ${seconds() ? 'seconds' : 'milliseconds'}.`;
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

export function pipGroup(settings, window, hotkeys) {
    const group = new Adw.PreferencesGroup({title: 'Picture in picture',
        description: 'Keeps a video in view in a small picture on top of everything, also over games, while you do something else. ' +
            'To open it, right-click an app that’s playing a video on the dock and choose “Picture in Picture”.'});
    const [key, title, help] = hotkeys.find(([name]) => name === 'key-pip');
    const place = new Adw.ActionRow({title: 'Place and size'});
    const button = new Gtk.Button({label: 'Put Back', valign: Gtk.Align.CENTER});
    button.connect('clicked', () => settings.reset('pip-place'));
    place.add_suffix(button);
    place.activatable_widget = button;
    const sync = () => {
        const moved = settings.get_user_value('pip-place') !== null;
        button.sensitive = moved;
        place.subtitle = 'Drag the picture to move it, and drag its edges to make it bigger or smaller. It opens again where you left it.\n' +
            `Now: ${moved ? 'where you left it' : 'above the dock'}`;
    };
    sync();
    settings.connect('changed::pip-place', sync);
    for (const row of [
        hotkeyRow(settings, window, key, title, help, hotkeys),
        switchRow(settings, 'pip-only-video', 'Show only the video',
            'Finds the video in the window and leaves out the rest, such as the web page around it. Off: you see the whole window.'),
        comboRow(settings, 'pip-skip-unit', 'Set skipping in', 'What the two times below are in.', SKIP_UNITS),
        timeRow(settings, 'pip-skip-back', 'Skip back', 'How far the button on the left of play goes back.'),
        timeRow(settings, 'pip-skip-ahead', 'Skip ahead', 'How far the button on the right of play goes forward.'),
        place,
    ])
        group.add(row);
    return group;
}
