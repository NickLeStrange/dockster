// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "stacks" (extension.js): an app with several windows as a stack, its looks, spreading it out with a mouse, and
// an icon for each window.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {items} from './displays.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';

export async function stackChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {windowIcons, previews} = dock;
    const another = async (id = 'Test') => {
        const count = global.get_window_actors().length;
        Gio.DBus.session.call(`io.github.dockster.${id}`, `/io/github/dockster/${id}`, 'org.gtk.Actions', 'Activate',
            new GLib.Variant('(sava{sv})', ['another', [], {}]), null, 0, 5000, null, null);
        await waitFor(() => global.get_window_actors().length > count, 5000);
        await sleep(400);
    };
    const mouse = hand(sleep), icon = () => dock.iconFor(TEST), family = () => dock.windowIcons.familyOf(icon());
    const titles = () => family().map(i => i.windows[0].get_title());
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    await mouse.move(m.x + 800, m.y + 300);
    await waitFor(() => dock.icons.length === 2, 3000);
    await sleep(500);

    // ---- One icon for all ----
    check('with one window it is an ordinary icon', icon().stackCount === 1 && icon()._shownLook === 'plain');
    await another();
    const two = icon()._shownLook;
    await another();
    await another();
    check('more windows make it a stack', two.startsWith('staggered 2') && icon().stackCount === 4 && icon().windows.length === 4 && dock.icons.length === 2 &&
        !windowIcons.all.length, `${two}, ${icon()._shownLook}, ${dock.icons.length}`);
    const size = [icon().width, icon().height].join(), outside = [];
    for (const look of ['staggered', 'fanned', 'cards', 'grid', 'plain']) {
        s.set_string('stack-look', look);
        await sleep(300);
        await test._shot(`stack-${look}`);
        if ([icon().width, icon().height].join() !== size)
            outside.push(`${look}: ${icon().width},${icon().height}`);
    }
    check('five looks, all as large as an icon', !outside.length, outside.join('; ') || size);
    s.reset('stack-look');

    // ---- Resting on it ----
    s.set_int('hover-delay', 100);
    s.set_int('stack-spread-delay', 800);
    await sleep(300);
    await mouse.over(icon());
    await waitFor(() => previews.isOpen, 3000);
    const cards = () => [...previews._cards.keys()];
    check('resting on it shows all its windows, also of the app in use', cards().length === 4 && global.display.focus_window && icon().windows.includes(global.display.focus_window),
        cards().length);
    check('it stays a stack at first', !windowIcons.all.length);
    await waitFor(() => windowIcons.isSpread(icon().app), 3000);
    await sleep(80);
    const early = windowIcons.all[0]?.width;
    await sleep(700);
    await test._shot('stack-spread');
    check('later it spreads out, moving there', family().length === 4 && early < windowIcons.all[0].width, `${early} of ${windowIcons.all[0]?.width}`);
    check('in the order of the previews', titles().join() === cards().map(w => w.get_title()).join(), titles());
    const middles = [family(), cards().map(w => previews._cards.get(w))].map(list => {
        const xs = list.map(a => mouse.middle(a)[0]);
        return (xs[0] + xs.at(-1)) / 2;
    });
    check('and the previews are over them', previews.isOpen && Math.abs(middles[0] - middles[1]) < 12, middles);
    const third = family()[2], window = third.windows[0];
    await mouse.over(third);
    check('pointing at one marks its preview, and nothing folds up', previews.isOpen && family().length === 4 &&
        previews._cards.get(window).has_style_class_name('dockster-preview-chosen') && third.has_style_class_name('dockster-item-chosen'));
    await mouse.move(...mouse.middle(previews._cards.get(cards()[1])));
    await sleep(300);
    check('and the other way round', previews.isOpen && family()[1].has_style_class_name('dockster-item-chosen') && !third.has_style_class_name('dockster-item-chosen'));
    await test._shot('stack-marked');
    await mouse.click(family()[2]);
    check('a click on one goes to that window', global.display.focus_window === window, global.display.focus_window?.get_title());
    await waitFor(() => !windowIcons.all.length, 4000);
    check('then it is a stack again', dock.icons.length === 2 && !windowIcons.all.length && icon().stackCount === 4 && icon().width > 10);

    await mouse.move(m.x + 800, m.y + 300);
    await sleep(600);
    await mouse.over(icon());
    await waitFor(() => windowIcons.isSpread(icon().app), 4000);
    await sleep(500);
    const closing = family()[3].windows[0];
    closing.delete(global.get_current_time());
    await waitFor(() => family().length === 3, 4000);
    await sleep(300);
    check('a window closed meanwhile takes its icon with it', family().length === 3 && !titles().includes(closing.get_title()), titles());
    await mouse.move(m.x + 800, m.y + 300);
    const folded = await waitFor(() => !windowIcons.all.length, 4000);
    check('moving away folds it up', folded && !previews.isOpen);

    // ---- The ways it can split ----
    const lost = [], {app} = icon(), atRest = ({frame, opacity}) => opacity === 255 && [frame.translation_x, frame.translation_y, frame.rotation_angle_z,
        frame.scale_x - 1, frame.scale_y - 1].every(v => Math.abs(v) < 1e-6);
    for (const effect of s.settings_schema.get_key('stack-spread-effect').get_range().recursiveUnpack()[1]) {
        s.set_string('stack-spread-effect', effect);
        windowIcons.spread(app, [...icon().windows]);
        await sleep(250);
        await test._shot(`stack-split-${effect}`);
        await sleep(1000);
        const own = icon().width;
        if (family().length !== 3 || !windowIcons.all.every(i => atRest(i) && i.width === own))
            lost.push(`${effect}: ${windowIcons.all.map(i => `${i.width} ${atRest(i)}`)}`);
        windowIcons.gather();
        await sleep(100);
        if (!await waitFor(() => !windowIcons.all.length, 2500))
            lost.push(`${effect} doesn't fold up`);
        windowIcons.spread(app, [...icon().windows]);
        await sleep(120);
        windowIcons.gather(); // half way
        if (!await waitFor(() => !windowIcons.all.length && !windowIcons._timeline, 2500))
            lost.push(`${effect} doesn't turn back`);
    }
    check('it can split in many ways, and always becomes a stack again', !lost.length, lost);
    s.reset('stack-spread-effect');

    s.set_boolean('stack-spread', false);
    await mouse.over(icon());
    await waitFor(() => previews.isOpen, 3000);
    await sleep(1500);
    check('it doesn’t spread out if not wanted', previews.isOpen && !windowIcons.all.length);
    s.reset('stack-spread');
    await mouse.move(m.x + 800, m.y + 300);
    await sleep(800);

    // ---- An icon for each ----
    s.set_boolean('stack-windows', false);
    await sleep(600);
    await test._shot('stack-off');
    const order = family().map(i => i.windows[0].get_stable_sequence());
    check('without stacks each window has an icon, in the order they were opened', family().length === 3 && icon()._shownLook === 'plain' &&
        order.join() === [...order].sort((a, b) => a - b).join(), order);
    const last = family()[2], [shown] = last.windows;
    shown.minimize();
    await sleep(900);
    const target = dock.docks.minimizeEffect.target(shown);
    check('a window goes into its own icon', target?.icon === last);
    await mouse.click(last);
    await sleep(700);
    check('and comes back from it', !shown.minimized && global.display.focus_window === shown);
    await mouse.click(last);
    await sleep(700);
    check('a click on it puts only that window away', shown.minimized && family().slice(0, 2).every(i => !i.windows[0].minimized));
    const menu = last.openMenu();
    await sleep(300);
    const labels = items(menu).map(i => i.label?.text).filter(Boolean);
    await test._shot('stack-window-menu');
    check('its menu can close just that one, or all', labels.includes('Close This Window') && labels.includes('Quit 3 Windows'), labels);
    items(menu).find(i => i.label?.text === 'Close This Window').activate(Clutter.get_current_event());
    await waitFor(() => family().length === 2, 4000);
    check('and does', family().length === 2 && icon().windows.length === 1);
    await another();
    check('a new window gets an icon at once', family().length === 3);
    // What is dropped among them goes after them all.
    await mouse.over(dock.showApps);
    await mouse.button('PRESSED');
    await mouse.move(m.x + m.width / 2, dock.y + dock.height / 2 - 60);
    await mouse.move(...mouse.middle(family()[1]), 20);
    await sleep(500);
    await test._shot('stack-off-drag');
    const {target: place} = dock.iconDrops.preview;
    await mouse.button('RELEASED');
    await sleep(800);
    const row = dock.zoomItems.filter(i => i.placeKey || i.window).map(i => i.window ? 'window' : i.placeKey);
    check('something dropped among them goes after them, not between', place?.before === OTHER && row.join() === [TEST, 'window', 'window', 'show-apps', OTHER].join(),
        `${JSON.stringify(place)}; ${row}`);
    await mouse.move(m.x + 800, m.y + 300);
    for (const position of ['left', 'bottom']) {
        s.set_string('position', position);
        await sleep(600);
        await test._shot(`stack-off-${position}`);
    }
    s.reset('stack-windows');
    await sleep(500);
    check('switched on again they are one', !windowIcons.all.length && icon().stackCount === 3);

    // ---- On a side, and many of them ----
    s.set_string('position', 'left');
    await sleep(700);
    await mouse.move(m.x + 800, m.y + 300);
    await mouse.over(icon());
    await waitFor(() => windowIcons.isSpread(icon().app), 4000);
    await sleep(600);
    await test._shot('stack-spread-left');
    const ys = family().map(i => mouse.middle(i)[1]);
    check('on a side it spreads downwards', ys.length === 3 && ys[0] < ys[1] && ys[1] < ys[2], ys);
    await mouse.move(m.x + 800, m.y + 900);
    await waitFor(() => !windowIcons.all.length, 4000);
    s.reset('position');
    for (let i = 0; i < 9; i++)
        await another();
    await sleep(500);
    previews.open(icon());
    await sleep(500);
    await test._shot('stack-many');
    const [x, y] = previews.popup.get_transformed_position(), [w, h] = previews.popup.get_transformed_size();
    check('twelve windows are shown in rows, all on the screen', previews._cards.size === 12 && previews.popup.get_n_children() > 1 &&
        x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= dock.y, `${previews.popup.get_n_children()} rows, ${w}x${h} at ${x},${y}`);
    previews.close();
    await sleep(400);
}
