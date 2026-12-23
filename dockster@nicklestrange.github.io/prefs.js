// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dockster's settings window (Extensions app → Dockster → Settings).

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {fullDate, numericDate, pageText, regions, timeText} from './dates.js';
import {DIGITAL, drawAnalog, drawCalendar, drawMeter} from './faces.js';

const MINIMIZE_EFFECTS = [
    ['black-hole', 'Black hole', 'the window is sucked into its icon, stretching into a thin, curling strand.'],
    ['magic-lamp', 'Magic lamp', 'the window is poured into its icon, like a genie going back into its lamp.'],
    ['scale', 'Scale', 'the window simply shrinks into its icon. The calmest one.'],
    ['spin', 'Spin', 'the window turns round while it shrinks into its icon.'],
    ['fold', 'Fold', 'the window folds up like a letter and slips into its icon.'],
    ['shatter', 'Shatter', 'the window breaks into pieces that fly into its icon.'],
    ['gnome', 'GNOME', 'the plain animation your computer comes with. The two settings below don’t change it.'],
];
const SEPARATORS = [
    ['line', 'Thin line', 'one fine line.'],
    ['faded', 'Faded line', 'a line that fades away at both ends.'],
    ['double', 'Double line', 'two fine lines side by side.'],
    ['bar', 'Short bar', 'a short, thick bar with round ends.'],
    ['dots', 'Dots', 'three small dots.'],
];
const INDICATORS = [
    ['dots', 'Dots', 'a small round dot for each window.'],
    ['squares', 'Squares', 'a small square for each window.'],
    ['diamonds', 'Diamonds', 'a small diamond for each window.'],
    ['rings', 'Rings', 'a small hollow dot for each window.'],
    ['dashes', 'Dashes', 'a short dash for each window.'],
    ['line', 'Line', 'one line, longer for the app you’re using.'],
    ['segments', 'Segments', 'a line as long as the icon, cut into a piece for each window.'],
    ['outline', 'Outline', 'a thin frame around the icon.'],
    ['highlight', 'Highlight', 'a coloured tile behind the icon.'],
    ['glow', 'Glow', 'a soft light shining from behind the icon.'],
];
const AROUND = ['outline', 'highlight', 'glow']; // these have no side
const SIDES = [
    ['bottom', 'Bottom', 'under the icon.'],
    ['top', 'Top', 'above the icon.'],
    ['left', 'Left', 'to the left of the icon.'],
    ['right', 'Right', 'to the right of the icon.'],
];
const INDICATOR_COLOURS = [
    ['app', 'Icon’s own', 'each app gets the main colour of its icon.'],
    ['custom', 'Your colour', 'the colour you pick below, for every app.'],
    ['off', 'Off', 'no colour: plain white, or dark grey if the dock is a light colour.'],
];
const DROP_ACTIONS = [
    ['ask', 'Ask each time', 'a small menu asks whether to move or copy them.'],
    ['move', 'Move', 'they go to the folder and leave the place they were in.'],
    ['copy', 'Copy', 'the folder gets a copy, and the originals stay where they are.'],
];
const CALENDAR_SHOWS = [
    ['day', 'Day', 'only the day, such as 24.'],
    ['day-month', 'Day and month', 'the day, with the month above it.'],
    ['weekday-day', 'Weekday and day', 'the day, with the day of the week above it.'],
    ['weekday-day-month', 'Weekday, day and month', 'the day of the week, the day and the month.'],
    ['day-month-year', 'Day, month and year', 'the month, the day and the year.'],
    ['numbers', 'Numbers: day and month', 'the date in figures, in your region’s order, such as 24/12.'],
    ['numbers-year', 'Numbers: day, month and year', 'the date in figures with the year, such as 24/12/2026.'],
];
const TIME_FORMATS = [
    ['system', 'Same as the top bar', 'whatever you chose in GNOME’s Settings.'],
    ['24', '24 hours', 'such as 14:05.'],
    ['12', '12 hours', 'such as 2:05.'],
    ['12-ampm', '12 hours with AM or PM', 'such as 2:05 PM.'],
];
const DIGITAL_LOOKS = [
    ['plain', 'Plain', 'just the time, straight on the dock.'],
    ['card', 'Card', 'dark figures on a white card.'],
    ['stacked', 'Stacked', 'the hours above the minutes. The narrowest one.'],
    ['flip', 'Flip clock', 'two dark cards, like an old station clock.'],
    ['lcd', 'Digital watch', 'the green screen of an old digital watch.'],
];
const ANALOG_LOOKS = [
    ['classic', 'Classic', 'a white face with a mark for each hour.'],
    ['numbers', 'Numbers', 'a cream face with all twelve numbers.'],
    ['minimal', 'Minimal', 'a thin ring and two hands, straight on the dock.'],
    ['night', 'Night', 'a dark face with light blue hands.'],
    ['station', 'Station', 'bold black marks, like a railway station’s clock.'],
];
const TRAY_LOOKS = [
    ['tile', 'Tile', 'network, volume and battery together on a small tile.'],
    ['row', 'Row', 'the same three side by side.'],
    ['pill', 'Pill', 'the three side by side on a rounded bar.'],
    ['volume', 'Volume', 'only a loudspeaker that shows how loud it is.'],
    ['gear', 'Gear', 'only a gear wheel.'],
];
const METER_LOOKS = [
    ['ring', 'Rings', 'a ring that fills up.'],
    ['bar', 'Bars', 'a number with a bar under it.'],
    ['graph', 'Graphs', 'a small graph of the last minute.'],
];
const MAX_MENU_APPS = 5; // as in menu.js
const POSITIONS = [
    ['bottom', 'Bottom', 'along the bottom of the screen.'],
    ['left', 'Left', 'down the left side of the screen.'],
    ['right', 'Right', 'down the right side of the screen.'],
];
const HIDE_MODES = [
    ['intellihide', 'Smart', 'the dock stays in view until a window needs the space.'],
    ['autohide', 'Always', 'the dock stays hidden until you push the mouse pointer against its edge of the screen.'],
    ['fixed', 'Never', 'the dock is always in view, and windows don’t cover it.'],
];

