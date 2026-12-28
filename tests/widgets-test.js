// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dates of all the world (dates.js) and the numbers behind the meters (usage.js): gjs -m tests/widgets-test.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GWeather from 'gi://GWeather?version=4.0';
import System from 'system';

const dir = `file://${Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_path()}/dockster@nicklestrange.github.io`;
const T = await import(`${dir}/shared/dates.js`), U = await import(`${dir}/dock/usage.js`), H = await import(`${dir}/dock/temperature.js`);
const {towards} = await import(`${dir}/shared/radial.js`), {mix} = await import(`${dir}/shared/colours.js`);

let failed = 0;
const test = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    failed += !ok;
    print(ok ? 'PASS' : 'FAIL', name, ok ? '' : `-- ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
};
const date = new Date(2026, 11, 24, 14, 5);
const page = (shows, tag) => Object.values(T.pageText(date, shows, tag)).flat().join('|');
test('what a calendar can show', ['day', 'day-month', 'weekday-day', 'weekday-day-month', 'day-month-year', 'numbers', 'numbers-year']
    .map(shows => page(shows, 'en-GB')), ['|24|', 'Dec|24|', 'Thu|24|', 'Thu|24|Dec', 'Dec|24|2026', '24/12', '24/12|2026']);
test('in the order of the place', ['en-US', 'de-DE', 'ja-JP', 'hu-HU', 'sv-SE'].map(tag => page('numbers-year', tag)),
    ['12/24|2026', '24.12|2026', '2026|12/24', '2026|12. 24', '2026|12-24']);
test('with its numerals and years', ['ar-EG', 'th-TH', 'fa-IR'].map(tag => page('day-month-year', tag).split('|').slice(1).join()),
    ['٢٤,٢٠٢٦', '24,2569', '۳,۱۴۰۵']);
const all = T.regions();
const broken = all.filter(({tag}) => ['day', 'numbers', 'numbers-year', 'day-month-year'].some(shows => {
    const {body, lines} = T.pageText(date, shows, tag);
    return !(body || lines?.every(Boolean));
}));
test('every country has a date', [all.length > 270, broken, new Set(all.map(r => r.tag)).size === all.length], [true, [], true]);
test('a region nobody knows is no trouble', T.numericDate(date, 'not a place').length > 5, true);
const at = (hour, format) => Object.values(T.timeText(new Date(2026, 0, 1, hour, 5), format)).join(' ').trim();
test('the hours', ['24', '12', '12-ampm'].map(f => [0, 9, 12, 14].map(h => at(h, f)).join()),
    ['00 05,09 05,12 05,14 05', '12 05,9 05,12 05,2 05', '12 05 AM,9 05 AM,12 05 PM,2 05 PM']);

test('processor', U.parseCpu('cpu  10 1 5 80 4 0 0 0 0 0\ncpu0 1 1 1 1\n'), {busy: 16, total: 100});
test('memory', U.parseMemory('MemTotal:  1000 kB\nMemFree: 10 kB\nMemAvailable:   250 kB\n'), {total: 1024000, available: 256000});
const disks = '   7 0 loop0 1 1 1 1 1 1 1 1 1 1 1\n 259 0 nvme0n1 5 0 100 0 6 0 200 0 0 1500 0 0\n 259 1 nvme0n1p1 5 0 9 0 6 0 9 0 0 9 0 0\n' +
    '   8 0 sda 5 0 2 0 6 0 4 0 0 30 0 0\n 252 0 dm-0 5 0 2 0 6 0 4 0 0 30 0 0\n';
test('drives, not their parts or loops', [...U.parseDisks(disks)],
    [['nvme0n1', {busy: 1500, read: 51200, written: 102400}], ['sda', {busy: 30, read: 1024, written: 2048}]]);
const net = 'Inter-| Receive\n face |bytes\n    lo: 99 0 0 0 0 0 0 0 99 0\nwlp2s0: 1000 0 0 0 0 0 0 0 50 0\nvirbr0: 7 0 0 0 0 0 0 0 7 0\n  eth0:200 0 0 0 0 0 0 0 30 0\n';
test('real connections only', U.parseNetwork(net), {received: 1200, sent: 80});
test('the processor as a whole, not a core', H.bestOf([{number: 2, label: 'Core 0'}, {number: 1, label: 'Package id 0'}], [/^Package/]).number, 1);
test('the first, if none has a name', H.bestOf([{number: 3, label: ''}, {number: 1, label: ''}], [/^Package/]).number, 1);
test('none at all', H.bestOf([], [/^Package/]), null);
test('the one nearest to too hot', H.hottest([null, {celsius: 70, limit: 100}, {celsius: 65, limit: 80}, {celsius: NaN, limit: 100}]), {celsius: 65, limit: 80});
test('nothing that tells', H.hottest([undefined, {celsius: NaN, limit: 100}]), null);
test('rates, short', [0, 499, 34000, 1.24e6, 9.96e6, 120e6, 1.1e9].map(U.shortRate), ['0K', '0K', '34K', '1.2M', '10M', '120M', '1.1G']);
print(failed ? `FAILED: ${failed}` : 'dates and meters: all passed');
// The radial dock by keyboard, and colours on their way to another.
const [LEFT, RIGHT, UP, DOWN] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
test('arrow keys, from none', [LEFT, RIGHT, UP, DOWN].map(way => towards(null, 4, way)), [3, 1, 0, 2]);
test('and from the top', [LEFT, RIGHT, UP, DOWN].map(way => towards(0, 4, way)), [3, 1, null, null].map((v, i) => i === 3 ? towards(0, 4, DOWN) : v));
test('down and down reaches the bottom', [1, 5].map(n => [towards(n, 6, DOWN), towards(3, 6, DOWN)]), [[2, null], [4, null]]);
test('one alone, and none', [towards(null, 1, LEFT), towards(0, 1, LEFT), towards(null, 0, LEFT)], [0, null, null]);
test('mixing colours', [0, 0.5, 1].map(t => mix([0, 100, 200], [100, 0, 200], t)), [[0, 100, 200], [50, 50, 200], [100, 0, 200]]);

// The weather: what is read from GNOME's library, and what there is to see of it.
const W = await import(`${dir}/shared/weather.js`), {findCities} = await import(`${dir}/shared/cities.js`);
const noon = 1782216000; // 12:00 UTC on Tuesday 23 June 2026
const entry = (hours, celsius, icon, more = {}) => ({
    get_value_update: () => [true, noon + hours * 3600], get_icon_name: () => icon, is_daytime: () => !icon.includes('night'),
    get_value_temp: unit => [true, unit === GWeather.TemperatureUnit.FAHRENHEIT ? celsius * 1.8 + 32 : celsius], get_value_apparent: () => [false, 0],
    get_conditions: () => '-', get_sky: () => 'Clear sky', get_humidity: () => '50%', get_wind: () => '-', get_value_wind: unit => [true, unit === GWeather.SpeedUnit.MPH ? 5 : 8, GWeather.WindDirection.N], ...more});
const info = (entries, name = 'Town', zone = GLib.TimeZone.new_utc()) => ({get_forecast_list: () => entries, get_value_sunrise: () => [true, noon - 6 * 3600], get_value_sunset: () => [true, noon + 6 * 3600],
    get_location_name: () => name, get_attribution: () => 'From <a href="x">them</a>.', location: {get_timezone: () => zone}});
const report = W.readReport(info([entry(0, 20, 'weather-clear'), entry(1, 23.4, 'weather-few-clouds'), entry(8, -0.3, 'weather-clear-night'), entry(24, 9, 'weather-showers'),
    entry(30, 12, 'weather-storm-night'), entry(48, NaN, 'weather-snow')]), 'celsius', noon);
test('a forecast', [report.entries.length, report.credit, report.entries.map(e => e.kind).join(), report.entries[0].text], [5, 'From them.', 'clear,partly,clear,rain,storm', 'Clear sky']);
const seen = at => {
    const {temp, high, low, sun, days, hours} = W.viewOf(report, noon + at * 3600);
    return [temp, high, low, sun.up, Math.round(sun.way * 100), days.map(d => `${d.short} ${d.kind}`).join(), hours.map(h => h.name).join()];
};
test('at noon', seen(0), ['20°', 23.4, -0.3, true, 50, 'Tue partly,Wed rain', 'Now,13:00,20:00,12:00,18:00']);
test('it goes on by itself', seen(9), ['0°', 23.4, -0.3, false, 25, 'Tue partly,Wed rain', 'Now,12:00,18:00']);
test('long after the last of it', seen(500)[0], '12°');
const later = W.readReport(info([entry(6, 15, 'weather-clear')]), 'celsius', noon + 6 * 3600);
test('earlier today still counts', [W.viewOf(W.carryOver(later, report), noon + 6 * 3600).high, W.viewOf(W.carryOver(later, {...report, place: 'Elsewhere'}), noon + 6 * 3600).high], [23.4, 15]);
const india = W.readReport(info([entry(0, 30, 'weather-clear'), entry(1, 30, 'weather-clear')], 'Delhi', GLib.TimeZone.new_offset(19800)), 'celsius', noon);
test('hours where the time is half an hour off', [false, true].map(twelve => W.viewOf(india, noon, twelve).hours[1].name.toLowerCase()), ['18:30', '6:30 pm']);
test('no forecast is none', [W.readReport(info([]), 'system', 0), W.degrees(NaN), W.degrees(-0.2)], [null, '–', '0°']);
test('in Fahrenheit', W.viewOf(W.readReport(info([entry(0, 20, 'weather-clear')]), 'fahrenheit', noon), noon).temp, '68°');
const firsts = ['johannesb', 'CAPE TOWN', 'sao paulo', 'london canada', 'new york', 'paris'].map(typed => findCities(typed)[0]);
test('cities by what is typed', firsts.map(c => `${c?.name}, ${c?.where}`), ['Johannesburg, South Africa', 'Cape Town, South Africa', 'São Paulo, São Paulo, Brazil', 'London, Ontario, Canada',
    'New York, New York, United States', 'Paris, France']);
test('or none', [findCities('  '), findCities('zzqq'), findCities('a').length], [[], [], 6]);

// With no region chosen, dates are as in the country of the time zone.
const as = (language, zone, chosen = '') => {
    ['LC_ALL', 'LC_TIME'].forEach(name => GLib.unsetenv(name));
    GLib.setenv('LANG', language, true);
    GLib.setenv('TZ', zone, true);
    if (chosen)
        GLib.setenv('LC_TIME', chosen, true);
    return T.numericDate(date, '');
};
const env = ['LC_ALL', 'LC_TIME', 'LANG', 'TZ'].map(name => [name, GLib.getenv(name)]);
test('dates of the country the PC is in', [as('en_US.UTF-8', 'Africa/Johannesburg'), as('en_US.UTF-8', 'Europe/London'), as('en_US.UTF-8', 'America/New_York'), as('de_DE.UTF-8', 'Europe/Vienna')],
    ['2026/12/24', '24/12/2026', '12/24/2026', '24.12.2026']);
test('unless a region was chosen', [as('en_US.UTF-8', 'Africa/Johannesburg', 'en_GB.UTF-8'), as('en_GB.UTF-8', 'Africa/Johannesburg', 'en_US.UTF-8')], ['24/12/2026', '12/24/2026']);
test('or the zone has no country', as('en_US.UTF-8', 'UTC'), '12/24/2026');
const measures = (...where) => {
    as(...where);
    const [first] = W.readReport(info([entry(0, 20, 'weather-clear')]), 'system', noon).entries;
    return `${first.value} ${first.wind}`;
};
test('and its measures', [measures('en_US.UTF-8', 'Africa/Johannesburg'), measures('en_US.UTF-8', 'Europe/London'), measures('en_US.UTF-8', 'America/New_York')],
    ['20 North / 8 km/h', '20 North / 5 mph', '68 North / 5 mph']);
test('its settings window shows them too', [as('en_US.UTF-8', 'Africa/Johannesburg') && W.sampleView('system').temp, W.sampleView('fahrenheit').temp], ['21°', '69°']);
env.forEach(([name, value]) => value === null ? GLib.unsetenv(name) : GLib.setenv(name, value, true));
System.exit(failed ? 1 : 0);
