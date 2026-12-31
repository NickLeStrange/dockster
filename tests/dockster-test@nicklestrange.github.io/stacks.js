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
    const mouse = hand(sleep), icon = () => dock.iconFor(TEST), family = () => [icon(), ...dock.windowIcons.all];
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    s.set_string('backup-when', 'off'); // this takes long enough for a backup to be offered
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
    s.set_int('preview-delay', 100);
    s.set_int('stack-spread-delay', 1500);
    s.set_boolean('stack-spread-names', false);
    await sleep(300);
    await mouse.over(icon());
    await waitFor(() => previews.isOpen, 3000);
    const cards = () => [...previews._cards.keys()];
    check('resting on it shows all its windows, also of the app in use', cards().length === 4 && global.display.focus_window && icon().windows.includes(global.display.focus_window),
        cards().length);
    const row = () => previews._row, spread = () => row()?.icons ?? [], isOut = () => row()?._progress === 1;
    const names = () => spread().map(i => i.window.get_title()), along = () => dock.zoomItems.map(i => Math.round(i.get_allocation_box().x1)).join();
    const away = async () => {
        await mouse.move(m.x + 800, m.y + 300);
        return waitFor(() => !previews.isOpen && !previews._folding, 4000);
    };
    check('it stays a stack at first', !row());
    const before = along();
    await waitFor(row, 3000);
    await sleep(80);
    const early = row()._skin.width, preview = () => previews.popup.get_transformed_position().join(), stays = preview();
    await waitFor(isOut, 2000);
    await sleep(100);
    await test._shot('stack-spread');
    check('later it spreads out, moving there', spread().length === 4 && early < row()._skin.width && row()._skin.width === row().width, `${early} of ${row().width}`);
    check('in the order of the previews', names().join() === cards().map(w => w.get_title()).join(), names());
    const overDock = () => {
        const r = dock.placement.shownRect(), [left, top] = row().get_transformed_position(), {width, height} = row();
        const {beyond} = row(), before = ['bottom', 'right'].includes(dock.position) ? beyond : 0;
        const covers = dock.vertical ? left === r.x - before && width === r.width + beyond : top === r.y - before && height === r.height + beyond;
        return covers && left >= m.x && top >= m.y && left + width <= m.x + m.width && top + height <= m.y + m.height &&
            spread().every(i => i.get_transformed_position()[1] >= top && i.get_transformed_position()[0] >= left);
    };
    check('in a panel of its own over the dock, and the previews stay as they are', overDock() && preview() === stays,
        JSON.stringify([row().get_transformed_position(), row().get_size(), dock.placement.shownRect(), stays, preview()]));
    check('and nothing on the dock moves for it', along() === before && !windowIcons.all.length && icon().stackCount === 4, `${before}; ${along()}`);
    const third = spread()[2], {window} = third;
    await mouse.over(third);
    check('pointing at one marks its preview, and nothing folds up', previews.isOpen && spread().length === 4 &&
        previews._cards.get(window).has_style_class_name('dockster-preview-chosen') && third.has_style_class_name('dockster-item-chosen'));
    await sleep(600);
    check('for as long as the pointer is there', previews.isOpen && isOut());
    await mouse.move(...mouse.middle(previews._cards.get(cards()[1])));
    await sleep(300);
    check('and the other way round', previews.isOpen && spread()[1].has_style_class_name('dockster-item-chosen') && !third.has_style_class_name('dockster-item-chosen'));
    await test._shot('stack-marked');
    await mouse.click(spread()[2]);
    check('a click on one goes to that window', global.display.focus_window === window, global.display.focus_window?.get_title());
    await waitFor(() => !previews.isOpen && !previews._folding, 4000);
    check('then it is a stack again', !row() && dock.icons.length === 2 && icon().stackCount === 4);

    // The previews can come up under the pointer: that is not going away. And it is so each time.
    const times = [];
    for (let i = 0; i < 3; i++) {
        await away();
        await mouse.over(icon());
        await waitFor(() => previews.isOpen, 3000);
        previews.hoverChanged({hover: false});
        previews.hoverChanged(icon());
        times.push(Boolean(await waitFor(isOut, 3000)));
    }
    check('it spreads out every time, also if the pointer was off it for a moment', times.every(Boolean), times);
    const its = spread()[1].openMenu();
    await sleep(700);
    const own = items(its).map(i => i.label?.text).filter(Boolean);
    await test._shot('stack-row-menu');
    check('one of them has a menu, and the row stays for it', previews.isOpen && its.isOpen && own.includes('Close This Window'), own);
    its.close();
    await sleep(300);
    await mouse.over(spread()[0]);
    const closing = spread()[3].window;
    closing.delete(global.get_current_time());
    await waitFor(() => spread().length === 3, 4000);
    await sleep(300);
    check('a window closed meanwhile takes its icon with it', spread().length === 3 && previews._cards.size === 3 && !names().includes(closing.get_title()), names());
    check('moving away folds it up', await away() && !row());

    // ---- However full the dock is ----
    s.set_int('icon-size', 96);
    const wide = ['show-digital-clock', 'show-weather', 'show-media', 'show-cpu', 'show-memory', 'show-disk', 'show-network', 'show-notes', 'show-trash', 'show-calendar']
        .filter(key => s.settings_schema.has_key(key));
    wide.forEach(key => s.set_boolean(key, true));
    s.set_int('item-spacing', s.settings_schema.get_key('item-spacing').get_range().recursiveUnpack()[1][1]);
    Main.activateWindow(icon().windows[0]); // what is in use is on the dock, however full
    await sleep(1500);
    const [total] = dock.placement.naturalSize();
    check('with widgets alone too many, icons get smaller, and all fits', total <= m.width && dock.iconSize < 96, `${total} of ${m.width}; ${dock.iconSize}`);
    await mouse.over(icon());
    const full = await waitFor(isOut, 5000);
    await test._shot('stack-full');
    check('it also spreads out from a full dock', full && spread().length === 3, `${dock.placement.naturalSize()[0]} of ${m.width}`);
    await away();
    [...wide, 'icon-size', 'item-spacing'].forEach(key => s.reset(key));
    await sleep(800);

    // ---- The ways it can split ----
    const lost = [], atRest = ({frame, opacity}) => opacity === 255 && [frame.translation_x, frame.translation_y, frame.rotation_angle_z,
        frame.scale_x - 1, frame.scale_y - 1].every(v => Math.abs(v) < 1e-6);
    for (const effect of s.settings_schema.get_key('stack-spread-effect').get_range().recursiveUnpack()[1]) {
        s.set_string('stack-spread-effect', effect);
        previews.open(icon());
        await sleep(200);
        previews._spread();
        await sleep(250);
        await test._shot(`stack-split-${effect}`);
        await waitFor(isOut, 2000);
        if (spread().length !== 3 || !spread().every(atRest))
            lost.push(`${effect}: ${spread().map(atRest)}`);
        previews.close();
        await sleep(120);
        await test._shot(`stack-fold-${effect}`);
        if (!await waitFor(() => !previews._folding, 2500))
            lost.push(`${effect} doesn't fold up`);
        previews.open(icon());
        previews._spread();
        await sleep(120);
        previews.close(); // half way
        if (!await waitFor(() => !previews._folding, 2500))
            lost.push(`${effect} doesn't turn back`);
    }
    check('it can split in many ways, and always becomes a stack again', !lost.length, lost);
    s.reset('stack-spread-effect');

    // ---- Their names ----
    s.reset('stack-spread-names');
    const nameTexts = () => spread().map(i => i.nameLabel?.text), titles = () => spread().map(i => i.window.get_title());
    const apart = () => {
        const [x1, y1] = row().get_transformed_position(), [x2, y2] = previews.popup.get_transformed_position(), {width: w1, height: h1} = row(), {width: w2, height: h2} = previews.popup;
        return x1 >= x2 + w2 || x2 >= x1 + w1 || y1 >= y2 + h2 || y2 >= y1 + h1;
    };
    const inside = () => spread().every(({nameLabel}) => {
        const [x, y] = nameLabel.get_transformed_position(), [left, top] = row().get_transformed_position();
        return nameLabel.opacity === 255 && x >= left && y >= top && x + nameLabel.width <= left + row().width + 1 && y + nameLabel.height <= top + row().height + 1;
    });
    const unnamed = [];
    for (const position of ['top', 'left', 'right', 'bottom']) {
        s.set_string('position', position);
        await sleep(700);
        await mouse.over(icon());
        await waitFor(() => isOut() && previews._icon === icon(), 5000);
        await sleep(400);
        await test._shot(`stack-names-${position}`);
        if (nameTexts().join() !== titles().join() || nameTexts().length !== 3 || !inside() || !apart() || !overDock())
            unnamed.push(`${position}: ${nameTexts()} ${row() && [inside(), apart(), overDock(), row().get_transformed_position(), row().get_size(), previews.popup.get_transformed_position()]}`);
        await mouse.move(m.x + m.width / 2, m.y + m.height / 2); // (clear of the previews on every side)
        await waitFor(() => !previews.isOpen && !previews._folding, 4000);
    }
    check('each has its window’s name with it, clear of the previews, on every side', !unnamed.length, unnamed.join('; '));
    s.reset('position');
    await sleep(700);

    // ---- Without previews ----
    s.set_boolean('show-previews', false);
    await mouse.over(icon());
    await waitFor(() => previews.isOpen, 3000);
    const first = previews._label?.text;
    await waitFor(isOut, 5000);
    await sleep(300);
    check('without previews it spreads out too, under the app’s name', first === icon().labelText && !previews._cards.size && spread().length === 3 && apart(), `${first}, ${spread().length}`);
    await mouse.over(spread()[2]);
    await sleep(200);
    await test._shot('stack-no-previews');
    check('pointing at one says which window it is', previews._label?.text === spread()[2].window.get_title() && isOut(), previews._label?.text);
    await away();
    s.set_boolean('show-labels', false);
    await mouse.over(icon());
    const bare = await waitFor(isOut, 5000);
    check('and without names on hover', bare && !previews.popup && spread().length === 3);
    const chosen = spread()[1].window;
    await mouse.click(spread()[1]);
    check('a click still goes to the window', global.display.focus_window === chosen);
    check('and it folds up', await waitFor(() => !row() && !previews._folding, 3000));
    await away();
    ['show-previews', 'show-labels'].forEach(key => s.reset(key));

    s.set_boolean('stack-spread', false);
    await mouse.over(icon());
    await waitFor(() => previews.isOpen, 3000);
    await sleep(1500);
    check('it doesn’t spread out if not wanted', previews.isOpen && !row());
    // ---- On the way to a preview ----
    const {popup} = previews, next = dock.iconFor(OTHER), crossed = [], [fromX, fromY] = mouse.middle(icon());
    const watch = next.connect('notify::hover', () => crossed.push(next.hover));
    // Straight to the far end of the last preview, slowly.
    const [popupX, popupY] = popup.get_transformed_position();
    await mouse.move(popupX + popup.width - 20, popupY + popup.height - 15, 60);
    await sleep(600);
    next.disconnect(watch);
    check('another icon that the pointer crosses on its way to the previews leaves them open', crossed.includes(true) && previews.popup === popup && popup.hover,
        `${crossed}; ${previews.popup === popup}; from ${fromX},${fromY}`);
    await mouse.over(icon());
    await mouse.over(next);
    check('along the dock it does switch', await waitFor(() => previews._icon === next, 1000));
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
    const placed = dock.zoomItems.filter(i => i.placeKey || i.window).map(i => i.window ? 'window' : i.placeKey);
    check('something dropped among them goes after them, not between', place?.before === OTHER && placed.join() === [TEST, 'window', 'window', 'show-apps', OTHER].join(),
        `${JSON.stringify(place)}; ${placed}`);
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
    await waitFor(isOut, 4000);
    await sleep(200);
    await test._shot('stack-spread-left');
    const ys = spread().map(i => mouse.middle(i)[1]);
    check('on a side it spreads downwards, over the dock', ys.length === 3 && ys[0] < ys[1] && ys[1] < ys[2] && overDock(), ys);
    await away();
    s.reset('position');
    for (let i = 0; i < 9; i++)
        await another();
    await sleep(500);
    previews.open(icon());
    await sleep(500);
    await test._shot('stack-many');
    const [x, y] = previews.popup.get_transformed_position(), [w, h] = previews.popup.get_transformed_size();
    check('twelve windows are shown in rows, all on the screen', previews._cards.size === 12 && previews._content.get_n_children() > 1 &&
        x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= dock.y, `${previews._content.get_n_children()} rows, ${w}x${h} at ${x},${y}`);
    previews._spread();
    await waitFor(isOut, 2000);
    await sleep(200);
    await test._shot('stack-many-spread');
    check('so are their icons', spread().length === 12 && overDock(), `${row().get_size()} at ${row().get_transformed_position()}`);
    previews.close();
    await waitFor(() => !previews._folding, 2500);
    s.set_boolean('taskbar', true);
    await sleep(900);
    previews.open(icon());
    await sleep(400);
    previews._spread();
    await waitFor(isOut, 2000);
    await sleep(200);
    await test._shot('stack-taskbar-spread');
    check('on a taskbar as well', overDock(), `${row().get_size()} at ${row().get_transformed_position()}`);
    s.set_int('preview-delay', 900);
    s.reset('stack-spread-delay');
    s.set_boolean('icon-zoom', false); // the icons would move away from where the mouse is sent
    for (const bar of [true, false]) {
        previews.close();
        s.set_boolean('taskbar', bar);
        await away();
        await sleep(900);
        const since = GLib.get_monotonic_time(), ms = () => Math.round((GLib.get_monotonic_time() - since) / 1000);
        await mouse.move(...mouse.middle(icon()), 3);
        const shown = await waitFor(() => previews._cards.size, 3000, 5) && ms(), out = await waitFor(row, 3000, 5) && ms();
        check(`the windows show after 0.9 s, and spread out a tenth later: ${bar ? 'a taskbar' : 'a dock'}`,
            shown >= 890 && shown < 1150 && out - shown >= 80 && out - shown < 300, `${shown}, ${out}`);
    }
    previews.close();
    ['taskbar', 'preview-delay', 'icon-zoom'].forEach(key => s.reset(key));
    await sleep(400);
}
