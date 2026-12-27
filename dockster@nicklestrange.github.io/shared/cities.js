// SPDX-License-Identifier: GPL-2.0-or-later
//
// The cities GNOME's weather library knows, to find one by typing. They come with it: nothing is looked up elsewhere.

import GWeather from 'gi://GWeather?version=4.0';

const {CITY} = GWeather.LocationLevel;
const MOST = 6;
const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
let cities = null;

function* citiesIn(place) {
    for (let inner = place.next_child(null); inner; inner = place.next_child(inner)) {
        if (inner.get_level() === CITY)
            yield inner;
        else if (inner.get_level() < CITY)
            yield* citiesIn(inner);
    }
}

function allCities() {
    cities ??= [...citiesIn(GWeather.Location.get_world())].filter(city => city.has_coords()).map(city => {
        const name = city.get_name();
        const region = city.get_parent()?.get_name();
        const country = city.get_country_name();
        const where = [...new Set([region, country])].filter(Boolean).join(', ');
        return {name, where, coords: city.get_coords(), sought: plain(name), all: plain(` ${name} ${where}`)};
    });
    return cities;
}

/**
 * Up to six with words that begin with all those typed: the nearest to it first. Each {name, where, coords: [latitude,
 * longitude]}.
 */
export function findCities(typed) {
    const words = plain(typed).split(/[\s,]+/).filter(Boolean);
    if (!words.length)
        return [];
    const whole = words.join(' ');
    const rank = ({sought}) => [sought === whole, sought.startsWith(whole), sought.startsWith(words[0]),
        true].indexOf(true);
    return allCities().filter(({all}) => words.every(word => all.includes(` ${word}`)))
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).slice(0, MOST);
}

/** It isn't kept for longer than something is being looked for. */
export function forgetCities() {
    cities = null;
}
