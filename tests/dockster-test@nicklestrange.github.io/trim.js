// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "trim" (extension.js): the room on and round the dock, a skinny one, how far everything opens from it, the show
// desktop button, the tiles of open apps, the looks of the arrow and the bell, and a top bar that is never seen.

import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';
const WIDGETS = ['show-start-menu', 'show-notifications', 'show-tray', 'show-digital-clock'];
const CLEAR = 12; // px, as it comes

const rectOf = actor => {
    const [x, y] = actor.get_transformed_position(), [width, height] = actor.get_transformed_size();
    return {x, y, width, height, right: x + width, bottom: y + height};
};

export async function trimChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {placement} = dock;
    const mouse = hand(sleep), away = () => mouse.move(m.x + 800, m.y + 300);
    const pictures = () => [TEST, OTHER].map(id => rectOf(dock.iconFor(id).image));
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('stretch', false);
    s.set_boolean('start-menu-replaces', false);
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    WIDGETS.forEach(key => s.set_boolean(key, true));
    await away();
    await waitFor(() => dock.icons.length === 2 && dock.widgets.length === WIDGETS.length, 4000);
    await sleep(700);

    // ---- The room between ----
    const wrong = [];
    for (const position of ['bottom', 'left']) {
        s.set_string('position', position);
        for (const px of [0, 1, 5, 12, 40]) {
            s.set_int('item-spacing', px);
            await sleep(350);
            const [a, b] = pictures(), gap = position === 'left' ? b.y - a.bottom : b.x - a.right;
            if (Math.abs(gap - px) > (position === 'left' ? 8 : 0.6)) // (upright, the marks are between them)
                wrong.push(`${position} ${px}: ${gap}`);
        }
        await test._shot(`trim-spaced-${position}`);
        s.reset('item-spacing');
    }
    s.reset('position');
    await sleep(500);
    check('icons are as far apart as set', !wrong.length, wrong.join('; '));
    const before = [dock.width, dock.height];
    s.set_int('padding-top', 20);
    await sleep(300);
    const top = dock.height - before[1];
    s.set_int('padding-bottom', 0);
    await sleep(300);
    const bottom = dock.height - before[1], wide = dock.width; // (its corners, and so its ends, are rounder now)
    s.set_int('padding-left', 36);
    await sleep(300);
    const left = dock.width - wide;
    s.set_int('padding-right', 0);
    await sleep(300);
    check('and the padding on each side', top === 14 && bottom === 8 && left === 30 && dock.width - wide === 24, [top, bottom, left, dock.width - wide]);
    await test._shot('trim-padded');
    ['top', 'bottom', 'left', 'right'].forEach(side => s.reset(`padding-${side}`));
    await sleep(300);
    check('and back', dock.width === before[0] && dock.height === before[1]);

    // ---- Skinny ----
    for (const bar of [false, true]) {
        s.set_boolean('taskbar', bar);
        for (const position of ['bottom', 'top', 'left', 'right']) {
            s.set_string('position', position);
            await sleep(500);
            const upright = dock.vertical, usual = upright ? dock.width : dock.height;
            s.set_boolean(bar ? 'skinny-taskbar' : 'skinny-dock', true);
            await sleep(500);
            await test._shot(`trim-skinny-${bar ? 'taskbar' : 'dock'}-${position}`);
            const now = upright ? dock.width : dock.height, box = rectOf(dock);
            const inside = [TEST, OTHER].map(id => rectOf(dock.iconFor(id).frame.marks)).every(r => r.x >= box.x && r.right <= box.right + 0.5 && r.y >= box.y && r.bottom <= box.bottom + 0.5);
            check(`skinny: ${bar ? 'the taskbar' : 'the dock'} at the ${position}`, now <= dock.iconSize + 12 && now < usual - 8 && inside, `${usual} -> ${now}, marks inside ${inside}`);
            s.reset(bar ? 'skinny-taskbar' : 'skinny-dock');
        }
        s.reset('position');
    }
    s.reset('taskbar');
    await sleep(700);

    // ---- How far things open from it ----
    const {quickSettings} = Main.panel.statusArea;
    const things = {
        'start menu': [() => dock.widgetFor('show-start-menu'), item => item.activate(), item => item.bubble],
        'notifications': [() => dock.widgetFor('show-notifications'), item => item.activate(), item => item._bubble],
        'clock': [() => dock.widgetFor('show-digital-clock'), item => item.activate(), item => item._bubble ?? dock.menuManager.activeMenu],
        'tray': [() => dock.widgetFor('show-tray'), item => item.activate(), () => quickSettings.menu],
        'an app’s menu': [() => dock.iconFor(TEST), item => item.openMenu(), item => item._menu],
        'a widget’s menu': [() => dock.widgetFor('show-digital-clock'), item => item.openMenu(), item => item._menu],
    };
    for (const [bar, position, zoom, chosen = CLEAR] of [[false, 'bottom', false], [false, 'bottom', true], [true, 'bottom', true], [false, 'top', false], [true, 'left', false], [false, 'right', false],
        [false, 'bottom', false, 60], [true, 'bottom', false, 0], [false, 'left', false, 60]]) {
        s.set_int('panels-distance', chosen);
        s.set_boolean('taskbar', bar);
        s.set_string('position', position);
        s.set_boolean('icon-zoom', zoom);
        await sleep(900);
        const gaps = {};
        for (const [name, [find, open, menuOf]] of Object.entries(things)) {
            const item = find();
            await mouse.move(...mouse.middle(item), 6);
            await sleep(250);
            open(item);
            const menu = await waitFor(() => (m2 => m2?.isOpen && m2)(menuOf(item)), 2000);
            await sleep(450);
            if (!menu) {
                gaps[name] = 'none';
                continue;
            }
            const box = menu._boxPointer, body = rectOf(box.bin.child), r = placement.shownRect();
            gaps[name] = Math.round({bottom: r.y - body.bottom, top: body.y - r.y - r.height, left: body.x - r.x - r.width, right: r.x - body.right}[position]);
            if (!Number.isFinite(gaps[name]))
                gaps[name] = JSON.stringify([body, r, menu.actor.mapped]);
            if (name === 'tray' || name === 'clock')
                await test._shot(`trim-gap-${name}-${bar ? 'taskbar' : 'dock'}-${position}${zoom ? '-zoom' : ''}`);
            menu.close(false);
            await sleep(150);
        }
        await away();
        check(`everything opens as far from ${bar ? 'the taskbar' : 'the dock'} at the ${position}${zoom ? ', with zoom' : ''}, ${chosen} px`, Object.values(gaps).every(gap => Math.abs(gap - chosen) <= 1), JSON.stringify(gaps));
    }
    ['position', 'icon-zoom', 'taskbar'].forEach(key => s.reset(key));
    s.set_int('panels-distance', 60);
    s.set_int('preview-delay', 50);
    s.set_boolean('preview-focused-app', true);
    await sleep(900);
    const icon = dock.iconFor(TEST);
    await mouse.move(...mouse.middle(icon), 6);
    const shown = await waitFor(() => dock.previews._popup && dock.previews._popup !== dock.previews._label && dock.previews._popup, 3000);
    await sleep(600);
    const above = shown && Math.round(placement.shownRect().y - rectOf(shown).bottom);
    check('window previews too', Math.abs(above - 60) <= 2, above);
    await test._shot('trim-previews-far');
    const [px, py] = mouse.middle(shown);
    await mouse.move(px, py, 40);
    await sleep(700);
    check('and the pointer gets to them', dock.previews._popup === shown && shown.hover);
    await away();
    ['panels-distance', 'preview-delay', 'preview-focused-app'].forEach(key => s.reset(key));

    // ---- The show desktop button ----
    s.set_boolean('taskbar', true);
    await sleep(900);
    const button = dock.showDesktop, windows = () => global.workspace_manager.get_active_workspace().list_windows().filter(w => !w.skip_taskbar);
    check('it is at the end, and thin', dock.placedItems.at(-1) === button && rectOf(button).right === m.x + m.width && rectOf(button).bottom === m.y + m.height && button.width < 24,
        JSON.stringify([rectOf(button), dock.placedItems.at(-1)?.placeKey]));
    Main.activateWindow(win);
    await sleep(300);
    const focused = global.display.focus_window, click = async () => {
        await mouse.move(m.x + m.width - 1, m.y + m.height - 1, 8);
        await sleep(400);
        mouse.button('PRESSED');
        mouse.button('RELEASED');
    };
    const isAway = () => windows().some(w => w.minimized);
    check('it says that it shows all windows', button.labelText === 'Show all open windows', button.labelText);
    await click();
    const over = await waitFor(() => Main.overview.visible && !Main.overview.animationInProgress, 3000);
    await sleep(500);
    await test._shot('trim-overview');
    check('a click in the corner opens the overview, and puts nothing away', over && !isAway(), over);
    button.activate();
    check('another one closes it', await waitFor(() => !Main.overview.visible, 3000));
    Main.activateWindow(win);
    await sleep(500);
    s.set_string('show-desktop-opens', 'desktop');
    await click();
    const cleared = await waitFor(() => windows().length >= 2 && windows().every(w => w.minimized), 3000);
    await sleep(700);
    await test._shot('trim-desktop');
    check('or, if so chosen, puts all windows away', cleared, windows().map(w => w.minimized));
    check('and it says what the next one does', button.labelText === 'Bring your windows back', button.labelText);
    await click();
    const all = await waitFor(() => windows().every(w => !w.minimized), 3000);
    await sleep(700);
    check('another brings them back, the one in use in front', all && global.display.focus_window === focused, `${all} ${global.display.focus_window?.title}`);
    win.minimize();
    await sleep(700);
    await click();
    await sleep(900);
    await click();
    await sleep(900);
    check('one that was away before stays away', win.minimized && windows().some(w => !w.minimized));
    win.unminimize();
    // The settings in GNOME's window, which it makes a dialog that can't be minimised.
    dock.docks._extension.openPreferences();
    const dialog = await waitFor(() => global.get_window_actors().map(a => a.meta_window).find(w => w.title === 'Dockster'), 15000);
    await sleep(1000);
    const kind = `type ${dialog?.get_window_type()}, can be minimised: ${dialog?.can_minimize()}`;
    await click();
    check('Dockster’s settings go away as well', await waitFor(() => dialog?.minimized && windows().every(w => w.minimized), 3000), kind);
    await sleep(700);
    await click();
    check('and come back', await waitFor(() => dialog && !dialog.minimized, 3000), kind);
    await sleep(700);
    dialog?.delete(global.get_current_time());
    await waitFor(() => !global.get_window_actors().some(a => a.meta_window === dialog), 3000);
    Main.activateWindow(win);
    await away();
    await sleep(500);
    s.set_boolean('taskbar-show-desktop', false);
    await sleep(400);
    check('switched off, it is gone', !dock.contains(button));
    ['taskbar-show-desktop', 'show-desktop-opens'].forEach(key => s.reset(key));
    await sleep(400);

    // ---- Tiles ----
    const [mine, other] = [dock.iconFor(TEST), dock.iconFor(OTHER)];
    const lit = () => [mine, other].map(icon => icon.tile?._shown.endsWith('true') ?? null).join();
    check('the app in use is lit, the other not', lit() === 'true,false', lit());
    const box = rectOf(mine), tile = rectOf(mine.tile);
    check('its tile fills its place', Math.abs(tile.x - box.x) < 1 && Math.abs(tile.width - box.width) < 1 && Math.abs(tile.height - box.height) < 1, JSON.stringify([tile, box]));
    Main.activateWindow(windows().find(w => w !== win));
    await waitFor(() => lit() === 'false,true', 2000);
    check('and that changes with the window in use', lit() === 'false,true', lit());
    s.set_string('taskbar-tile-look', 'plain');
    await sleep(300);
    await test._shot('trim-tiles-plain');
    check('plain ones are as they were before', lit() === ',' && dock.has_style_class_name('dockster-tiles'), lit());
    s.reset('taskbar-tile-look');
    s.set_boolean('taskbar-tiles', false);
    await sleep(300);
    await test._shot('trim-tiles-off');
    check('switched off, there are none', lit() === ',' && !dock.has_style_class_name('dockster-tiles'), lit());
    s.reset('taskbar-tiles');
    await sleep(300);
    s.set_boolean('taskbar', false);
    await sleep(600);
    check('nor on a dock', lit() === ',', lit());

    // ---- Looks ----
    s.set_strv('dock-fly-out', ['widget:show-tray', 'widget:show-digital-clock']);
    await waitFor(() => dock.contains(dock.flyOut), 2000);
    const strip = [];
    for (const look of ['chevron', 'arrow', 'triangle', 'disc', 'dot', 'dots', 'squares', 'bar']) {
        s.set_string('fly-out-look', look);
        await sleep(200);
        strip.push(dock.flyOut.image?.get_stage() && dock.flyOut.width > 0);
        await test._shot(`trim-look-arrow-${look}`);
    }
    for (const look of ['line', 'solid', 'tile', 'bubble', 'dot', 'gnome']) {
        s.set_string('notifications-look', look);
        await sleep(200);
        strip.push(dock.widgetFor('show-notifications').image?.get_stage() !== null);
        await test._shot(`trim-look-bell-${look}`);
    }
    check('every look is drawn', strip.length === 14 && strip.every(Boolean), strip);
    ['dock-fly-out', 'fly-out-look', 'notifications-look'].forEach(key => s.reset(key));

    // ---- The top bar as the user logs in ----
    const {topBar} = dock.docks, TopBar = topBar.constructor, panel = Main.layoutManager.panelBox, seen = [];
    topBar.stop();
    await sleep(200);
    St.Settings.get().uninhibit_animations();
    s.set_string('top-bar', 'never');
    Main.layoutManager._startingUp = true;
    const early = new TopBar(s, () => {});
    seen.push(panel.scale_y);
    await sleep(60);
    seen.push(panel.scale_y);
    Main.layoutManager._startingUp = false;
    Main.layoutManager.emit('startup-complete');
    await sleep(60);
    seen.push(panel.scale_y);
    check('a top bar that is never shown isn’t seen at login either', seen.every(scale => scale === 0) && !panel.get_transition('scale_y') && !early.shown, seen);
    early.stop();
    s.reset('top-bar');
}
