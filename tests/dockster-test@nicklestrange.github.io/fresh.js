// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "fresh" (extension.js): what somebody who has just installed Dockster gets. The other parts start from a plain
// dock instead (plain.gschema.override).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

export async function freshChecks(test, dock, win, {sleep, waitFor}) {
    const {setTaskbar} = await import(`file://${GLib.get_user_data_dir()}/gnome-shell/extensions/dockster@nicklestrange.github.io/shared/modes.js`);
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock, mouse = hand(sleep);
    const shown = () => dock.placedItems.map(item => item.placeKey).filter(key => key.startsWith('widget:') || ['fly-out', 'show-desktop', 'show-apps'].includes(key)).join().replaceAll('widget:show-', '');
    const usual = 'start-menu,workspaces,fly-out,background-apps,notifications,tray,digital-clock,show-desktop';
    const changed = () => s.settings_schema.list_keys().filter(key => s.get_user_value(key));
    const personal = ['start-known-apps', 'delays-split', 'backup-offered', 'backup-due', 'data-restored'];
    await waitFor(() => !Main.layoutManager._startingUp && !Main.overview.animationInProgress, 5000);
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 4000);
    await mouse.move(m.x + 500, m.y + 300);
    await sleep(1200);
    await test._shot('fresh');
    check('it is a taskbar along the whole lower edge', dock.position === 'bottom' && Math.abs(dock.width - m.width) < 2 && Math.abs(dock.y + dock.height - m.y - m.height) < 2,
        `${dock.x} ${dock.y} ${dock.width} ${dock.height}`);
    check('with the start menu, apps, and the widgets by the clock', shown() === usual, shown());
    check('the top bar is out of sight, and windows stop at the taskbar', !docks.topBar.shown && Main.layoutManager.panelBox.scale_y === 0 &&
        Main.layoutManager.getWorkAreaForMonitor(dock.monitorIndex).height === m.height - dock.height, `${docks.topBar.shown} ${Main.layoutManager.panelBox.scale_y} ${Main.layoutManager.getWorkAreaForMonitor(dock.monitorIndex).height}`);
    check('nothing records what is copied, and no accessibility is switched on', !s.get_boolean('show-clipboard') && !s.get_boolean('browser-tabs') &&
        !new Gio.Settings({schema_id: 'org.gnome.desktop.a11y.applications'}).get_boolean('screen-reader-enabled') &&
        !new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).get_boolean('toolkit-accessibility'));
    check('nothing has been changed for the user', changed().every(key => personal.includes(key)), changed());

    const other = docks.all.find(d => d !== dock);
    check('the other display has one too, with its own apps only', docks.all.length === 2 && other.icons.every(icon => !icon.windows?.includes(win)) &&
        Math.abs(other.width - other.monitor.width) < 2, `${docks.all.length} ${other?.width}`);

    await mouse.click(dock.widgetFor('show-start-menu'));
    await sleep(700);
    await test._shot('fresh-start-menu');
    const menu = dock.menuManager.activeMenu, [w, h] = menu?.actor.get_transformed_size() ?? [], [x, y] = menu?.actor.get_transformed_position() ?? [];
    check('the start menu opens, and fits', w > 900 && x >= m.x && y >= m.y && y + h <= dock.y + 1, `${x} ${y} ${w} ${h}`);
    menu?.close(false);
    const arrow = dock.placedItems.find(item => item.placeKey === 'fly-out');
    await mouse.click(arrow);
    await sleep(700);
    await test._shot('fresh-fly-out');
    check('the notes and the camera wait behind the arrow', ['show-notes', 'show-screenshot'].every(key => dock.widgetFor(key)?.mapped));
    await mouse.click(arrow);
    await mouse.move(m.x + 500, m.y + 300);
    await sleep(500);

    Main.activateWindow(win);
    win.maximize();
    await sleep(900);
    await test._shot('fresh-maximised');
    check('a maximised window has all but the taskbar', win.get_frame_rect().height === m.height - dock.height && win.get_frame_rect().y === m.y, JSON.stringify(win.get_frame_rect().height));
    win.unmaximize();

    // ---- As a dock ----
    const openMenu = async (of = dock) => {
        await mouse.move(of.x + of.width - 3, of.y + of.height / 2);
        await mouse.button('PRESSED', Clutter.BUTTON_SECONDARY);
        await mouse.button('RELEASED', Clutter.BUTTON_SECONDARY);
        return waitFor(() => of.dockMenu.isOpen && of.dockMenu, 3000);
    };
    const choose = async (menu, label) => {
        const item = menu.box.get_children().find(child => child.label?.text === label);
        await sleep(400);
        await mouse.click(item);
        await sleep(700);
    };
    s.set_string('minimize-effect', 'spin'); // the user's choice, for the taskbar
    s.set_boolean('taskbar-show-desktop', false); // (or it is the button's own menu there)
    await sleep(500);
    await choose(await openMenu(docks.all.find(other => other !== dock)), 'Turn into a Dock');
    await mouse.move(m.x + 500, m.y + 300);
    await sleep(600);
    await test._shot('fresh-dock');
    check('as a dock it has only the pinned apps and Show Apps, and GNOME’s top bar is there', shown() === 'show-apps' && dock.icons.length > 0 &&
        docks.topBar.shown && Main.layoutManager.panelBox.scale_y === 1 && Main.layoutManager.getWorkAreaForMonitor(dock.monitorIndex).y > m.y,
    `${shown()} ${docks.topBar.shown}`);
    check('on the main display only, hiding when a window needs the room', docks.all.length === 1 && s.get_string('hide-mode') === 'intellihide' &&
        s.get_boolean('icon-zoom') && s.get_string('minimize-effect') === 'magic-lamp' && s.get_int('preview-delay') === 900);
    // Taken off with the mouse: the menu goes with the icon, while the click isn't over yet.
    s.set_boolean('show-trash', true);
    s.set_boolean('show-digital-clock', true);
    await sleep(700);
    for (const key of ['show-trash', 'show-digital-clock']) {
        const widget = dock.widgetFor(key);
        await mouse.click(widget, Clutter.BUTTON_SECONDARY);
        await waitFor(() => widget.menu?.isOpen, 3000);
        await choose(widget.menu, 'Remove from Dock');
    }
    check('widgets can be taken off from their menus', shown() === 'show-apps', shown());
    s.set_string('hide-mode', 'fixed'); // the user's, for the dock
    check('turned into a dock, it floats and is as wide as what is on it', dock.width < m.width - 100 && dock.y + dock.height < m.y + m.height, `${dock.width} ${dock.y + dock.height}`);
    await choose(await openMenu(), 'Turn into a Taskbar');
    check('the taskbar is as it was left', s.get_string('minimize-effect') === 'spin' && s.get_string('top-bar') === 'never' && docks.all.length === 2);
    s.reset('taskbar-show-desktop');
    await waitFor(() => Math.abs(dock.width - m.width) < 2, 3000);
    await sleep(500);
    check('with all that was on it', shown() === usual && docks.main === dock, shown());
    setTaskbar(s, false);
    await sleep(800);
    check('and so is the dock', s.get_string('hide-mode') === 'fixed' && s.get_string('top-bar') === 'shown' && shown() === 'show-apps', shown());
    setTaskbar(s, true);
    s.set_boolean('show-apps', false);
    setTaskbar(s, false);
    await sleep(800);
    check('without Show Apps on the taskbar, the dock still has it', shown() === 'show-apps', shown());
    setTaskbar(s, true);
    check('and the taskbar still has not', !s.get_boolean('show-apps'));
    s.reset('show-apps');
    await sleep(800);

    // ---- GNOME's own dash: all of it can be measured when it is given back, also what was pinned meanwhile ----
    const {dash} = Main.overview, favourites = new Gio.Settings({schema_id: 'org.gnome.shell'});
    favourites.set_strv('favorite-apps', [...favourites.get_strv('favorite-apps')].reverse());
    await sleep(300);
    docks.overviewDash._replace(false);
    const measured = dash._box.get_children().filter(c => c.child?._delegate?.icon).map(c => Boolean(c.child._delegate.icon.icon));
    docks.overviewDash.sync();
    favourites.reset('favorite-apps');
    check('GNOME’s own dash gets all its pictures back', measured.length > 0 && measured.every(Boolean), measured.join());

    // ---- The settings window: asked for twice, there is one ----
    const settings = () => global.display.list_all_windows().filter(w => w.get_wm_class() === 'io.github.nicklestrange.dockster.Settings');
    docks.openSettings();
    const opened = await waitFor(() => settings()[0], 15000);
    docks.openSettings(); // while it is still opening
    await waitFor(() => opened?.get_frame_rect().width, 5000);
    Main.activateWindow(win);
    await sleep(500);
    docks.openSettings();
    await sleep(800);
    check('asked for again, the settings come to the front', opened && settings().length === 1 && global.display.focus_window === opened,
        `${settings().length} ${global.display.focus_window?.get_wm_class()}`);
    opened?.delete(global.get_current_time());
    await sleep(500);
}
