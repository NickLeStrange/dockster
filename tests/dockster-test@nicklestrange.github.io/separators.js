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
    check('where one of Dockster’s own was it takes that place: there aren’t two together', names()[3] !== '-' && !auto.mapped, names().join());
    await test._shot('separators-one');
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
    s.set_strv('dock-order', [TEST, own()[0].placeKey, OTHER]);
    await waitFor(() => auto.mapped, 2000);
    await sleep(300);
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

    // ---- In a super theme ----
    s.set_strv('own-separators', ['separator:1']);
    s.set_strv('dock-order', [TEST, 'separator:1', OTHER]);
    await waitFor(() => own().length === 1, 3000);
    for (const [i, theme] of ['gravelight', 'teahouse', 'lagoon', 'moongarden'].entries()) {
        s.set_string('super-theme', theme);
        s.set_boolean('super-themes', true);
        s.set_boolean('taskbar', i % 2 === 1);
        const [first, usual] = [() => own()[0]?._line, () => dock.items.separators.find(line => line.mapped && !own().includes(line))];
        if (i % 2) { // a taskbar has its own
            s.set_strv('own-separators', ['separator:1']);
            s.set_strv('taskbar-order', [TEST, 'separator:1', OTHER]);
        }
        await waitFor(() => dock.skin.on && dock.skin.name === theme && first()?.get_first_child() &&
            (i % 2 || usual()?.get_first_child()), 25000);
        await sleep(700);
        const [a, b] = [first(), usual()], middle = actor => actor.get_transformed_position()[1] + actor.height / 2;
        if (i % 2 && !b) // it is the only one there
            check(`${theme}: one that was added has the theme’s look`, a?.get_first_child() && a.height === Math.round(100 * dock.skin.unit), a?.height);
        else
            check(`${theme}: one that was added looks like the others`, a?.get_first_child() && b && a._dressed === b._dressed && a.width === b.width &&
            a.height === b.height && Math.abs(middle(a) - middle(b)) < 2, a && b && [a._dressed, b._dressed, a.width, b.width, a.height, b.height, middle(a), middle(b)].join());
        const picture = own()[0]?.makePicture(32);
        check(`${theme}: also while it is dragged`, picture?._dressed === a?._dressed && picture.get_first_child());
        picture?.destroy();
        await test._shot(`separators-super-${theme}`);
    }
    s.set_boolean('taskbar', false);
    s.set_boolean('super-themes', false);
    await sleep(900);
    check('without the theme it is a plain one again', own().every(one => one._line._dressed === undefined && !one._line.get_first_child()));
    ['super-themes', 'super-theme', 'taskbar', 'taskbar-order'].forEach(key => s.reset(key));
    ['own-separators', 'hide-mode', 'icon-zoom', 'item-spacing', 'dock-order', 'show-notes', 'show-digital-clock', 'taskbar-apps'].forEach(key => s.reset(key));
    await sleep(500);
}
