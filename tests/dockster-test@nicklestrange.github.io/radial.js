// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "radial" (extension.js): the radial dock, by hotkey, mouse and keyboard.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop', SUPER = Clutter.KEY_Super_L;

export async function radialChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {radial} = dock.docks;
    const {down, up, press} = typist(sleep), mouse = hand(sleep), K = Clutter;
    const cx = m.x + m.width / 2, cy = m.y + m.height / 2;
    const middle = item => {
        const [x, y] = item.get_transformed_position(), [w, h] = item.get_transformed_size();
        return [x + w / 2, y + h / 2];
    };
    const away = item => Math.hypot(middle(item)[0] - cx, middle(item)[1] - cy);
    const call = () => press(SUPER, K.KEY_r), there = () => waitFor(() => radial.ring?.settled && radial.ring, 4000);
    const gone = () => waitFor(() => !radial.ring && !Main.uiGroup.get_children().some(c => c.name === 'docksterRadial'), 4000);
    const titles = ring => ring.pages.map(({title}) => title).join();
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    Main.overview.hide();
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', [OTHER]);
    for (const key of ['show-digital-clock', 'show-calendar', 'show-trash', 'show-notes', 'show-start-menu', 'show-screenshot'])
        s.set_boolean(key, true);
    Main.activateWindow(win);
    await mouse.move(cx, m.y + 60);
    await waitFor(() => dock.runningIcons.length && dock.widgets.length === 6, 4000);
    await sleep(700);

    // ---- Coming, staying, going ----
    check('nothing of it at first', !radial.ring);
    s.set_int('radial-time', 1200);
    await call();
    await sleep(350);
    const early = radial.ring?.items.map(away) ?? [];
    await test._shot('radial-coming');
    let ring = await there();
    check('the hotkey brings it, out of the middle', ring && early.every(d => d < away(ring.items[0]) - 5), `${early}`);
    s.set_int('radial-time', 300);
    await sleep(300);
    ring = await there();
    check('it stays when the hotkey is let go', ring?.isOpen);
    check('it is in the middle of the screen, in a circle', ring.items.every(i => Math.abs(away(i) - away(ring.items[0])) < 3) && Math.abs(middle(ring.items[0])[0] - cx) < 2,
        `${ring.items.map(i => away(i).toFixed(0))}`);
    check('pinned apps, open ones and widgets, each a page', titles(ring) === 'Pinned,Open,Widgets', titles(ring));
    check('first the pinned one', ring.items.length === 1 && ring.items[0].key === OTHER);
    await press(K.KEY_Escape);
    check('Escape closes it', await gone());
    await call();
    await there();
    await call();
    check('and so does the hotkey', await gone());

    // ---- Pages ----
    await call();
    ring = await there();
    await mouse.click(ring.arrows[1]);
    await waitFor(() => ring.settled, 2000);
    check('the arrow on the right goes on', ring.page === 1 && ring.items[0].key === TEST, `${ring.page} ${ring.items[0]?.key}`);
    await test._shot('radial-open-apps');
    await press(K.KEY_Right);
    await waitFor(() => ring.settled, 2000);
    check('so does the right arrow key, to the widgets', ring.page === 2 && ring.items.some(i => i.placeKey === 'widget:show-calendar') && ring.items.length === 7, `${ring.items.map(i => i.placeKey)}`);
    check('icons keep apart', ring.items.every((a, i) => ring.items.every((b, j) => i === j || Math.hypot(middle(a)[0] - middle(b)[0], middle(a)[1] - middle(b)[1]) > 60)));
    const calendar = ring.items.find(i => i.placeKey === 'widget:show-calendar'), before = calendar.get_transformed_size()[0];
    await mouse.move(...middle(calendar));
    await sleep(500);
    check('what the pointer is on is larger', calendar.get_transformed_size()[0] > before * 1.2, `${before} ${calendar.get_transformed_size()[0]}`);
    await test._shot('radial-widgets-zoomed');
    await mouse.move(cx, cy);
    await sleep(500);
    check('and goes back', Math.abs(calendar.get_transformed_size()[0] - before) < 1.5, `${before} ${calendar.get_transformed_size()[0]}`);
    await mouse.click(ring.arrows[0]);
    await waitFor(() => ring.settled, 2000);
    check('the left arrow goes back', ring.page === 1);
    await mouse.move(m.x + 30, cy);
    await mouse.button('PRESSED');
    await mouse.button('RELEASED');
    check('a click beside it closes it', await gone());

    // ---- Using it ----
    win.minimize();
    await sleep(700);
    await call();
    ring = await there();
    await mouse.click(ring.arrows[1]);
    await waitFor(() => ring.settled, 2000);
    await mouse.click(ring.items[0]);
    check('a click on an open app brings its window, and the ring goes', await gone() && !win.minimized && global.display.focus_window === win, `${win.minimized}`);
    await call();
    ring = await there();
    await mouse.click(ring.items[0], Clutter.BUTTON_SECONDARY);
    await sleep(500);
    check('a right click opens the menu, and the ring stays', radial.ring === ring && ring.menuManager.activeMenu?.isOpen);
    await test._shot('radial-menu');
    await press(K.KEY_Escape);
    await sleep(400);
    check('Escape first closes just the menu', radial.ring === ring && !ring.menuManager.activeMenu);
    s.set_boolean('show-notes', false);
    await sleep(500);
    check('what is taken off the dock goes from the ring too', radial.ring === ring && !dock.order.includes('widget:show-notes'));
    await press(K.KEY_Down);
    check('the keyboard goes round it', global.stage.key_focus === ring.items[0]);
    await press(K.KEY_Page_Up);
    await waitFor(() => ring.settled, 2000);
    check('before the first page comes the last', ring.page === 2 && ring.items.length === 6, `${ring.page} ${ring.items.length}`);
    await mouse.click(ring.items.find(i => i.placeKey === 'widget:show-start-menu'));
    await sleep(700);
    check('a widget opens beside its icon', ring.menuManager.activeMenu?.isOpen && radial.ring === ring);
    await test._shot('radial-widget-open');
    await press(K.KEY_Escape);
    await sleep(300);
    await press(K.KEY_Escape);
    await gone();

    // ---- Held down ----
    s.set_boolean('radial-hold', true);
    await down(SUPER);
    await press(K.KEY_r);
    ring = await there();
    await sleep(400);
    check('while the hotkey is held it stays', ring && radial.ring === ring);
    await up(SUPER);
    check('and goes when that is let go', await gone());
    check('without the overview', !Main.overview.visible);
    s.reset('radial-hold');

    // ---- Badges, zoom off, a light dock, more than fit on a page ----
    const app = dock.runningIcons[0].app, marked = dock.docks.notices.countFor.bind(dock.docks.notices);
    dock.docks.notices.countFor = a => a === app ? 3 : marked(a);
    s.set_boolean('icon-zoom', false);
    s.set_string('dock-colour', '#f4f4f4');
    s.set_int('radial-items', 4);
    await sleep(300);
    await call();
    ring = await there();
    check('widgets that don’t fit get another page', titles(ring) === 'Pinned,Open,Widgets,Widgets', titles(ring));
    ring.turn(1);
    await waitFor(() => ring.settled, 2000);
    await mouse.move(...middle(ring.items[0]));
    await sleep(400);
    check('without the zoom, it is lit instead', ring.items[0].hover && Math.abs(ring.items[0].scale_x - 1) < 0.001 && ring.items[0].get_theme_node().get_background_color().alpha > 0);
    check('notifications are counted there too', ring.items[0].frame.badges.visible !== false && ring.items[0].frame.badges.get_children().some(b => b.visible));
    await test._shot('radial-light');
    await press(K.KEY_Escape);
    await gone();
    delete dock.docks.notices.countFor;
    ['icon-zoom', 'dock-colour', 'radial-items'].forEach(key => s.reset(key));

    // ---- Each animation ----
    s.set_int('radial-time', 900);
    for (const name of ['vacuum', 'grow', 'whirl', 'fan', 'pop']) {
        s.set_string('radial-animation', name);
        await call();
        ring = radial.ring;
        ring?.turn(-1);
        const opened = await there();
        await press(K.KEY_Escape);
        await sleep(400);
        await test._shot(`radial-going-${name}`);
        check(`it comes and goes: ${name}`, opened && await gone());
    }
    ['radial-animation', 'radial-time'].forEach(key => s.reset(key));
    St.Settings.get().inhibit_animations();
    await call();
    check('without animations it is there at once', radial.ring?.settled);
    await press(K.KEY_Escape);
    check('and gone at once', await waitFor(() => !Main.uiGroup.get_children().some(c => c.name === 'docksterRadial'), 300));
    St.Settings.get().uninhibit_animations();

    // ---- Over a full screen; and instead of the dock ----
    win.make_fullscreen();
    await sleep(700);
    await call();
    ring = await there();
    check('it shows over a full-screen window', ring?.visible && ring.mapped);
    await press(K.KEY_Escape);
    await gone();
    win.unmake_fullscreen();
    await mouse.move(cx, cy);
    s.set_boolean('radial-only', true);
    await waitFor(() => !dock.autohide.shown, 2000);
    check('the normal dock can stay away', !dock.autohide.shown);
    await call();
    check('while the ring still comes', await there());
    await press(K.KEY_Escape);
    await gone();
    s.set_boolean('radial-only', false);
    check('and comes back', await waitFor(() => dock.autohide.shown, 2000));
    check('nothing is left over', !Main.uiGroup.get_children().some(c => c.name === 'docksterRadial'));
}
