// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "calendar" (extension.js): what a click on the calendar opens, with events in a calendar of the test's own, and
// made-up holidays; nothing goes online.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {items} from './displays.js';
import {typist} from './keys.js';
import {madeUp} from './weather.js';

const BLUR = 'blur-my-shell@aunetx', EDS = 'org.gnome.evolution.dataserver', CALENDAR = 'system-calendar';
const all = actor => [actor, ...actor.get_children().flatMap(all)];
const pad = n => `${n}`.padStart(2, '0');
const stamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const ask = async (name, path, iface, method, params = null) => (await Gio.DBus.session.call(name, path, iface, method, params, null, 0, 20000, null)).recursiveUnpack();

/** Puts these in the test's calendar, as GNOME's Calendar app would: [[id, lines]]. */
async function note(events) {
    const [path, name] = await ask(`${EDS}.Calendar8`, '/org/gnome/evolution/dataserver/CalendarFactory', `${EDS}.CalendarFactory`, 'OpenCalendar', new GLib.Variant('(s)', [CALENDAR]));
    await ask(name, path, `${EDS}.Calendar`, 'Open');
    const texts = events.map(([id, ...lines]) => ['BEGIN:VEVENT', `UID:${id}`, 'DTSTAMP:20260101T000000Z', ...lines, 'END:VEVENT', ''].join('\r\n'));
    await ask(name, path, `${EDS}.Calendar`, 'CreateObjects', new GLib.Variant('(asu)', [texts, 0]));
}

