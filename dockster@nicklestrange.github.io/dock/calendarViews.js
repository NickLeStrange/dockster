// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the calendar's fly-out (calendarPanel.js) has in it: a day with all there is to say, a week with a line for
// each thing, or a month with only the names.
//
// Each is made from what the panel gives: {day, today, start: first day of the week, tag: whose way of writing dates,
// isLight, eventsOn(day), detailsOf(event), holidaysOn(day), clockText(date), showDay(day)}.

import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {isSameDay, partOfDay, weekOf, weeksOf} from '../shared/calendarDays.js';
import {calendarWords} from '../shared/dates.js';
import {_, n_} from '../shared/language.js';
import {column, paragraph} from './controls.js';

const {CENTER, FILL, START} = Clutter.ActorAlign;
const HOLIDAY = {light: '#b3261e', dark: '#ff9d94'};
export const MONTH_LINES = 3; // names on a day of the month; more are counted
const OTHER = 120; // of 255: how strong a day of another month is

const row = (styleClass = '', params = {}) => new St.BoxLayout({
    style_class: styleClass,
    x_expand: true,
    y_expand: false, // (whatever is in it)
    ...params,
});
const oneLine = (text, styleClass = '', params = {}) => {
    const label = new St.Label({text, style_class: styleClass, ...params});
    label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    return label;
};
const nameOf = event => event.name || _('No title');
const holidayColour = panel => HOLIDAY[panel.isLight ? 'light' : 'dark'];

/** When it is on that day, such as '14:00 – 15:30'. */
function timeOf(event, day, clockText) {
    const {from, to} = partOfDay(event, day);
    if (event.isWhole || !from && !to)
        return _('All day');
    if (from && to)
        return from.getTime() === to.getTime() ? clockText(from) : `${clockText(from)} – ${clockText(to)}`;
    return from ? _('From {time}', {time: clockText(from)}) : _('Until {time}', {time: clockText(to)});
}

/** A stripe in the colour of its calendar. */
const stripe = colour => new St.Widget({
    style_class: 'dockster-calendar-stripe',
    style: `background-color: ${colour ?? '-st-accent-color'};`,
    y_expand: true,
});

/** All of a day in words, for who can't see it. */
function dayInWords(panel, day) {
    const events = panel.eventsOn(day).length;
    return [calendarWords(day, panel.tag).full, ...panel.holidaysOn(day).map(({name}) => name),
        events && n_('{count} event', '{count} events', events)].filter(Boolean).join(', ');
}

/** A button for a day, that shows it. */
function dayButton(panel, day, child, styleClass) {
    const button = new St.Button({
        child,
        style_class: `dockster-calendar-day ${styleClass}`,
        can_focus: true,
        x_align: FILL,
        accessible_name: dayInWords(panel, day),
    });
    button.connect('clicked', () => panel.showDay(day));
    return button;
}

function holidayText(panel, {name, isEverywhere}) {
    return paragraph(isEverywhere ? name : _('{name} (in some regions)', {name}), {
        style_class: 'dockster-calendar-name',
        style: `color: ${holidayColour(panel)};`,
        x_expand: true,
    });
}

/** One thing that was noted. With all: also the notes and which calendar it is in. */
function eventCard(panel, event, day, withAll) {
    const card = row('dockster-calendar-event'), text = column('', {x_expand: true, style: 'spacing: 2px;'});
    card.add_child(stripe(event.calendar?.colour));
    card.add_child(text);
    const {place, notes} = panel.detailsOf(event), time = timeOf(event, day, panel.clockText);
    if (withAll) {
        text.add_child(paragraph(nameOf(event), {style_class: 'dockster-calendar-name'}));
        text.add_child(new St.Label({text: time}));
        if (place)
            text.add_child(paragraph(place, {style_class: 'dockster-copy-note'}));
        if (notes)
            text.add_child(paragraph(notes, {style_class: 'dockster-calendar-notes'}));
        if (event.calendar?.name)
            text.add_child(oneLine(event.calendar.name, 'dockster-copy-note'));
    } else {
        text.add_child(oneLine(nameOf(event), 'dockster-calendar-name'));
        text.add_child(oneLine(place ? `${time} · ${place.replace(/\s*\n\s*/g, ', ')}` : time, 'dockster-copy-note'));
    }
    return card;
}

