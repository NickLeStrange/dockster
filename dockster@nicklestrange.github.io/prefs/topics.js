// SPDX-License-Identifier: GPL-2.0-or-later
//
// All settings, by topic. Both windows are made from this, so that neither can miss one: Dockster's own
// (window/window.js), where each topic has a page, and GNOME's (../prefs.js), where a few topics share one.

import {N_} from '../shared/language.js';
import {aboutGroup} from './about.js';
import {effectsGroup, movingGroup, movingMarksGroup, stillGroup} from './animations.js';
import {appIconsGroup, startOptionsGroup, terminalGroup} from './appOptions.js';
import {backgroundGroup, iconColoursGroup, separatorsGroup} from './background.js';
import {backupGroups} from './backup.js';
import {badgesGroup, mediaGroup, soundGroup} from './badges.js';
import {HOTKEYS} from './choices.js';
import {clickingGroup, shownGroup} from './clicking.js';
import {desktopGroup, desktopPanelGroup, onDesktopGroup, topBarGroup} from './desktop.js';
import {menuGroup, showAppsGroup} from './dockButtons.js';
import {flyOutGroup} from './flyOut.js';
import {appFoldersGroup, foldersGroup} from './folders.js';
import {languageGroup, resetGroup} from './general.js';
import {hiddenGroup, placesGroup} from './hidden.js';
import {hotkeysGroup, mouseGroup, numbersGroup} from './keys.js';
import {marksGroup} from './marks.js';
import {movingPanelsGroup, panelColoursGroup} from './panels.js';
import {pipGroup} from './pip.js';
import {accessGroup, hidingGroup, placeGroup, spacingGroup} from './place.js';
import {attentionGroup, popupsGroup} from './popups.js';
import {radialGroup} from './radial.js';
import {solidGroup} from './solid.js';
import {stacksGroup} from './stacks.js';
import {superWidgetsGroup} from './superLooks.js';
import {superThemesGroup} from './superThemes.js';
import {taskbarGroup} from './taskbar.js';
import {themesGroup} from './themes.js';
import {
    alarmsGroup, analogueClockGroup, backgroundAppsGroup, calendarGroup, clipboardGroup, digitalClockGroup,
    magnifierGroup, metersGroup, mindMapsGroup, musicGroup, notesGroup, notificationsGroup, passwordsGroup,
    petGroup, screenshotsGroup, startMenuGroup, startupGroup, trashGroup, trayGroup, weatherGroup, workspacesGroup,
} from './widgets.js';
import {windowGroupsGroup} from './windowGroups.js';

/**
 * The widgets, by kind: [the setting that shows it, the setting of its look, its settings, the topic they are under if
 * that isn't Widgets].
 */
export const WIDGETS = [
    [N_('Time and weather'), [
        ['show-digital-clock', 'digital-clock-look', digitalClockGroup],
        ['show-analog-clock', 'analog-clock-look', analogueClockGroup],
        ['show-calendar', 'calendar-look', calendarGroup],
        ['show-weather', 'weather-look', weatherGroup],
    ]],
    [N_('Notes and safekeeping'), [
        ['show-notes', 'notes-look', notesGroup],
        ['show-mindmaps', 'mindmaps-look', mindMapsGroup],
        ['show-clipboard', 'clipboard-look', clipboardGroup],
        ['show-passwords', 'passwords-look', passwordsGroup],
        ['show-trash', 'trash-look', trashGroup],
    ]],
    [N_('Your computer'), [
        ['show-start-menu', 'start-menu-look', startMenuGroup, 'menus'],
        ['show-music', 'music-look', musicGroup, 'media'],
        ['show-notifications', 'notifications-look', notificationsGroup, 'notices'],
        ['show-workspaces', 'workspaces-look', workspacesGroup, 'desktop'],
        ['show-tray', 'tray-look', trayGroup],
        ['show-background-apps', 'background-apps-look', backgroundAppsGroup],
        ['show-screenshot', 'screenshot-look', screenshotsGroup],
        ['show-magnifier', 'magnifier-look', magnifierGroup],
        ['show-startup', 'startup-look', startupGroup],
        ['show-pet', 'pet-look', petGroup],
        [null, 'meter-look', metersGroup], // (several, each with a switch)
    ]],
];

const widgetGroups = (settings, window) => WIDGETS.flatMap(([, widgets]) => widgets)
    .filter(([, , , elsewhere]) => !elsewhere).map(([, , group]) => group(settings, window));

