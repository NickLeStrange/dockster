// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for the dock's widgets, with pictures of their looks: the same drawings as on the dock.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {fullDate, numericDate, regions} from '../shared/dates.js';
import {CATEGORIES} from '../shared/categories.js';
import {widgetInUse} from '../shared/layout.js';
import {appRow, isOfKind} from './apps.js';
import {ASK_AGAIN, CALENDAR_SHOWS, CLEAR_TIMES, CLOCK_CLICKS, KEEP_COUNTS, KEEP_TIMES, TIME_FORMATS} from './choices.js';
import {flyOutGroup} from './flyOut.js';
import {lookRow} from './lookRow.js';
import {comboRow, lockedBanner, sliderRow, switchRow, unlessLocked} from './rows.js';
import {startIconRow} from './startIcon.js';
import {weatherRows} from './weather.js';

const BUTTON_HELP = 'What the button looks like.';

/** A widget's settings: its switch, then the rest, which only count while it is on the dock or the desktop. */
function widgetGroup(settings, {title, description, key, on, help}, rows = []) {
    const group = new Adw.PreferencesGroup({title, description});
    group.add(unlessLocked(settings, switchRow(settings, key, on, help)));
    const sync = () => rows.forEach(row => (row.sensitive = widgetInUse(settings, key)));
    sync();
    settings.connect(`changed::${key}`, sync);
    settings.connect('changed::desktop-items', sync);
    rows.forEach(row => group.add(row));
    return group;
}

/** Whose way of writing dates to use: every country's. */
function regionRow(settings) {
    const key = 'calendar-region', now = new Date();
    const choices = [{tag: '', name: 'Same as this PC'}, ...regions()];
    const row = new Adw.ActionRow({title: 'Regional format'});
    const menu = new Gtk.DropDown({
        model: Gtk.StringList.new(choices.map(({tag, name}) => `${name}: ${numericDate(now, tag)}`)),
        enable_search: true,
        search_match_mode: Gtk.StringFilterMatchMode.SUBSTRING,
        expression: Gtk.PropertyExpression.new(Gtk.StringObject, null, 'string'),
        valign: Gtk.Align.CENTER,
        width_request: 210,
    });
    row.add_suffix(menu);
    row.activatable_widget = menu;
    const sync = () => {
        const tag = settings.get_string(key);
        menu.selected = Math.max(0, choices.findIndex(c => c.tag === tag));
        row.subtitle = 'The language, numerals and order of the date, as people write it in the country you choose. ' +
            'This PC’s own is the region set in GNOME or, if none is set, the country of your time zone.' +
            `\nNow: ${GLib.markup_escape_text(fullDate(now, tag), -1)}`;
    };
    sync();
    menu.connect('notify::selected', () => settings.set_string(key, choices[menu.selected].tag));
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** The start menu's size is set by dragging it; here is the way back. */
function startSizeRow(settings) {
    const key = 'start-menu-size';
    const row = new Adw.ActionRow({title: 'Size'});
    const button = new Gtk.Button({label: 'Usual Size', valign: Gtk.Align.CENTER});
    button.connect('clicked', () => settings.reset(key));
    row.add_suffix(button);
    const sync = () => {
        const [width, height] = settings.get_value(key).deepUnpack();
        button.sensitive = settings.get_user_value(key) !== null;
        row.subtitle = 'Open the start menu and drag its edges or corners to make it larger or smaller. It stays that way.' +
            (width && height ? `\nNow: ${width} × ${height}` : '');
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** Which categories the start menu has. */
function categoriesRow(settings) {
    const key = 'start-menu-hidden-categories';
    const row = new Adw.ExpanderRow({title: 'Choose categories',
        subtitle: 'Turn off the kinds of apps you don’t want listed. You can still find those apps by typing their name.'});
    for (const [id, name] of CATEGORIES) {
        const category = id || 'Other';
        const line = new Adw.SwitchRow({title: name});
        const sync = () => (line.active = !settings.get_strv(key).includes(category));
        sync();
        settings.connect(`changed::${key}`, sync);
        line.connect('notify::active', () => {
            const hidden = settings.get_strv(key);
            if (line.active === hidden.includes(category))
                settings.set_strv(key, line.active ? hidden.filter(c => c !== category) : [...hidden, category]);
        });
        row.add_row(line);
    }
    return row;
}

/** The larger looks: there is more room there. */
function onDesktopGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Widgets on your desktop',
        description: 'Drag a widget off the dock and let go of it on your desktop to put it there. It can have a larger look there than on the dock.'});
    const formats = ['digital-clock-format', 'calendar-region'];
    for (const [key, title, help, also] of [
        ['desktop-digital-look', 'Digital clock on the desktop', 'What the digital clock looks like there.', ['digital-clock-look', ...formats]],
        ['desktop-analog-look', 'Analogue clock on the desktop', 'What the clock with hands looks like there.', ['analog-clock-look', 'analog-clock-seconds']],
        ['desktop-calendar-look', 'Calendar on the desktop', 'Shows today, this week, the month or the whole year.', ['calendar-look', 'calendar-region']],
        ['desktop-weather-look', 'Weather on the desktop', 'Some also show the hours or days to come.', ['weather-look', 'weather-unit']],
        ['desktop-meter-look', 'Meters on the desktop', 'What the meters of your computer look like there.', ['meter-look']],
        ['desktop-card-look', 'Buttons on the desktop', 'The card behind the other widgets, such as the start menu, notes, notifications and trash, ' +
            'with their name.', ['notifications-look']],
    ])
        group.add(lookRow(settings, key, title, help, also));
    return group;
}