export function makeDay(panel) {
    const all = column('dockster-calendar-list', {x_expand: true}), {day} = panel;
    const holidays = panel.holidaysOn(day), events = panel.eventsOn(day);
    for (const holiday of holidays) {
        const card = row('dockster-calendar-event');
        card.add_child(stripe(holidayColour(panel)));
        const text = column('', {x_expand: true});
        text.add_child(holidayText(panel, holiday));
        text.add_child(new St.Label({text: _('Public holiday'), style_class: 'dockster-copy-note'}));
        card.add_child(text);
        all.add_child(card);
    }
    events.forEach(event => all.add_child(eventCard(panel, event, day, true)));
    if (!events.length) {
        all.add_child(paragraph(_('There’s nothing in your calendar on this day.'),
            {style_class: 'dockster-calendar-nothing'}));
    }
    return all;
}

export function makeWeek(panel) {
    const all = column('dockster-calendar-list', {x_expand: true});
    for (const day of weekOf(panel.day, panel.start)) {
        const line = row('dockster-calendar-line'), isToday = isSameDay(day, panel.today);
        const holidays = panel.holidaysOn(day), events = panel.eventsOn(day);
        const date = column('', {x_align: CENTER, y_align: CENTER});
        date.add_child(new St.Label({text: calendarWords(day, panel.tag).weekdayShort, x_align: CENTER,
            style_class: 'dockster-calendar-weekday'}));
        date.add_child(new St.Label({text: calendarWords(day, panel.tag).day, x_align: CENTER,
            style_class: 'dockster-calendar-number',
            style: holidays.length && !isToday ? `color: ${holidayColour(panel)};` : null}));
        const button = dayButton(panel, day, date, `dockster-calendar-date${isToday ? ' dockster-suggested' : ''}`);
        button.y_align = START;
        line.add_child(button);
        const things = column('', {x_expand: true, y_align: CENTER, style: 'spacing: 4px;'});
        holidays.forEach(holiday => things.add_child(holidayText(panel, holiday)));
        events.forEach(event => things.add_child(eventCard(panel, event, day, false)));
        line.add_child(things);
        all.add_child(line);
        if (isSameDay(day, panel.day))
            all.chosen = line; // (to have in view)
    }
    return all;
}

/** The names on a day of the month: as many as there is room for, then how many more. */
function shortNames(panel, day) {
    if (!panel.monthLines)
        return [];
    const names = [...panel.holidaysOn(day).map(({name}) => [name, holidayColour(panel)]),
        ...panel.eventsOn(day).map(event => [nameOf(event), event.calendar?.colour])];
    const shown = names.length > panel.monthLines ? names.slice(0, panel.monthLines - 1) : names;
    const lines = shown.map(([name, colour]) => {
        const line = row('', {style: 'spacing: 3px;'});
        line.add_child(stripe(colour));
        line.add_child(oneLine(name, 'dockster-calendar-short', {x_expand: true}));
        return line;
    });
    if (shown.length < names.length) {
        lines.push(oneLine(_('+{count} more', {count: names.length - shown.length}),
            'dockster-calendar-short'));
    }
    return lines;
}

export function makeMonth(panel) {
    const all = column('', {x_expand: true, y_expand: true});
    const names = row(), weeks = weeksOf(panel.day, panel.start);
    const days = column('dockster-calendar-weeks', {x_expand: true, y_expand: true});
    days.layout_manager.homogeneous = names.layout_manager.homogeneous = true;
    for (const day of weeks[0]) {
        names.add_child(new St.Label({text: calendarWords(day, panel.tag).weekdayShort, x_align: CENTER,
            x_expand: true, style_class: 'dockster-calendar-weekday'}));
    }
    const rows = weeks.map(() => row('dockster-calendar-days', {y_expand: true}));
    rows.forEach(line => {
        line.layout_manager.homogeneous = true;
        days.add_child(line);
    });
    weeks.forEach((week, y) => week.forEach(day => {
        const isToday = isSameDay(day, panel.today), isOther = day.getMonth() !== panel.day.getMonth();
        const cell = column('dockster-calendar-cell', {x_expand: true, y_expand: true});
        cell.add_child(new St.Label({text: calendarWords(day, panel.tag).day, x_align: START,
            style_class: `dockster-calendar-small${isToday ? ' dockster-suggested' : ''}`,
            style: panel.holidaysOn(day).length && !isToday ? `color: ${holidayColour(panel)};` : null}));
        shortNames(panel, day).forEach(line => cell.add_child(line));
        const button = dayButton(panel, day, cell, '');
        button.set({y_align: FILL, x_expand: true, y_expand: true, opacity: isOther ? OTHER : 255});
        rows[y].add_child(button);
    }));
    all.add_child(names);
    all.add_child(days);
    return all;
}
