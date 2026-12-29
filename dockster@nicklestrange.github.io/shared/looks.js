// SPDX-License-Identifier: GPL-2.0-or-later
//
// All looks of the widgets, by the setting that chooses one. The settings window draws the same.

import {ANALOG} from './analogLooks.js';
import {BACKGROUNDS} from './backgroundLooks.js';
import {BELLS} from './bellLooks.js';
import {BUTTONS} from './buttonLooks.js';
import {CALENDAR} from './calendarLooks.js';
import {DESKTOP_CALENDARS} from './desktopCalendars.js';
import {DESKTOP_CARDS} from './desktopCards.js';
import {DESKTOP_CLOCKS} from './desktopClocks.js';
import {DESKTOP_DIALS} from './desktopDials.js';
import {DESKTOP_METERS} from './desktopMeters.js';
import {DESKTOP_MUSIC} from './desktopMusic.js';
import {DESKTOP_WEATHER} from './desktopWeather.js';
import {DIGITAL} from './digitalLooks.js';
import {METERS} from './meterLooks.js';
import {MUSIC} from './musicLooks.js';
import {STARTS} from './startLooks.js';
import {themed} from './themeLooks.js';
import {TRASHES} from './trashLooks.js';
import {TRAYS} from './trayLooks.js';
import {WEATHER} from './weatherLooks.js';
import {WORKSPACES} from './workspaceLooks.js';

const OWN = {
    'digital-clock-look': DIGITAL,
    'analog-clock-look': ANALOG,
    'calendar-look': CALENDAR,
    'weather-look': WEATHER,
    'meter-look': METERS,
    'notifications-look': BELLS,
    'trash-look': TRASHES,
    'tray-look': TRAYS,
    'workspaces-look': WORKSPACES, // (without the plain ones, dock/workspaces.js)
    'background-apps-look': BACKGROUNDS,
    'start-menu-look': STARTS,
    'notes-look': BUTTONS.notes,
    'mindmaps-look': BUTTONS.mindmaps,
    'clipboard-look': BUTTONS.clipboard,
    'passwords-look': BUTTONS.passwords,
    'screenshot-look': BUTTONS.screenshot,
    'magnifier-look': BUTTONS.magnifier,
    'startup-look': BUTTONS.startup,
    'pet-look': BUTTONS.pet,
    'music-look': MUSIC,
    // On the desktop; each may also be 'same', as on the dock.
    'desktop-digital-look': DESKTOP_CLOCKS,
    'desktop-analog-look': DESKTOP_DIALS,
    'desktop-calendar-look': DESKTOP_CALENDARS,
    'desktop-weather-look': DESKTOP_WEATHER,
    'desktop-meter-look': DESKTOP_METERS,
    'desktop-music-look': DESKTOP_MUSIC,
    'desktop-card-look': DESKTOP_CARDS,
};

/** With those in all themes; the large meters have more of their own instead. */
export const LOOKS = Object.fromEntries(Object.entries(OWN).map(([key, looks]) =>
    [key, key === 'desktop-meter-look' ? looks : looks.and(themed(key))]));