function clipboardGroup(settings) {
    const again = comboRow(settings, 'clipboard-ask-again', 'Ask for the password again', 'How soon the clipboard locks itself.', ASK_AGAIN);
    const sync = () => (again.visible = settings.get_boolean('clipboard-secure'));
    settings.connect('changed::clipboard-secure', sync);
    sync();
    return widgetGroup(settings, {
        title: 'Clipboard', description: 'Everything you copied, to find and use again.',
        key: 'show-clipboard', on: 'Show the clipboard',
        help: 'Click it for a list of what you copied. Click something in it to copy it again.',
    }, [
        lookRow(settings, 'clipboard-look', 'Clipboard look', BUTTON_HELP),
        switchRow(settings, 'clipboard-secure', 'Protect it', 'Encrypts what you copy, so that other people and programs can’t read it. Your login ' +
            'password opens it. Off: it opens without a password, and any program on your PC could read it. Each has a list of its own.'),
        again,
        switchRow(settings, 'clipboard-text', 'Keep texts', 'Anything you copy that is written.'),
        switchRow(settings, 'clipboard-images', 'Keep images', 'Pictures you copy, such as screenshots.'),
        switchRow(settings, 'clipboard-files', 'Keep a record of files', 'Which files and folders you copied, from where, and to where.'),
        comboRow(settings, 'clipboard-keep-hours', 'Keep things for', 'How long before something is removed by itself.', KEEP_TIMES),
        comboRow(settings, 'clipboard-max-items', 'How many to keep', 'The most things in the list.', KEEP_COUNTS),
    ]);
}

