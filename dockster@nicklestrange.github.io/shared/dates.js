// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dates and times as text, for the calendar and the clocks (widgets.js) and for their settings (prefs.js). How each
// part of the world writes a date comes from JavaScript's own Intl, which has the languages, orders, numerals and
// calendars of nearly every country.

import {languageTag} from './language.js';
import {ownLocales} from './region.js';

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
// Countries where more than one language is written: these besides the most common one.
const MORE = ['en-IN', 'en-ZA', 'fr-BE', 'fr-CA', 'fr-CH', 'it-CH', 'ga-IE', 'cy-GB', 'gd-GB',
    'ca-ES', 'eu-ES', 'gl-ES',
    'sv-FI', 'ta-IN', 'bn-IN', 'mr-IN', 'te-IN', 'fr-LU', 'mi-NZ', 'es-US', 'en-HK', 'en-SG',
    'ta-SG', 'fr-MA', 'en-PH'];

/** Every country and region with a way to write dates, by name: [{tag, name}]. */
export function regions() {
    const names = new Intl.DisplayNames([languageTag()], {type: 'region'});
    const languages = new Intl.DisplayNames([languageTag()], {type: 'language'});
    const codes = LETTERS.flatMap(a => LETTERS.map(b => a + b))
        .filter(code => !['EU', 'EZ', 'QO', 'UN', 'XA', 'XB', 'ZZ'].includes(code));
    const known = codes.filter(code => names.of(code) !== code).map(code =>
        ({tag: `${new Intl.Locale('und', {region: code}).maximize().language}-${code}`, name: names.of(code)}));
    const more = MORE.filter(tag => !known.some(k => k.tag === tag)).map(tag => {
        const {language, region} = new Intl.Locale(tag);
        return {tag, name: `${names.of(region)} (${languages.of(language)})`};
    });
    return [...known, ...more].filter(({tag}) => Intl.DateTimeFormat.supportedLocalesOf([tag]).length)
        .sort((a, b) => a.name.localeCompare(b.name, languageTag()));
}

/** The region to use for a setting: '' is this PC's own. */
function localeFor(tag) {
    for (const wanted of tag ? [tag] : ownLocales()) {
        try {
            if (wanted && Intl.DateTimeFormat.supportedLocalesOf([wanted]).length)
                return wanted;
        } catch {
            // not a language ("C", or a setting changed by hand)
        }
    }
    return 'en-GB';
}

/** The date in full, or in figures. */
export const fullDate = (date, tag) => new Intl.DateTimeFormat(localeFor(tag), {dateStyle: 'full'}).format(date);
export const numericDate = (date, tag) => new Intl.DateTimeFormat(localeFor(tag)).format(date);

/** The day in words: {weekday, day: such as '25 December'}. */
export function dayText(date, tag) {
    const locale = localeFor(tag);
    const part = options => new Intl.DateTimeFormat(locale, options).format(date);
    return {weekday: part({weekday: 'long'}), day: part({day: 'numeric', month: 'long'})};
}

/** As short as goes, such as 'Fri 25 Dec'. */
export const shortDate = (date, tag) => new Intl.DateTimeFormat(localeFor(tag),
    {calendar: 'gregory', weekday: 'short', day: 'numeric', month: 'short'}).format(date);

/** For the calendar's fly-out: parts of a date, all of the calendar that has years such as 2026. */
export function calendarWords(date, tag) {
    const locale = localeFor(tag);
    const part = options => new Intl.DateTimeFormat(locale, {calendar: 'gregory', ...options}).format(date);
    const number = value => new Intl.NumberFormat(locale, {useGrouping: false}).format(value);
    return {
        day: number(date.getDate()),
        year: number(date.getFullYear()),
        weekday: part({weekday: 'long'}),
        weekdayShort: part({weekday: 'short'}).replace(/\.$/, ''),
        month: part({month: 'long'}),
        date: part({day: 'numeric', month: 'long'}),
        dateShort: part({day: 'numeric', month: 'short'}),
        full: part({dateStyle: 'full'}),
    };
}

/** All that a clock or calendar the user made can show (ownLooks.js). */
export function dateWords(now, tag) {
    const locale = localeFor(tag);
    const part = options => new Intl.DateTimeFormat(locale, options).format(now);
    return {now, weekday: part({weekday: 'long'}), day: `${now.getDate()}`, month: part({month: 'long'}),
        year: `${now.getFullYear()}`,
        date: numericDate(now, tag)};
}

