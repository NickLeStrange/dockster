// SPDX-License-Identifier: GPL-2.0-or-later
//
// The days that the calendar's fly-out shows, how events say what they are, and public holidays.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const load = name => import(`file://${GLib.get_current_dir()}/dockster@nicklestrange.github.io/shared/${name}.js`);
// (GLib only looks at this when it starts, so it can't be set in here)
if (!GLib.get_user_cache_dir().startsWith(`${GLib.get_tmp_dir()}/`)) {
    printerr('Give it a cache of its own: XDG_CACHE_HOME=$(mktemp -d) gjs -m tests/calendar-test.js');
    System.exit(1);
}
const {addDays, addMonths, dayKey, isWholeDays, partOfDay, readEvent, weekOf, weeksOf} = await load('calendarDays');
const {Holidays, holidayCountries, holidayCountry, readHolidays} = await load('holidays');
const {calendarWords, firstWeekday} = await load('dates');
let failed = 0;
const check = (what, is, wanted) => {
    const ok = JSON.stringify(is) === JSON.stringify(wanted);
    failed += !ok;
    print(ok ? `ok   ${what}` : `FAIL ${what}: ${JSON.stringify(is)}, not ${JSON.stringify(wanted)}`);
};
const keys = days => days.map(dayKey);

check('a month on, from a day it doesn’t have', dayKey(addMonths(new Date(2027, 0, 31), 1)), '2027-02-28');
check('a leap year back', dayKey(addMonths(new Date(2028, 1, 29), -12)), '2027-02-28');
check('over the end of a year', dayKey(addMonths(new Date(2026, 11, 5), 1)), '2027-01-05');
check('a week from Sunday', keys(weekOf(new Date(2026, 11, 28), 0)).filter((_k, i) => i % 6 === 0), ['2026-12-27', '2027-01-02']);
check('and from Monday', keys(weekOf(new Date(2026, 11, 27), 1)).filter((_k, i) => i % 6 === 0), ['2026-12-21', '2026-12-27']);
check('in the numerals of the region', ['ar-EG', 'ja-JP', 'en-ZA'].map(tag => calendarWords(new Date(2026, 11, 27), tag)).map(({day, year}) => `${day} ${year}`), ['٢٧ ٢٠٢٦', '27 2026', '27 2026']);
check('where each begins', ['en-ZA', 'en-GB', 'ar-EG'].map(firstWeekday), [0, 1, 6]);
for (let month = 0, wrong = 0; month < 48; month++) {
    const weeks = weeksOf(new Date(2025, month, 15), month % 7).flat();
    wrong += weeks.length !== 42 || new Set(keys(weeks)).size !== 42 || !keys(weeks).includes(dayKey(new Date(2025, month, 1))) ||
        !keys(weeks).includes(dayKey(new Date(2025, month + 1, 0)));
    if (month === 47)
        check('every month is whole, also when clocks change', wrong, 0);
}

const at = (day, hour, minute = 0) => new Date(2026, 11, day, hour, minute), today = at(28, 0);
const part = event => Object.values(partOfDay(event, today)).map(date => date?.getHours() ?? null);
check('an event on one day', part({date: at(28, 14), end: at(28, 15)}), [14, 15]);
check('that goes on', part({date: at(28, 22), end: at(29, 2)}), [22, null]);
check('that came from the day before', part({date: at(27, 22), end: at(28, 2)}), [null, 2]);
check('whole days', [[at(28, 0), at(29, 0)], [at(28, 0), at(28, 0)], [at(28, 0), at(29, 1)]].map(([date, end]) => isWholeDays({date, end})), [true, false, false]);
check('tomorrow', dayKey(addDays(at(31, 0), 1)), '2027-01-01');

const event = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Dentist\r\nLOCATION;LANGUAGE=en;X="a:b":12 High Street\\, Upstairs\r\nDESCRIPTION:Bring the ca\r\n rd\\nand a\\;b\r\n' +
    'BEGIN:VALARM\r\nDESCRIPTION:Beep\r\nEND:VALARM\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nLOCATION:Elsewhere\r\nEND:VEVENT\r\nEND:VCALENDAR';
