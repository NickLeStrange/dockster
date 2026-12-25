// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "top" (extension.js): the dock and the taskbar along the top edge of the screen, below GNOME's top bar.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {hand} from './desktop.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';

export async function topChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {placement} = dock;
    const mouse = hand(sleep), bar = () => Main.layoutManager.panelBox.height;
    const boxOf = actor => [...actor.get_transformed_position(), ...actor.get_transformed_size()].map(Math.round);
    const away = () => mouse.move(m.x + 1400, m.y + 700);
    const radii = () => [0, 1, 2, 3].map(c => dock.look.backdrop.bgActor.get_theme_node().get_border_radius(c));
    const workTop = () => Main.layoutManager.getWorkAreaForMonitor(dock.monitorIndex).y - m.y;
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('show-start-menu', true);
    s.set_boolean('start-menu-replaces', false);
    s.set_boolean('show-digital-clock', true);
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    win.unmaximize();
    win.move_resize_frame(false, m.x + 200, m.y + 400, 600, 400);
    await away();
    s.set_string('position', 'top');
    await sleep(900);
    await test._shot('top-floating');
    check('it floats just below the top bar, in the middle', !dock.vertical && dock.y === m.y + bar() + 6 &&
        Math.abs(dock.x + dock.width / 2 - m.x - m.width / 2) <= 1, `${dock.y} ${dock.x} ${dock.width}`);
    check('windows keep below it', workTop() === dock.y + dock.height - m.y, `${workTop()} ${dock.y + dock.height}`);
    check('all its corners are round', radii().every(r => r > 0), radii());

    s.set_boolean('floating', false);
    await sleep(600);
    await test._shot('top-flush');
    check('not floating: right against the top bar, square there and round below', dock.y === m.y + bar() &&
        radii()[0] === 0 && radii()[1] === 0 && radii()[2] > 0 && radii()[3] > 0, `${dock.y} ${radii()}`);

    // ---- What opens from it, below it ----
    const start = dock.widgetFor('show-start-menu');
    await mouse.click(start);
    await sleep(500);
    await test._shot('top-start-menu');
    const menu = () => boxOf(dock.menuManager.activeMenu.actor);
    const [ix, iy, iw, ih] = boxOf(start), open = dock.menuManager.activeMenu ? menu() : [];
    const edge = dock.edgeRect();
    check('the start menu opens below the dock, at its button', open.length && open[1] >= edge.y + edge.height && open[0] < ix + iw / 2 && open[0] + open[2] > ix + iw / 2 &&
        open[1] + open[3] <= m.y + m.height, `${open} from ${[ix, iy, iw, ih]}`);
    dock.menuManager.activeMenu?.close();
    await sleep(400);
    await mouse.click(dock.iconFor(TEST), Clutter.BUTTON_SECONDARY);
    await sleep(400);
    check('and so does an app’s menu', dock.menuManager.activeMenu && menu()[1] >= dock.y + dock.height / 2, dock.menuManager.activeMenu && menu());
    dock.menuManager.activeMenu?.close();
    await sleep(300);
    await mouse.move(...mouse.middle(dock.iconFor(TEST)));
    const preview = await waitFor(() => dock.previews.isOpen, 3000);
    await sleep(500);
    await test._shot('top-preview');
    const popup = dock.previews._popup && boxOf(dock.previews._popup);
    check('previews show below it, clear of the enlarged icon', preview && popup && popup[1] >= dock.y + dock.height, `${popup}`);
    await away();
    await sleep(700);

    // ---- The taskbar ----
    s.set_boolean('taskbar', true);
    await sleep(800);
    await test._shot('top-taskbar');
    check('as a taskbar it goes from edge to edge, below the top bar', dock.x === m.x && dock.width === m.width && dock.y === m.y + bar() && radii().every(r => r === 0),
        `${dock.x} ${dock.y} ${dock.width}`);
    await mouse.click(dock.widgetFor('show-start-menu'));
    await sleep(500);
    const corner = dock.menuManager.activeMenu ? menu() : [];
    check('its start menu opens in the corner, below the button', corner.length && corner[0] <= m.x + 60 && corner[1] >= dock.y + dock.height - 12, `${corner}`);
    dock.menuManager.activeMenu?.close();
    await sleep(300);
    s.set_string('top-bar', 'never');
    const up = await waitFor(() => dock.y === m.y, 3000);
    await sleep(500);
    await test._shot('top-taskbar-no-bar');
    check('without GNOME’s top bar it takes its place, and windows follow', up && workTop() === dock.height, `${dock.y} ${workTop()} ${dock.height}`);
    s.reset('top-bar');
    check('and makes way when that is back', await waitFor(() => dock.y === m.y + bar() && bar() > 0, 3000), `${dock.y}`);
    s.set_boolean('taskbar', false);
    s.reset('floating');
    await sleep(600);

    // ---- The overview ----
    Main.overview.show();
    await sleep(1200);
    await test._shot('top-overview');
    const search = boxOf(Main.overview.searchEntry);
    check('in the overview the search box is below it', search[1] >= dock.y + dock.height, `${search} ${dock.y + dock.height}`);
    Main.overview.hide();
    await sleep(900);

    // ---- Out of the way ----
    s.set_string('hide-mode', 'autohide');
    const strip = () => dock.mapped && !dock.autohide.shown && !dock.autohide._moving;
    const hid = await waitFor(strip, 4000);
    const [, hy, , hh] = boxOf(dock);
    await test._shot('top-hidden');
    check('hidden, only a line is left below the top bar, not on it', hid && hy >= m.y + bar() - 1 && hh <= 2, `${hy} ${hh}`);
    await mouse.move(m.x + 800, m.y + 5);
    await sleep(700);
    check('the pointer can go to the top bar without bringing it out', !dock.autohide.shown);
    dock.autohide._pressure?.emit('trigger');
    const out = await waitFor(() => dock.autohide.shown && dock.translation_y === 0 && dock.scale_y === 1, 3000);
    check('pushing against the top of the screen does', out);
    await mouse.move(...mouse.middle(dock.iconFor(TEST)));
    await sleep(1200);
    check('it stays while the pointer is on it', dock.autohide.shown);
    await away();
    check('and goes again after', await waitFor(strip, 5000));
    s.set_string('hide-mode', 'fixed');
    await sleep(700);

    // ---- Notifications keep clear of it ----
    Main.messageTray.bannerBlocked = false;
    Main.notify('Hello', 'There');
    const tray = Main.messageTray, banner = await waitFor(() => tray._notificationState === MessageTray.State.SHOWN && tray._banner, 6000);
    await sleep(300);
    const at = banner ? boxOf(banner) : [];
    await test._shot('top-notification');
    check('a notification comes below it', at[1] >= dock.y + dock.height, `${at} ${tray._notificationState}`);
    Main.messageTray.bannerBlocked = true;

    // ---- Back ----
    s.reset('position');
    await sleep(700);
    check('back at the bottom, the top is free again', dock.y > m.y + m.height / 2 && workTop() === bar() && Main.overview.searchEntry.get_parent().margin_top === 0,
        `${dock.y} ${workTop()}`);
}
