// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "fresh" (extension.js): what somebody who has just installed Dockster gets. The other parts start from a plain
// dock instead (plain.gschema.override).

import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

export async function freshChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock, mouse = hand(sleep);
    const shown = () => dock.placedItems.map(item => item.placeKey).filter(key => key.startsWith('widget:') || ['fly-out', 'show-desktop', 'show-apps'].includes(key)).join().replaceAll('widget:show-', '');
    const usual = 'start-menu,workspaces,fly-out,background-apps,notifications,tray,digital-clock,show-desktop';
    const changed = () => s.settings_schema.list_keys().filter(key => s.get_user_value(key));
    const personal = ['start-known-apps', 'backup-offered', 'backup-due', 'data-restored'];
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
    s.set_boolean('taskbar', false);
    await sleep(1000);
    await test._shot('fresh-dock');
    check('turned into a dock, it floats and is as wide as what is on it', dock.width < m.width - 100 && dock.y + dock.height < m.y + m.height, `${dock.width} ${dock.y + dock.height}`);
    s.reset('taskbar');
    await waitFor(() => Math.abs(dock.width - m.width) < 2, 3000);
    await sleep(500);
    check('and back again', shown() === usual && docks.main === dock, shown());
}
