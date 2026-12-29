// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the widgets are called, in menus and under them: their labels say what they show; and which
// setting has their look.

export const WIDGET_NAMES = {
    'show-start-menu': 'Start Menu',
    'show-workspaces': 'Workspace Switcher',
    'show-cpu': 'Processor Meter',
    'show-memory': 'Memory Meter',
    'show-disk': 'Disk Meter',
    'show-gpu': 'Graphics Card Meter',
    'show-network': 'Network Meter',
    'show-music': 'Music',
    'show-notes': 'Sticky Notes',
    'show-mindmaps': 'Mind Maps',
    'show-clipboard': 'Clipboard',
    'show-passwords': 'Passwords',
    'show-screenshot': 'Screenshots',
    'show-magnifier': 'Magnifier',
    'show-startup': 'Startup Apps',
    'show-pet': 'Desktop Pet',
    'show-background-apps': 'Background Apps',
    'show-notifications': 'Notifications',
    'show-tray': 'System Tray',
    'show-weather': 'Weather',
    'show-digital-clock': 'Digital Clock',
    'show-analog-clock': 'Analogue Clock',
    'show-calendar': 'Calendar',
    'show-trash': 'Trash',
};

const METERS = ['show-cpu', 'show-memory', 'show-disk', 'show-gpu', 'show-network'];

/** The setting with the look of a widget; key: the one that shows it. The meters share theirs. */
export const lookKeyOf = key => METERS.includes(key) ? 'meter-look' : `${key.replace('show-', '')}-look`;
