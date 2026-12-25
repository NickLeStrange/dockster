// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for the dock's widgets, with pictures of their looks: the same drawings as on the dock.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {fullDate, numericDate, pageText, regions, timeText} from '../shared/dates.js';
import {CATEGORIES} from '../shared/categories.js';
import {DIGITAL, drawAnalog, drawCalendar, drawMeter} from '../shared/faces.js';
import {widgetInUse} from '../shared/layout.js';
import {drawBell} from '../shared/smallLooks.js';
import {appRow, isOfKind} from './apps.js';
import {ANALOG_LOOKS, CALENDAR_SHOWS, CLOCK_CLICKS, DIGITAL_LOOKS, METER_LOOKS, TIME_FORMATS, TRAY_LOOKS, WORKSPACE_LOOKS} from './choices.js';
import {ASK_AGAIN, BACKGROUND_LOOKS, CLEAR_TIMES, KEEP_COUNTS, KEEP_TIMES, NOTIFICATION_LOOKS} from './choices.js';
import {flyOutGroup} from './flyOut.js';
import {comboRow, lockedBanner, sliderRow, switchRow, unlessLocked} from './rows.js';
import {preview, withPreview} from './preview.js';
import {startIconRow} from './startIcon.js';
import {weatherRows} from './weather.js';

