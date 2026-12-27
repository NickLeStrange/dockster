// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for the dock's widgets, with pictures of their looks: the same drawings as on the dock.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {fullDate, numericDate, regions} from '../shared/dates.js';
import {CATEGORIES} from '../shared/categories.js';
import {_, N_} from '../shared/language.js';
import {widgetInUse} from '../shared/layout.js';
import {appRow, isOfKind} from './apps.js';
import {blurSubtitle} from './blur.js';
import {ASK_AGAIN, CALENDAR_SHOWS, CLEAR_TIMES, CLOCK_CLICKS, KEEP_COUNTS, KEEP_TIMES, MAGNIFIER_SHAPES,
    METER_SHOWS, MUSIC_SHOWS, SOUND_LOOKS, TIME_FORMATS} from './choices.js';
import {colourRow} from './colours.js';
import {flyOutGroup} from './flyOut.js';
import {lookRow} from './lookRow.js';
import {comboRow, lockedBanner, sliderRow, switchRow, unlessLocked, withNow} from './rows.js';
import {startIconRow} from './startIcon.js';
import {weatherRows} from './weather.js';

const SOUND_KEYS = ['music-shows', 'music-sound', 'music-sound-look'];
const BUTTON_HELP = N_('What the button looks like.');

/** A widget's settings: its switch, then the rest, which only count while it is somewhere. */
function widgetGroup(settings, {title, description, key, on, help}, rows = []) {
    const group = new Adw.PreferencesGroup({title, description});
    group.add(unlessLocked(settings, switchRow(settings, key, on, help)));
    const sync = () => rows.forEach(row => (row.sensitive = widgetInUse(settings, key)));
    sync();
    settings.connect(`changed::${key}`, sync);
    settings.connect('changed::desktop-items', sync);
    settings.connect('changed::radial-widgets', sync);
    rows.forEach(row => group.add(row));
    return group;
}

