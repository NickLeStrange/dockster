// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "notices" (extension.js): an app's notifications over its icon, and the bell with all of them.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {hand} from './desktop.js';

export async function noticeChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks} = dock, {notices} = docks;
    const act = name => Gio.DBus.session.call('io.github.dockster.Test', '/io/github/dockster/Test', 'org.gtk.Actions', 'Activate',
        new GLib.Variant('(sava{sv})', [name, [], {}]), null, 0, 5000, null, null);
    const mouse = hand(sleep), icon = () => dock.icons.find(i => i.app.get_windows().includes(win));
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_int('hover-delay', 50);
    s.set_int('preview-delay', 50);
    await sleep(500);
    notices.list().forEach(notification => notification.destroy()); // GNOME's own, about this test's session
    for (let i = 1; i <= 6; i++) {
        act('notify');
        await waitFor(() => notices.list().length === i, 3000);
    }

    // ---- Over the app's icon ----
    await mouse.over(icon());
    const list = await waitFor(() => dock.previews.noticeList, 3000);
    await sleep(500);
    await test._shot('notices-hover');
    const titles = list?.rows.map(r => r.open.accessible_name);
    check('pointing at an app lists its notifications, the newest first', titles?.[0] === 'Open: Message 6' && titles.length === 6, titles);
    const popup = dock.previews._popup, [, py] = popup.get_transformed_position(), [, ph] = popup.get_transformed_size();
    check('it fits the screen', py >= dock.monitor.y && py + ph <= icon().get_transformed_position()[1] + 2, `${py} ${ph}`);
    await mouse.click(list.rows[0].remove);
    check('a cross clears one, and the list stays', notices.list().length === 5 && dock.previews.noticeList === list && list.rows.length === 5, `${notices.list().length}`);
    win.minimize();
    await sleep(700);
    await mouse.over(icon());
    await sleep(700);
    const again = await waitFor(() => dock.previews.noticeList, 3000);
    await mouse.click(again.rows[0].open);
    await sleep(1000);
    await test._shot('notices-opened');
    const opened = await waitFor(() => global.display.focus_window === win && !win.minimized, 3000);
    check('a click opens it: its app comes to the front, and it is gone from the list', opened && notices.list().length === 4, `${opened} ${notices.list().length} ${win.minimized} ${global.display.focus_window?.get_title()}`);
    await mouse.move(800, 300);
    await sleep(700);
    s.set_boolean('show-notices', false);
    dock.previews.open(icon());
    const none = dock.previews.noticeList;
    s.reset('show-notices');
    dock.previews.close();
    s.set_boolean('show-previews', false);
    s.set_boolean('show-labels', false);
    const kind = dock.previews.open(icon());
    await sleep(300);
    await test._shot('notices-alone');
    check('it can be switched off; or be all there is', !none && dock.previews.noticeList?.rows.length === 4, kind);
    await mouse.over(dock.previews.noticeList._clear);
    await mouse.click(dock.previews.noticeList._clear);
    check('Clear All clears them, and nothing is left over the icon', !notices.list().length && !dock.previews.isOpen, `${notices.list().length}`);
    s.reset('show-previews');
    s.reset('show-labels');

    // ---- The bell ----
    s.set_boolean('show-notifications', true);
    const bell = await waitFor(() => dock.widgetFor('show-notifications'), 3000);
    await sleep(500);
    const badge = () => bell.frame.badges.get_children().length;
    check('the bell has no number without any', badge() === 0 && bell.labelText === 'No notifications', bell.labelText);
    act('notify');
    await waitFor(() => notices.list().length === 1, 3000);
    // One of something that isn't an app
    const source = new MessageTray.Source({title: 'Software Updates', iconName: 'software-update-available-symbolic'});
    Main.messageTray.add(source);
    let clicked = false;
    const notice = new MessageTray.Notification({source, title: 'Updates are ready', body: 'Restart to <b>install</b> them.', useBodyMarkup: true});
    notice.connect('activated', () => (clicked = true));
    source.addNotification(notice);
    await sleep(500);
    await mouse.click(bell);
    await sleep(500);
    await test._shot('notices-bell');
    const {bubble} = bell;
    check('it counts and lists those of all', badge() === 1 && bubble.isOpen && bubble.list.rows.length === 2 && bell.labelText === '2 notifications',
        `${badge()} ${bubble.list?.rows.length} ${bell.labelText}`);
    // Pointed at, one lights up once, and nothing in the list moves.
    const row = bubble.list.rows[1].open, looks = new Set(), lights = [], everything = a => [a, ...a.get_children().flatMap(everything)];
    const id = global.stage.connect('after-paint', () => {
        looks.add(everything(bubble.box).map(a => [...a.get_transformed_position(), a.width, a.height, a.opacity].join()).join(';'));
        if (lights.at(-1) !== row.hover)
            lights.push(row.hover);
    });
    await mouse.over(row);
    await sleep(800);
    global.stage.disconnect(id);
    check('one pointed at lights up, and nothing flickers', looks.size === 1 && lights.length <= 2 && lights.at(-1) === true, `${looks.size} ${lights}`);
    await mouse.click(bubble.quiet);
    const quiet = !new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'}).get_boolean('show-banners');
    await mouse.click(bubble.quiet);
    check('Do Not Disturb is there', quiet && !bell.isQuiet);
    await mouse.click(bubble.list.rows[0].open);
    check('a click opens one that isn’t an app’s', clicked && !bubble.isOpen && notices.list().length === 1, `${clicked} ${notices.list().length}`);
    bell.activate();
    await sleep(400);
    await mouse.click(bubble.list.rows[0].remove);
    await sleep(300);
    await test._shot('notices-none');
    check('with none left it says so', bubble.isOpen && bubble._none.visible && !bubble.list.visible);
    bubble.close(false);
}
