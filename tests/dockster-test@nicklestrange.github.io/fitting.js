// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "fitting" (extension.js): titles of windows on the taskbar, too much for the screen, the line around the dock,
// GNOME's accent colour, and icons in other colours.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';
const MANY = 45;

export async function fittingChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor;
    const looks = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    looks.set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    await hand(sleep).move(m.x + 800, m.y + 300);
    await waitFor(() => dock.icons.length === 2, 3000);
    const settle = () => sleep(700), label = id => dock.iconFor(id).frame._title;

    // ---- Titles ----
    s.set_boolean('taskbar-titles', true);
    await settle();
    check('a dock has no titles', !label(TEST));
    s.set_boolean('icon-zoom', true);
    s.set_boolean('taskbar', true);
    await waitFor(() => label(TEST), 3000);
    await settle();
    await test._shot('fitting-titles');
    check('a taskbar can have the title of each app’s window beside its icon', label(TEST)?.text === 'Dockster Test' && label(OTHER)?.text === 'Other App' &&
        label(TEST).width === 140, `${label(TEST)?.text}, ${label(OTHER)?.text}, ${label(TEST)?.width}`);
    check('then nothing zooms', dock.iconZoomMax === 1);
    s.set_int('taskbar-title-width', 220);
    await settle();
    check('as wide as is chosen', label(TEST).width === 220, label(TEST).width);
    const place = dock.iconFor(TEST).image.get_transformed_position()[1];
    s.set_string('position', 'left');
    await settle();
    check('not at the side of the screen', !label(TEST));
    s.set_string('position', 'bottom');
    await settle();
    check('and they come back', Boolean(label(TEST)) && Math.abs(dock.iconFor(TEST).image.get_transformed_position()[1] - place) < 1);
    s.reset('taskbar-title-width');

    // ---- Too much for the screen ----
    s.set_boolean('shrink-icons', true);
    const folder = `${GLib.get_home_dir()}/.local/share/applications`, ids = Array.from({length: MANY}, (_v, i) => `org.test.Many${i}`);
    ids.forEach(id => GLib.file_set_contents(`${folder}/${id}.desktop`, `[Desktop Entry]\nType=Application\nName=${id}\nExec=true\nIcon=folder\n`));
    await waitFor(() => Shell.AppSystem.get_default().lookup_app(`${ids.at(-1)}.desktop`), 10000);
    const pin = count => global.settings.set_strv('favorite-apps', [TEST, OTHER, ...ids.slice(0, count).map(id => `${id}.desktop`)]);
    const wanted = s.get_int('icon-size');
    const within = () => {
        const [first, last] = [dock.icons[0], dock.icons.at(-1)].map(i => i.get_transformed_position()[0]);
        return first >= m.x && last + dock.icons.at(-1).width <= m.x + m.width;
    };
    const steady = async () => {
        const sizes = new Set();
        for (let i = 0; i < 12; i++) {
            sizes.add(`${dock.iconSize} ${dock.titleWidth} ${dock.width}`);
            await sleep(60);
        }
        return sizes.size === 1;
    };
    pin(18);
    await waitFor(() => dock.icons.length === 20, 4000);
    await settle();
    await test._shot('fitting-narrow');
    const narrow = [dock.titleWidth, dock.iconSize];
    pin(MANY);
    await waitFor(() => dock.icons.length === MANY + 2, 4000);
    await settle();
    await test._shot('fitting-full');
    check('titles get narrower first, then icons smaller, and all fits', narrow[1] === wanted && dock.titleWidth < 140 && dock.iconSize < wanted && within(),
        `${narrow}; ${dock.titleWidth}, ${dock.iconSize} of ${wanted}`);
    check('and it stays so', await steady());
    s.set_boolean('taskbar', false);
    await settle();
    await settle();
    await test._shot('fitting-dock');
    check('so it does on a dock', dock.iconSize < wanted && within() && await steady(), `${dock.iconSize}, ${dock.x} ${dock.width}`);
    pin(20); // (there is less room)
    s.set_string('position', 'left');
    await settle();
    await settle();
    const ends = [dock.icons[0], dock.icons.at(-1)].map(i => i.get_transformed_position()[1]);
    check('and at the side', dock.iconSize < wanted && ends[0] >= m.y && ends[1] + dock.icons.at(-1).height <= m.y + m.height && await steady(), `${dock.iconSize}; ${ends}`);
    s.set_string('position', 'bottom');
    s.set_boolean('fit-icons', false);
    await settle();
    check('or not, if it is turned off', dock.iconSize === wanted, dock.iconSize);
    s.reset('fit-icons');
    await settle();
    pin(0);
    await waitFor(() => dock.icons.length === 2, 4000);
    await settle();
    await settle();
    check('with room again, all is as large as it was', dock.iconSize === wanted && await steady(), dock.iconSize);

    s.reset('shrink-icons');

    // ---- The line around it ----
    const border = () => dock.look.backdrop._border?.get_theme_node(), widths = () => [0, 1, 2, 3].map(side => border()?.get_border_width(side)).join();
    check('there is no line around it', !border());
    s.set_int('border-width', 3);
    s.set_string('border-colour', '#ff8800');
    await settle();
    await test._shot('fitting-border');
    const colour = border()?.get_border_color(0);
    check('but there can be, in any colour', widths() === (dock.placement.stuckEdge ? '3,3,0,3' : '3,3,3,3') && colour.red === 255 && colour.green === 136, `${widths()} ${colour?.to_string()}`);
    s.set_boolean('taskbar', true);
    await settle();
    await settle();
    check('on a taskbar only towards the windows', widths() === '3,0,0,0', widths());
    s.set_boolean('taskbar', false);
    ['border-width', 'border-colour'].forEach(key => s.reset(key));
    await settle();
    check('it goes again', !border());

    // ---- Accent colour ----
    looks.set_string('accent-color', 'red');
    s.set_boolean('dock-accent', true);
    s.set_string('indicator-colour', 'accent');
    await settle();
    await test._shot('fitting-accent');
    const [red] = dock.markColours(dock.iconFor(TEST).app);
    looks.set_string('accent-color', 'green');
    await settle();
    const [green] = dock.markColours(dock.iconFor(TEST).app), {colour: ground} = dock.look.background;
    check('the dock and its marks can have GNOME’s accent colour, and follow it', red[0] > red[1] && green[1] > green[0] && `${ground}` === `${green}`, `${red}; ${green}; ${ground}`);
    ['dock-accent', 'indicator-colour'].forEach(key => s.reset(key));
    looks.reset('accent-color');

    // ---- Icons in other colours ----
    const effects = () => dock.iconFor(TEST).image.get_effects().filter(effect => effect.name === 'dockster-tint');
    check('icons have their own colours', !effects().length);
    s.set_string('icon-tint', 'grey');
    await settle();
    await test._shot('fitting-grey');
    const grey = effects();
    s.set_string('icon-tint', 'colour');
    s.set_string('icon-tint-colour', '#00aa88');
    await settle();
    await test._shot('fitting-tint');
    const {tint} = effects()[0] ?? {};
    check('or none, or one', grey.length === 1 && grey[0] instanceof Clutter.DesaturateEffect && effects().length === 1 && tint?.green === 170, `${grey} ${tint?.to_string()}`);
    ['icon-tint', 'icon-tint-colour'].forEach(key => s.reset(key));
    await settle();
    check('and back', !effects().length);
    Main.overview.hide();
}