/** Whose way of writing dates to use: every country's. */
function regionRow(settings) {
    const key = 'calendar-region', now = new Date();
    const choices = [{tag: '', name: _('Same as this PC')}, ...regions()];
    const row = new Adw.ActionRow({title: _('Regional format')});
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
        row.subtitle = withNow(_('The language, numerals and order of the date, as people write it in the country you choose. ' +
            'This PC’s own is the region set in GNOME or, if none is set, the country of your time zone.'),
            GLib.markup_escape_text(fullDate(now, tag), -1));
    };
    sync();
    menu.connect('notify::selected', () => settings.set_string(key, choices[menu.selected].tag));
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** The start menu's size is set by dragging it; here is the way back. */
function startSizeRow(settings) {
    const key = 'start-menu-size';
    const row = new Adw.ActionRow({title: _('Size')});
    const button = new Gtk.Button({label: _('Usual Size'), valign: Gtk.Align.CENTER});
    button.connect('clicked', () => settings.reset(key));
    row.add_suffix(button);
    const sync = () => {
        const [width, height] = settings.get_value(key).deepUnpack();
        button.sensitive = settings.get_user_value(key) !== null;
        row.subtitle = _('Open the start menu and drag its edges or corners to make it larger or smaller. It stays that way.') +
            (width && height ? `\n${_('Now: {what}', {what: `${width} × ${height}`})}` : '');
    };
    sync();
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** Which categories the start menu has. */
function categoriesRow(settings) {
    const key = 'start-menu-hidden-categories';
    const row = new Adw.ExpanderRow({title: _('Choose categories'),
        subtitle: _('Turn off the kinds of apps you don’t want listed. You can still find those apps by typing their name.')});
    for (const [id, name] of CATEGORIES) {
        const category = id || 'Other';
        const line = new Adw.SwitchRow({title: _(name)});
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
    const group = new Adw.PreferencesGroup({title: _('Widgets on your desktop'),
        description: _('Drag a widget off the dock and let go of it on your desktop to put it there. It can have a larger look there than on the dock.')});
    const formats = ['digital-clock-format', 'calendar-region'];
    for (const [key, title, help, also] of [
        ['desktop-digital-look', _('Digital clock on the desktop'), _('What the digital clock looks like there.'),
            ['digital-clock-look', ...formats]],
        ['desktop-analog-look', _('Analogue clock on the desktop'), _('What the clock with hands looks like there.'),
            ['analog-clock-look',
                'analog-clock-seconds']],
        ['desktop-calendar-look', _('Calendar on the desktop'),
            _('Shows today, this week, the month or the whole year.'), ['calendar-look',
                'calendar-region']],
        ['desktop-weather-look', _('Weather on the desktop'), _('Some also show the hours or days to come.'),
            ['weather-look', 'weather-unit']],
        ['desktop-meter-look', _('Meters on the desktop'), _('What the meters of your computer look like there.'),
            ['meter-look']],
        ['desktop-card-look', _('Buttons on the desktop'),
            _('The card behind the other widgets, such as the start menu, notes, notifications and trash, ' +
                'with their name.'), ['notifications-look']],
    ])
        group.add(lookRow(settings, key, title, help, also));
    group.add(sliderRow(settings, 'desktop-widget-transparency', _('Transparency of widgets'),
        _('How see-through the widgets on your desktop are. At 0% they’re solid.'), {lower: 0, upper: 90, step: 5}));
    group.add(switchRow(settings, 'desktop-panel', _('Panel behind widgets'),
        _('Puts each widget on your desktop on a rounded panel, so it’s easy to read on any wallpaper.')));
    const panel = [
        colourRow(settings, 'desktop-panel-colour', _('Panel colour'), _('The colour of that panel.')),
        sliderRow(settings, 'desktop-panel-transparency', _('Transparency of the panel'),
            _('How see-through the panel is. With a blur, this is how much of its colour lies over it: at 100% you see only the blur.'),
            {lower: 0, upper: 100, step: 5}),
        switchRow(settings, 'desktop-blur', _('Blur my Shell'), blurSubtitle(_('the panel'), 'popups')),
    ];
    for (const row of panel) {
        settings.bind('desktop-panel', row, 'sensitive', Gio.SettingsBindFlags.GET);
        group.add(row);
    }
    return group;
}

function clipboardGroup(settings) {
    const again = comboRow(settings, 'clipboard-ask-again', _('Ask for the password again'),
        _('How soon the clipboard locks itself.'), ASK_AGAIN);
    const sync = () => (again.visible = settings.get_boolean('clipboard-secure'));
    settings.connect('changed::clipboard-secure', sync);
    sync();
    return widgetGroup(settings, {
        title: _('Clipboard'), description: _('Everything you copied, to find and use again.'),
        key: 'show-clipboard', on: _('Show the clipboard'),
        help: _('Click it for a list of what you copied. Click something in it to copy it again.'),
    }, [
        lookRow(settings, 'clipboard-look', _('Clipboard look'), _(BUTTON_HELP)),
        switchRow(settings, 'clipboard-secure', _('Protect it'),
            _('Encrypts what you copy, so that other people and programs can’t read it. Your login ' +
                'password opens it. Off: it opens without a password, and any program on your PC could read it. Each has a list of its own.')),
        again,
        switchRow(settings, 'clipboard-text', _('Keep texts'), _('Anything you copy that is written.')),
        switchRow(settings, 'clipboard-images', _('Keep images'), _('Pictures you copy, such as screenshots.')),
        switchRow(settings, 'clipboard-files', _('Keep a record of files'),
            _('Which files and folders you copied, from where, and to where.')),
        comboRow(settings, 'clipboard-keep-hours', _('Keep things for'),
            _('How long before something is removed by itself.'), KEEP_TIMES),
        comboRow(settings, 'clipboard-max-items', _('How many to keep'), _('The most things in the list.'),
            KEEP_COUNTS),
    ]);
}

function startMenuGroup(settings, window) {
    return widgetGroup(settings, {
        title: _('Start menu'), description: _('All your apps, folders and the power buttons in one menu.'),
        key: 'show-start-menu', on: _('Show a start menu'),
        help: _('Click it for a list of your apps, or type to find one. Drag an app from it to the dock to keep it there. ' +
            'Like everything on the dock, you can drag the button to where you want it.'),
    }, [
        switchRow(settings, 'start-menu-replaces', _('Use it instead of Show Apps'),
            _('Hides the Show Apps button while the start menu is on the dock.')),
        startIconRow(settings, window),
        lookRow(settings, 'start-menu-look', _('Start menu look'), _('What the icon stands on.')),
        switchRow(settings, 'start-menu-picture', _('Your picture'),
            _('Shows the picture you log in with at the top.')),
        switchRow(settings, 'start-menu-name', _('Your name'), _('Shows your name at the top.')),
        switchRow(settings, 'start-menu-new', _('Point out new apps'),
            _('Apps you’ve just installed are marked “New” until you open them.')),
        switchRow(settings, 'start-menu-files', _('Find files too'),
            _('When you type, files with that name show under the apps. ' +
                'GNOME’s Files app looks for them, in the places you chose under Search in GNOME’s settings.')),
        switchRow(settings, 'start-menu-categories', _('Categories'),
            _('Lists kinds of apps, such as Games or Office. Off: only the full list, from A to Z.')),
        categoriesRow(settings),
        startSizeRow(settings),
    ]);
}

function notesGroup(settings) {
    return widgetGroup(settings, {
        title: _('Sticky notes'), description: _('Little notes to yourself, all under one button on the dock.'),
        key: 'show-notes', on: _('Show sticky notes'),
        help: _('Click the button to see your notes. Click in one to write, and its buttons show: bold, colours, fonts, checkboxes, lists and tables. ' +
            'Drag a note by its top onto your desktop to keep it there. They’re saved by themselves.'),
    }, [lookRow(settings, 'notes-look', _('Sticky notes look'),
        `${_(BUTTON_HELP)} ${_('Classic shows the colours of your notes.')}`)]);
}

function musicGroup(settings) {
    const music = widgetGroup(settings, {
        title: _('Music'), description: _('What’s playing, in a music app, a video or your browser.'),
        key: 'show-music', on: _('Show the music'),
        help: _('Click it for the song, the cover and how far it is, and to pause, skip or go back.'),
    }, [
        comboRow(settings, 'music-shows', _('Music on the dock shows'),
            _('A dock at the side of the screen only has room for the cover.'), MUSIC_SHOWS),
        lookRow(settings, 'music-look', _('Music look'), _('What the music looks like on the dock.'), SOUND_KEYS),
        lookRow(settings, 'desktop-music-look', _('Music on the desktop'),
            _('What it looks like once you’ve dragged it onto your desktop.'), ['music-look', ...SOUND_KEYS]),
    ]);
    const hasRecorder = Boolean(GLib.find_program_in_path('pw-record'));
    const sound = switchRow(settings, 'music-sound', _('Show the sound'),
        _('Bars, or something like them, that move with the music. For this Dockster listens to what your music app plays, and only while you can see them. ' +
        'It never uses your microphone, and saves nothing. On some versions of GNOME the microphone sign still shows in the top bar meanwhile, because GNOME can’t tell the difference.'));
    const look = comboRow(settings, 'music-sound-look', _('Look of the sound'), _('How the music’s sound is drawn.'),
        SOUND_LOOKS);
    if (!hasRecorder) {
        sound.sensitive = false;
        sound.subtitle = _('This needs pw-record, a small program that comes with PipeWire. It isn’t on this PC.');
    }
    settings.bind('music-sound', look, 'sensitive', Gio.SettingsBindFlags.GET);
    const pinned = switchRow(settings, 'music-pinned', _('Keep the music above other windows'),
        _('A small panel with the cover and buttons that stays in view, whatever you’re doing. Drag it to where you want it. ' +
        'You can also click the pin when you’ve clicked the music on the dock, and close it with its cross.'));
    const over = switchRow(settings, 'music-over-fullscreen', _('Above full-screen apps too'),
        _('Off: the panel hides while a video or game fills the screen, and comes back afterwards.'));
    settings.bind('music-pinned', over, 'sensitive', Gio.SettingsBindFlags.GET);
    [sound, look, pinned, over].forEach(row => music.add(row));
    return music;
}

function magnifierGroup(settings) {
    const magnifier = widgetGroup(settings, {
        title: _('Magnifier'), description: _('Makes everything on your screen larger, to see small things better.'),
        key: 'show-magnifier', on: _('Show the magnifier'),
        help: _('Click it to zoom in, and again to go back. Turn the mouse wheel over it to zoom in or out.'),
    }, [lookRow(settings, 'magnifier-look', _('Magnifier look'), _(BUTTON_HELP))]);
    const times = value => `${Number(value.toFixed(2))}×`;
    const rows = [
        comboRow(settings, 'magnifier-shape', _('What gets larger'), _('How much of the screen it takes up.'),
            MAGNIFIER_SHAPES),
        sliderRow(settings, 'magnifier-start', _('Zoom when you switch it on'),
            _('At 2× everything is twice as large.'), {lower: 1.25, upper: 8, step: 0.25, format: times}),
        sliderRow(settings, 'magnifier-step', _('Zoom for each turn of the wheel'),
            _('How much larger or smaller each click of the mouse wheel makes things.'),
            {lower: 0.05, upper: 2, step: 0.05, format: times}),
        sliderRow(settings, 'magnifier-most', _('Largest zoom'), _('It doesn’t go further than this.'),
            {lower: 1.5, upper: 20, step: 0.5, format: times}),
        switchRow(settings, 'magnifier-wheel', _('Zoom anywhere with the mouse wheel'),
            _('Hold the Super and Ctrl keys, and turn the wheel. Super is the key with the Windows sign on most keyboards. This works without the button on the dock too.')),
    ];
    rows.forEach(row => magnifier.add(row));
    return magnifier;
}

function passwordsGroup(settings) {
    return widgetGroup(settings, {
        title: _('Passwords'),
        description: _('A safe for your passwords, on the dock. They stay in it for as long as you want.'),
        key: 'show-passwords', on: _('Show the password manager'),
        help: _('Everything in it is encrypted, and your login password opens it: it’s asked for every time. Say what each password is for, ' +
            'and copy it when you need it. It can also make up strong ones for you.'),
    }, [
        lookRow(settings, 'passwords-look', _('Passwords look'), _(BUTTON_HELP)),
        comboRow(settings, 'passwords-clear-seconds', _('Clear the clipboard after copying one'),
            _('Only the copy goes. The password itself stays in your list for good.'), CLEAR_TIMES),
    ]);
}

function trashGroup(settings) {
    return widgetGroup(settings, {
        title: _('Trash'), description: _('What you’ve deleted, until you empty it.'),
        key: 'show-trash', on: _('Show the trash'),
        help: _('A bin on the dock that looks different when it’s empty, has something in it, or is full. ' +
            'Click it to look inside, or drop files on it. Right-click it to empty it.'),
    }, [
        lookRow(settings, 'trash-look', _('Trash look'),
            _('What the bin looks like. Each has something to show when it’s empty, in use or full.')),
        sliderRow(settings, 'trash-full-size', _('Counts as full from'),
            _('When what’s in the trash is this big, a red mark appears on it.'),
            {lower: 1, upper: 100, step: 1, format: gb => `${Math.round(gb)} GB`}),
    ]);
}

function calendarGroup(settings, window) {
    const calendarApp = appRow(settings, window, {
        key: 'calendar-app',
        title: _('Calendar app'),
        dialog: _('Calendar App'),
        help: _('The app that opens when you click the calendar.'),
        first: isOfKind('Calendar'),
        usual: () => Gio.AppInfo.get_default_for_type('text/calendar', false),
        none: _('GNOME’s calendar in the top bar'),
    });
    return widgetGroup(settings, {
        title: _('Calendar'), description: _('Today’s date on a calendar’s page.'),
        key: 'show-calendar', on: _('Show a calendar'),
        help: _('Point at it for the date in full. Click it to open your calendar app.'),
    }, [
        lookRow(settings, 'calendar-look', _('Calendar look'), _('What the page looks like.'),
            ['calendar-shows', 'calendar-region']),
        comboRow(settings, 'calendar-shows', _('What it shows'), _('How much of the date is on the page.'),
            CALENDAR_SHOWS),
        regionRow(settings),
        calendarApp,
    ]);
}

function weatherGroup(settings, window) {
    return widgetGroup(settings, {
        title: _('Weather'), description: _('The weather now, and in the days to come.'),
        key: 'show-weather', on: _('Show the weather'),
        help: _('Point at it for the weather in words. Click it for the next hours and days.'),
    }, weatherRows(settings, window));
}

function digitalClockGroup(settings) {
    return widgetGroup(settings, {
        title: _('Digital clock'), description: _('The time in figures.'),
        key: 'show-digital-clock', on: _('Show a digital clock'),
        help: _('Point at it for the date. Click it for alarms and a stopwatch.'),
    }, [
        comboRow(settings, 'digital-clock-format', _('Time format'), _('How the hours are counted.'), TIME_FORMATS),
        lookRow(settings, 'digital-clock-look', _('Digital clock look'), _('What the clock looks like.'),
            ['digital-clock-format', 'calendar-region']),
    ]);
}

function analogueClockGroup(settings) {
    return widgetGroup(settings, {
        title: _('Analogue clock'), description: _('The time with hands.'),
        key: 'show-analog-clock', on: _('Show an analogue clock'),
        help: _('Point at it for the date. Click it for alarms and a stopwatch.'),
    }, [
        lookRow(settings, 'analog-clock-look', _('Analogue clock look'), _('What the clock looks like.'),
            ['analog-clock-seconds']),
        switchRow(settings, 'analog-clock-seconds', _('Second hand'), _('Adds a red hand that moves every second.')),
    ]);
}

function alarmsGroup(settings) {
    const alarms = new Adw.PreferencesGroup({title: _('Alarms and stopwatch'),
        description: _('Click a clock on the dock to set an alarm or time something. You choose the sound there.')});
    alarms.add(comboRow(settings, 'clock-opens', _('Clicking a clock opens'),
        _('The other one is in its right-click menu.'), CLOCK_CLICKS));
    alarms.add(sliderRow(settings, 'alarm-snooze', _('Snooze time'),
        _('How long an alarm waits before it rings again, when you press Snooze.'),
        {lower: 1, upper: 60, step: 1, format: minutes => `${Math.round(minutes)} min`}));
    return alarms;
}

function notificationsGroup(settings) {
    return widgetGroup(settings, {
        title: _('Notifications'), description: _('Messages from your apps, such as a new email.'),
        key: 'show-notifications', on: _('Show the notification bell'),
        help: _('Click it for a list of all your notifications. Click one to open it, or its cross to clear it. Handy if you hide the top bar.'),
    }, [lookRow(settings, 'notifications-look', _('Notification bell look'), _('What it looks like on the dock.'))]);
}

function backgroundAppsGroup(settings) {
    return widgetGroup(settings, {
        title: _('Background apps'),
        description: _('Apps that keep running after you close their window, such as chat, music and cloud storage apps.'),
        key: 'show-background-apps', on: _('Show background apps'),
        help: _('Shows their little icons, which some people call app indicators. Click one to open the app or its menu, or right-click it for the menu. ' +
            'Apps show up here by themselves.'),
    }, [lookRow(settings, 'background-apps-look', _('Background apps look'),
        _('Some show the apps side by side. Others keep them together: click one of those for a list.'))]);
}

function screenshotsGroup(settings) {
    const screenshots = widgetGroup(settings, {
        title: _('Screenshots'),
        description: _('Pictures of your screen. They’re saved in the Screenshots folder in Pictures, and ready to paste.'),
        key: 'show-screenshot', on: _('Show the camera'),
        help: _('Click it, and choose a rectangle, a window, the full screen, or draw around something.'),
    }, [lookRow(settings, 'screenshot-look', _('Camera look'), _(BUTTON_HELP))]);
    screenshots.add(switchRow(settings, 'screenshot-edit', _('Draw on it afterwards'),
        _('Opens each screenshot in a window where you can draw and write on it. ' +
        'Off: you get a message, and can still do so from there.')));
    return screenshots;
}

function trayGroup(settings) {
    return widgetGroup(settings, {
        title: _('System tray'), description: _('Your computer’s quick settings, on the dock.'),
        key: 'show-tray', on: _('Show the system tray'),
        help: _('Click it for the same menu as at the right of the top bar: sound, Wi-Fi, Bluetooth, brightness, power and more. ' +
            'Scroll on it to change the volume.'),
    }, [lookRow(settings, 'tray-look', _('System tray look'), _('What it looks like on the dock.'))]);
}

function workspacesGroup(settings) {
    return widgetGroup(settings, {
        title: _('Workspace switcher'), description: _('Workspaces are separate desktops to spread your windows over.'),
        key: 'show-workspaces', on: _('Show the workspace switcher'),
        help: _('Click a workspace to go there, or scroll with the mouse to move along. ' +
            'Drag an app from the dock onto one to move its windows there.'),
    }, [lookRow(settings, 'workspaces-look', _('Workspace switcher look'), _('What the switcher looks like.'))]);
}

function metersGroup(settings) {
    const meters = new Adw.PreferencesGroup({title: _('System performance'),
        description: _('Small meters for how busy your computer is. Point at one for details. ' +
            'Click it to open the resource manager you chose on the Dock page.')});
    for (const [key, title, help] of [
        ['show-cpu', _('Processor (CPU)'),
            _('How hard the computer is working. If it’s near 100% for long, things feel slow.')],
        ['show-memory', _('Memory (RAM)'), _('How much of the computer’s working space your open apps use.')],
        ['show-disk', _('Disk (SSD or HDD)'),
            _('How busy your drive is with reading and saving files. Point at it for the space left.')],
        ['show-gpu', _('Graphics card (GPU)'),
            _('How hard the part that draws the screen is working. Not every graphics card reports this.')],
        ['show-network', _('Network'),
            _('How much is coming in and going out over your internet or network connection.')],
    ])
        meters.add(unlessLocked(settings, switchRow(settings, key, title, help)));
    meters.add(lookRow(settings, 'meter-look', _('Meter look'), _('What the meters look like.')));
    const shows =
        _('The processor, the disk and the graphics card can also tell how hot they are. One that doesn’t keeps showing how busy it is.');
    meters.add(comboRow(settings, 'meter-shows', _('Meters on the dock show'), shows, METER_SHOWS));
    meters.add(comboRow(settings, 'desktop-meter-shows', _('Meters on the desktop show'), shows, METER_SHOWS));
    return meters;
}

export function widgetsPage(settings, window) {
    const page = new Adw.PreferencesPage({
        title: _('Widgets'),
        icon_name: 'view-grid-symbolic',
        banner: lockedBanner(settings),
    });
    const groups = [
        flyOutGroup(settings),
        startMenuGroup(settings, window),
        notesGroup(settings),
        musicGroup(settings),
        clipboardGroup(settings),
        passwordsGroup(settings),
        trashGroup(settings),
        calendarGroup(settings, window),
        weatherGroup(settings, window),
        digitalClockGroup(settings),
        analogueClockGroup(settings),
        alarmsGroup(settings),
        notificationsGroup(settings),
        backgroundAppsGroup(settings),
        screenshotsGroup(settings),
        magnifierGroup(settings),
        trayGroup(settings),
        workspacesGroup(settings),
        metersGroup(settings),
        onDesktopGroup(settings),
    ];
    groups.forEach(group => page.add(group));
    return page;
}
