// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's widgets, in the order they are on it. All are off until switched on.

import {AnalogClock, Calendar, DigitalClock} from './clocks.js';
import {METERS} from './meters.js';
import {ClipboardWidget} from './clipboardWidget.js';
import {BackgroundAppsWidget} from './backgroundApps.js';
import {MagnifierWidget} from './magnifierWidget.js';
import {MusicWidget} from './musicWidget.js';
import {NotificationsWidget} from './notificationsWidget.js';
import {MindMapsWidget} from './mindWidget.js';
import {NotesWidget} from './notes.js';
import {PasswordsWidget} from './passwordsWidget.js';
import {PetWidget} from './petWidget.js';
import {ScreenshotWidget} from './screenshotWidget.js';
import {StartMenu} from './startMenu.js';
import {StartupWidget} from './startupWidget.js';
import {Trash} from './trash.js';
import {TrayWidget} from './tray.js';
import {WeatherWidget} from './weatherWidget.js';
import {WorkspacesWidget} from './workspaces.js';

/** The settings of what they look like. */
export const WIDGET_LOOKS =
    new RegExp('^((background-apps|trash|calendar|digital-clock|analog-clock|tray|meter|workspaces)-|' +
        '(notifications|weather|notes|mindmaps|clipboard|passwords|screenshot|magnifier|startup|pet|music|start-menu|desktop-\\w+)-look$|animated-looks$)');

/** [the setting that switches it on, what it is] */
export const WIDGETS = [
    ['show-start-menu', StartMenu],
    ['show-workspaces', WorkspacesWidget],
    ...METERS,
    ['show-music', MusicWidget],
    ['show-notes', NotesWidget],
    ['show-mindmaps', MindMapsWidget],
    ['show-clipboard', ClipboardWidget],
    ['show-passwords', PasswordsWidget],
    ['show-screenshot', ScreenshotWidget],
    ['show-magnifier', MagnifierWidget],
    ['show-startup', StartupWidget],
    ['show-pet', PetWidget],
    ['show-background-apps', BackgroundAppsWidget],
    ['show-notifications', NotificationsWidget],
    ['show-tray', TrayWidget],
    ['show-weather', WeatherWidget],
    ['show-digital-clock', DigitalClock],
    ['show-analog-clock', AnalogClock],
    ['show-calendar', Calendar],
    ['show-trash', Trash],
];
