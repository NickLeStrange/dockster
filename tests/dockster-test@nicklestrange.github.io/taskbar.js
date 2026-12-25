// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "taskbar" (extension.js): the dock as a taskbar for good, its three areas, rearranging them with a mouse, and
// the widgets behind its arrow.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {find, items} from './displays.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';
const WIDGETS = ['show-start-menu', 'show-workspaces', 'show-cpu', 'show-notifications', 'show-tray', 'show-digital-clock', 'show-calendar'];
const w = name => `widget:show-${name}`;

export async function taskbarChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {flyOut, placement} = dock;
    const mouse = hand(sleep), areas = () => placement.areas.map(list => list.map(i => i.placeKey).filter(Boolean));
    const away = () => mouse.move(m.x + 800, m.y + 300);
    const middleOf = list => {
        const [first, last] = [list[0], list.at(-1)], [x] = first.get_transformed_position();
        return (x + last.get_transformed_position()[0] + last.get_transformed_size()[0]) / 2;
    };
    const quietly = async change => {
        change();
        await sleep(700);
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    WIDGETS.forEach(key => s.set_boolean(key, true));
    s.set_boolean('start-menu-replaces', false);
    await away();
    await waitFor(() => dock.icons.length === 2 && dock.widgets.length === WIDGETS.length, 3000);
    await sleep(600);
    const before = [dock.arrangement.order.join(), dock.width];

    // ---- What it is like ----
    await quietly(() => s.set_boolean('taskbar', true));
    await test._shot('taskbar');
    check('it goes from edge to edge, against the edge', dock.x === m.x && dock.width === m.width && dock.y + dock.height === m.y + m.height, [dock.x, dock.width, dock.y, dock.height]);
    const usual = [[w('start-menu'), 'show-apps', TEST, OTHER], [], [w('cpu'), w('workspaces'), w('notifications'), w('tray'), w('digital-clock'), w('calendar'), 'show-desktop']];
    check('start menu and apps are on the left; workspaces, bell, tray, clock on the right', JSON.stringify(areas()) === JSON.stringify(usual), JSON.stringify(areas()));
    const [left, , right] = placement.areas, end = right.at(-1);
    check('right up to both ends', left[0].get_transformed_position()[0] - m.x <= 8 && m.x + m.width - end.get_transformed_position()[0] - end.width <= 8);
    const area = Main.layoutManager.getWorkAreaForMonitor(dock.monitorIndex);
    check('windows keep off all of it', area.y + area.height === dock.y, `${area.y + area.height} ${dock.y}`);
    check('open apps stand on a tile, the one in use on a brighter one', dock.iconFor(TEST).tile && dock.iconFor(OTHER).tile &&
        dock.iconFor(TEST).tile._shown !== dock.iconFor(OTHER).tile._shown, dock.iconFor(TEST).tile?._shown);
    Main.overview.show();
    await sleep(900);
    check('it stays one in the overview', placement.taskbarProgress === 1 && dock.width === m.width);
    await test._shot('taskbar-overview');
    Main.overview.hide();
    await sleep(900);

    await quietly(() => s.set_string('taskbar-apps', 'centre'));
    await test._shot('taskbar-centre');
    const centred = () => Math.abs(middleOf(placement.areas[1]) - m.x - m.width / 2);
    check('the apps can be in the middle of the screen, whatever is on either side', areas()[1].join() === [TEST, OTHER].join() && centred() <= 1, centred());
    await quietly(() => s.set_string('taskbar-start', 'centre'));
    await test._shot('taskbar-all-centre');
    check('and the start menu beside them', areas()[0].length === 0 && areas()[1][0] === w('start-menu') && centred() <= 1, `${JSON.stringify(areas())} ${centred()}`);
    s.reset('taskbar-start');

    // ---- The same clicks ----
    await sleep(600);
    win.minimize();
    await sleep(800);
    await mouse.click(dock.iconFor(TEST));
    await sleep(600);
    check('a click opens a window', !win.minimized);
    await mouse.click(dock.widgetFor('show-start-menu'));
    const start = dock.widgetFor('show-start-menu');
    await sleep(300);
    await test._shot('taskbar-start');
    check('a click on the start menu opens it', Boolean(dock.menuManager.activeMenu), start?.placeKey);
    dock.menuManager.activeMenu?.close(false);
    await sleep(300);

    // ---- Rearranging ----
    await away();
    await mouse.pick(dock.widgetFor('show-cpu'));
    const shiftOf = item => Math.round(item.get_transition('translation-x')?.interval.final ?? item.translation_x);
    await mouse.move(m.x + 420, dock.y + dock.height / 2, 20);
    await sleep(300);
    await test._shot('taskbar-dragging');
    const {target} = dock.iconDrops.preview;
    check('dragged into the empty space, it goes to the nearest area', target?.area === 'left' && target.before === TEST, JSON.stringify(target));
    check('what is between it and the clock closes up; the rest stays', shiftOf(dock.widgetFor('show-calendar')) === 0 && shiftOf(dock.widgetFor('show-start-menu')) === 0 && shiftOf(dock.iconFor(TEST)) === 0,
        [shiftOf(dock.widgetFor('show-calendar')), shiftOf(dock.iconFor(TEST))]);
    await mouse.drop();
    check('there it stays', areas()[0].join() === [w('start-menu'), 'show-apps', w('cpu')].join() && !areas()[2].includes(w('cpu')), JSON.stringify(areas()));
    await mouse.pick(dock.widgetFor('show-digital-clock'));
    const tray = dock.widgetFor('show-tray');
    await mouse.move(tray.get_transformed_position()[0] + 4, dock.y + dock.height / 2, 20);
    await sleep(200);
    await mouse.drop();
    check('within an area too', areas()[2].join() === [w('workspaces'), w('notifications'), w('digital-clock'), w('tray'), w('calendar'), 'show-desktop'].join(), JSON.stringify(areas()));
    await mouse.pick(dock.iconFor(OTHER));
    await mouse.move(...mouse.middle(end), 20);
    await mouse.move(m.x + m.width - 3, dock.y + dock.height / 2, 6);
    await sleep(200);
    await mouse.drop();
    check('and an app, up to the far end', areas()[2].at(-1) === OTHER && areas()[1].join() === TEST, JSON.stringify(areas()));
    await away();
    await test._shot('taskbar-rearranged');
    const own = JSON.stringify(areas());
    await quietly(() => s.set_boolean('taskbar', false));
    check('as a dock again it has its own order and size', dock.arrangement.order.join() === before[0] && Math.abs(dock.width - before[1]) <= 2 && !placement.isTaskbar, `${dock.arrangement.order} ${dock.width} ${before}`);
    await quietly(() => s.set_boolean('taskbar', true));
    check('and the taskbar keeps its', JSON.stringify(areas()) === own, JSON.stringify(areas()));
    s.reset('taskbar-order');
    await quietly(() => s.reset('taskbar-places'));
    s.reset('taskbar-apps');
    await sleep(600);

    // ---- The fly-out ----
    check('no arrow while nothing is behind it', !dock.contains(flyOut));
    const cpu = dock.widgetFor('show-cpu'), menu = cpu.openMenu();
    await sleep(300);
    const list = items(menu).find(i => i.label?.text === 'Place on the Taskbar');
    list.menu.open(false);
    await sleep(300);
    await test._shot('taskbar-places-menu');
    check('the menu says where it is', list.menu._getMenuItems().map(i => i.label.text).join() === 'Left,Middle,Right,In the Fly-Out', list.menu._getMenuItems().map(i => i.label.text));
    find(list.menu, 'In the Fly-Out').activate(Clutter.get_current_event());
    await waitFor(() => dock.contains(flyOut), 2000);
    await sleep(500);
    check('one can be put behind an arrow', flyOut.widgets.map(i => i.key).join() === 'show-cpu' && areas()[2].join() === [w('workspaces'), 'fly-out', w('notifications'), w('tray'), w('digital-clock'), w('calendar'), 'show-desktop'].join(),
        JSON.stringify(areas()));
    for (const key of ['show-notifications', 'show-digital-clock']) {
        await mouse.pick(dock.widgetFor(key));
        await mouse.move(...mouse.middle(flyOut), 20);
        await sleep(250);
        if (key === 'show-notifications') {
            await test._shot('taskbar-onto-arrow');
            check('or dropped on it', dock.iconDrops.preview.text === 'Keep it in the fly-out', dock.iconDrops.preview.text);
        }
        await mouse.drop();
        await away();
    }
    check('with others', flyOut.widgets.map(i => i.key).join() === 'show-cpu,show-notifications,show-digital-clock', flyOut.widgets.map(i => i.key));
    s.set_boolean('show-workspaces', true);
    dock.arrangement.setArea(w('workspaces'), 'fly-out');
    dock.arrangement.setArea(w('tray'), 'fly-out');
    await sleep(600);
    await mouse.click(flyOut);
    await sleep(500);
    await test._shot('taskbar-fly-out');
    const inside = () => flyOut.widgets.every(i => i.mapped && i.get_transformed_position()[1] > m.y && i.get_transformed_position()[1] + i.height < dock.y);
    check('a click on it fans them out above the taskbar', flyOut.stack.isOpen && flyOut.widgets.length === 5 && inside());
    await mouse.over(dock.widgetFor('show-cpu'));
    check('the title says what the one under the pointer shows', flyOut.stack._title.text === dock.widgetFor('show-cpu').labelText.split('\n').join(' · '), flyOut.stack._title.text);
    const clock = dock.widgetFor('show-digital-clock');
    await mouse.click(clock);
    await sleep(500);
    await test._shot('taskbar-fly-out-clock');
    const [ax] = mouse.middle(flyOut), [bx] = clock.bubble?.actor.get_transformed_position() ?? [0];
    check('a click does what it does on the dock, over the arrow', clock.bubble?.isOpen && !flyOut.stack.isOpen && bx < ax && bx + clock.bubble.actor.width > ax, `${bx} ${ax}`);
    clock.bubble.close(false);
    await sleep(300);
    await mouse.click(flyOut);
    await sleep(400);
    await mouse.click(dock.widgetFor('show-notifications'), Clutter.BUTTON_SECONDARY);
    await sleep(400);
    await test._shot('taskbar-fly-out-menu');
    const labels = items(dock.widgetFor('show-notifications').menu).map(i => i.label?.text);
    check('a right click opens its menu', dock.widgetFor('show-notifications').menu.isOpen && labels.includes('Do Not Disturb') && labels.includes('Place on the Taskbar'), labels);
    dock.widgetFor('show-notifications').menu.close(false);
    await sleep(300);
    await mouse.click(flyOut);
    await sleep(400);
    await mouse.click(dock.widgetFor('show-tray'));
    await sleep(500);
    await test._shot('taskbar-fly-out-tray');
    const quick = Main.panel.statusArea.quickSettings.menu;
    check('GNOME’s system menu opens over the arrow too', quick.isOpen);
    quick.close(false);
    await sleep(400);
    await mouse.click(flyOut);
    await sleep(400);
    await mouse.pick(dock.widgetFor('show-cpu'));
    await mouse.move(m.x + 700, m.y + 700, 8);
    await mouse.move(m.x + m.width / 2, dock.y + dock.height / 2, 20);
    await sleep(300);
    await test._shot('taskbar-out-again');
    check('one can be dragged out, also to the empty middle', dock.iconDrops.preview.target?.area === 'centre' && dock.iconDrops.preview.text === 'Take it out of the fly-out',
        `${JSON.stringify(dock.iconDrops.preview.target)} ${dock.iconDrops.preview.text}`);
    await mouse.drop();
    check('and is there then', areas()[1].join() === w('cpu') && dock.widgetFor('show-cpu').dock === dock && centred() <= 1, `${JSON.stringify(areas())} ${centred()}`);
    await away();
    flyOut.openMenu();
    await sleep(200);
    find(flyOut.menu, 'Put All Back on the Taskbar').activate(Clutter.get_current_event());
    await sleep(700);
    check('all can be put back at once', !dock.contains(flyOut) && !flyOut.widgets.length && dock.widgets.every(i => i.dock === dock));
    dock.arrangement.setArea(w('cpu'), 'fly-out');
    await sleep(500);
    await quietly(() => s.set_boolean('taskbar', false));
    check('a dock has a fly-out of its own: they are on it', !dock.contains(flyOut) && dock.contains(dock.widgetFor('show-cpu')) && dock.widgetFor('show-cpu').dock === dock);
    s.reset('taskbar-places');
    await quietly(() => s.set_boolean('taskbar', true));

    // ---- Every px on the way ----
    const {preview} = dock.iconDrops, clockItem = dock.widgetFor('show-digital-clock'), order = [], y = dock.y + dock.height / 2;
    s.set_string('drag-off', 'nothing');
    await mouse.pick(clockItem);
    for (let x = Math.round(mouse.middle(clockItem)[0]); x > dock.widgetFor('show-cpu').get_transformed_position()[0]; x--) {
        await mouse.move(x, y, 1);
        if (preview._index !== null) // it has left its own place
            order.push(preview._index);
    }
    check('dragged along, its place never jumps back and forth', order.length > 100 && order.every((at, i) => !i || at <= order[i - 1] && at >= order[i - 1] - 1), order.join());
    await mouse.move(m.x + 800, m.y + 300, 5);
    await mouse.drop();
    s.reset('drag-off');
    await sleep(600);

    // ---- Zoom ----
    s.set_boolean('icon-zoom', true);
    await sleep(500);
    const edges = [], under = [];
    for (const item of [dock.widgetFor('show-start-menu'), dock.iconFor(OTHER), dock.widgetFor('show-calendar')]) {
        await mouse.over(item);
        await sleep(400);
        const all = [...placement.areas[0], ...placement.areas[2]].filter(i => i.setZoom);
        const xs = all.flatMap(i => [i.get_transformed_position()[0], i.get_transformed_position()[0] + i.get_transformed_size()[0]]);
        edges.push(Math.min(...xs) >= m.x && Math.max(...xs) <= m.x + m.width);
        under.push(item.hover && item.scale_x > 1.3);
        await test._shot(`taskbar-zoom-${under.length}`);
    }
    check('zoomed icons stay on the screen, and under the pointer', edges.every(Boolean) && under.every(Boolean), `${edges} ${under}`);
    await away();
    await sleep(600);
    check('and go back', dock.zoomItems.every(i => i.scale_x === 1 && !i.translation_x));
    s.set_boolean('icon-zoom', false);

    // ---- On a side ----
    for (const side of ['left', 'right']) {
        s.set_string('position', side);
        await sleep(900);
        await test._shot(`taskbar-${side}`);
        const top = Main.layoutManager.panelBox.height;
        check(`on the ${side} it runs from the top bar to the bottom`, dock.y === m.y + top && dock.height === m.height - top && (side === 'left' ? dock.x === m.x : dock.x + dock.width === m.x + m.width) &&
            areas()[0][0] === w('start-menu') && areas()[2].at(-1) === 'show-desktop', [dock.x, dock.y, dock.width, dock.height]);
    }
    s.reset('position');
    await quietly(() => s.reset('taskbar'));
    check('switched off, it is a dock', !placement.isTaskbar && dock.width < m.width);
    dock.dockMenu.openAt(m.x + 700, dock.y + 4);
    await sleep(200);
    find(dock.dockMenu, 'Turn into a Taskbar').activate(Clutter.get_current_event());
    await sleep(700);
    check('its own menu turns it into one as well', dock.isTaskbar && dock.width === m.width);
    s.reset('taskbar');
    await sleep(500);
}
