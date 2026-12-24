// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "start" (extension.js): the start menu.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {find, items} from './displays.js';

const walk = actor => [actor, ...actor.get_children().flatMap(walk)];
const texts = actor => walk(actor).filter(a => a.text !== undefined && a.visible).map(a => a.text).filter(Boolean);

const shownName = () => [GLib.get_real_name(), GLib.get_user_name()].find(name => name && name !== 'Unknown');

export async function startChecks(test, dock, {sleep, waitFor}) {
    const s = dock.settings;
    const entry = (id, name, kinds) => {
        const file = `${GLib.get_home_dir()}/.local/share/applications/${id}.desktop`;
        GLib.mkdir_with_parents(GLib.path_get_dirname(file), 0o755);
        GLib.file_set_contents(file, `[Desktop Entry]\nType=Application\nName=${name}\nExec=true\nIcon=folder\nCategories=${kinds}\n`);
        return waitFor(() => Shell.AppSystem.get_default().lookup_app(`${id}.desktop`), 10000);
    };
    await entry('org.test.Bridge', 'bridge Club', 'Game;BoardGame;');
    await entry('org.test.Zebra', 'Zebra Paint', 'Graphics;');
    await sleep(500);
    s.set_boolean('show-start-menu', true);
    await sleep(600);
    const start = () => dock.widgetFor('show-start-menu');
    const last = dock.placedItems.at(-1);
    test._check('the start menu takes the place of Show Apps', last === start() && !dock.showApps.get_parent(), last?.placeKey);
    s.set_boolean('start-menu-replaces', false);
    await sleep(300);
    const both = dock.placedItems.slice(-2).map(i => i.placeKey).join();
    s.set_boolean('start-menu-replaces', true);
    test._check('or stands next to it', both === 'widget:show-start-menu,show-apps', both);

    await entry('org.test.Fresh', 'Sketchbook', 'Utility;');
    await sleep(800);
    start().activate();
    await sleep(700);
    const {bubble} = start();
    await test._shot('start-menu');
    const rows = () => bubble._list.get_children().filter(r => r.app);
    const names = rows().map(r => r.app.get_name());
    const sorted = [...names].sort(new Intl.Collator(undefined, {sensitivity: 'base', numeric: true}).compare);
    test._check('all apps, from A to Z', names.length > 4 && names.join() === sorted.join() && names.includes('Zebra Paint'), `${names.length}: ${names.slice(0, 5)}`);
    const kinds = [...bubble._categoryRows.keys()];
    const fresh = rows().filter(r => texts(r).includes('New')).map(r => r.app.get_name());
    test._check('an app installed since then is marked as new, and only that', fresh.join() === 'Sketchbook' && kinds.includes('new'), fresh);
    bubble._categoryRows.get('Game').emit('clicked', Clutter.BUTTON_PRIMARY);
    await sleep(200);
    const games = rows().map(r => r.app.get_name());
    await test._shot('start-games');
    test._check('categories, games among them', games.includes('bridge Club') && !games.includes('Zebra Paint'), `${kinds}; ${games}`);
    const side = texts(bubble._row.get_last_child());
    test._check('the user’s name, folders and the ways to leave are there', ['Home', 'Settings', 'Log Out…'].every(t => side.includes(t)) &&
        side.includes(shownName()), side);
    const m = dock.monitor, [x, y] = bubble._boxPointer.get_transformed_position(), [w, h] = bubble._boxPointer.get_transformed_size();
    test._check('it fits the screen', x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height, `${w}x${h} at ${x},${y}`);

    const seat = global.stage.get_context().get_backend().get_default_seat();
    const keyboard = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    for (const key of [Clutter.KEY_z, Clutter.KEY_e, Clutter.KEY_b]) {
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.PRESSED);
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.RELEASED);
        await sleep(60);
    }
    await sleep(300);
    test._check('typing finds an app', rows()[0]?.app.get_name() === 'Zebra Paint', `“${bubble._search.text}”: ${rows().map(r => r.app.get_name())}`);
    bubble.openAppMenu(rows()[0]);
    await sleep(400);
    await test._shot('start-app-menu');
    const labels = items(bubble.appMenu).map(i => i.label?.text).filter(Boolean);
    test._check('an app’s menu comes beside it, and the start menu stays', bubble.isOpen && bubble.appMenu.isOpen && labels.includes('Pin to Dock'), labels);
    const {appMenu} = bubble, [mx, my] = appMenu._boxPointer.get_transformed_position(), [mw, mh] = appMenu._boxPointer.get_transformed_size();
    const [rx, ry] = rows()[0].get_transformed_position(), [rw] = rows()[0].get_transformed_size();
    test._check('next to its row, on the screen', (mx >= rx + rw - 20 || mx + mw <= rx + 20) && my <= ry + 40 && my + mh >= ry && mx >= m.x && mx + mw <= m.x + m.width &&
        my >= m.y && my + mh <= m.y + m.height, `menu ${mx},${my} ${mw}x${mh}, row ${rx},${ry} ${rw}`);
    items(appMenu).find(i => i.label?.text === 'Pin to Dock').activate(Clutter.get_current_event());
    await sleep(500);
    test._check('pinning the app leaves the start menu open too', bubble.isOpen && !appMenu.isOpen &&
        global.settings.get_strv('favorite-apps').includes('org.test.Zebra.desktop'));
    bubble.openAppMenu(rows()[0]);
    await sleep(300);
    keyboard.notify_keyval(GLib.get_monotonic_time(), Clutter.KEY_Escape, Clutter.KeyState.PRESSED);
    keyboard.notify_keyval(GLib.get_monotonic_time(), Clutter.KEY_Escape, Clutter.KeyState.RELEASED);
    await sleep(400);
    test._check('Escape closes only the app’s menu', bubble.isOpen && !bubble.appMenu.isOpen);
    bubble.openAppMenu(rows()[0]);
    await sleep(300);
    items(bubble.appMenu).find(i => i.label?.text === 'Unpin from Dock').activate(Clutter.get_current_event());
    await sleep(300);
    bubble.close(false);

    // Opened, it isn't new any more; and what the user turns off is gone.
    bubble.newApps.opened('org.test.Fresh.desktop');
    s.set_boolean('start-menu-picture', false);
    s.set_boolean('start-menu-name', false);
    s.set_strv('start-menu-hidden-categories', ['Game']);
    start().activate();
    await sleep(500);
    const without = !kinds.every(k => bubble._categoryRows.has(k)) && !bubble._categoryRows.has('Game') && !bubble._categoryRows.has('new');
    const listed = rows().map(r => r.app.get_name());
    test._check('without the categories, picture and name the user turned off', without && !listed.includes('bridge Club') &&
        !texts(bubble._row.get_last_child()).includes(shownName()), [...bubble._categoryRows.keys()]);
    await test._shot('start-less');
    bubble.close(false);
    s.set_boolean('start-menu-categories', false);
    s.set_string('position', 'left');
    await sleep(700);
    start().activate();
    await sleep(500);
    test._check('without categories there is only the list, with all apps', bubble._row.get_n_children() === 2 && rows().length > listed.length);
    await test._shot('start-left');
    bubble.close(false);

    // Anywhere on the dock.
    s.set_string('position', 'bottom');
    dock.place('widget:show-start-menu', dock.placedItems[0].placeKey);
    await sleep(500);
    test._check('it can be first on the dock', dock.placedItems[0] === start());
    const menu = start().openMenu();
    await sleep(300);
    test._check('a right-click has the ways to leave too', Boolean(find(menu, 'Log Out')), items(menu).map(i => i.label?.text));
    menu.close(false);
    s.set_boolean('show-start-menu', false);
    await sleep(400);
    test._check('turned off, Show Apps is back', Boolean(dock.showApps.get_parent()));
}
