// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "solid" (extension.js): the background that turns solid near windows, with every way of hiding and as a taskbar,
// and with the real Blur my Shell, if it is there; the lines on the dock; and all of an app's windows away at once.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {find} from './displays.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop', BLUR = 'blur-my-shell@aunetx';

export async function solidChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, mouse = hand(sleep);
    const back = () => dock.look.backdrop.bgActor.get_theme_node().get_background_color();
    const looks = () => {
        const {red, green, blue, alpha} = back();
        return [red, green, blue, Math.round(alpha / 2.55)].join();
    };
    const turned = p => waitFor(() => dock.solid.progress === p, 3000);
    const place = bottom => win.move_resize_frame(true, m.x + 100, bottom - 400, 900, 400);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    Main.overview.hide();
    global.settings.set_strv('favorite-apps', [OTHER]);
    s.set_string('hide-mode', 'fixed');
    s.set_int('transparency', 60);
    s.set_int('solid-time', 200);
    await mouse.move(m.x + 1500, m.y + 200);
    win.unmaximize();
    await sleep(800);
    place(dock.y - 200);
    await sleep(800);
    const usual = looks();
    check('see-through at first', usual === '30,30,30,40', usual);

    // ---- A maximised window ----
    win.maximize();
    await sleep(1000);
    check('it stays so unless the user wants otherwise', looks() === usual && dock.solid.progress === 0, looks());
    s.set_string('solid-when', 'maximised');
    check('by a maximised window it turns solid', await turned(1) && looks() === '30,30,30,100', looks());
    await test._shot('solid-maximised');
    s.set_int('solid-opacity', 80);
    check('or only as solid as is set', looks() === '30,30,30,80', looks());
    s.set_string('solid-fill', 'other');
    s.set_string('solid-colour', '#1a5fb4');
    check('in another colour', looks() === '26,95,180,80', looks());
    s.set_strv('gradient-colours', ['#ff5f6d', '#ffc371']);
    s.set_string('dock-fill', 'linear');
    await sleep(100);
    check('also over a gradient', looks() === '26,95,180,80' && !dock.look.backdrop.bgActor.get_n_children(), looks());
    s.set_string('solid-fill', 'same');
    await sleep(100);
    const {gradient, alpha} = dock.look.backdrop.bgActor.get_first_child()?._look ?? {};
    check('or the gradient itself, less see-through', gradient?.colours[0].join() === '255,95,109' && alpha === 0.8, `${gradient?.colours[0]} ${alpha}`);
    await test._shot('solid-gradient');
    s.set_string('dock-fill', 'solid');
    s.set_string('dock-colour', '#f4f4f4');
    s.set_string('solid-fill', 'usual');
    await sleep(100);
    check('a light dock can turn dark, and what is on it light', looks() === '30,30,30,80' && !dock.isLight, `${looks()} ${dock.isLight}`);
    Main.overview.show();
    await sleep(900);
    check('in the overview it is as always', dock.solid.progress === 0 && dock.isLight);
    Main.overview.hide();
    check('and solid after it', await turned(1));
    win.unmaximize();
    await sleep(400);
    place(dock.y - 200);
    check('back when the window is', await turned(0) && dock.isLight, looks());
    ['dock-colour', 'solid-fill', 'solid-opacity', 'solid-colour', 'gradient-colours'].forEach(key => s.reset(key));

    // ---- One that comes near ----
    s.set_string('solid-when', 'near');
    s.set_int('solid-distance', 60);
    for (const mode of ['fixed', 'intellihide', 'dodge', 'autohide']) {
        s.set_string('hide-mode', mode);
        place(dock.y - 80);
        await sleep(700);
        const far = dock.solid.progress;
        place(dock.y - 40);
        const near = await turned(1);
        place(dock.y - 80);
        check(`a window that comes near does it too: ${mode}`, far === 0 && near && await turned(0), `${far} ${near}`);
    }
    s.set_string('hide-mode', 'fixed');
    await sleep(500);
    s.set_int('solid-time', 800);
    place(dock.y - 10);
    await waitFor(() => dock.solid.progress > 0.3, 2000);
    const {alpha: between} = back();
    check('it fades', between > 105 && between < 252, between);
    await turned(1);
    s.set_int('solid-time', 200);
    win.minimize();
    check('and back as the window goes', await turned(0));
    win.unminimize();
    await turned(1);
    s.set_boolean('taskbar', true);
    await sleep(900);
    place(dock.y - 10);
    check('a taskbar does the same', await turned(1) && looks() === '30,30,30,100', looks());
    await test._shot('solid-taskbar');
    s.reset('taskbar');
    await sleep(700);

    // ---- The real Blur my Shell ----
    if (Main.extensionManager.lookup(BLUR)) {
        place(dock.y - 300);
        Main.extensionManager.enableExtension(BLUR);
        await waitFor(() => dock.look.blurred, 8000);
        await turned(0);
        const tint = () => dock.look.backdrop.boxActor.get_children().find(a => a.name === 'docksterTint')?.get_theme_node().get_background_color().alpha ?? 0;
        const before = tint();
        place(dock.y - 10);
        await turned(1);
        await test._shot('solid-blurred');
        check('over a blur too', dock.look.blurred && before === 0 && tint() === 255, `${dock.look.blurred} ${before} ${tint()}`);
        place(dock.y - 300);
        check('which is all there is again after', await turned(0) && tint() === 0, tint());
        Main.extensionManager.disableExtension(BLUR);
        await sleep(500);
    }
    ['solid-when', 'solid-distance', 'solid-time', 'transparency', 'dock-fill'].forEach(key => s.reset(key));

    // ---- The line before apps that aren't pinned ----
    const line = () => {
        const all = dock.zoomItems, at = all.indexOf(dock.iconFor(TEST));
        return all[at - 1] === dock.items._separators.running;
    };
    await sleep(500);
    const there = line();
    s.set_boolean('separator-running', false);
    await sleep(300);
    check('the line before open apps can be left out', there && !line() && !dock.contains(dock.items._separators.running));
    s.reset('separator-running');

    // ---- All windows away ----
    Gio.DBus.session.call('io.github.dockster.Test', '/io/github/dockster/Test', 'org.gtk.Actions', 'Activate',
        new GLib.Variant('(sava{sv})', ['another', [], {}]), null, 0, 5000, null, null);
    const icon = dock.iconFor(TEST), windows = () => dock.windowsFor(icon.app);
    await waitFor(() => windows().length === 2, 5000);
    await sleep(500);
    const choose = async label => {
        const menu = icon.openMenu();
        await sleep(300);
        const item = find(menu, label);
        await test._shot(`solid-menu-${label.split(' ')[0].toLowerCase()}`);
        item?.activate(Clutter.get_current_event());
        await sleep(1200);
        return Boolean(item);
    };
    const others = dock.windowsFor(dock.iconFor(OTHER).app);
    check('the menu puts all of an app’s windows away', await choose('Minimise All Windows') && windows().every(w => w.minimized) && others.every(w => !w.minimized));
    check('and brings them back', await choose('Bring Back All Windows') && windows().every(w => !w.minimized));

    // ---- As far from the dock ----
    s.set_boolean('show-start-menu', true);
    s.set_boolean('show-digital-clock', true);
    dock.pinFolder(Gio.File.new_for_path('/usr/share').get_uri());
    await sleep(700);
    for (const position of ['bottom', 'left', 'top']) {
        s.set_string('position', position);
        await sleep(900);
        const gaps = [];
        for (const item of [dock.folderIcons[0], dock.widgetFor('show-start-menu'), dock.widgetFor('show-digital-clock')]) {
            item.activate();
            await sleep(600);
            const {actor} = dock.menuManager.activeMenu, track = [];
            // (where it comes to rest: it may still be on its way while the computer is busy)
            for (let still = 0; still < 5 && track.length < 40; await sleep(50)) {
                track.push(actor.get_transformed_position().map(Math.round).join());
                still = track.at(-1) === track.at(-2) ? still + 1 : 0;
            }
            if (new Set(track).size > 1)
                console.log(`dockster-test: ${position} ${gaps.length} still moving: ${track.join(' ')}`);
            const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
            gaps.push(Math.round({bottom: dock.y - y - h, left: x - dock.x - dock.width, top: y - dock.y - dock.height}[position]));
            await test._shot(`solid-gap-${position}-${gaps.length}`);
            dock.menuManager.activeMenu.close(false);
            await sleep(300);
        }
        check(`folder, start menu and clock open as far from the dock: ${position}`, gaps.every(gap => gap === gaps[0]), gaps);
    }
    s.reset('position');
}
