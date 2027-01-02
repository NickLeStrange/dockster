// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which country's way of writing dates and measures is this PC's own. That is the region chosen in GNOME. If none was,
// all there is is a language, often American English wherever the PC is: then it is the country of its time zone.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {chosenLanguage} from './language.js';

const ZONES = '/usr/share/zoneinfo/zone.tab'; // the system's list: country, position, name
const countries = new Map(); // time zone's name -> its country

/** The country of the time zone, as ZA, if no region was chosen; else, or if the zone has none (UTC), null. */
export function guessedCountry() {
    if (GLib.getenv('LC_ALL') || GLib.getenv('LC_TIME') ||
        new Gio.Settings({schema_id: 'org.gnome.system.locale'}).get_string('region'))
        return null;
    const zone = GLib.TimeZone.new_local().get_identifier();
    if (!countries.has(zone)) {
        let list = '';
        try {
            list = new TextDecoder().decode(GLib.file_get_contents(ZONES)[1]);
        } catch {
            // a system without it
        }
        countries.set(zone,
            list.split('\n').map(line => line.split('\t')).find(([, , name]) => name === zone)?.[0] ?? null);
    }
    return countries.get(zone);
}

export const forgetCountries = () => countries.clear();

/** The PC's own, as en-ZA, and what to use if that isn't known. */
export function ownLocales() {
    const own = GLib.get_language_names_with_category('LC_TIME')[0].replace(/[.@].*/, '').replace('_', '-');
    const country = guessedCountry();
    const [spoken, region] = own.split('-'), chosen = chosenLanguage(), place = country ?? region;
    if (chosen)
        return [`${chosen.split('-')[0]}${place ? `-${place}` : ''}`, chosen];
    return country ? [`${spoken}-${country}`, own] : [own];
}
