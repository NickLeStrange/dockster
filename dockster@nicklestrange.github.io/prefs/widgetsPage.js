// SPDX-License-Identifier: GPL-2.0-or-later
//
// The page for the dock's widgets, with pictures of their looks: the same drawings as on the dock.

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {fullDate, numericDate, pageText, regions, timeText} from '../shared/dates.js';
import {DIGITAL, drawAnalog, drawCalendar, drawMeter} from '../shared/faces.js';
import {roundedBox} from '../shared/shapes.js';
import {appRow, isOfKind} from './apps.js';
import {ANALOG_LOOKS, CALENDAR_SHOWS, DIGITAL_LOOKS, METER_LOOKS, TIME_FORMATS, TRAY_LOOKS} from './choices.js';
import {comboRow, sliderRow, switchRow} from './rows.js';

/** A picture of a look, on a bit of dock. draw(cr, width, height) */
function preview(settings, keys, draw, aspect = () => 1) {
    const height = 44;
    const area = new Gtk.DrawingArea({content_height: height + 12, valign: Gtk.Align.CENTER, margin_top: 6, margin_bottom: 6});
    area.set_draw_func((_a, cr, w, h) => {
        roundedBox(cr, 0, 0, w, h, 10);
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

export function widgetsPage(settings, window) {
    const page = new Adw.PreferencesPage({title: 'Widgets', icon_name: 'view-grid-symbolic'});
    const text = key => settings.get_string(key);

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
        help: 'Click it for the same menu as at the right of the top bar: sound, Wi-Fi, Bluetooth, brightness, power and more. ' +
            'Scroll on it to change the volume.',
    }, [comboRow(settings, 'tray-look', 'System tray look', 'What it looks like on the dock.', TRAY_LOOKS)]));

    page.add(widgetGroup(settings, {
        title: 'Workspace switcher', description: 'Workspaces are separate desktops to spread your windows over.',
        key: 'show-workspaces', on: 'Show the workspace switcher',
        help: 'A dot for each workspace, and a long one for the one you’re on. Click a dot to go there, or scroll with the mouse to move along.',
    }));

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
        meters.add(switchRow(settings, key, title, help));
    meters.add(withPreview(comboRow(settings, 'meter-look', 'Meter look', 'What the meters look like.', METER_LOOKS),
        preview(settings, ['meter-look'], (cr, w, h) => drawMeter(cr, w, h, text('meter-look'), {
            name: 'CPU', text: '42%', fraction: 0.42, colour: [53, 132, 228],
            history: Array.from({length: 30}, (_v, i) => 0.4 + 0.25 * Math.sin(i / 4)),
        }, LIGHT))));
    page.add(meters);
    return page;
}