check('where it is, and the notes', readEvent(event), {place: '12 High Street, Upstairs', notes: 'Bring the card\nand a;b'});
check('notes written as a web page', readEvent('BEGIN:VEVENT\nDESCRIPTION:<p>Hello &amp; <b>welcome</b></p><br>1 < 2\nEND:VEVENT').notes, 'Hello & welcome\n\n1 < 2');
const began = GLib.get_monotonic_time();
readEvent(`BEGIN:VEVENT\nDESCRIPTION:<p>${'<a '.repeat(100000)}\nEND:VEVENT`);
check('a strange note keeps nobody waiting', GLib.get_monotonic_time() - began < 500000, true);
check('nothing said', readEvent('BEGIN:VEVENT\nDESCRIPTION:\nBEGIN:VALARM\nDESCRIPTION:Beep\nEND:VALARM\nEND:VEVENT'), {place: '', notes: ''});
check('its names may be in small letters', readEvent('begin:vevent\nlocation:Here\ndescription:Two\nend:vevent'), {place: 'Here', notes: 'Two'});
check('no event at all', readEvent('nonsense'), {place: '', notes: ''});

const holiday = (date, name, more = {}) => ({date, name, localName: name, types: ['Public'], global: true, ...more});
const answer = JSON.stringify([holiday('2026-12-25', 'Christmas Day'), holiday('2026-12-26', 'Boxing Day', {types: ['Bank']}), holiday('2026-12-24', 'School is out', {types: ['School']}),
    holiday('2026-01-02', '2 January', {global: false}), holiday('not a day', 'Odd'), holiday('2026-03-17', 'Twice', {global: false}), holiday('2026-03-17', 'Twice')]);
check('public and bank holidays', Object.keys(readHolidays(answer)), ['2026-12-25', '2026-12-26', '2026-01-02', '2026-03-17']);
check('those of only a part of the country', [readHolidays(answer)['2026-01-02'], readHolidays(answer)['2026-03-17']],
    [[{name: '2 January', isEverywhere: false}], [{name: 'Twice', isEverywhere: true}]]);
const named = (name, localName) => Object.values(readHolidays(JSON.stringify([holiday('2026-12-26', name, {localName})])))[0][0].name;
check('the country’s own name for the day after Christmas', [named('St. Stephen\'s Day', 'Boxing Day'), named('Day of Goodwill', 'St. Stephen\'s Day'),
    named('St. Stephen\'s Day', 'St. Stephen\'s Day')], ['Boxing Day', 'Day of Goodwill', 'St. Stephen\'s Day']);
check('the countries, by name', [holidayCountries().length, holidayCountries().find(({code}) => code === 'ZA').name], [204, 'South Africa']);
check('one that is chosen, or not known', [holidayCountry('ZA'), holidayCountry('XX')], ['ZA', null]);

const settled = () => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
let changes = 0;
const asked = [];
const make = ask => Object.assign(new Holidays(() => changes++), {_ask: async (country, year) => {
    asked.push(`${country} ${year}`);
    return ask();
}});
const first = make(() => answer);
await first.want(2026);
check('without a country nobody is asked', asked, []);
first.useCountry('ZA');
await Promise.all([first.want(2026), first.want(2026)]);
await settled();
check('asked once a year', [asked, changes, first.on('2026-12-25').length, first.on('2026-12-27').length, first.on('2027-12-25').length], [['ZA 2026'], 1, 1, 0, 0]);
const second = make(() => {
    throw new Error('offline');
});
second.useCountry('ZA');
await second.want(2026);
check('the next time it’s kept', [asked.length, second.on('2026-12-25')[0].name], [1, 'Christmas Day']);
await second.want(2027);
check('without internet there are none', second.on('2027-01-01'), []);
second.stop();
await second.want(2027);
check('and it asks again later', asked, ['ZA 2026', 'ZA 2027', 'ZA 2027']);
second.useCountry('GB');
check('another country starts anew', second.on('2026-12-25'), []);
const file = Gio.File.new_build_filenamev([GLib.get_user_cache_dir(), 'dockster', 'holidays', 'FR-2026.json']);
file.replace_contents('[{"date"', null, false, Gio.FileCreateFlags.NONE, null);
const third = make(() => answer);
third.useCountry('FR');
await third.want(2026);
check('a broken file is replaced', [asked.at(-1), third.on('2026-12-25').length], ['FR 2026', 1]);
const fourth = make(() => settled().then(() => answer));
fourth.useCountry('NL');
const before = changes, wanting = fourth.want(2026);
fourth.stop();
await wanting;
check('nothing comes once it’s stopped', [changes - before, fourth.on('2026-12-25').length], [0, 0]);
print(failed ? `${failed} failed` : 'calendar: all as it should be');
System.exit(failed ? 1 : 0);
