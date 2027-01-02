// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "settings" (extension.js): Dockster's own settings window, how it opens, and widgets dragged from it onto the
// dock.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const CLASS = 'io.github.nicklestrange.dockster.Settings', CLOCK = 'show-analog-clock';
const [WIDTH, HEIGHT] = [1160, 860];
const CARD = [640, 500]; // where the analogue clock's is in the window, on the page Widgets
const [EXAMPLE, MIDDLE] = [170, 690]; // how far down the example of the dock is, and across
const TILE = [520, 730]; // and its second look, on its own page
const THEMES = [1060, 513]; // the list of super themes, on the page Colours and themes
const FIRST_THEME = 49, THEME_HEIGHT = 35; // how far under it the first one is, and from one to the next (34 to 38)

export async function settingsChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, mouse = hand(sleep);
    const windows = () => global.display.list_all_windows().filter(w => w.get_wm_class() === CLASS);
    const icon = () => dock.zoomItems.find(item => item.placeKey === `widget:${CLOCK}`);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    Main.overview.hide();
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('show-notes', true);

    // ---- Opening it ----
    const before = Date.now();
    dock.openSettings();
    const window = await waitFor(() => windows()[0]?.get_frame_rect().width ? windows()[0] : null, 15000);
    check('Dockster’s own settings open', window, `after ${Date.now() - before} ms`);
    check('in front', await waitFor(() => global.display.focus_window === window, 3000), global.display.focus_window?.title);
    dock.openSettings();
    Main.activateWindow(win);
    await sleep(500);
    dock.openSettings();
    await sleep(800);
    check('asked for again, the same window comes to the front', windows().length === 1 && global.display.focus_window === window, windows().length);
    window.move_resize_frame(false, m.x + 220, m.y + 20, WIDTH, HEIGHT);
    await sleep(2500);
    await test._shot('settings-home');
    const app = dock.icons.find(i => i.app.get_windows().includes(window));
    check('it has an icon on the dock', app);

    // ---- A widget from it ----
    const at = ([x, y]) => [window.get_frame_rect().x + x, window.get_frame_rect().y + y];
    const pick = async place => {
        const [x, y] = at(place);
        await mouse.move(x, y);
        await sleep(200);
        await mouse.button('PRESSED');
        await mouse.move(x + 40, y + 30, 14);
        await sleep(400);
    };
    const over = async () => {
        const item = dock.zoomItems.find(one => one.placeKey === 'widget:show-notes'), [x, y] = mouse.middle(item);
        await mouse.move(x - item.width / 2 + 3, y, 20);
        await sleep(300);
        await mouse.move(x - item.width / 2 + 5, y, 3);
        await sleep(400);
    };
    const {preview} = dock.iconDrops;
    dock.openSettings('widgets');
    await sleep(1500);
    check('it goes to another page in the same window', windows().length === 1);
    await test._shot('settings-widgets');
    await pick(CARD);
    check('a widget dragged from it is known to the dock', dock.busy);
    await over();
    await test._shot('settings-drag');
    check('it has a place there', preview.text === 'Put it on the dock' && preview.target?.before === 'widget:show-notes', `${preview.text} ${JSON.stringify(preview.target)}`);
    await mouse.move(m.x + 60, m.y + 300, 12);
    await sleep(300);
    await mouse.button('RELEASED');
    await sleep(500);
    check('dropped elsewhere, nothing happens', !preview.active && !s.get_boolean(CLOCK) && !dock.busy);
    s.set_boolean('locked', true);
    await pick(CARD);
    await over();
    check('nor on a locked dock', !preview.active);
    await mouse.button('RELEASED');
    s.reset('locked');
    await sleep(500);
    await pick(CARD);
    await over();
    await mouse.button('RELEASED');
    await waitFor(icon, 3000);
    await sleep(900);
    const keys = () => dock.zoomItems.map(item => item.placeKey);
    check('dropped there, it is on the dock, where it was put', s.get_boolean(CLOCK) && keys().indexOf(`widget:${CLOCK}`) + 1 === keys().indexOf('widget:show-notes'), keys().join(' '));
    await test._shot('settings-dropped');

    // ---- One of its looks ----
    s.set_boolean(CLOCK, false);
    dock.openSettings(`widget:${CLOCK}`);
    await sleep(1500);
    await test._shot('settings-widget');
    const old = s.get_string('analog-clock-look');
    await pick(TILE);
    await over();
    await mouse.button('RELEASED');
    await waitFor(icon, 3000);
    await sleep(700);
    await test._shot('settings-look');
    check('a look dragged there brings its widget, and is used', icon() && s.get_string('analog-clock-look') !== old, `${old} ${s.get_string('analog-clock-look')}`);

    // ---- Onto the example of the dock in the window ----
    const onExample = async (x, name) => {
        await mouse.move(...at([x, EXAMPLE]), 20);
        await sleep(300);
        await mouse.move(...at([x + 2, EXAMPLE]), 3);
        await sleep(700);
        await test._shot(name);
    };
    s.set_boolean(CLOCK, false);
    dock.openSettings('widgets');
    await sleep(1200);
    await pick(CARD);
    await onExample(420, 'settings-example-left');
    await onExample(MIDDLE, 'settings-example');
    check('over the example of the dock, the real one doesn’t take it', !preview.active);
    await mouse.move(...at([MIDDLE, 700]), 12);
    await sleep(300);
    await mouse.button('RELEASED');
    await sleep(600);
    await test._shot('settings-example-left-alone');
    check('dropped beside the example, nothing happens', !s.get_boolean(CLOCK));
    const favourites = global.settings.get_strv('favorite-apps').join();
    await pick(CARD);
    await onExample(420, 'settings-example-first');
    await mouse.button('RELEASED');
    await waitFor(icon, 3000);
    await sleep(900);
    await test._shot('settings-example-dropped');
    check('dropped at the start of the example, it is first on the dock', keys()[0] === `widget:${CLOCK}`, `${keys().join(' ')} | ${s.get_strv('dock-order').join(' ')}`);
    check('and what is pinned stays', global.settings.get_strv('favorite-apps').join() === favourites);
    await pick(CARD);
    await onExample(1100, 'settings-example-end');
    await mouse.button('RELEASED');
    await sleep(1200);
    check('dropped at its end, one that is there already moves', keys().at(-1) === `widget:${CLOCK}`, keys().join(' '));

    // ---- Choosing super themes ----
    // GTK crashed when the list was replaced while it still dealt with the click. Here new themes keep joining it.
    const {themeFile, themeNames, userFolder} = await import(`${dock.docks._extension.dir.get_uri()}/shared/superThemes.js`);
    const click = async place => {
        await mouse.move(...at(place));
        await sleep(120);
        await mouse.button('PRESSED');
        await mouse.button('RELEASED');
        await sleep(400);
    };
    const wanted = [], chosen = [], [, text] = themeFile('lagoon').load_contents(null);
    GLib.mkdir_with_parents(userFolder().get_path(), 0o755);
    s.set_string('super-theme', themeNames()[0]);
    s.set_boolean('super-themes', true);
    s.set_string('hide-mode', 'autohide'); // room for the whole list under its button: else it opens upwards
    dock.openSettings('colours');
    await sleep(2500);
    for (let i = 0; i < 10 && windows().length; i++) {
        const names = themeNames(); // as the list has them
        const now = names.indexOf(s.get_string('super-theme')), next = (now + 1) % 4;
        // The list is another after each choice.
        const more = userFolder().get_child('z.xml');
        if (i % 2)
            more.replace_contents(text, null, false, Gio.FileCreateFlags.NONE, null);
        else if (more.query_exists(null))
            more.delete(null);
        await click(THEMES);
        if (i === 9)
            await test._shot('settings-themes');
        await click([THEMES[0], THEMES[1] + FIRST_THEME + next * THEME_HEIGHT]);
        wanted.push(names[next]);
        chosen.push(s.get_string('super-theme'));
    }
    check('one super theme after the other can be chosen', `${chosen}` === `${wanted}` && new Set(chosen).size === 4, `${chosen} | ${wanted}`);
    check('and the window stays', windows().length === 1);
    s.reset('super-themes');
    s.reset('super-theme');
    s.set_string('hide-mode', 'fixed');
    await sleep(1500);

    // ---- As a taskbar; and what isn't a widget ----
    const {readWidget, writeWidget} = await import(`${dock.docks._extension.dir.get_uri()}/shared/draggedWidget.js`);
    const read = value => readWidget(typeof value === 'string' ? value : JSON.stringify(value), s);
    check('only widgets and looks there are count', !read('{') && !read('null') && !read({key: 'locked'}) && !read({key: 'toString'}) &&
        read(writeWidget({key: 'show-notes', look: null})).look === null && read({key: CLOCK, look: {name: 5}}).look === null &&
        read({key: CLOCK, look: {name: 'nonsense'}}).look === null &&
        read(writeWidget({key: 'show-workspaces', look: {name: 'dots', isMoving: true}})).look?.isMoving);
    s.set_boolean(CLOCK, false);
    s.set_boolean('taskbar', true);
    await sleep(1500);
    dock.openSettings('widgets');
    await sleep(1200);
    await pick(CARD);
    await over();
    await test._shot('settings-taskbar');
    await mouse.button('RELEASED');
    check('on a taskbar as well', await waitFor(icon, 3000));
    await sleep(700);
    await pick(CARD);
    await onExample(320, 'settings-example-taskbar');
    await mouse.button('RELEASED');
    await sleep(1200);
    check('and on the example of one, in its areas', dock.arrangement.areaOf(`widget:${CLOCK}`) === 'left' && icon(), dock.arrangement.areaOf(`widget:${CLOCK}`));
    await test._shot('settings-example-taskbar-dropped');
    s.reset('taskbar');
    window.delete(global.get_current_time());
    check('it closes', await waitFor(() => !windows().length, 5000));
}