/** A list of choices. Under its title: what the setting is for, then what the choice made does. */
function comboRow(settings, key, title, help, choices) {
    // (Adw.ComboRow cuts its choice short beside a long explanation)
    const row = new Adw.ActionRow({title});
    const menu = new Gtk.DropDown({model: Gtk.StringList.new(choices.map(c => c[1])), valign: Gtk.Align.CENTER});
    row.add_suffix(menu);
    row.activatable_widget = menu;
    const sync = () => {
        menu.selected = Math.max(0, choices.findIndex(c => c[0] === settings.get_string(key)));
        const [, name, does] = choices[menu.selected];
        row.subtitle = `${help}\n${name}: ${does}`;
    };
    sync();
    menu.connect('notify::selected', () => settings.set_string(key, choices[menu.selected][0]));
    settings.connect(`changed::${key}`, sync);
    return row;
}

function switchRow(settings, key, title, subtitle) {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

function sliderRow(settings, key, title, subtitle, {lower, upper, step, marks = [],
    format = value => `${Math.round(value)}%`}) {
    const row = new Adw.ActionRow({title, subtitle});
    const scale = new Gtk.Scale({
        adjustment: new Gtk.Adjustment({lower, upper, step_increment: step, page_increment: step * 2}),
        draw_value: true,
        value_pos: Gtk.PositionType.RIGHT,
        digits: 0,
        width_request: 200,
        valign: Gtk.Align.CENTER,
    });
    scale.set_format_value_func((_s, value) => format(value));
    for (const mark of marks)
        scale.add_mark(mark, Gtk.PositionType.BOTTOM, null);
    settings.bind(key, scale.adjustment, 'value', Gio.SettingsBindFlags.DEFAULT);
    row.add_suffix(scale);
    row.activatable_widget = scale;
    return row;
}

/** A colour to choose, and a button back to the default. */
function colourRow(settings, key, title, subtitle) {
    const row = new Adw.ActionRow({title, subtitle});
    const reset = new Gtk.Button({icon_name: 'edit-undo-symbolic', valign: Gtk.Align.CENTER,
        tooltip_text: 'Use the default', css_classes: ['flat']});
    reset.connect('clicked', () => settings.reset(key));
    const button = new Gtk.ColorDialogButton({dialog: new Gtk.ColorDialog({title, with_alpha: false}),
        valign: Gtk.Align.CENTER});
    row.add_suffix(reset);
    row.add_suffix(button);
    row.activatable_widget = button;
    const hex = ({red, green, blue}) =>
        `#${[red, green, blue].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`;
    const sync = () => {
        const colour = new Gdk.RGBA();
        if (colour.parse(settings.get_string(key)) && hex(colour) !== hex(button.rgba))
            button.rgba = colour;
        reset.visible = settings.get_user_value(key) !== null;
    };
    sync();
    button.connect('notify::rgba', () => {
        if (hex(button.rgba) !== settings.get_string(key))
            settings.set_string(key, hex(button.rgba));
    });
    settings.connect(`changed::${key}`, sync);
    return row;
}

/** Whether Blur my Shell is there and on, said under its switch. */
function blurSubtitle() {
    const help = 'Blur my Shell is a separate extension that gives things a frosted-glass look.';
    const id = 'blur-my-shell@aunetx';
    const installed = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()].some(dir =>
        GLib.file_test(GLib.build_filenamev([dir, 'gnome-shell', 'extensions', id]), GLib.FileTest.IS_DIR));
    if (!installed)
        return `${help} You don’t have it installed, so this does nothing for now.`;
    const on = new Gio.Settings({schema_id: 'org.gnome.shell'}).get_strv('enabled-extensions').includes(id);
    return on ? `${help} On: it blurs what’s behind the dock. Transparency then only counts if you’ve picked a dock colour, which goes over the blur.`
        : `${help} You have it, but it’s turned off, so this does nothing for now.`;
}

function appearanceGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Appearance', description: 'How the dock looks.'});
    group.add(colourRow(settings, 'dock-colour', 'Dock colour',
        'The colour of the dock’s background. Turn Transparency down to make it stronger.'));
    group.add(switchRow(settings, 'transparent', 'Transparent background',
        'Lets you see your wallpaper and windows through the dock. Off: the dock has a solid background.'));
    const level = sliderRow(settings, 'transparency', 'Transparency',
        'How see-through the dock is. 0% is solid; at 100% only the icons are left.', {lower: 0, upper: 100, step: 5});
    settings.bind('transparent', level, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(level);
    group.add(switchRow(settings, 'blur-my-shell', 'Blur my Shell', blurSubtitle()));
    group.add(sliderRow(settings, 'corner-roundness', 'Rounded corners',
        'How round the dock’s corners are. 0% is square; at 100% the ends are half circles.',
        {lower: 0, upper: 100, step: 5, marks: [50]}));
    group.add(switchRow(settings, 'separators', 'Separators',
        'Small dividers on the dock that keep your pinned apps, other open apps and folders apart.'));
    const style = comboRow(settings, 'separator-style', 'Separator style', 'What those dividers look like.', SEPARATORS);
    settings.bind('separators', style, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(style);
    group.add(switchRow(settings, 'icon-zoom', 'Zoom icons', 'Icons get bigger as you move the mouse pointer over them, like under a magnifying glass.'));
    const zoom = sliderRow(settings, 'icon-zoom-size', 'Zoom size',
        'How big an icon gets when you point at it. 200% is twice its normal size.', {lower: 110, upper: 250, step: 10});
    settings.bind('icon-zoom', zoom, 'sensitive', Gio.SettingsBindFlags.GET);
    group.add(zoom);
    return group;
}

/** The marks that show an app is open. */
function indicatorGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Running indicator',
        description: 'The marks on an icon that show the app is open, or busy with something.'});
    group.add(comboRow(settings, 'indicator-style', 'Style', 'What the marks look like.', INDICATORS));
    const side = comboRow(settings, 'indicator-side', 'Side of the icon',
        'Where the marks go. Outline, Highlight and Glow go all the way round, so they don’t use this.', SIDES);
    group.add(side);
    group.add(comboRow(settings, 'indicator-colour', 'Colour', 'What colour the marks are.', INDICATOR_COLOURS));
    const own = colourRow(settings, 'indicator-custom-colour', 'Your colour',
        'Used when Colour above is set to “Your colour”.');
    group.add(own);
    group.add(switchRow(settings, 'show-progress', 'Progress of tasks',
        'A bar under the icon fills up while an app is copying, downloading and so on. If the app doesn’t say how far it is, a light glides back and forth. Not every app reports this. It uses the colour above.'));
    const sync = () => {
        side.sensitive = !AROUND.includes(settings.get_string('indicator-style'));
        own.sensitive = settings.get_string('indicator-colour') === 'custom';
    };
    sync();
    settings.connect('changed::indicator-style', sync);
    settings.connect('changed::indicator-colour', sync);
    return group;
}

/** The minimise effect, and its speed and scale (which GNOME's own animation doesn't have). */
function effectsGroup(settings) {
    const group = new Adw.PreferencesGroup({title: 'Minimise effect',
        description: 'Minimising puts a window away without closing it. To try a change, minimise a window and bring it back.'});
    group.add(comboRow(settings, 'minimize-effect', 'Effect',
        'What a window looks like on its way to the dock. Coming back, it does the same in reverse.', MINIMIZE_EFFECTS));
    const rows = [
        sliderRow(settings, 'effect-speed', 'Animation speed',
            'How fast it plays. 100% is normal, 200% is twice as fast, 50% is half as fast.',
            {lower: 25, upper: 300, step: 5, marks: [100]}),
        sliderRow(settings, 'effect-scale', 'Animation scale',
            'How big and showy the movement is. 100% is normal; lower is calmer, higher is wilder.',
            {lower: 50, upper: 200, step: 5, marks: [100]}),
    ];
    const sync = () => rows.forEach(row => (row.sensitive = settings.get_string('minimize-effect') !== 'gnome'));
    settings.connect('changed::minimize-effect', sync);
    sync();
    rows.forEach(row => group.add(row));
    return group;
}

