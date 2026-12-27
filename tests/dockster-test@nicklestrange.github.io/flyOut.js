// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "flyout" (extension.js): widgets dropped on each other go behind an arrow, on the dock and on the taskbar, and
// out again; the last one goes back by itself.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {find} from './displays.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';
const WIDGETS = ['show-start-menu', 'show-cpu', 'show-memory', 'show-trash', 'show-calendar'];
const w = name => `widget:show-${name}`;

export async function flyOutChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {flyOut} = dock, {preview} = dock.iconDrops;
    const mouse = hand(sleep), away = () => mouse.move(m.x + 800, m.y + 300);
    const shown = () => dock.placedItems.map(i => i.placeKey), inside = () => flyOut.widgets.map(i => i.key.slice(5)).join();
    const onto = async (from, to) => {
        await mouse.pick(from);
        await mouse.move(...mouse.middle(to), 20);
        await sleep(300);
        await mouse.move(...mouse.middle(to), 3);
        await sleep(200);
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    WIDGETS.forEach(key => s.set_boolean(key, true));
    s.set_boolean('start-menu-replaces', false);
    await away();
    await waitFor(() => dock.widgets.length === WIDGETS.length, 3000);
    await sleep(600);

    for (const bar of [false, true]) {
        const what = bar ? 'the taskbar' : 'the dock', read = () => bar ? s.get_value('taskbar-places').recursiveUnpack().filter(([, at]) => at === 'fly-out').map(([key]) => key).join()
            : s.get_strv('dock-fly-out').join();
        s.set_boolean('taskbar', bar);
        await sleep(900);
        const before = shown().join();
        check(`no arrow at first: ${what}`, !dock.contains(flyOut) && !inside());
        await onto(dock.widgetFor('show-cpu'), dock.widgetFor('show-memory'));
        await test._shot(`flyout-making-${bar}`);
        check('dragged onto another widget, it says what happens', preview.text === 'Keep both in a fly-out', preview.text);
        await mouse.drop();
        await away();
        check(`both are behind an arrow there: ${what}`, dock.contains(flyOut) && inside() === 'memory,cpu' && !shown().includes(w('cpu')) &&
            shown().indexOf('fly-out') === before.split(',').indexOf(w('memory')) - 1, `${inside()}; ${shown()}; before ${before}`);
        check('and the settings know', read() === [w('memory'), w('cpu')].join(), read());
        await onto(dock.widgetFor('show-trash'), dock.widgetFor('show-calendar'));
        check('with an arrow there, others go beside each other', preview.text !== 'Keep both in a fly-out', preview.text);
        await mouse.move(...mouse.middle(flyOut), 12);
        await sleep(300);
        await mouse.drop();
        await away();
        check('or onto the arrow', inside() === 'memory,cpu,trash' || inside().split(',').sort().join() === 'cpu,memory,trash', inside());
        await mouse.click(flyOut);
        await sleep(500);
        await test._shot(`flyout-open-${bar}`);
        const above = flyOut.widgets.every(i => i.mapped && i.get_transformed_position()[1] + i.height < dock.y);
        check('a click fans them out', flyOut.stack.isOpen && above);
        const {actor} = flyOut.stack, [, y] = actor.get_transformed_position();
        check('clear of the dock', y + actor.height <= dock.y + 12, `${y + actor.height} ${dock.y}`);
        const places = () => [actor.width, ...flyOut.widgets.map(i => Math.round(i.get_transformed_position()[0]))].join(), still = places(), moved = [];
        for (const widget of flyOut.widgets) {
            await mouse.over(widget);
            await sleep(200);
            if (places() !== still)
                moved.push(`${widget.labelText}: ${still} -> ${places()}`);
        }
        await test._shot(`flyout-title-${bar}`);
        check('nothing in it moves when its title says something longer', !moved.length, moved);
        // Out again, one by one.
        await mouse.pick(dock.widgetFor('show-trash'));
        await mouse.move(m.x + 700, m.y + 500, 8);
        await mouse.move(mouse.middle(dock.iconFor(OTHER))[0] + dock.iconSize / 2, dock.y + dock.height / 2, 20);
        await sleep(300);
        await mouse.drop();
        await away();
        check('one can be dragged out', inside().split(',').sort().join() === 'cpu,memory' && shown().includes(w('trash')), `${inside()}; ${shown()}`);
        const at = shown().indexOf('fly-out');
        await mouse.click(flyOut);
        await sleep(400);
        await mouse.pick(dock.widgetFor('show-cpu'));
        await mouse.move(m.x + 700, m.y + 500, 8);
        await mouse.move(mouse.middle(dock.iconFor(OTHER))[0] + dock.iconSize / 2, dock.y + dock.height / 2, 20);
        await sleep(300);
        await mouse.drop();
        await away();
        await sleep(500);
        await test._shot(`flyout-gone-${bar}`);
        check(`the last one goes back by itself, and the arrow is gone: ${what}`, !dock.contains(flyOut) && !inside() && !read() && shown().includes(w('memory')) && shown().includes(w('cpu')) &&
            shown().indexOf(w('memory')) === at + 1, `${shown()} ${at} ${read()}`);

        // By menu, and switched off.
        const put = async key => {
            const menu = (await waitFor(() => dock.widgetFor(key), 2000)).openMenu();
            await sleep(300);
            const list = bar ? find(menu, 'Place on the Taskbar').menu : menu;
            const item = find(list, bar ? 'In the Fly-Out' : 'Keep in the Fly-Out');
            item?.activate(Clutter.get_current_event());
            menu.close(false);
            await sleep(600);
        };
        await put('show-trash');
        check('the menu can put a first one in', inside() === 'trash' && dock.contains(flyOut), inside());
        await put('show-calendar');
        check('and more', inside().split(',').sort().join() === 'calendar,trash', inside());
        s.set_boolean('show-trash', false);
        await sleep(700);
        check('one is switched off: the other goes back too', !dock.contains(flyOut) && shown().includes(w('calendar')) && !read(), `${shown()} ${read()}`);
        s.set_boolean('show-trash', true);
        await put('show-trash');
        await put('show-cpu');
        await put('show-calendar');
        flyOut.openMenu();
        await sleep(300);
        find(flyOut.menu, 'Put All Back').activate(Clutter.get_current_event());
        await sleep(700);
        check('all can be put back at once', !dock.contains(flyOut) && !read() && dock.widgets.every(i => i.dock === dock), read());
        ['dock-order', 'taskbar-order', 'taskbar-places', 'dock-fly-out'].forEach(key => s.reset(key));
        await sleep(500);
    }
    s.set_boolean('taskbar', false);
    s.set_boolean('show-workspaces', true);
    await sleep(900);
    await onto(dock.widgetFor('show-workspaces'), dock.widgetFor('show-trash'));
    await mouse.move(...mouse.middle(dock.widgetFor('show-calendar')), 20);
    await sleep(300);
    const copy = preview._frame?.child;
    check('one that has no looks, the workspaces, shows a copy of itself where it goes', copy instanceof Clutter.Clone && copy.width > 0, `${copy}`);
    await mouse.drop();
    await away();
    s.reset('show-workspaces');
    ['dock-order', 'dock-fly-out'].forEach(key => s.reset(key));
    s.set_strv('dock-fly-out', [w('cpu'), w('memory')]);
    await sleep(900);
    for (const side of ['left', 'right', 'top']) {
        s.set_string('position', side);
        await sleep(900);
        await mouse.click(flyOut);
        await sleep(500);
        await test._shot(`flyout-${side}`);
        const [x, y] = flyOut.stack.actor.get_transformed_position(), {width} = flyOut.stack.actor;
        check(`on the ${side} it opens away from the edge`, flyOut.stack.isOpen && {left: x >= dock.x + dock.width - 12, right: x + width <= dock.x + 12, top: y >= dock.y + dock.height - 12}[side], `${x} ${y}`);
        flyOut.stack.close(false);
        await away();
    }
    s.set_boolean('locked', true);
    s.reset('position');
    await sleep(700);
    check('locked, its menu has nothing to take apart', !find(flyOut.openMenu(), 'Put All Back'));
    flyOut.menu.close(false);
    s.reset('locked');
}
