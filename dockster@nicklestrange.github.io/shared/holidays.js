// SPDX-License-Identifier: GPL-2.0-or-later
//
// Public holidays of a country, from date.nager.at: a free list that anyone may ask, without an account. It is told the
// country and the year, and nothing else. What it says is kept for a month, so it is seldom asked, and also shows
// without internet.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

import {languageTag} from './language.js';
import {ownLocales} from './region.js';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async');
Gio._promisify(Gio.File.prototype, 'load_contents_async', 'load_contents_finish');
Gio._promisify(Gio.File.prototype, 'replace_contents_bytes_async', 'replace_contents_finish');

const ADDRESS = 'https://date.nager.at/api/v3/PublicHolidays';
const FRESH_S = 30 * 86400, TIMEOUT_S = 15;
const LONGEST = 100; // letters of a name
// Also what it calls Boxing Day and the Day of Goodwill, in one of its two names.
const GENERIC = 'St. Stephen\'s Day';
// The countries it knows.
const COUNTRIES =
    'AD AG AI AL AM AO AR AT AU AW AX BA BB BD BE BF BG BH BI BJ BL BM BO BQ BR BS BW BY BZ CA CC CD CF CG CH CI ' +
    'CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FK FM FO FR GA GB GD GE GF GG GH ' +
    'GI GL GM GN GP GQ GR GT GW GY HK HN HR HT HU ID IE IM IQ IS IT JE JM JP KE KH KI KM KN KR KY KZ LC LI LR LS ' +
    'LT LU LV LY MA MC MD ME MF MG MH MK ML MN MP MQ MR MS MT MW MX MZ NA NC NE NF NG NI NL NO NR NU NZ PA PE PF ' +
    'PG PH PL PM PN PR PT PW PY RO RS RU RW SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG ' +
    'TK TN TO TR TT TV TZ UA UG US UY VA VC VE VG VI VN VU WF WS YE ZA ZM ZW';

/** Those countries by name, in Dockster's language: [{code, name}]. */
export function holidayCountries() {
    const names = new Intl.DisplayNames([languageTag()], {type: 'region'});
    return COUNTRIES.split(' ').map(code => ({code, name: names.of(code)}))
        .sort((a, b) => a.name.localeCompare(b.name, languageTag()));
}

/** Whose holidays to show, as ZA: the one that was chosen, or this PC's own. null: not known. */
export function holidayCountry(chosen) {
    let code = chosen;
    try {
        code ||= new Intl.Locale(ownLocales()[0]).maximize().region;
    } catch {
        // no language ("C")
    }
    return COUNTRIES.split(' ').includes(code) ? code : null;
}

/** What it answered, as {'2026-12-25': [{name, isEverywhere}]}. Throws if that is no list of holidays. */
export function readHolidays(answer) {
    const days = {}, isEnglish = languageTag().startsWith('en');
    for (const {date, name, localName, types, global: isEverywhere} of JSON.parse(answer)) {
        const names = isEnglish ? [name, localName] : [localName, name];
        const said = names.find(one => one !== GENERIC) ?? name;
        if (!/^\d{4}-\d\d-\d\d$/.test(date) || typeof said !== 'string' ||
            !types?.some(type => type === 'Public' || type === 'Bank'))
            continue;
        const day = days[date] ??= [], known = day.find(one => one.name === said);
        if (known) // (each part of a country can have it by itself)
            known.isEverywhere ||= Boolean(isEverywhere);
        else
            day.push({name: said.slice(0, LONGEST), isEverywhere: Boolean(isEverywhere)});
    }
    return days;
}

export class Holidays {
    /** changed(): there are more to show */
    constructor(changed) {
        this._changed = changed;
        this._country = null;
        this._years = new Map(); // a year -> its days; null while asking, or if there was no answer
        this._ask = askHolidays;
    }

    /** From now on those of this country, or none. */
    useCountry(code) {
        if (code === this._country)
            return;
        this._stopAsking();
        this._years.clear();
        this._country = code;
    }

    /** What there is on a day, as its key (shared/calendarDays.js): [{name, isEverywhere}]. */
    on(key) {
        return this._years.get(Number(key.slice(0, 4)))?.[key] ?? [];
    }

    /** Gets those of a year, unless it has. */
    async want(year) {
        const country = this._country;
        if (!country || this._years.has(year))
            return;
        this._years.set(year, null);
        const cancellable = this._cancellable ??= new Gio.Cancellable();
        const file = Gio.File.new_build_filenamev([GLib.get_user_cache_dir(), 'dockster', 'holidays',
            `${country}-${year}.json`]);
        const kept = await readKept(file, cancellable);
        const show = days => {
            if (cancellable.is_cancelled())
                return;
            this._years.set(year, days);
            this._changed();
        };
        if (kept)
            show(kept.days);
        if (kept?.isFresh || cancellable.is_cancelled())
            return;
        try {
            const answer = await this._ask(country, year, cancellable);
            show(readHolidays(answer));
            await keep(file, answer, cancellable);
        } catch (e) {
            if (!cancellable.is_cancelled())
                console.debug(`dockster: no holidays: ${e.message}`);
        }
    }

    _stopAsking() {
        this._cancellable?.cancel();
        this._cancellable = null;
    }

    /** What didn't come is asked for again the next time. */
    stop() {
        this._stopAsking();
        for (const [year, days] of this._years) {
            if (!days)
                this._years.delete(year);
        }
    }
}

/** What was kept: {days, isFresh}, or null. */
async function readKept(file, cancellable) {
    try {
        const [bytes] = await file.load_contents_async(cancellable);
        const info = file.query_info('time::modified', Gio.FileQueryInfoFlags.NONE, null);
        const age = Date.now() / 1000 - info.get_attribute_uint64('time::modified');
        return {days: readHolidays(new TextDecoder().decode(bytes)), isFresh: age >= 0 && age < FRESH_S};
    } catch {
        return null; // none yet, or not whole
    }
}

async function keep(file, answer, cancellable) {
    GLib.mkdir_with_parents(file.get_parent().get_path(), 0o700);
    await file.replace_contents_bytes_async(new GLib.Bytes(new TextEncoder().encode(answer)), null, false,
        Gio.FileCreateFlags.REPLACE_DESTINATION, cancellable);
}

/** Its answer as text. Throws if there is none. */
async function askHolidays(country, year, cancellable) {
    const session = new Soup.Session({timeout: TIMEOUT_S, user_agent: 'Dockster'});
    const message = Soup.Message.new('GET', `${ADDRESS}/${year}/${country}`);
    const bytes = await session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
    if (message.status_code !== Soup.Status.OK)
        throw new Error(`answer ${message.status_code}`);
    return new TextDecoder().decode(bytes.get_data());
}