/** Show Apps: which end of the dock it is at, and its image (any image file, or GNOME's icon). */
function showAppsGroup(settings, window) {
    const key = 'show-apps-image';
    const group = new Adw.PreferencesGroup({title: 'Show Apps button',
        description: 'The button on the dock that shows all your apps. Right-click it to lock, restart or shut down your PC.'});
    group.add(switchRow(settings, 'show-apps-first', 'On the left',
        'Puts the button first on the dock instead of last. If the dock is on a side of the screen, that’s at the top.'));

    const row = new Adw.ActionRow({title: 'Image'});
    const preview = new Gtk.Image({pixel_size: 32});
    row.add_prefix(preview);
    const reset = new Gtk.Button({icon_name: 'edit-undo-symbolic', valign: Gtk.Align.CENTER,
        tooltip_text: 'Use GNOME’s icon', css_classes: ['flat']});
    reset.connect('clicked', () => settings.reset(key));
    const choose = new Gtk.Button({label: 'Choose…', valign: Gtk.Align.CENTER});
    choose.connect('clicked', () => {
        const images = new Gtk.FileFilter({name: 'Images'});
        images.add_mime_type('image/*');
        const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
        filters.append(images);
        const dialog = new Gtk.FileDialog({title: 'Image for Show Apps', modal: true, filters});
        dialog.open(window, null, (_d, res) => {
            try {
                const file = dialog.open_finish(res);
                if (file)
                    settings.set_string(key, file.get_uri());
            } catch {
                // cancelled
            }
        });
    });
    row.add_suffix(reset);
    row.add_suffix(choose);
    row.activatable_widget = choose;
    const sync = () => {
        const uri = settings.get_string(key);
        const file = uri ? Gio.File.new_for_uri(uri) : null;
        const there = Boolean(file?.query_exists(null));
        if (there)
            preview.set_from_gicon(new Gio.FileIcon({file}));
        else
            preview.set_from_icon_name('view-app-grid-symbolic');
        row.subtitle = `The picture on the button. You can use one of your own.\nNow: ${file ? `${GLib.markup_escape_text(file.get_basename(), -1)}${there ? '' : ' (not found)'}`
            : 'GNOME’s icon'}`;
        reset.visible = Boolean(file);
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    window.connect('close-request', () => settings.disconnect(id));
    group.add(row);
    return group;
}

/** A picture of a look, on a bit of dock. draw(cr, width, height) */
function preview(settings, keys, draw, aspect = () => 1) {
    const height = 44;
    const area = new Gtk.DrawingArea({content_height: height + 12, valign: Gtk.Align.CENTER, margin_top: 6, margin_bottom: 6});
    area.set_draw_func((_a, cr, w, h) => {
        const r = 10;
        cr.arc(r, r, r, Math.PI, Math.PI * 3 / 2);
        cr.arc(w - r, r, r, Math.PI * 3 / 2, 0);
        cr.arc(w - r, h - r, r, 0, Math.PI / 2);
        cr.arc(r, h - r, r, Math.PI / 2, Math.PI);
        cr.setSourceRGB(0.12, 0.12, 0.12);
        cr.fill();
        cr.translate(6, 6);
        draw(cr, w - 12, h - 12);
        cr.$dispose();
    });
    const sync = () => {
        area.content_width = Math.round(height * aspect()) + 12;
        area.queue_draw();
    };
    sync();
    keys.forEach(key => settings.connect(`changed::${key}`, sync));
    return area;
}

const LIGHT = [255, 255, 255];

/** A widget's settings: its switch, then the rest, which only count while it is on. */
function widgetGroup(settings, {title, description, key, on, help}, rows = []) {
    const group = new Adw.PreferencesGroup({title, description});
    group.add(switchRow(settings, key, on, help));
    for (const row of rows) {
        settings.bind(key, row, 'sensitive', Gio.SettingsBindFlags.GET);
        group.add(row);
    }
    return group;
}

function withPreview(row, area) {
    row.add_prefix(area);
    return row;
}

/** Whose way of writing dates to use: every country's. */
function regionRow(settings) {
    const key = 'calendar-region', now = new Date();
    const choices = [{tag: '', name: 'Same as GNOME'}, ...regions()];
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
        row.subtitle = 'The language, numerals and order of the date, as people write it in the country you choose.' +
            `\nNow: ${GLib.markup_escape_text(fullDate(now, tag), -1)}`;
    };
    sync();
    menu.connect('notify::selected', () => settings.set_string(key, choices[menu.selected].tag));
    settings.connect(`changed::${key}`, sync);
    return row;
}