export async function calendarChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, mouse = hand(sleep), keys = typist(sleep), key = 'show-calendar';
    const widget = () => dock.widgetFor(key), bubble = () => widget().bubble, away = () => mouse.move(m.x + 800, m.y + 60);
    const box = () => all(bubble().box), texts = () => box().filter(a => a.mapped).map(a => a.text).filter(t => typeof t === 'string' && t).join('|');
    const named = name => box().find(a => a.accessible_name === name && a.reactive);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_string('clock-format', '24h');
    s.set_string('hide-mode', 'fixed');
    s.set_string('calendar-region', 'en-GB');
    s.set_string('calendar-country', 'ZA');
    const now = new Date(), day = by => new Date(now.getFullYear(), now.getMonth(), now.getDate() + by), today = day(0);
    const monday = day(-((today.getDay() + 6) % 7)), month = d => d.toLocaleDateString('en-GB', {month: 'long'});
    const tomorrow = day(1), nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 15);
    await note([
        ['dentist', `DTSTART:${stamp(today)}T140000`, `DTEND:${stamp(today)}T153000`, 'SUMMARY:Dentist', 'LOCATION:12 High Street\\, Upstairs', 'DESCRIPTION:Bring the insurance card.\\nCome ten minutes early.'],
        ['trip', `DTSTART;VALUE=DATE:${stamp(today)}`, `DTEND;VALUE=DATE:${stamp(tomorrow)}`, 'RRULE:FREQ=WEEKLY;COUNT=9', 'SUMMARY:Bin day'],
        ['night', `DTSTART:${stamp(today)}T220000`, `DTEND:${stamp(tomorrow)}T020000`, 'SUMMARY:Night train', 'LOCATION:Platform 3'],
        ['party', `DTSTART:${stamp(nextMonth)}T180000`, `DTEND:${stamp(nextMonth)}T230000`, 'SUMMARY:Birthday party'],
    ]);
    const holiday = {date: iso(today), name: 'Day of Goodwill', localName: 'Day of Goodwill', types: ['Public'], global: true}, asked = [];
    s.set_boolean(key, true);
    await sleep(1200);
    await away();

    // ---- The week ----
    const {dateMenu} = Main.panel.statusArea;
    dateMenu.menu.open();
    await sleep(600);
    dateMenu.menu.close();
    await sleep(500);
    await mouse.click(widget());
    check('a click opens the week', bubble()?.isOpen && bubble().view === 'week' && named('Week').checked, bubble()?.view);
    const {_holidays: holidays} = bubble();
    holidays._ask = async (country, year) => {
        asked.push(`${country} ${year}`);
        return year === now.getFullYear() ? JSON.stringify([holiday]) : '[]';
    };
    bubble().close(false);
    await sleep(300);
    bubble().open();
    await waitFor(() => texts().includes('Dentist') && texts().includes('High Street') && texts().includes('Goodwill'), 15000);
    await sleep(500);
    await test._shot('calendar-week');
    const seven = Array.from({length: 7}, (_v, i) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i));
    let changes = 0;
    const id = bubble()._events._source.connect('changed', () => changes++);
    await sleep(1500);
    bubble()._events._source.disconnect(id);
    check('then it is quiet', !changes, changes);
    check('seven days, from Monday here', box().filter(a => a.has_style_class_name?.('dockster-calendar-date')).map(a => a.child.get_last_child().text).join() ===
        seven.map(d => d.getDate()).join(), texts());
    check('with when and where', texts().includes('14:00 – 15:30 · 12 High Street, Upstairs') && texts().includes('Bin day|All day') && !texts().includes('insurance'), texts());
    check('one that goes on into the next day', texts().includes('From 22:00 · Platform 3') && (today.getDay() === 0 || texts().includes('Until 02:00 · Platform 3')), texts());
    check('and the public holiday', texts().includes('Day of Goodwill') && asked.every(a => a.startsWith('ZA ')) && new Set(asked).size === asked.length, asked);
    const place = () => [bubble().actor.get_transformed_position(), bubble().actor.get_transformed_size()].flat().map(Math.round);
    const [x, y, w, h] = place();
    check('it fits on the screen', x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height, place());
    const rightOf = a => a.get_transformed_position()[0] + a.get_transformed_size()[0];
    const cut = () => box().filter(a => a.mapped && rightOf(a) > rightOf(bubble().content) + 1 && bubble().content.contains(a));
    check('nothing cut off at the side', !cut().length, cut().map(a => a.style_class ?? a.text));

    const inView = date => {
        const button = box().find(a => a.has_style_class_name?.('dockster-calendar-date') && a.child.get_last_child().text === `${date.getDate()}`);
        const [, top] = button.get_transformed_position(), [, from] = bubble().content.get_transformed_position();
        return top >= from - 1 && top + button.height <= from + bubble().content.height + 1;
    };
    check('today is in view, also at the end of a week', inView(today));
    bubble().show('week', seven[6]);
    await sleep(300);
    check('and so is a Sunday', inView(seven[6]));
    const bar = () => bubble().content.child.vadjustment;
    bar().value = 7;
    bubble()._queueSync();
    await sleep(400);
    check('who scrolls stays there when more comes in', bar().value === 7, bar().value);
    bubble().show('week', today);
    await sleep(300);

    // ---- The day ----
    await mouse.click(named('Day'));
    await waitFor(() => texts().includes('insurance'), 3000);
    await sleep(300);
    await test._shot('calendar-day');
    check('a day has it all', ['Dentist', '14:00 – 15:30', '12 High Street, Upstairs', 'Bring the insurance card.\nCome ten minutes early.', 'Personal', 'Public holiday'].every(t => texts().includes(t)), texts());
    check('in the colour of its calendar', box().some(a => a.has_style_class_name?.('dockster-calendar-stripe') && a.style.includes('#62a0ea')));
    check('its buttons stay in place', place().join() === [x, y, w, h].join(), place());
    await mouse.click(named('Later'));
    check('the next day', bubble().day.getTime() === tomorrow.getTime() && texts().includes('Until 02:00') && !texts().includes('Dentist'), texts());
    await mouse.click(named('Today'));
    check('and back to today', bubble().day.getTime() === today.getTime());

    // ---- The month ----
    await mouse.click(named('Month'));
    await sleep(400);
    await test._shot('calendar-month');
    const cells = () => box().filter(a => a.has_style_class_name?.('dockster-calendar-cell'));
    check('a month has the names only', cells().length === 42 && texts().includes('Goodwill') && texts().includes('+2 more') && !texts().includes('14:00') && !named('Later')?.mapped, texts());
    check('nothing cut off there', !cut().length, cut().map(a => a.style_class ?? a.text));
    check('for a screen reader: the whole day', box().some(a => /Day of Goodwill, 3 events$/.test(a.accessible_name ?? '')));
    await mouse.click(named('Next month'));
    await waitFor(() => texts().includes('Birthday party'), 6000);
    await sleep(300);
    await test._shot('calendar-next-month');
    check('the next month', texts().includes(month(nextMonth)) && texts().includes('Birthday party'), texts());
    await mouse.click(named('Previous year'));
    check('the year before', bubble().day.getFullYear() === nextMonth.getFullYear() - 1 && bubble().day.getMonth() === nextMonth.getMonth() && texts().includes(`${nextMonth.getFullYear() - 1}`), bubble().day);
    await mouse.click(named('Next year'));
    await mouse.click(named('Previous month'));
    check('and back', bubble().day.getMonth() === today.getMonth() && bubble().day.getFullYear() === today.getFullYear(), bubble().day);
    await mouse.over(bubble().content);
    mouse.device.notify_discrete_scroll(GLib.get_monotonic_time(), Clutter.ScrollDirection.DOWN, Clutter.ScrollSource.WHEEL);
    await sleep(400);
    check('the wheel turns the months', bubble().day.getMonth() === nextMonth.getMonth(), bubble().day);
    const party = await waitFor(() => box().find(a => a.has_style_class_name?.('dockster-calendar-day') && /, 1 event$/.test(a.accessible_name ?? '') && a.accessible_name.includes(`15 ${month(nextMonth)}`)), 4000);
    party?.grab_key_focus();
    await keys.press(Clutter.KEY_Return);
    await sleep(400);
    check('Enter on a day shows it', bubble().view === 'day' && texts().includes('Birthday party') && texts().includes('18:00 – 23:00'), texts());
    check('and the keyboard stays in the calendar', bubble().box.contains(global.stage.key_focus), `${global.stage.key_focus}`);

    // ---- Something is added while it is open ----
    await mouse.click(named('Today'));
    await note([['late', `DTSTART:${stamp(today)}T160000`, `DTEND:${stamp(today)}T170000`, 'SUMMARY:Phone Alex']]);
    check('what is added meanwhile shows', await waitFor(() => texts().includes('Phone Alex'), 8000), texts());
    s.set_boolean('calendar-holidays', false);
    await mouse.click(named('Later'));
    await mouse.click(named('Earlier'));
    check('without holidays, if you like', !texts().includes('Goodwill') && texts().includes('Dentist'), texts());
    s.reset('calendar-holidays');
    await keys.press(Clutter.KEY_Escape);
    await sleep(500);
    check('Escape closes it', !bubble().isOpen);
    check('GNOME’s own calendar has its days back', await waitFor(() => dateMenu._eventSource.getEvents(today, tomorrow).length === 4, 5000));
    check('and nothing goes on', !bubble()._events._source && !bubble()._events._opened.size && !bubble()._syncId);

    // ---- With the weather ----
    const {weather} = dock.docks, forecasts = [], reopen = async () => {
        bubble().close(false);
        await sleep(300);
        await mouse.click(widget());
        await waitFor(() => texts().includes('High Street'), 6000);
        await sleep(700);
    };
    let online = true;
    weather._ask = async ({name}, unit) => {
        forecasts.push(name);
        return online ? madeUp(name, unit) : null;
    };
    const small = () => box().filter(a => a.has_style_class_name?.('dockster-calendar-weather'));
    s.set_value('weather-city', new GLib.Variant('(sdd)', ['Cape Town', -33.9, 18.4]));
    s.set_string('weather-from', 'city');
    await reopen();
    check('no weather unless they want it', !small().length && !forecasts.length && !weather._listeners.size, forecasts);
    s.set_boolean('calendar-weather', true);
    s.set_string('weather-from', 'ask');
    await reopen();
    check('nor before there is a place', !small().length && !forecasts.length);
    s.set_string('weather-from', 'city');
    await reopen();
    await test._shot('calendar-weather-week');
    const left = 7 - (today.getDay() + 6) % 7;
    check('then each day from today on has it', [Math.min(left, 6), left].includes(small().length) && small().every(a => /-?\d+°/.test(a.get_last_child().get_first_child().text)) && forecasts.every(name => name === 'Cape Town') && !dock.widgetFor('show-weather'), [small().length, left, forecasts]);
    check('with whose forecast it is', texts().includes('Norwegian Meteorological Institute'), texts());
    check('nothing cut off with it', !cut().length, cut().map(a => a.style_class ?? a.text));
    check('and for a screen reader', box().some(a => /Partly cloudy, Highest -?\d+°, lowest -?\d+°$/.test(a.accessible_name ?? '')));
    await mouse.click(named('Later'));
    await sleep(300);
    check('and next week as far as it goes', small().length === Math.min(7, 7 - left) || small().length === Math.min(7, 7 - left) - 1, small().length);
    await mouse.click(named('Today'));
    await mouse.click(named('Day'));
    await sleep(400);
    await test._shot('calendar-weather-day');
    check('a day has it in words, and by the hour', /Partly cloudy · Highest -?\d+°, lowest -?\d+°\|Cape Town/.test(texts()) && box().filter(a => a.has_style_class_name?.('dockster-weather-hour')).length <= 6 && !cut().length, texts());
    await mouse.click(named('Earlier'));
    check('a day gone by has none', !texts().includes('Cape Town'), texts());
    await mouse.click(named('Today'));
    await mouse.click(named('Month'));
    check('a month has none', !/\d°/.test(texts()) && !box().some(a => /°/.test(a.accessible_name ?? '')), texts());
    bubble().close(false);
    check('and nothing goes on afterwards', !weather._listeners.size && !weather._tickId && !bubble()._stopWeather && !bubble()._syncId);
    online = false;
    weather._report = null;
    await reopen();
    check('it says when there is no forecast', texts().includes('no forecast') && !small().length, texts());
    bubble().close(false);
    ['calendar-weather', 'weather-from', 'weather-city'].forEach(k => s.reset(k));
    await sleep(300);

    // ---- What it opens with, and the app ----
    s.set_string('calendar-view', 'month');
    await mouse.click(widget());
    check('it can open with the month', bubble().isOpen && bubble().view === 'month');
    bubble().close(false);
    s.reset('calendar-view');
    await sleep(300);
    const opened = [], calendar = widget();
    Object.defineProperty(calendar, 'appId', {configurable: true, get: () => 'io.github.dockster.Test.desktop'});
    calendar.openApp = () => opened.push('app');
    await mouse.click(calendar);
    await mouse.click(named('Open Calendar App'));
    check('the whole app opens from it', opened.length === 1 && !bubble().isOpen, opened);
    s.set_string('calendar-click', 'app');
    await mouse.click(calendar);
    check('or right away', opened.length === 2 && !bubble().isOpen, opened);
    await mouse.click(calendar, Clutter.BUTTON_SECONDARY);
    const menu = dock.menuManager.activeMenu, item = menu && items(menu).find(i => i.label?.text === 'Show the Calendar');
    item?.activate(Clutter.get_current_event());
    await sleep(600);
    check('and the other from its menu', item && bubble().isOpen && opened.length === 2);
    bubble().close(false);
    s.reset('calendar-click');

    // ---- Blur my Shell ----
    if (Main.extensionManager.lookup(BLUR)) {
        Main.extensionManager.enableExtension(BLUR);
        s.set_int('panels-transparency', 40);
        await sleep(2000);
        await mouse.click(widget());
        const blurred = await waitFor(() => bubble().skin?.blurred, 4000);
        await sleep(600);
        await test._shot('calendar-blurred');
        check('it takes on the look of Blur my Shell', blurred && texts().includes('Dentist'), bubble().skin?.style_class);
        bubble().close(false);
        Main.extensionManager.disableExtension(BLUR);
        s.reset('panels-transparency');
        await sleep(500);
    }

    // ---- A small screen, light colours, and gone while it is open ----
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_string('color-scheme', 'prefer-light');
    await sleep(500);
    bubble().destroy();
    widget()._bubble = null;
    await mouse.click(widget());
    bubble()._holidays._ask = holidays._ask;
    await waitFor(() => texts().includes('High Street'), 8000);
    await test._shot('calendar-light');
    Object.defineProperty(bubble(), 'room', {configurable: true, value: [600, 420]});
    bubble()._build();
    await sleep(500);
    await test._shot('calendar-small-screen');
    const middle = a => a.get_transformed_position()[0] + a.width / 2;
    const aligned = () => {
        const names = box().filter(a => a.has_style_class_name?.('dockster-calendar-weekday')).map(middle);
        const [first] = box().filter(a => a.has_style_class_name?.('dockster-calendar-days'));
        return names.length === 7 && first.get_children().every((cell, i) => Math.abs(middle(cell) - names[i]) < 4);
    };
    bubble().show('month', today);
    await sleep(300);
    await test._shot('calendar-small-month');
    const end = a => a.get_transformed_position()[1] + a.get_transformed_size()[1];
    const weeks = box().filter(a => a.has_style_class_name?.('dockster-calendar-days'));
    check('and a month fits, all six weeks', weeks.length === 6 && end(weeks[5]) <= end(bubble().content) + 1, [weeks.length, bubble().monthLines]);
    const leftToRight = aligned();
    bubble().box.text_direction = Clutter.TextDirection.RTL;
    all(bubble().box).forEach(a => a.set_text_direction(Clutter.TextDirection.RTL));
    await sleep(300);
    check('each day is under its weekday, also from right to left', leftToRight && aligned(), leftToRight);
    bubble().show('week', today);
    await sleep(300);
    check('on a small screen it is lower, and scrolls', bubble().content.height <= 420 - 150 && bubble().content.child.vadjustment.upper > bubble().content.child.vadjustment.page_size, bubble().content.height);
    s.set_boolean(key, false);
    await sleep(900);
    check('it goes with its widget', !dock.widgetFor(key) && !dock.menuManager.activeMenu);
    ['hide-mode', 'calendar-region', 'calendar-country'].forEach(k => s.reset(k));
}