const LIGHT = [255, 255, 255];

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
    const text = key => settings.get_string(key);

    page.add(flyOutGroup(settings));
    page.add(widgetGroup(settings, {
        title: 'Start menu', description: 'All your apps, folders and the power buttons in one menu.',
        key: 'show-start-menu', on: 'Show a start menu',
        help: 'Click it for a list of your apps, or type to find one. Drag an app from it to the dock to keep it there. ' +
            'Like everything on the dock, you can drag the button to where you want it.',
    }, [
        switchRow(settings, 'start-menu-replaces', 'Use it instead of Show Apps', 'Hides the Show Apps button while the start menu is on the dock.'),
        startIconRow(settings, window),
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
    }));

    page.add(clipboardGroup(settings));

    page.add(widgetGroup(settings, {
        title: 'Passwords', description: 'A safe for your passwords, on the dock. They stay in it for as long as you want.',
        key: 'show-passwords', on: 'Show the password manager',
        help: 'Everything in it is encrypted, and your login password opens it: it’s asked for every time. Say what each password is for, ' +
            'and copy it when you need it. It can also make up strong ones for you.',
    }, [comboRow(settings, 'passwords-clear-seconds', 'Clear the clipboard after copying one',
        'Only the copy goes. The password itself stays in your list for good.', CLEAR_TIMES)]));

    page.add(widgetGroup(settings, {
        title: 'Trash', description: 'What you’ve deleted, until you empty it.',
        key: 'show-trash', on: 'Show the trash',
        help: 'A bin on the dock that looks different when it’s empty, has something in it, or is full. ' +
            'Click it to look inside, or drop files on it. Right-click it to empty it.',
    }, [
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
        withPreview(comboRow(settings, 'calendar-shows', 'What it shows', 'How much of the date is on the page.', CALENDAR_SHOWS),
            preview(settings, ['calendar-shows', 'calendar-region'], (cr, w, h) =>
                drawCalendar(cr, w, h, pageText(new Date(), text('calendar-shows'), text('calendar-region'))))),
        regionRow(settings),
        calendarApp,
    ]));

    page.add(widgetGroup(settings, {
        title: 'Weather', description: 'The weather now, and in the days to come.',
        key: 'show-weather', on: 'Show the weather',
        help: 'Point at it for the weather in words. Click it for the next hours and days.',
    }, weatherRows(settings, window)));

    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const digital = () => DIGITAL[text('digital-clock-look')] ?? DIGITAL.plain;
    const format = () => text('digital-clock-format') !== 'system' ? text('digital-clock-format')
        : desktop.get_string('clock-format') === '12h' ? '12-ampm' : '24';
    page.add(widgetGroup(settings, {
        title: 'Digital clock', description: 'The time in figures.',
        key: 'show-digital-clock', on: 'Show a digital clock', help: 'Point at it for the date. Click it for alarms and a stopwatch.',
    }, [
        comboRow(settings, 'digital-clock-format', 'Time format', 'How the hours are counted.', TIME_FORMATS),
        withPreview(comboRow(settings, 'digital-clock-look', 'Digital clock look', 'What the clock looks like.', DIGITAL_LOOKS),
            preview(settings, ['digital-clock-look', 'digital-clock-format', 'calendar-region'], (cr, w, h) =>
                digital().draw(cr, w, h, {...timeText(new Date(), format()), date: numericDate(new Date(), text('calendar-region'))}, LIGHT),
            () => digital().aspect)),
    ]));

    page.add(widgetGroup(settings, {
        title: 'Analogue clock', description: 'The time with hands.',
        key: 'show-analog-clock', on: 'Show an analogue clock', help: 'Point at it for the date. Click it for alarms and a stopwatch.',
    }, [
        withPreview(comboRow(settings, 'analog-clock-look', 'Analogue clock look', 'What the clock looks like.', ANALOG_LOOKS),
            preview(settings, ['analog-clock-look', 'analog-clock-seconds'], (cr, w, h) =>
                drawAnalog(cr, w, h, text('analog-clock-look'), new Date(), settings.get_boolean('analog-clock-seconds'), LIGHT))),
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
    }, [withPreview(comboRow(settings, 'notifications-look', 'Notification bell look', 'What it looks like on the dock.', NOTIFICATION_LOOKS),
        preview(settings, ['notifications-look'], (cr, w, h) => drawBell(cr, w, h, text('notifications-look'), LIGHT, {waiting: true})))]));

    page.add(widgetGroup(settings, {
        title: 'Background apps', description: 'Apps that keep running after you close their window, such as chat, music and cloud storage apps.',
        key: 'show-background-apps', on: 'Show background apps',
        help: 'Shows their little icons, which some people call app indicators. Click one to open the app or its menu, or right-click it for the menu. ' +
            'Apps show up here by themselves.',
    }, [comboRow(settings, 'background-apps-look', 'Background apps look', 'How they’re shown.', BACKGROUND_LOOKS)]));

    const screenshots = widgetGroup(settings, {
        title: 'Screenshots', description: 'Pictures of your screen. They’re saved in the Screenshots folder in Pictures, and ready to paste.',
        key: 'show-screenshot', on: 'Show the camera',
        help: 'Click it, and choose a rectangle, a window, the full screen, or draw around something.',
    });
    screenshots.add(switchRow(settings, 'screenshot-edit', 'Draw on it afterwards', 'Opens each screenshot in a window where you can draw and write on it. ' +
        'Off: you get a message, and can still do so from there.'));
    page.add(screenshots);

    page.add(widgetGroup(settings, {
        title: 'System tray', description: 'Your computer’s quick settings, on the dock.',
        key: 'show-tray', on: 'Show the system tray',
        help: 'Click it for the same menu as at the right of the top bar: sound, Wi-Fi, Bluetooth, brightness, power and more. ' +
            'Scroll on it to change the volume.',
    }, [comboRow(settings, 'tray-look', 'System tray look', 'What it looks like on the dock.', TRAY_LOOKS)]));

    page.add(widgetGroup(settings, {
        title: 'Workspace switcher', description: 'Workspaces are separate desktops to spread your windows over.',
        key: 'show-workspaces', on: 'Show the workspace switcher',
        help: 'Click a workspace to go there, or scroll with the mouse to move along. ' +
            'Drag an app from the dock onto one to move its windows there.',
    }, [comboRow(settings, 'workspaces-look', 'Workspace switcher look', 'What the switcher looks like.', WORKSPACE_LOOKS)]));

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
    meters.add(withPreview(comboRow(settings, 'meter-look', 'Meter look', 'What the meters look like.', METER_LOOKS),
        preview(settings, ['meter-look'], (cr, w, h) => drawMeter(cr, w, h, text('meter-look'), {
            name: 'CPU', text: '42%', fraction: 0.42, colour: [53, 132, 228],
            history: Array.from({length: 30}, (_v, i) => 0.4 + 0.25 * Math.sin(i / 4)),
        }, LIGHT))));
    page.add(meters);
    return page;
}