function widgetsPage(settings, window) {
    const page = new Adw.PreferencesPage({title: 'Widgets', icon_name: 'view-grid-symbolic'});
    const text = key => settings.get_string(key);

    page.add(widgetGroup(settings, {
        title: 'Trash', description: 'What you’ve deleted, until you empty it.',
        key: 'show-trash', on: 'Show the trash',
        help: 'A bin on the dock that looks different when it’s empty, has something in it, or is full. Click it to look inside, or drop files on it. Right-click it to empty it.',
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
        first: app => (app.get_categories?.() ?? '').split(';').includes('Calendar'),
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

    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const digital = () => DIGITAL[text('digital-clock-look')] ?? DIGITAL.plain;
    const format = () => text('digital-clock-format') !== 'system' ? text('digital-clock-format')
        : desktop.get_string('clock-format') === '12h' ? '12-ampm' : '24';
    page.add(widgetGroup(settings, {
        title: 'Digital clock', description: 'The time in figures.',
        key: 'show-digital-clock', on: 'Show a digital clock', help: 'Point at it for the date. Click it to open your clocks.',
    }, [
        comboRow(settings, 'digital-clock-format', 'Time format', 'How the hours are counted.', TIME_FORMATS),
        withPreview(comboRow(settings, 'digital-clock-look', 'Digital clock look', 'What the clock looks like.', DIGITAL_LOOKS),
            preview(settings, ['digital-clock-look', 'digital-clock-format'], (cr, w, h) =>
                digital().draw(cr, w, h, timeText(new Date(), format()), LIGHT), () => digital().aspect)),
    ]));

    page.add(widgetGroup(settings, {
        title: 'Analogue clock', description: 'The time with hands.',
        key: 'show-analog-clock', on: 'Show an analogue clock', help: 'Point at it for the date. Click it to open your clocks.',
    }, [
        withPreview(comboRow(settings, 'analog-clock-look', 'Analogue clock look', 'What the clock looks like.', ANALOG_LOOKS),
            preview(settings, ['analog-clock-look', 'analog-clock-seconds'], (cr, w, h) =>
                drawAnalog(cr, w, h, text('analog-clock-look'), new Date(), settings.get_boolean('analog-clock-seconds'), LIGHT))),
        switchRow(settings, 'analog-clock-seconds', 'Second hand', 'Adds a red hand that moves every second.'),
    ]));

    page.add(widgetGroup(settings, {
        title: 'System tray', description: 'Your computer’s quick settings, on the dock.',
        key: 'show-tray', on: 'Show the system tray',
        help: 'Click it for the same menu as at the right of the top bar: sound, Wi-Fi, Bluetooth, brightness, power and more. Scroll on it to change the volume.',
    }, [comboRow(settings, 'tray-look', 'System tray look', 'What it looks like on the dock.', TRAY_LOOKS)]));

    page.add(widgetGroup(settings, {
        title: 'Workspace switcher', description: 'Workspaces are separate desktops to spread your windows over.',
        key: 'show-workspaces', on: 'Show the workspace switcher',
        help: 'A dot for each workspace, and a long one for the one you’re on. Click a dot to go there, or scroll with the mouse to move along.',
    }));

    const meters = new Adw.PreferencesGroup({title: 'System performance',
        description: 'Small meters for how busy your computer is. Point at one for details. Click it to open the resource manager you chose on the Dock page.'});
    for (const [key, title, help] of [
        ['show-cpu', 'Processor (CPU)', 'How hard the computer is working. If it’s near 100% for long, things feel slow.'],
        ['show-memory', 'Memory (RAM)', 'How much of the computer’s working space your open apps use.'],
        ['show-disk', 'Disk (SSD or HDD)', 'How busy your drive is with reading and saving files. Point at it for the space left.'],
        ['show-gpu', 'Graphics card (GPU)', 'How hard the part that draws the screen is working. Not every graphics card reports this.'],
        ['show-network', 'Network', 'How much is coming in and going out over your internet or network connection.'],
    ])
        meters.add(switchRow(settings, key, title, help));
    meters.add(withPreview(comboRow(settings, 'meter-look', 'Meter look', 'What the meters look like.', METER_LOOKS),
        preview(settings, ['meter-look'], (cr, w, h) => drawMeter(cr, w, h, text('meter-look'), {
            name: 'CPU', text: '42%', fraction: 0.42, colour: [53, 132, 228],
            history: Array.from({length: 30}, (_v, i) => 0.4 + 0.25 * Math.sin(i / 4)),
        }, LIGHT))));
    page.add(meters);
    return page;
}

const isMonitor = app => (app.get_categories?.() ?? '').split(';').includes('Monitor');

/** A searchable list of every app; calls back with the one picked. current: the id of the one there is; first: which
 * apps go at the top. */
function chooseApp(window, title, current, picked, first = () => false) {
    const apps = Gio.AppInfo.get_all().filter(a => a.should_show() && a.get_id());
    apps.sort((a, b) => first(b) - first(a) || a.get_display_name().localeCompare(b.get_display_name()));
    const dialog = new Adw.Dialog({title, content_width: 420, content_height: 560});
    const search = new Gtk.SearchEntry({placeholder_text: 'Search apps', hexpand: true});
    const list = new Gtk.ListBox({selection_mode: Gtk.SelectionMode.NONE, css_classes: ['boxed-list'],
        valign: Gtk.Align.START, margin_start: 12, margin_end: 12, margin_top: 6, margin_bottom: 12});
    for (const app of apps) {
        const row = new Adw.ActionRow({title: GLib.markup_escape_text(app.get_display_name(), -1), activatable: true});
        row.add_prefix(new Gtk.Image({gicon: app.get_icon(), pixel_size: 32}));
        if (app.get_id() === current)
            row.add_suffix(new Gtk.Image({icon_name: 'object-select-symbolic'}));
        row._app = app;
        list.append(row);
    }
    list.set_filter_func(row => row._app.get_display_name().toLowerCase().includes(search.text.trim().toLowerCase()));
    search.connect('search-changed', () => list.invalidate_filter());
    list.connect('row-activated', (_l, row) => {
        picked(row._app);
        dialog.close();
    });
    const view = new Adw.ToolbarView({
        content: new Gtk.ScrolledWindow({child: list, hscrollbar_policy: Gtk.PolicyType.NEVER, vexpand: true}),
    });
    view.add_top_bar(new Adw.HeaderBar());
    const bar = new Adw.Clamp({child: search, margin_start: 12, margin_end: 12, margin_bottom: 6});
    view.add_top_bar(bar);
    dialog.child = view;
    dialog.focus_widget = search;
    dialog.present(window);
    return dialog;
}

/** An app to choose, and a button back to the default. usual: the default, if that is no app the setting names; none:
 * what there is without one. */
function appRow(settings, window, {key, title, dialog, help, first, usual = () => null, none = ''}) {
    const row = new Adw.ActionRow({title, activatable: true});
    const icon = new Gtk.Image({pixel_size: 32});
    row.add_prefix(icon);
    const reset = new Gtk.Button({icon_name: 'edit-undo-symbolic', valign: Gtk.Align.CENTER,
        tooltip_text: 'Use the default', css_classes: ['flat']});
    reset.connect('clicked', () => settings.reset(key));
    const change = new Gtk.Button({label: 'Change…', valign: Gtk.Align.CENTER});
    change.connect('clicked', () =>
        chooseApp(window, dialog, settings.get_string(key), app => settings.set_string(key, app.get_id()), first));
    row.add_suffix(reset);
    row.add_suffix(change);
    row.activatable_widget = change;
    const sync = () => {
        const id = settings.get_string(key);
        const app = id ? Gio.AppInfo.get_all().find(a => a.get_id() === id) : usual();
        const name = app ? app.get_display_name() : id ? `${id} (not installed)` : none;
        row.subtitle = `${help}\nNow: ${GLib.markup_escape_text(name, -1)}`;
        icon.set_from_gicon(app?.get_icon() ?? Gio.ThemedIcon.new('application-x-executable'));
        reset.visible = settings.get_user_value(key) !== null;
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    window.connect('close-request', () => settings.disconnect(id));
    return row;
}

/** The dock's menu: its resource manager, and up to five apps of the user's own. */
function menuGroup(settings, window) {
    const key = 'menu-apps';
    const group = new Adw.PreferencesGroup({title: 'Dock menu',
        description: 'The menu you get by right-clicking an empty part of the dock.'});
    group.add(appRow(settings, window, {
        key: 'resource-manager',
        title: 'Resource manager',
        dialog: 'Resource Manager',
        help: 'The app that shows how busy your computer is. It’s at the top of this menu, for when things feel slow.',
        first: isMonitor,
    }));
    const own = new Adw.ActionRow({title: 'Your own apps'});
    const add = new Gtk.Button({label: 'Add App…', valign: Gtk.Align.CENTER});
    add.connect('clicked', () => chooseApp(window, 'Add an App to the Menu', null, app => {
        const ids = settings.get_strv(key);
        if (!ids.includes(app.get_id()) && ids.length < MAX_MENU_APPS)
            settings.set_strv(key, [...ids, app.get_id()]);
    }));
    own.add_suffix(add);
    own.activatable_widget = add;
    group.add(own);

    let rows = [];
    const sync = () => {
        rows.forEach(row => group.remove(row));
        const ids = settings.get_strv(key);
        const apps = Gio.AppInfo.get_all();
        rows = ids.map(id => {
            const app = apps.find(a => a.get_id() === id);
            const row = new Adw.ActionRow({title: GLib.markup_escape_text(app?.get_display_name() ?? id, -1),
                subtitle: app ? 'In the dock’s menu' : 'Not installed any more, so the menu leaves it out'});
            row.add_prefix(new Gtk.Image({gicon: app?.get_icon() ?? Gio.ThemedIcon.new('application-x-executable'),
                pixel_size: 32}));
            const remove = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER,
                tooltip_text: 'Remove from the menu', css_classes: ['flat']});
            remove.connect('clicked', () => settings.set_strv(key, settings.get_strv(key).filter(i => i !== id)));
            row.add_suffix(remove);
            group.add(row);
            return row;
        });
        const full = ids.length >= MAX_MENU_APPS;
        add.sensitive = !full;
        own.subtitle = 'Add up to five apps you’d like to open from this menu.' +
            (full ? '\nThat’s all five. Remove one to add another.' : ids.length ? `\nNow: ${ids.length} of 5` : '');
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    window.connect('close-request', () => settings.disconnect(id));
    return group;
}

/** Folders: those pinned, each with a remove button; Add Folder… (any folder); items shown before scrolling. */
function foldersGroup(settings, window) {
    const group = new Adw.PreferencesGroup({
        title: 'Folders',
        description: 'Folders you’ve put on the dock. Click one there to see what’s in it, without opening Files.',
    });
    const add = new Gtk.Button({label: 'Add Folder…', valign: Gtk.Align.CENTER, css_classes: ['flat']});
    add.connect('clicked', () => {
        const dialog = new Gtk.FileDialog({title: 'Add a Folder to the Dock', modal: true});
        dialog.select_folder(window, null, (_d, res) => {
            let folder;
            try {
                folder = dialog.select_folder_finish(res);
            } catch {
                return; // cancelled
            }
            const pinned = settings.get_strv('folders');
            if (folder && !pinned.includes(folder.get_uri()))
                settings.set_strv('folders', [...pinned, folder.get_uri()]);
        });
    });
    group.set_header_suffix(add);

    const items = new Adw.SpinRow({
        title: 'Items shown before scrolling',
        subtitle: 'How many files or apps you see at once when you click a folder on the dock. Scroll to see the rest.',
        adjustment: new Gtk.Adjustment({lower: 1, upper: 60, step_increment: 1}),
    });
    settings.bind('folder-items', items, 'value', Gio.SettingsBindFlags.DEFAULT);
    group.add(items);
    group.add(comboRow(settings, 'drop-action', 'Dropping files on a folder',
        'Drag files from the Files app onto a folder on the dock to put them there. Hold Ctrl to copy or Shift to move, whatever you choose here.',
        DROP_ACTIONS));

    let rows = [];
    const sync = () => {
        for (const row of rows)
            group.remove(row);
        rows = settings.get_strv('folders').map(uri => {
            const file = Gio.File.new_for_uri(uri);
            const row = new Adw.ActionRow({title: file.get_basename() ?? uri, subtitle: file.get_path() ?? uri});
            row.add_prefix(new Gtk.Image({icon_name: 'folder-symbolic'}));
            const remove = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER,
                tooltip_text: 'Remove from Dock', css_classes: ['flat']});
            remove.connect('clicked', () =>
                settings.set_strv('folders', settings.get_strv('folders').filter(u => u !== uri)));
            row.add_suffix(remove);
            group.add(row);
            return row;
        });
        if (!rows.length) {
            const row = new Adw.ActionRow({title: 'No folders yet',
                subtitle: 'Choose “Add Folder…” above to put one on the dock, such as Downloads.'});
            group.add(row);
            rows = [row];
        }
    };
    sync();
    const id = settings.connect('changed::folders', sync);
    window.connect('close-request', () => settings.disconnect(id));
    return group;
}

/** App folders: each one's name, to change, and a button to take it apart. They are made on the dock. */
function appFoldersGroup(settings, window) {
    const key = 'app-groups';
    const group = new Adw.PreferencesGroup({title: 'App folders',
        description: 'Several apps under one icon. To make one, drag an app on the dock onto the middle of another. ' +
            'Drag more apps onto it to add them.'});
    const read = () => settings.get_value(key).deepUnpack();
    const write = groups => settings.set_value(key, new GLib.Variant('a(ssas)', groups));
    let rows = [];
    const sync = () => {
        rows.forEach(row => group.remove(row));
        const apps = Gio.AppInfo.get_all();
        rows = read().map(([id, name, ids]) => {
            const names = ids.map(i => apps.find(a => a.get_id() === i)?.get_display_name()).filter(Boolean);
            const row = new Adw.EntryRow({title: `Name of the folder with ${GLib.markup_escape_text(names.join(', '), -1)}`,
                text: name, show_apply_button: true});
            row.add_prefix(new Gtk.Image({icon_name: 'view-grid-symbolic'}));
            row.connect('apply', () => {
                const text = row.text.trim();
                if (text)
                    write(read().map(g => g[0] === id ? [id, text, g[2]] : g));
                else
                    row.text = name;
            });
            const separate = new Gtk.Button({icon_name: 'user-trash-symbolic', valign: Gtk.Align.CENTER,
                tooltip_text: 'Remove the folder; its apps stay on the dock', css_classes: ['flat']});
            separate.connect('clicked', () => write(read().filter(g => g[0] !== id)));
            row.add_suffix(separate);
            group.add(row);
            return row;
        });
        if (!rows.length) {
            rows = [new Adw.ActionRow({title: 'No app folders yet',
                subtitle: 'Once you’ve made one on the dock, you can rename or remove it here.'})];
            group.add(rows[0]);
        }
    };
    sync();
    const id = settings.connect(`changed::${key}`, sync);
    window.connect('close-request', () => settings.disconnect(id));
    return group;
}

export default class DockPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({title: 'Dock', icon_name: 'user-desktop-symbolic'});

        const look = new Adw.PreferencesGroup({title: 'Dock',
            description: 'The dock is the bar with your apps. Changes here show at once.'});
        look.add(comboRow(settings, 'position', 'Position', 'Which edge of the screen the dock is on.', POSITIONS));
        look.add(comboRow(settings, 'hide-mode', 'Auto-hide',
            'Whether the dock slides out of sight to leave more room for your windows.', HIDE_MODES));
        const iconSize = new Adw.SpinRow({
            title: 'Icon size',
            subtitle: 'How big the icons are. A higher number makes the icons, and the dock, bigger.',
            adjustment: new Gtk.Adjustment({lower: 24, upper: 96, step_increment: 4}),
        });
        settings.bind('icon-size', iconSize, 'value', Gio.SettingsBindFlags.DEFAULT);
        look.add(iconSize);
        look.add(switchRow(settings, 'floating', 'Float above the edge',
            'Leaves a small gap between the dock and the edge of the screen. Off: the dock touches the edge.'));
        look.add(switchRow(settings, 'stretch', 'Stretch when a window is maximised',
            'When a window fills the screen, the dock becomes a bar along the whole edge. It goes back when the window does.'));
        look.add(switchRow(settings, 'show-running', 'Show running apps that aren’t pinned',
            'Pinned apps are the ones you keep on the dock. On: other apps appear there too while they’re open.'));
        page.add(look);
        page.add(appearanceGroup(settings));
        page.add(indicatorGroup(settings));
        page.add(showAppsGroup(settings, window));

        page.add(effectsGroup(settings));

        const behaviour = new Adw.PreferencesGroup({title: 'Behaviour',
            description: 'What happens when you click an app on the dock or point at it.'});
        behaviour.add(switchRow(settings, 'click-minimizes', 'Click to minimise',
            'Click the icon of the app you’re using to put its windows away. Click it again to bring them back.'));
        behaviour.add(switchRow(settings, 'show-previews', 'Window previews on hover',
            'Rest the mouse pointer on an open app, or a folder of apps, to see small pictures of its windows. Click one to go to it.'));
        const size = sliderRow(settings, 'preview-size', 'Preview size',
            'How big those pictures are. 200% is twice the normal size. If they don’t all fit, they shrink.',
            {lower: 50, upper: 250, step: 10, marks: [100]});
        settings.bind('show-previews', size, 'sensitive', Gio.SettingsBindFlags.GET);
        behaviour.add(size);
        behaviour.add(switchRow(settings, 'preview-focused-app', 'Previews for the focused app too',
            'Also show those pictures for the app you’re using right now. Off: only for your other open apps.'));
        behaviour.add(switchRow(settings, 'show-labels', 'Names on hover',
            'Shows the name of an app, folder or button when you point at it. Off: no name appears.'));
        behaviour.add(sliderRow(settings, 'hover-delay', 'Hover delay',
            'How long to rest the pointer on an icon before its previews or name appear.',
            {lower: 0, upper: 2000, step: 50, format: ms => `${(ms / 1000).toFixed(2)} s`}));
        page.add(behaviour);

        page.add(appFoldersGroup(settings, window));
        page.add(foldersGroup(settings, window));

        page.add(menuGroup(settings, window));

        window.add(page);
        window.add(widgetsPage(settings, window));
    }
}
