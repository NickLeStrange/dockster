// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for hotkeys, and for the mouse on an app.

import Adw from 'gi://Adw';

import {_} from '../shared/language.js';
import {APP_CLICKS, APP_WHEELS, DOCK_KEYS, HOTKEYS, LETTERS} from './choices.js';
import {comboRow, switchRow} from './rows.js';
import {hotkeyRow} from './shortcuts.js';

function group(params, rows) {
    const made = new Adw.PreferencesGroup(params);
    rows.forEach(row => made.add(row));
    return made;
}

export function keysPage(settings, window) {
    const page = new Adw.PreferencesPage({title: _('Keys'), icon_name: 'input-keyboard-symbolic'});
    page.add(group({title: _('Hotkeys'),
        description: _('Click a hotkey to change it. Super is the key with the Windows logo on most keyboards.')},
        HOTKEYS.map(([key, title, help]) => hotkeyRow(settings, window, key, title, help, HOTKEYS))));
    page.add(group({title: _('While the numbers show'),
        description: _('You can hold the hotkey down and press a number, or press it once and then choose.')}, [
        comboRow(settings, 'dock-keys-style', _('Numbers or letters'),
            _('What you press for each thing on the dock.'), DOCK_KEYS),
        comboRow(settings, 'dock-key-mute', _('Key to mute an app'),
            _('Hold an app’s number and press this key. Again: you hear it again.'), LETTERS),
        comboRow(settings, 'dock-key-hide', _('Key to hide an icon'),
            _('The same, to hide something on the dock, or show it again.'), LETTERS),
    ]));
    page.add(group({title: _('Mouse'), description: _('More you can do with the mouse on the dock.')}, [
        comboRow(settings, 'middle-click', _('Middle click'),
            _('What pressing the mouse wheel on an app does.'), APP_CLICKS),
        comboRow(settings, 'shift-click', _('Shift and click'),
            _('What clicking an app does while you hold Shift.'), APP_CLICKS),
        comboRow(settings, 'ctrl-click', _('Ctrl and click'),
            _('What clicking an app does while you hold Ctrl.'), APP_CLICKS),
        comboRow(settings, 'wheel-on-app', _('Turning the wheel on an app'),
            _('What the mouse wheel does while you point at an app.'), APP_WHEELS),
        switchRow(settings, 'wheel-on-dock', _('Turning the wheel on the dock'),
            _('Turn the mouse wheel on an empty part of the dock to go to the next or previous workspace.')),
    ]));
    return page;
}