/**
 * What a calendar's page says: {head, body, foot}, some of them empty, or {lines} for a date in figures.
 * shows: as the setting `calendar-shows`.
 */
export function pageText(date, shows, tag) {
    const locale = localeFor(tag);
    const part = options => new Intl.DateTimeFormat(locale, options).format(date);
    if (shows === 'numbers' || shows === 'numbers-year') {
        const parts = new Intl.DateTimeFormat(locale,
            {day: 'numeric', month: 'numeric', ...shows === 'numbers-year' && {year: 'numeric'}})
            .formatToParts(date);
        const isYear = ({type}) => type === 'year' || type === 'relatedYear';
        const at = parts.findIndex(isYear);
        // Without the marks at either end that belonged to the other half.
        const tidy = list => list.filter(({type}) => type !== 'era').map(p => p.value).join('')
            .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
        if (at < 0)
            return {lines: [tidy(parts)]};
        const rest = [...parts.slice(0, at), ...parts.slice(at + 1)];
        return {lines: (at === 0 ? [[parts[at]], rest] : [rest, [parts[at]]]).map(tidy)};
    }
    // The day alone, without the "日" or "일" some languages put after it.
    const day = new Intl.DateTimeFormat(locale, {day: 'numeric'}).formatToParts(date).find(p => p.type === 'day').value;
    const month = part({month: 'short'}).replace(/\.$/, '');
    const weekday = part({weekday: 'short'}).replace(/\.$/, '');
    const year = new Intl.DateTimeFormat(locale, {year: 'numeric'}).formatToParts(date)
        .find(p => p.type === 'year' || p.type === 'relatedYear').value;
    return {
        'day': {head: '', body: day, foot: ''},
        'weekday-day': {head: weekday, body: day, foot: ''},
        'weekday-day-month': {head: weekday, body: day, foot: month},
        'day-month-year': {head: month, body: day, foot: year},
    }[shows] ?? {head: month, body: day, foot: ''};
}

/** The time: {hours, minutes, half}, half being 'AM', 'PM' or ''. format: '24', '12' or '12-ampm'. */
export function timeText(date, format) {
    const hours = date.getHours(), minutes = `${date.getMinutes()}`.padStart(2, '0');
    if (format === '24')
        return {hours: `${hours}`.padStart(2, '0'), minutes, half: ''};
    return {hours: `${hours % 12 || 12}`, minutes, half: format === '12-ampm' ? hours < 12 ? 'AM' : 'PM' : ''};
}

// Where a week starts on a Sunday, and where on a Saturday; everywhere else it is Monday.
const SUNDAY =
    'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV ' +
    'TH TT TW UM US VE VI WS YE ZA ZW';
const SATURDAY = 'AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY';

/** The first day of the week in a region, 0 for Sunday. */
export const firstWeekday = tag => weekStart(localeFor(tag));

function weekStart(locale) {
    const {region} = new Intl.Locale(locale).maximize();
    return SUNDAY.split(' ').includes(region) ? 0 : SATURDAY.split(' ').includes(region) ? 6 : 1;
}

/**
 * The month a date is in: {day, weekday, month, year, monthIndex, names: of the days of the week, weeks: each with
 * seven days, null for those of another month}.
 */
export function monthPage(date, tag) {
    const locale = localeFor(tag);
    const part = (options, of = date) => new Intl.DateTimeFormat(locale, {calendar: 'gregory', ...options}).format(of);
    const [year, month] = [date.getFullYear(), date.getMonth()], start = weekStart(locale);
    const before = (new Date(year, month, 1).getDay() - start + 7) % 7;
    const count = new Date(year, month + 1, 0).getDate();
    const cells = Array.from({length: Math.ceil((before + count) / 7) * 7},
        (_v, i) => i >= before && i < before + count ? i - before + 1 : null);
    return {
        day: date.getDate(), weekday: part({weekday: 'long'}), month: part({month: 'long'}), year, monthIndex: month,
        // (a Sunday)
        names: Array.from({length: 7},
            (_v, i) => part({weekday: 'short'}, new Date(2023, 0, 1 + start + i)).replace(/\.$/, '')),
        weeks: Array.from({length: cells.length / 7}, (_v, i) => cells.slice(i * 7, i * 7 + 7)),
    };
}
