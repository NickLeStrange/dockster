// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "weather" (extension.js): the weather widget, with a made-up forecast and location; nothing goes online.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {items} from './displays.js';
import {typist} from './keys.js';

const BLUR = 'blur-my-shell@aunetx';
const KINDS = ['partly', 'clear', 'rain', 'storm', 'snow', 'fog'];

/** A forecast for a week from now on, as readReport() makes them. */
export function madeUp(place, unit) {
    const now = GLib.DateTime.new_now_utc().to_unix(), start = now - now % 3600;
    const entries = Array.from({length: 150}, (_v, i) => {
        const hour = (start / 3600 + i) % 24, celsius = 18 - 7 * Math.cos((hour - 3) / 12 * Math.PI) - [0, -4, 2, 5, 9, 6, 3][Math.floor(i / 24)];
        return {time: start + i * 3600, kind: KINDS[Math.floor(i / 24) % KINDS.length], day: hour > 5 && hour < 19, celsius, feels: celsius - 1,
            value: unit === 'fahrenheit' ? celsius * 1.8 + 32 : celsius, text: 'Partly cloudy', humidity: '52%', wind: 'North / 12 km/h'};
    });
    return {place, zone: GLib.TimeZone.new_utc(), entries, sun: {rise: start - 5 * 3600, set: start + 7 * 3600}, credit: 'Weather data from the Norwegian Meteorological Institute.', taken: now};
}

const all = actor => [actor, ...actor.get_children().flatMap(all)];

