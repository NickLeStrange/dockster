// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "separators" (extension.js): lines the user adds to the dock and the taskbar, and takes off again.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';

export async function separatorsChecks(test, dock, _win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, mouse = hand(sleep), {BUTTON_SECONDARY} = Clutter;
    const own = () => [...dock.items.ownSeparators.values()], labels = menu => menu._getMenuItems().map(item => item.label?.text).filter(Boolean);
    const names = () => dock.zoomItems.map(item => own().includes(item) ? '|' : item.placeKey ?? '-');
    const boxOf = actor => [...actor.get_transformed_position(), ...actor.get_transformed_size()];
    const away = () => mouse.move(dock.monitor.x + 900, dock.monitor.y + 200);
    const choose = async (menu, name) => {
        await waitFor(() => menu.isOpen, 2000);
        await sleep(300);
        await mouse.click(menu._getMenuItems().find(item => item.label?.text === name));
        await sleep(500);
    };
    const add = async (x, y) => {
        await mouse.move(x, y);
        await mouse.button('PRESSED', BUTTON_SECONDARY);
        await mouse.button('RELEASED', BUTTON_SECONDARY);
        await choose(dock.dockMenu, 'Add Separator');
    };
    const remove = async line => {
        await mouse.click(line, BUTTON_SECONDARY);
        await waitFor(() => line.menu?.isOpen, 2000);
        const shown = labels(line.menu);
        await sleep(400);
        await test._shot(`separators-menu-${dock.isTaskbar ? 'taskbar' : 'dock'}`);
        await choose(line.menu, 'Remove Separator');
        return shown;
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    Main.overview.hide();
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    s.set_int('item-spacing', 20);
    s.set_boolean('show-notes', true); // so that there is a line between sections
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    await waitFor(() => dock.iconFor(OTHER), 3000);
    await sleep(800);

    // ---- On a dock ----
    const gapAfter = actor => {
        const [x, y, w, h] = boxOf(actor);
        return [x + w + 2, y + h / 2];
    };
    await add(...gapAfter(dock.iconFor(TEST)));
    check('one is added where the dock was right-clicked', names().slice(0, 3).join() === `${TEST},|,${OTHER}`, names().join());
    s.set_string('separator-style', 'double');
    await sleep(300);
    const auto = dock.items._separators.widgets, line = own()[0]._line;
    check('it looks as the others do', auto.mapped && [line, auto].every(one => one.width === 5) && line.height === auto.height && line._ink === auto._ink,
        `${line.width}x${line.height}, ${auto.width}x${auto.height}`);
    await test._shot('separators-dock');
    s.set_string('position', 'left');
    await sleep(600);
    check('on a side of the screen it lies flat', line.height === 5 && line.width === auto.width && line.width > 30, `${line.width}x${line.height}`);
    await test._shot('separators-left');
    s.set_string('position', 'bottom');
    s.reset('separator-style');
    await sleep(600);
    check('the keyboard and the numbers pass it by', !dock.usableItems.some(item => own().includes(item)));
    await mouse.pick(own()[0]);
    const [x, y, w, h] = boxOf(dock.iconFor(OTHER));
    await mouse.move(x + w * 0.85, y + h / 2);
    await sleep(500);
    await test._shot('separators-drag');
    await mouse.drop();
    await away();
    check('it can be dragged elsewhere', names().slice(0, 3).join() === `${TEST},${OTHER},|`, names().join());
    s.set_boolean('separators', false);
    await sleep(400);
    check('it stays when those between the sections are switched off', names().filter(name => name === '|').length === 1 && !names().includes('-'), names().join());
    s.reset('separators');
    await sleep(400);
    s.set_boolean('locked', true);
    await mouse.click(own()[0], BUTTON_SECONDARY);
    await waitFor(() => dock.dockMenu.isOpen, 2000);
    check('locked, it stays', dock.dockMenu.isOpen && !own()[0].menu && !labels(dock.dockMenu).includes('Add Separator'), labels(dock.dockMenu).join());
    dock.dockMenu.close();
    s.set_boolean('locked', false);
    await sleep(500);
    await away();
    await add(...gapAfter(dock.iconFor(TEST)));
    check('there can be several', own().length === 2 && names()[1] === '|', names().join());

    // ---- On a taskbar: some of its own ----
    s.set_string('position', 'bottom');
    const {setTaskbar} = await import(`file://${Main.extensionManager.lookup('dockster@nicklestrange.github.io').path}/shared/modes.js`);
    setTaskbar(s, true);
    await sleep(1200);
    check('a taskbar has its own', own().length === 0 && dock.isTaskbar);
    s.set_string('taskbar-apps', 'left');
    s.set_boolean('show-digital-clock', true);
    await sleep(800);
    const right = () => dock.placement.areas[2], [rx, ry, , rh] = boxOf(right()[0]);
    await add(rx - 30, ry + rh / 2);
    check('added near the clock, it is on that side', own().length === 1 && right().includes(own()[0]) && right()[0] === own()[0], names().join());
    await away();
    await test._shot('separators-taskbar');
    const shown = await remove(own()[0]);
    check('its menu has nothing but how to remove it', shown.join() === 'Remove Separator', shown.join());
    check('which it does', !own().length && !s.get_strv('own-separators').length, names().join());
    await away();
    setTaskbar(s, false);
    await sleep(1200);
    check('the dock still has its own', own().length === 2, names().join());
    const [first] = own();
    const kept = await remove(first);
    check('they go one by one', kept.length === 1 && own().length === 1 && !own().includes(first), names().join());
    await away();
    await mouse.click(auto, BUTTON_SECONDARY);
    await waitFor(() => dock.dockMenu.isOpen, 2000);
    check('those between the sections have no menu of their own', auto.mapped && dock.dockMenu.isOpen && !auto.menu);
    dock.dockMenu.close();
    await sleep(400);
    await mouse.pick(own()[0]);
    await mouse.move(dock.monitor.x + 900, dock.monitor.y + 300);
    await sleep(500);
    await test._shot('separators-off');
    await mouse.drop();
    check('dragged off the dock, it goes', await waitFor(() => !own().length, 2000), names().join());
    ['own-separators', 'hide-mode', 'icon-zoom', 'item-spacing', 'dock-order', 'show-notes', 'show-digital-clock', 'taskbar-apps'].forEach(key => s.reset(key));
    await sleep(500);
}
