// SPDX-License-Identifier: GPL-2.0-or-later
//
// The days that the calendar's fly-out shows (dock/calendarPanel.js), and what an event says of itself in a calendar's
// own form (iCalendar, RFC 5545). All days are Dates at midnight.

const DAYS = 7, WEEKS = 6; // of a month: the most it can touch, so that every month is as high
const LONGEST = 1000; // letters of a note

export const dayOf = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
export const addDays = (day, count) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + count);
export const isSameDay = (a, b) => dayOf(a).getTime() === dayOf(b).getTime();

/** The day as 2026-12-25. */
export const dayKey = day => [`${day.getFullYear()}`.padStart(4, '0'),
    ...[day.getMonth() + 1, day.getDate()].map(n => `${n}`.padStart(2, '0'))].join('-');

/** So many months on, or back: the same day of the month, or its last if it is shorter. */
export function addMonths(day, count) {
    const last = new Date(day.getFullYear(), day.getMonth() + count + 1, 0);
    return new Date(last.getFullYear(), last.getMonth(), Math.min(day.getDate(), last.getDate()));
}

/** The week that a day is in. start: its first day, 0 for Sunday */
export function weekOf(day, start) {
    const first = addDays(day, -((day.getDay() - start + DAYS) % DAYS));
    return Array.from({length: DAYS}, (_v, i) => addDays(first, i));
}

/** The weeks that a month's page has, with the days of the months around it. */
export function weeksOf(day, start) {
    const [first] = weekOf(new Date(day.getFullYear(), day.getMonth(), 1), start);
    return Array.from({length: WEEKS}, (_v, i) => weekOf(addDays(first, i * DAYS), start));
}

/** How much of a day an event {date, end} takes: {from, to} as Dates, null for one that is on another day. */
export function partOfDay({date, end}, day) {
    const next = addDays(day, 1);
    return {from: date >= day ? date : null, to: end <= next ? end : null};
}

/** Whether an event {date, end} is for whole days, from midnight to midnight. */
export const isWholeDays = ({date, end}) => end > date && dayOf(date) >= date && dayOf(end) >= end;

const LONGEST_RAW = 10000; // letters of a note: more isn't shown, and would keep the desktop waiting
const ESCAPED = {n: '\n', N: '\n'};
const ENTITIES = {amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'"};

/** Without the HTML that some calendars write their notes in. */
function plain(raw) {
    const text = raw.slice(0, LONGEST_RAW);
    const words = /<\/?[a-z][^>]*>/i.test(text)
        ? text.replace(/<(br|\/p|\/div|\/li)\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '')
            .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_all, name) => ENTITIES[name])
        : text;
    return words.replace(/\n\s*\n\s*\n/g, '\n\n').trim();
}

/** What an event in a calendar's own form says besides its name and time: {place, notes}, '' for what it doesn't. */
export function readEvent(text) {
    const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), said = {};
    const inside = [];
    for (const line of lines) {
        const [, given, value] = /^([A-Z-]+)(?:;(?:"[^"]*"|[^":])*)?:(.*)$/i.exec(line) ?? [];
        const name = given?.toUpperCase(); // (it may be written either way)
        if (name === 'BEGIN')
            inside.push(value.toUpperCase());
        else if (name === 'END' && inside.pop() === 'VEVENT')
            break; // (the first is the one that was asked for)
        else if (inside.at(-1) === 'VEVENT') // (not one of its alarms)
            said[name] ??= value?.replace(/\\(.)/g, (_all, letter) => ESCAPED[letter] ?? letter);
    }
    const [place, notes] = [said.LOCATION, said.DESCRIPTION].map(value => plain(value ?? '').slice(0, LONGEST));
    return {place, notes};
}