export async function weatherChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, mouse = hand(sleep), keys = typist(sleep), key = 'show-weather';
    const {weather} = dock.docks, widget = () => dock.widgetFor(key), away = () => mouse.move(m.x + 800, m.y + 200);
    const asked = [];
    let online = true, coords = [51.5, -0.13], located = 0;
    weather._ask = async ({name, coords: at}, unit) => {
        asked.push({name, at, unit});
        await sleep(300);
        return online ? madeUp(name || 'Nearest', unit) : null;
    };
    weather._where.find = async () => {
        located++;
        return coords;
    };
    const location = new Gio.Settings({schema_id: 'org.gnome.system.location'});
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    await sleep(1200);
    check('without the widget nothing runs', !weather._tickId && !weather._listeners.size);

    // ---- Before a place is chosen ----
    s.set_boolean(key, true);
    await sleep(900);
    await away();
    await test._shot('weather-unset');
    check('nothing is looked up until a place is chosen', weather.state === 'unset' && !asked.length && !located && widget().labelText.includes('choose a place'), widget().labelText);
    await mouse.click(widget());
    const bubble = () => widget().bubble, box = () => all(bubble().box);
    const texts = () => box().map(a => a.text).filter(t => typeof t === 'string' && t).join('|');
    const named = name => box().find(a => a.accessible_name === name && a.reactive);
    await test._shot('weather-choose');
    check('a click asks where it is for', bubble()?.isOpen && named('Use My Location') && bubble().search, texts());
    check('and says who is asked for the forecast', texts().includes('Norwegian Meteorological Institute'));

    // ---- A city, with the keyboard ----
    for (const letter of 'cape town')
        await keys.press(letter.charCodeAt(0));
    await sleep(500);
    await test._shot('weather-cities');
    const [first] = bubble().cities.get_children();
    check('cities are found while typing', first?.accessible_name === 'Cape Town, South Africa', first?.accessible_name);
    await keys.press(Clutter.KEY_Return);
    await sleep(100);
    const looking = weather.state;
    await waitFor(() => weather.state === 'ready', 3000);
    await sleep(300);
    await test._shot('weather-forecast');
    check('Enter takes the first', looking === 'looking' && asked.length === 1 && asked[0].name === 'Cape Town' && Math.round(asked[0].at[0]) === -34 && !located, JSON.stringify(asked));
    check('then the forecast is there', bubble().isOpen && ['Cape Town', 'Partly cloudy', 'Today', 'Feels like', 'Humidity', 'Wind', 'Sun', 'Weather data from'].every(t => texts().includes(t)), texts());
    const [, y] = bubble().actor.get_transformed_position(), [, h] = bubble().actor.get_transformed_size();
    const wanted = Array.from({length: 7}, (_v, i) => i ? GLib.DateTime.new_now_utc().add_days(i).format('%A') : 'Today');
    check('with seven days, from today on', texts().includes(`Next 7 days|${wanted[0]}|`) && wanted.every(day => texts().split('|').includes(day)), texts());
    check('and fits on the screen', y >= m.y && y + h <= m.y + m.height, `${y} + ${h}`);
    const scroll = () => bubble().box.get_first_child(), full = scroll().height;
    check('all of it in view', scroll().vadjustment.upper <= scroll().vadjustment.page_size, full);
    const rightOf = a => a.get_transformed_position()[0] + a.get_transformed_size()[0];
    const cut = all(scroll().child).filter(a => a.mapped && rightOf(a) > rightOf(scroll()) + 1);
    check('and nothing cut off at the side', !cut.length, cut.map(a => a.style_class ?? a.text ?? `${a}`).join());
    Object.defineProperty(bubble(), 'room', {configurable: true, value: [600, 400]});
    bubble().sync();
    await sleep(500);
    await test._shot('weather-small-screen');
    check('on a small screen it scrolls', full > 500 && scroll().height <= 400 && scroll().vadjustment.upper > scroll().vadjustment.page_size, `${full}, ${scroll().height}, ${scroll().vadjustment.upper}`);
    delete bubble().room;
    bubble().sync();
    await sleep(400);
    await mouse.click(named('Refresh'));
    await waitFor(() => asked.length === 2 && !weather.isLooking, 2000);
    check('it can be asked for again', asked.length === 2 && bubble().isOpen, asked.length);
    await mouse.click(named('Change place'));
    check('and the place changed', Boolean(bubble().search) && named('Back'));
    await mouse.click(named('Back'));
    check('or not, after all', !bubble().search && texts().includes('Cape Town'));
    bubble().close(false);
    await sleep(300);
    check('its name has the weather in words', /^Cape Town: -?\d+°, Partly cloudy\nHighest -?\d+°, lowest -?\d+°$/.test(widget().labelText), widget().labelText);

    // ---- The looks ----
    const wrong = [];
    const looks = s.settings_schema.get_key('weather-look').get_range().recursiveUnpack()[1].slice(0, 20); // (the themes are in looks.js)
    for (const look of looks) {
        s.set_string('weather-look', look);
        await sleep(450);
        await away();
        await test._shot(`weather-look-${look}`);
        const [w, tall] = widget().get_transformed_size();
        if (!(w > 20 && tall > 20))
            wrong.push(`${look} ${w}x${tall}`);
    }
    check('its own twenty looks', looks.length === 20 && !wrong.length, wrong);
    s.set_string('position', 'left');
    for (const look of ['plain', 'sky', 'days']) {
        s.set_string('weather-look', look);
        await sleep(800);
        await test._shot(`weather-left-${look}`);
        const [x] = widget().get_transformed_position(), [w] = widget().get_transformed_size();
        if (x < m.x || w > dock.settings.get_int('icon-size') * 3)
            wrong.push(`${look} at ${x}, ${w} wide`);
    }
    check('at a side too', !wrong.length, wrong);
    check('a dock made anew keeps its forecast', asked.length === 2 && weather.state === 'ready', asked.length);
    s.reset('position');
    s.reset('weather-look');
    await sleep(800);

    await mouse.click(widget());
    check('and opens it, as after logging in', bubble()?.isOpen && texts().includes('Next 7 days'), bubble()?.isOpen);
    bubble()?.close(false);
    await away();

    // ---- The unit ----
    s.set_string('weather-unit', 'fahrenheit');
    await waitFor(() => weather.state === 'ready' && !weather.isLooking, 3000);
    check('in Fahrenheit', asked.at(-1).unit === 'fahrenheit' && parseInt(widget().view.temp) > 45, widget().view?.temp);
    s.reset('weather-unit');
    await waitFor(() => weather.state === 'ready' && !weather.isLooking, 3000);

    // ---- Blur my Shell ----
    if (Main.extensionManager.lookup(BLUR)) {
        Main.extensionManager.enableExtension(BLUR);
        s.set_int('panels-transparency', 40);
        await sleep(2000);
        await mouse.click(widget());
        const blurred = await waitFor(() => bubble().skin?.blurred, 4000);
        await sleep(600);
        await test._shot('weather-blurred');
        check('the forecast takes on the look of Blur my Shell', blurred && texts().includes('Next 7 days'), bubble().skin?.style_class);
        bubble().close(false);
        Main.extensionManager.disableExtension(BLUR);
        s.reset('panels-transparency');
        await sleep(500);
    }

    // ---- Where they are ----
    location.set_boolean('enabled', false);
    weather.useLocation();
    await sleep(300);
    check('with location services off nobody asks where they are', weather.state === 'off' && !located, `${weather.state} ${located}`);
    await mouse.click(widget());
    await test._shot('weather-off');
    check('and it says so', texts().includes('Location services are off') && named('Open Settings') && named('Choose a City'), texts());
    location.set_boolean('enabled', true);
    await waitFor(() => weather.state === 'ready', 3000);
    await sleep(200);
    check('switched on, the forecast comes by itself', located === 1 && asked.at(-1).name === '' && asked.at(-1).at[0] === 51.5 && texts().includes('Nearest'), texts());
    coords = null;
    weather._startAnew();
    await waitFor(() => weather.state === 'lost', 2000);
    await sleep(200);
    await test._shot('weather-lost');
    check('where they are may not be known', weather.state === 'lost' && texts().includes('Can’t find where you are'), texts());
    coords = [48.9, 2.35];
    online = false;
    await mouse.click(named('Try Again'));
    await waitFor(() => weather.state === 'offline', 3000);
    await sleep(200);
    await test._shot('weather-offline');
    check('nor the forecast', weather.state === 'offline' && texts().includes('No forecast'), texts());
    bubble().close(false);
    online = true;
    weather._askedAt -= 400;
    weather._updateIfOld();
    await waitFor(() => weather.state === 'ready', 3000);
    check('it tries again later', weather.state === 'ready', weather.state);
    online = false;
    weather.update();
    await waitFor(() => !weather.isLooking, 3000);
    check('without an answer the one before still counts', weather.state === 'ready' && widget().view, weather.state);
    online = true;

    // ---- Its menu ----
    await mouse.click(widget(), Clutter.BUTTON_SECONDARY);
    const menu = dock.menuManager.activeMenu, labels = menu ? items(menu).map(i => i.label?.text).filter(Boolean) : [];
    await test._shot('weather-menu');
    check('its menu', ['Refresh', 'Change Place…'].every(l => labels.includes(l)) && !labels.includes('Open Weather'), labels);
    items(menu).find(i => i.label?.text === 'Change Place…').activate(Clutter.get_current_event());
    await sleep(700);
    check('leads to the choice of a place', bubble().isOpen && bubble().search, bubble().isOpen);
    await keys.press(Clutter.KEY_Escape);
    await sleep(500);
    check('Escape closes it', !bubble().isOpen);

    // ---- On a taskbar ----
    s.set_boolean('taskbar', true);
    await sleep(1200);
    await away();
    await test._shot('weather-taskbar');
    if (widget())
        await mouse.click(widget());
    await test._shot('weather-taskbar-open');
    check('on a taskbar', widget() && bubble()?.isOpen, dock.placedItems.map(i => i.placeKey));
    bubble()?.close(false);
    s.reset('taskbar');
    await sleep(900);

    // ---- Away while asking ----
    weather.update();
    await sleep(100);
    const before = asked.length;
    s.set_boolean(key, false);
    await sleep(800);
    check('without the widget nothing runs any more', !weather._tickId && !weather._listeners.size && !weather.isLooking && asked.length === before);
    ['weather-from', 'weather-city', 'hide-mode'].forEach(k => s.reset(k));
}
