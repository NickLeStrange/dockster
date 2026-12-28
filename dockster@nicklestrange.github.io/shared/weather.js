// SPDX-License-Identifier: GPL-2.0-or-later
//
// The weather as plain data: what is read from GNOME's weather library, and what the looks (weatherLooks.js) show of
// it.
//
// A report: {place, zone (GLib.TimeZone), entries (one for each hour, later on each six hours), sun: {rise, set} or
// null, credit, taken}. Times are in seconds since 1970. An entry: {time, kind, day, value, celsius, text, humidity,
// wind, feels}.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GWeather from 'gi://GWeather?version=4.0';

import {_, N_, isSystemLanguage, dayName} from './language.js';
import {guessedCountry} from './region.js';

const DAY_S = 86400, HOUR_S = 3600, NOON = 13;
const DAY_HOURS = 6; // of a day, to show
const {CENTIGRADE, FAHRENHEIT} = GWeather.TemperatureUnit, {KPH, MPH} = GWeather.SpeedUnit;
const IN_FAHRENHEIT = ['US', 'BS', 'BZ', 'FM', 'KY', 'LR', 'MH', 'PW'];
const IN_MILES = [...IN_FAHRENHEIT, 'GB', 'MM'];

/** For the setting `weather-unit`: {temperature, speed}. What GNOME's library goes by is the region, as for dates. */
function unitsFor(setting) {
    const chosen = new Gio.Settings({schema_id: 'org.gnome.GWeather4'}), country = guessedCountry();
    const isOpen = key => country && chosen.get_string(key) === 'default';
    const usual = isOpen('temperature-unit') ? IN_FAHRENHEIT.includes(country) ? FAHRENHEIT : CENTIGRADE
        : GWeather.TemperatureUnit.to_real(GWeather.TemperatureUnit.DEFAULT);
    return {
        temperature: {celsius: CENTIGRADE, fahrenheit: FAHRENHEIT}[setting] ?? usual,
        speed: isOpen('speed-unit') ? IN_MILES.includes(country) ? MPH : KPH : null, // (null: as the library has it)
    };
}

/** A temperature in the unit that setting stands for: {value, sign}. */
export function inUnit(celsius, setting) {
    return unitsFor(setting).temperature === FAHRENHEIT
        ? {value: celsius * 1.8 + 32, sign: '°F'}
        : {value: celsius, sign: '°C'};
}

/** What of the names of GNOME's icons means which kind of weather; the first that fits. */
const KINDS = [
    ['storm', 'storm'], ['tornado', 'wind'], ['windy', 'wind'], ['snow', 'snow'], ['fog', 'fog'],
    ['showers-scattered', 'showers'],
    ['showers', 'rain'], ['few-clouds', 'partly'], ['overcast', 'cloudy'], ['severe', 'storm'], ['clear', 'clear'],
];
/** For when GNOME's library speaks another language. */
const KIND_NAMES = {
    storm: N_('Thunderstorm'), wind: N_('Windy'), snow: N_('Snow'), fog: N_('Fog'), showers: N_('Showers'),
    rain: N_('Rain'), partly: N_('Partly cloudy'),
    cloudy: N_('Cloudy'), clear: N_('Clear sky'),
};
const kindOf = icon => KINDS.find(([part]) => icon?.includes(part))?.[1] ?? 'cloudy';

export const degrees = value => Number.isFinite(value) ? `${Math.round(value) || 0}°` : '–'; // (|| 0: no "-0")

/** Where the setting says it is for: 'here', 'city', or 'ask' if that isn't chosen yet. */
export function weatherFrom(settings) {
    const from = settings.get_string('weather-from');
    return from === 'city' && !settings.get_value('weather-city').deepUnpack()[0] ? 'ask' : from;
}

/** What the library says, or '' where it has only a dash. */
const known = text => /[\p{L}\p{N}]/u.test(text ?? '') ? text : '';

function windText(info, speed) {
    if (speed === null)
        return known(info.get_wind());
    const [there, value, direction] = info.get_value_wind(speed);
    if (!isSystemLanguage())
        return there ? `${Math.round(value)} ${GWeather.SpeedUnit.to_string(speed)}` : '';
    return there
        ? `${GWeather.WindDirection.to_string(direction)} / ${Math.round(value)} ${GWeather.SpeedUnit.to_string(speed)}`
        : '';
}

function readEntry(info, {temperature, speed}) {
    const number = ([there, value]) => there ? value : NaN;
    return {
        time: number(info.get_value_update()),
        kind: kindOf(info.get_icon_name()),
        day: info.is_daytime(),
        value: number(info.get_value_temp(temperature)),
        celsius: number(info.get_value_temp(CENTIGRADE)),
        feels: number(info.get_value_apparent(temperature)),
        text: isSystemLanguage()
            ? known(info.get_conditions()) || known(info.get_sky())
            : _(KIND_NAMES[kindOf(info.get_icon_name())]),
        humidity: known(info.get_humidity()),
        wind: windText(info, speed),
    };
}

/**
 * info: a GWeather.Info that has its forecast; unit: as the setting `weather-unit`. Returns a report, or null if there
 * is nothing in it.
 */