/**
 * groups({settings, window, metadata, updates}): its settings, the same in both windows. updates: from updateGroups()
 * (updates.js), or null
 */
export const TOPICS = [
    {
        id: 'dock',
        title: N_('Dock and taskbar'),
        about: N_('Where it is, how large it is, and when it hides.'),
        groups: ({settings, window}) => [taskbarGroup(settings), placeGroup(settings), spacingGroup(settings),
            hidingGroup(settings), radialGroup(settings, window, HOTKEYS), accessGroup(settings)],
    },
    {
        id: 'colours',
        title: N_('Colours and themes'),
        about: N_('One look for everything, or your own colours for each part.'),
        groups: ({settings}) => [superThemesGroup(settings), themesGroup(settings), backgroundGroup(settings),
            solidGroup(settings),
            iconColoursGroup(settings), separatorsGroup(settings), panelColoursGroup(settings),
            desktopPanelGroup(settings)],
    },
    {
        id: 'motion',
        title: N_('Animations'),
        about: N_('How windows, icons and menus move.'),
        groups: ({settings}) => [effectsGroup(settings), movingGroup(settings), movingMarksGroup(settings),
            movingPanelsGroup(settings), stillGroup(settings)],
    },
    {
        id: 'apps',
        title: N_('Apps and windows'),
        about: N_('What your apps look like on the dock, and what a click does.'),
        groups: ({settings, window}) => [marksGroup(settings), stacksGroup(settings), clickingGroup(settings),
            shownGroup(settings), appIconsGroup(settings, window), startOptionsGroup(settings, window),
            windowGroupsGroup(settings, window), terminalGroup(settings), hiddenGroup(settings),
            placesGroup(settings)],
    },
    {
        id: 'widgets',
        title: N_('Widgets'),
        about: N_('Small helpers on your dock. Click one to change how it looks, or drag it onto your dock.'),
        groups: ({settings, window}) => [superWidgetsGroup(settings), ...widgetGroups(settings, window),
            alarmsGroup(settings)],
    },
    {
        id: 'media',
        title: N_('Music and video'),
        about: N_('What’s playing, how loud it is, and a video in a corner.'),
        groups: ({settings, window}) => [musicGroup(settings), soundGroup(settings), mediaGroup(settings),
            pipGroup(settings, window, HOTKEYS)],
    },
    {
        id: 'notices',
        title: N_('Notifications'),
        about: N_('How your apps tell you something.'),
        groups: ({settings}) => [notificationsGroup(settings), badgesGroup(settings), popupsGroup(settings),
            attentionGroup(settings)],
    },
    {
        id: 'menus',
        title: N_('Menus and folders'),
        about: N_('Everything that opens from the dock.'),
        groups: ({settings, window}) => [startMenuGroup(settings, window), showAppsGroup(settings, window),
            menuGroup(settings, window), flyOutGroup(settings), foldersGroup(settings, window),
            appFoldersGroup(settings)],
    },
    {
        id: 'desktop',
        title: N_('Desktop and top bar'),
        about: N_('What’s around the dock.'),
        groups: ({settings}) => [onDesktopGroup(settings), desktopGroup(settings), topBarGroup(settings),
            workspacesGroup(settings)],
    },
    {
        id: 'keys',
        title: N_('Keys and mouse'),
        about: N_('Do it faster with a hotkey or an extra click.'),
        groups: ({settings, window}) => [hotkeysGroup(settings, window), numbersGroup(settings), mouseGroup(settings)],
    },
    {
        id: 'backup',
        title: N_('Backup and updates'),
        about: N_('Keep your dock safe and up to date.'),
        groups: ({settings, window, metadata, updates}) => [...backupGroups(settings, window),
            ...updates?.all ?? [], languageGroup(settings), resetGroup(settings, window), aboutGroup(metadata)],
    },
];

/** GNOME's window has no room for a page for each topic: [title, icon, the topics on it]. */
export const PAGES = [
    [N_('Dock'), 'user-desktop-symbolic', ['dock', 'menus', 'desktop']],
    [N_('Look'), 'applications-graphics-symbolic', ['colours', 'motion']],
    [N_('Apps'), 'view-app-grid-symbolic', ['apps', 'notices']],
    [N_('Widgets'), 'view-grid-symbolic', ['widgets', 'media']],
    [N_('Keys'), 'input-keyboard-symbolic', ['keys']],
    [N_('Backup'), 'document-save-symbolic', ['backup']],
];
