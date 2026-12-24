// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's widgets, in the order they are on it. All are off until switched on.

import {AnalogClock, Calendar, DigitalClock} from './clocks.js';
import {METERS} from './meters.js';
import {ClipboardWidget} from './clipboardWidget.js';
import {NotificationsWidget} from './notificationsWidget.js';
import {NotesWidget} from './notes.js';
import {PasswordsWidget} from './passwordsWidget.js';
import {ScreenshotWidget} from './screenshotWidget.js';
import {StartMenu} from './startMenu.js';
import {Trash} from './trash.js';
import {TrayWidget} from './tray.js';
import {WorkspacesWidget} from './workspaces.js';

/** What they are called: their labels say what they show. */
export const WIDGET_NAMES = {
    'show-start-menu': 'Start Menu',
    'show-workspaces': 'Workspace Switcher',
    'show-cpu': 'Processor Meter',
    'show-memory': 'Memory Meter',
    'show-disk': 'Disk Meter',
    'show-gpu': 'Graphics Card Meter',
    'show-network': 'Network Meter',
    'show-notes': 'Sticky Notes',
    'show-clipboard': 'Clipboard',
    'show-passwords': 'Passwords',
    'show-screenshot': 'Screenshots',
    'show-notifications': 'Notifications',
    'show-tray': 'System Tray',
    'show-digital-clock': 'Digital Clock',
    'show-analog-clock': 'Analogue Clock',
    'show-calendar': 'Calendar',
    'show-trash': 'Trash',
};

/** The settings of what they look like. */
export const WIDGET_LOOKS = /^(trash|calendar|digital-clock|analog-clock|tray|meter|workspaces)-/;

/** [the setting that switches it on, what it is] */
export const WIDGETS = [
    ['show-start-menu', StartMenu],
    ['show-workspaces', WorkspacesWidget],
    ...METERS,
    ['show-notes', NotesWidget],
    ['show-clipboard', ClipboardWidget],
    ['show-passwords', PasswordsWidget],
    ['show-screenshot', ScreenshotWidget],
    ['show-notifications', NotificationsWidget],
    ['show-tray', TrayWidget],
    ['show-digital-clock', DigitalClock],
    ['show-analog-clock', AnalogClock],
    ['show-calendar', Calendar],
    ['show-trash', Trash],
];