export function readReport(info, unit, taken) {
    const units = unitsFor(unit);
    const entries = info.get_forecast_list().map(entry => readEntry(entry, units))
        .filter(({time, value}) => Number.isFinite(time) && Number.isFinite(value));
    if (!entries.length)
        return null;
    const [[rises, rise], [sets, set]] = [info.get_value_sunrise(), info.get_value_sunset()];
    return {
        place: info.get_location_name(), entries, taken,
        zone: info.location.get_timezone() ?? GLib.TimeZone.new_local(),
        sun: rises && sets ? {rise, set} : null, // (none near the poles, for part of the year)
        credit: (info.get_attribution() ?? '').replace(/<[^>]+>/g, ''),
    };
}

const inZone = (time, {zone}) => GLib.DateTime.new_from_unix_utc(time).to_timezone(zone);
const dayOf = (time, report) => inZone(time, report).format('%F');

/** A new report has nothing of earlier today: that is kept from the one before, for the day's highest and lowest. */
export function carryOver(report, before) {
    if (before?.place !== report.place)
        return report;
    const [first] = report.entries, today = dayOf(first.time, report);
    const earlier = before.entries.filter(({time}) => time < first.time && dayOf(time, report) === today);
    return {...report, entries: [...earlier, ...report.entries]};
}

/** A time of day at the place, such as 14:05. */
export function clockText(time, report, twelve) {
    return inZone(time, report).format(twelve ? '%-I:%M %p' : '%H:%M');
}

/** An hour there; with its minutes too, as some time zones are half an hour apart from the forecast's. */
function hourText(time, report, twelve) {
    const at = inZone(time, report);
    return at.format(!twelve ? '%H:%M' : at.get_minute() ? '%-I:%M %p' : '%-I %p');
}

/** Some of a day's hours, spread over what is left of it. */
function someOf(entries, now) {
    const left = entries.filter(({time}) => time > now - HOUR_S);
    const step = Math.max(1, Math.ceil(left.length / DAY_HOURS));
    return left.filter((_entry, i) => i % step === 0);
}

function daysOf(report, now, twelve) {
    const days = Map.groupBy(report.entries, ({time}) => dayOf(time, report));
    const today = dayOf(now, report);
    return [...days].filter(([day]) => day >= today).map(([day, entries]) => {
        const date = inZone(entries[0].time, report);
        const fromNoon = ({time}) => Math.abs(inZone(time, report).get_hour() - NOON);
        const weekday = date.get_day_of_week() % 7;
        const values = entries.map(({value}) => value), celsius = entries.map(e => e.celsius);
        const [noon] = entries.toSorted((a, b) => fromNoon(a) - fromNoon(b));
        return {
            date: day, text: noon.text,
            isPart: day !== today && inZone(entries.at(-1).time, report).get_hour() < 12, // (the forecast ends there)
            hours: someOf(entries, now).map(entry => ({...entry, name: hourText(entry.time, report, twelve)})),
            name: day === today ? _('Today') : dayName(weekday, 'long'), short: dayName(weekday, 'short'),
            kind: noon.kind,
            high: Math.max(...values), low: Math.min(...values), warmest: Math.max(...celsius),
            coldest: Math.min(...celsius),
        };
    });
}

/** How far the sun is on its way, from 0 where it rises to 1 where it sets; the moon has the night. */
function wayOf({rise, set}, now) {
    const length = set - rise, since = ((now - rise) % DAY_S + DAY_S) % DAY_S;
    return since <= length ? {up: true, way: since / length} : {up: false, way: (since - length) / (DAY_S - length)};
}

/**
 * What there is to see at a moment: its entry with {hours, days, sun, high, low, place}. Goes on with what was
 * forecast.
 */
export function viewOf(report, now, twelve = false) {
    const at = Math.max(0, report.entries.findLastIndex(({time}) => time <= now));
    const days = daysOf(report, now, twelve), [today] = days;
    return {
        ...report.entries[at], place: report.place, days,
        temp: degrees(report.entries[at].value), high: today?.high ?? NaN, low: today?.low ?? NaN,
        hours: report.entries.slice(at)
            .map((entry, i) => ({...entry, name: i ? hourText(entry.time, report, twelve) : _('Now')})),
        sun: report.sun && wayOf(report.sun, now),
    };
}

/** To draw while nothing is known. */
export const BLANK = {kind: 'partly', day: true, temp: '–', value: NaN, celsius: NaN, high: NaN, low: NaN, hours: [],
    days: [], sun: null, place: '', text: ''};

/** A day like any, for the pictures in the settings window. */
export function sampleView(unit) {
    const fahrenheit = unitsFor(unit).temperature === FAHRENHEIT;
    const start = 1782208800, kinds = ['partly', 'clear', 'rain']; // 10:00 on a day in June
    const entries = Array.from({length: 72}, (_v, i) => {
        const hour = (10 + i) % 24;
        const celsius = 19 - 6 * Math.cos((hour - 3) / 12 * Math.PI) - Math.floor(i / 24);
        return {time: start + i * 3600, kind: kinds[Math.floor((10 + i) / 24)] ?? 'rain',
            day: hour > 5 && hour < 21, celsius,
            value: fahrenheit ? celsius * 1.8 + 32 : celsius, text: _('Partly cloudy')};
    });
    return viewOf({place: _('London'), zone: GLib.TimeZone.new_utc(), entries,
        sun: {rise: start - 5 * 3600, set: start + 10 * 3600}}, start + 60);
}
