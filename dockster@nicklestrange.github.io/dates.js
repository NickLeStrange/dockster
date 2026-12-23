// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dates and times as text, for the calendar and the clocks (widgets.js) and for their settings (prefs.js). How each
// part of the world writes a date comes from JavaScript's own Intl, which has the languages, orders, numerals and
// calendars of nearly every country.

import GLib from 'gi://GLib';

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
// Countries where more than one language is written: these besides the most common one.
const MORE = ['en-IN', 'en-ZA', 'fr-BE', 'fr-CA', 'fr-CH', 'it-CH', 'ga-IE', 'cy-GB', 'gd-GB', 'ca-ES', 'eu-ES', 'gl-ES',
    'sv-FI', 'ta-IN', 'bn-IN', 'mr-IN', 'te-IN', 'fr-LU', 'mi-NZ', 'es-US', 'en-HK', 'en-SG', 'ta-SG', 'fr-MA', 'en-PH'];

/** Every country and region with a way to write dates, by name: [{tag, name}]. */
export function regions() {
    const names = new Intl.DisplayNames(['en'], {type: 'region'});
    const languages = new Intl.DisplayNames(['en'], {type: 'language'});
    const codes = LETTERS.flatMap(a => LETTERS.map(b => a + b)).filter(code => !['EU', 'EZ', 'QO', 'UN', 'XA', 'XB', 'ZZ'].includes(code));
    const known = codes.filter(code => names.of(code) !== code).map(code =>
        ({tag: `${new Intl.Locale('und', {region: code}).maximize().language}-${code}`, name: names.of(code)}));
    const more = MORE.filter(tag => !known.some(k => k.tag === tag)).map(tag => {
        const {language, region} = new Intl.Locale(tag);
        return {tag, name: `${names.of(region)} (${languages.of(language)})`};
    });
    return [...known, ...more].filter(({tag}) => Intl.DateTimeFormat.supportedLocalesOf([tag]).length)
        .sort((a, b) => a.name.localeCompare(b.name));
}

/** The region to use for a setting: '' is the one chosen in GNOME's settings. */
function localeFor(tag) {
    const own = GLib.get_language_names_with_category('LC_TIME')[0].replace(/[.@].*/, '').replace('_', '-');
    for (const wanted of [tag, own]) {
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

/**
 * What a calendar's page says: {head, body, foot}, some of them empty, or {lines} for a date in figures.
 * shows: as the setting `calendar-shows`.
 */
export function pageText(date, shows, tag) {
    const locale = localeFor(tag);
    const part = options => new Intl.DateTimeFormat(locale, options).format(date);
    if (shows === 'numbers' || shows === 'numbers-year') {
        const parts = new Intl.DateTimeFormat(locale, {day: 'numeric', month: 'numeric', ...shows === 'numbers-year' && {year: 'numeric'}})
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
    const month = part({month: 'short'}).replace(/\.$/, ''), weekday = part({weekday: 'short'}).replace(/\.$/, '');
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
