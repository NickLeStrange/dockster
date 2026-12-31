// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "start" (extension.js): the start menu.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import {hand} from './desktop.js';
import {find, items} from './displays.js';

const walk = actor => [actor, ...actor.get_children().flatMap(walk)];
const texts = actor => walk(actor).filter(a => a.text !== undefined && a.visible).map(a => a.text).filter(Boolean);

const shownName = () => [GLib.get_real_name(), GLib.get_user_name()].find(name => name && name !== 'Unknown');

export async function startChecks(test, dock, {sleep, waitFor}) {
    const s = dock.settings, check = (...args) => test._check(...args);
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
    test._check('on its row, on the screen', Math.abs(mx - rx - rw / 2) < 12 && my <= ry + 40 && my + mh >= ry && mx >= m.x && mx + mw <= m.x + m.width &&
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
    // With the mouse: right where it was clicked.
    const mouse = hand(sleep), row = rows()[0], [wx, wy] = [row.get_transformed_position()[0] + 60, mouse.middle(row)[1]];
    await mouse.move(wx, wy, 8);
    await sleep(200);
    await mouse.button('PRESSED', Clutter.BUTTON_SECONDARY);
    await mouse.button('RELEASED', Clutter.BUTTON_SECONDARY);
    await sleep(700);
    await test._shot('start-right-click');
    const seen = bubble.appMenu._boxPointer.bin.child, [sx, sy] = seen.get_transformed_position(), [, sh] = seen.get_transformed_size();
    test._check('a right click opens it at the pointer, and its row stays marked', bubble.isOpen && bubble.appMenu.isOpen && sx - wx >= 0 && sx - wx < 12 && sy <= wy && sy + sh >= wy &&
        row.has_style_class_name('dockster-start-chosen'), `pointer ${wx},${wy}, menu ${sx},${sy}`);
    bubble.appMenu.close(false);
    test._check('which goes with it', bubble.isOpen && !row.has_style_class_name('dockster-start-chosen'));
    bubble.close(false);

    // ---- The next times ----
    const reopen = async () => {
        await sleep(500);
        start().activate();
        await sleep(500);
        return rows();
    };
    const again = await reopen(), all = again.map(r => r.app.get_name());
    check('opened again it is as at first: all apps, and nothing typed', all.join() === names.join() && bubble._search.text === '' &&
        bubble._categoryRows.get('all').has_style_class_name('dockster-start-chosen') && bubble._scroll.vadjustment.value === 0, all.length);
    bubble._categoryRows.get('Game').emit('clicked', Clutter.BUTTON_PRIMARY);
    await sleep(200);
    bubble.close(false);
    let before = again, now = await reopen();
    const isSame = () => now.length === before.length && now.every((r, i) => r === before[i]);
    for (let i = 0; i < 3 && !isSame(); i++) { // (GNOME may still tell of the apps this added)
        bubble.close(false);
        [before, now] = [now, await reopen()];
    }
    check('with the same rows, not made again', isSame(), now.length);
    bubble.close(false);
    await entry('org.test.Later', 'Later On', 'Utility;');
    await sleep(500);
    const more = await reopen();
    check('but an app that is installed meanwhile is there', more.some(r => r.app.get_name() === 'Later On' && texts(r).includes('New')), more.length);
    bubble.newApps.opened('org.test.Later.desktop');
    bubble.close(false);
    check('and is new no longer once it was opened', (await reopen()).every(r => r.app.get_name() !== 'Later On' || !texts(r).includes('New')));
    bubble.close(false);

    // ---- As large as you like ----
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    const pull = async (name, dx, dy) => {
        const grip = bubble.grips.grips.get(name), at = mouse.middle(grip);
        await mouse.move(...at);
        await mouse.button('PRESSED');
        await mouse.move(at[0] + dx, at[1] + dy, 20);
        await mouse.button('RELEASED');
        await sleep(300);
    };
    const saved = () => s.get_value('start-menu-size').deepUnpack().map(Math.round), box = () => [bubble._row.width, bubble._row.height];
    const lines = () => {
        const across = [...new Set(rows().map(r => Math.round(r.get_transformed_position()[0])))], widths = new Set(rows().map(r => Math.round(r.width)));
        return {across: across.length, same: widths.size === 1};
    };
    const inside = () => {
        const [bx, by] = bubble._boxPointer.get_transformed_position(), [bw, bh] = bubble._boxPointer.get_transformed_size();
        return bx >= m.x && by >= m.y && bx + bw <= m.x + m.width && by + bh <= m.y + m.height;
    };
    await mouse.move(m.x + 60, m.y + 400);
    start().activate();
    await sleep(600);
    const usual = box();
    await pull('top-right', 160, -160);
    const large = box();
    await test._shot('start-large');
    check('its corner makes it larger, as far as the pointer goes', large[0] > usual[0] + 150 && Math.abs(large[1] - usual[1] - 160) < 4 && inside(), `${usual} to ${large}`);
    check('with more room the apps are in columns, all as wide', lines().across > 1 && lines().same, JSON.stringify(lines()));
    check('and it is kept', saved().join() === large.join(), `${saved()}`);
    bubble.close(false);
    await sleep(300);
    start().activate();
    await sleep(500);
    check('it is as large the next time', box().join() === large.join(), box());

    // By keyboard, in columns.
    const press = async key => {
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.PRESSED);
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.RELEASED);
        await sleep(80);
    };
    const chosen = () => rows().indexOf(global.stage.key_focus), {across} = lines(), path = [];
    for (const key of ['Down', 'Right', 'Down', 'Left', 'Up']) {
        await press(Clutter[`KEY_${key}`]);
        path.push(chosen());
    }
    check('the arrows go along rows and columns', path.join() === [0, 1, across + 1, across, 0].join(), path);

    await pull('left', 2000, 0);
    const [narrow] = box();
    await pull('top', 0, 2000);
    await test._shot('start-small');
    check('it doesn’t get too small to use', narrow >= 600 && narrow < 700 && box()[1] === 320 && lines().across === 1, box());
    await pull('top-left', -2000, -2000);
    await test._shot('start-largest');
    check('nor larger than the screen', inside() && box()[0] > 1200 && box()[1] > 750 && lines().across > 2 && lines().same, `${box()} ${JSON.stringify(lines())}`);
    await mouse.click(bubble.grips.grips.get('top-right'));
    await mouse.button('PRESSED');
    await mouse.button('RELEASED');
    await sleep(100);
    if (saved().join() !== '0,0') { // (the first two clicks were too far apart)
        await mouse.move(...mouse.middle(bubble.grips.grips.get('top-right')));
        for (let i = 0; i < 2; i++) {
            await mouse.button('PRESSED');
            await mouse.button('RELEASED');
        }
    }
    await sleep(300);
    check('a double click gives it its usual size back', saved().join() === '0,0' && box().join() === usual.join(), `${saved()} ${box()}`);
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
    dock.arrangement.place('widget:show-start-menu', dock.placedItems[0].placeKey);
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
