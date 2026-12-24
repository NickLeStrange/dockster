// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's widgets, in the order they are on it. All are off until switched on.

import {AnalogClock, Calendar, DigitalClock} from './clocks.js';
import {METERS} from './meters.js';
import {ClipboardWidget} from './clipboardWidget.js';
import {NotesWidget} from './notes.js';
import {PasswordsWidget} from './passwordsWidget.js';
import {StartMenu} from './startMenu.js';
import {Trash} from './trash.js';
import {TrayWidget} from './tray.js';
import {WorkspacesWidget} from './workspaces.js';

/** [the setting that switches it on, what it is] */
export const WIDGETS = [
    ['show-start-menu', StartMenu],
    ['show-workspaces', WorkspacesWidget],
    ...METERS,
    ['show-notes', NotesWidget],
    ['show-clipboard', ClipboardWidget],
    ['show-passwords', PasswordsWidget],
    ['show-tray', TrayWidget],
    ['show-digital-clock', DigitalClock],
    ['show-analog-clock', AnalogClock],
    ['show-calendar', Calendar],
    ['show-trash', Trash],
];