export function widgetsPage(settings, window) {
    const page = new Adw.PreferencesPage({title: 'Widgets', icon_name: 'view-grid-symbolic', banner: lockedBanner(settings)});

    page.add(flyOutGroup(settings));
    page.add(widgetGroup(settings, {
        title: 'Start menu', description: 'All your apps, folders and the power buttons in one menu.',
        key: 'show-start-menu', on: 'Show a start menu',
        help: 'Click it for a list of your apps, or type to find one. Drag an app from it to the dock to keep it there. ' +
            'Like everything on the dock, you can drag the button to where you want it.',
    }, [
        switchRow(settings, 'start-menu-replaces', 'Use it instead of Show Apps', 'Hides the Show Apps button while the start menu is on the dock.'),
        startIconRow(settings, window),
        lookRow(settings, 'start-menu-look', 'Start menu look', 'What the icon stands on.'),
        switchRow(settings, 'start-menu-picture', 'Your picture', 'Shows the picture you log in with at the top.'),
        switchRow(settings, 'start-menu-name', 'Your name', 'Shows your name at the top.'),
        switchRow(settings, 'start-menu-new', 'Point out new apps', 'Apps you’ve just installed are marked “New” until you open them.'),
        switchRow(settings, 'start-menu-categories', 'Categories', 'Lists kinds of apps, such as Games or Office. Off: only the full list, from A to Z.'),
        categoriesRow(settings),
        startSizeRow(settings),
    ]));

    page.add(widgetGroup(settings, {
        title: 'Sticky notes', description: 'Little notes to yourself, all under one button on the dock.',
        key: 'show-notes', on: 'Show sticky notes',
        help: 'Click the button to see your notes. Click in one to write, and its buttons show: bold, colours, fonts, checkboxes, lists and tables. ' +
            'Drag a note by its top onto your desktop to keep it there. They’re saved by themselves.',
    }, [lookRow(settings, 'notes-look', 'Sticky notes look', `${BUTTON_HELP} Classic shows the colours of your notes.`)]));

    page.add(clipboardGroup(settings));

    page.add(widgetGroup(settings, {
        title: 'Passwords', description: 'A safe for your passwords, on the dock. They stay in it for as long as you want.',
        key: 'show-passwords', on: 'Show the password manager',
        help: 'Everything in it is encrypted, and your login password opens it: it’s asked for every time. Say what each password is for, ' +
            'and copy it when you need it. It can also make up strong ones for you.',
    }, [
        lookRow(settings, 'passwords-look', 'Passwords look', BUTTON_HELP),
        comboRow(settings, 'passwords-clear-seconds', 'Clear the clipboard after copying one',
            'Only the copy goes. The password itself stays in your list for good.', CLEAR_TIMES),
    ]));

    page.add(widgetGroup(settings, {
        title: 'Trash', description: 'What you’ve deleted, until you empty it.',
        key: 'show-trash', on: 'Show the trash',
        help: 'A bin on the dock that looks different when it’s empty, has something in it, or is full. ' +
            'Click it to look inside, or drop files on it. Right-click it to empty it.',
    }, [
        lookRow(settings, 'trash-look', 'Trash look', 'What the bin looks like. Each has something to show when it’s empty, in use or full.'),
        sliderRow(settings, 'trash-full-size', 'Counts as full from',
            'When what’s in the trash is this big, a red mark appears on it.',
            {lower: 1, upper: 100, step: 1, format: gb => `${Math.round(gb)} GB`}),
    ]));

    const calendarApp = appRow(settings, window, {
        key: 'calendar-app',
        title: 'Calendar app',
        dialog: 'Calendar App',
        help: 'The app that opens when you click the calendar.',
        first: isOfKind('Calendar'),
        usual: () => Gio.AppInfo.get_default_for_type('text/calendar', false),
        none: 'GNOME’s calendar in the top bar',
    });
    page.add(widgetGroup(settings, {
        title: 'Calendar', description: 'Today’s date on a calendar’s page.',
        key: 'show-calendar', on: 'Show a calendar', help: 'Point at it for the date in full. Click it to open your calendar app.',
    }, [
        lookRow(settings, 'calendar-look', 'Calendar look', 'What the page looks like.', ['calendar-shows', 'calendar-region']),
        comboRow(settings, 'calendar-shows', 'What it shows', 'How much of the date is on the page.', CALENDAR_SHOWS),
        regionRow(settings),
        calendarApp,
    ]));

    page.add(widgetGroup(settings, {
        title: 'Weather', description: 'The weather now, and in the days to come.',
        key: 'show-weather', on: 'Show the weather',
        help: 'Point at it for the weather in words. Click it for the next hours and days.',
    }, weatherRows(settings, window)));

    page.add(widgetGroup(settings, {
        title: 'Digital clock', description: 'The time in figures.',
        key: 'show-digital-clock', on: 'Show a digital clock', help: 'Point at it for the date. Click it for alarms and a stopwatch.',
    }, [
        comboRow(settings, 'digital-clock-format', 'Time format', 'How the hours are counted.', TIME_FORMATS),
        lookRow(settings, 'digital-clock-look', 'Digital clock look', 'What the clock looks like.', ['digital-clock-format', 'calendar-region']),
    ]));

    page.add(widgetGroup(settings, {
        title: 'Analogue clock', description: 'The time with hands.',
        key: 'show-analog-clock', on: 'Show an analogue clock', help: 'Point at it for the date. Click it for alarms and a stopwatch.',
    }, [
        lookRow(settings, 'analog-clock-look', 'Analogue clock look', 'What the clock looks like.', ['analog-clock-seconds']),
        switchRow(settings, 'analog-clock-seconds', 'Second hand', 'Adds a red hand that moves every second.'),
    ]));

    const alarms = new Adw.PreferencesGroup({title: 'Alarms and stopwatch',
        description: 'Click a clock on the dock to set an alarm or time something. You choose the sound there.'});
    alarms.add(comboRow(settings, 'clock-opens', 'Clicking a clock opens', 'The other one is in its right-click menu.', CLOCK_CLICKS));
    alarms.add(sliderRow(settings, 'alarm-snooze', 'Snooze time', 'How long an alarm waits before it rings again, when you press Snooze.',
        {lower: 1, upper: 60, step: 1, format: minutes => `${Math.round(minutes)} min`}));
    page.add(alarms);

    page.add(widgetGroup(settings, {
        title: 'Notifications', description: 'Messages from your apps, such as a new email.',
        key: 'show-notifications', on: 'Show the notification bell',
        help: 'Click it for a list of all your notifications. Click one to open it, or its cross to clear it. Handy if you hide the top bar.',
    }, [lookRow(settings, 'notifications-look', 'Notification bell look', 'What it looks like on the dock.')]));

    page.add(widgetGroup(settings, {
        title: 'Background apps', description: 'Apps that keep running after you close their window, such as chat, music and cloud storage apps.',
        key: 'show-background-apps', on: 'Show background apps',
        help: 'Shows their little icons, which some people call app indicators. Click one to open the app or its menu, or right-click it for the menu. ' +
            'Apps show up here by themselves.',
    }, [lookRow(settings, 'background-apps-look', 'Background apps look',
        'The first ten show the apps side by side. The others keep them together: click one of those for a list.')]));

    const screenshots = widgetGroup(settings, {
        title: 'Screenshots', description: 'Pictures of your screen. They’re saved in the Screenshots folder in Pictures, and ready to paste.',
        key: 'show-screenshot', on: 'Show the camera',
        help: 'Click it, and choose a rectangle, a window, the full screen, or draw around something.',
    }, [lookRow(settings, 'screenshot-look', 'Camera look', BUTTON_HELP)]);
    screenshots.add(switchRow(settings, 'screenshot-edit', 'Draw on it afterwards', 'Opens each screenshot in a window where you can draw and write on it. ' +
        'Off: you get a message, and can still do so from there.'));
    page.add(screenshots);

    page.add(widgetGroup(settings, {
        title: 'System tray', description: 'Your computer’s quick settings, on the dock.',
        key: 'show-tray', on: 'Show the system tray',
        help: 'Click it for the same menu as at the right of the top bar: sound, Wi-Fi, Bluetooth, brightness, power and more. ' +
            'Scroll on it to change the volume.',
    }, [lookRow(settings, 'tray-look', 'System tray look', 'What it looks like on the dock.')]));

    page.add(widgetGroup(settings, {
        title: 'Workspace switcher', description: 'Workspaces are separate desktops to spread your windows over.',
        key: 'show-workspaces', on: 'Show the workspace switcher',
        help: 'Click a workspace to go there, or scroll with the mouse to move along. ' +
            'Drag an app from the dock onto one to move its windows there.',
    }, [lookRow(settings, 'workspaces-look', 'Workspace switcher look', 'What the switcher looks like.')]));

    const meters = new Adw.PreferencesGroup({title: 'System performance',
        description: 'Small meters for how busy your computer is. Point at one for details. ' +
            'Click it to open the resource manager you chose on the Dock page.'});
    for (const [key, title, help] of [
        ['show-cpu', 'Processor (CPU)', 'How hard the computer is working. If it’s near 100% for long, things feel slow.'],
        ['show-memory', 'Memory (RAM)', 'How much of the computer’s working space your open apps use.'],
        ['show-disk', 'Disk (SSD or HDD)', 'How busy your drive is with reading and saving files. Point at it for the space left.'],
        ['show-gpu', 'Graphics card (GPU)', 'How hard the part that draws the screen is working. Not every graphics card reports this.'],
        ['show-network', 'Network', 'How much is coming in and going out over your internet or network connection.'],
    ])
        meters.add(unlessLocked(settings, switchRow(settings, key, title, help)));
    meters.add(lookRow(settings, 'meter-look', 'Meter look', 'What the meters look like.'));
    page.add(meters);
    page.add(onDesktopGroup(settings));
    return page;
}
