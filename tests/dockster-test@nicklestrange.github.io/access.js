// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "access" (extension.js): high contrast, and the dock by keyboard and for screen readers.

import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

export async function accessChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), {docks, settings: s, monitor: m} = dock, mouse = hand(sleep);
    const {press} = typist(sleep), K = Clutter;
    const theirs = new Gio.Settings({schema_id: 'org.gnome.desktop.a11y.interface'});
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('transparent', true);
    s.set_int('transparency', 60);
    s.set_string('dock-colour', '#8a2be2');
    for (const key of ['show-music', 'show-magnifier', 'show-start-menu', 'show-trash', 'show-digital-clock', 'show-notifications', 'show-workspaces'])
        s.set_boolean(key, true);
    await mouse.move(m.x + 800, m.y + 200);
    await sleep(1500);

    // ---- For screen readers ----
    check('the dock says what it is', dock.accessible_name === 'Dock' && dock.accessible_role === Atk.Role.TOOL_BAR);
    const silent = dock.usableItems.filter(item => !item.accessible_name || item.get_accessible().get_role() !== Atk.Role.PUSH_BUTTON && item.get_accessible().get_role() !== Atk.Role.BUTTON);
    check('everything on it has a name, and is a button', dock.usableItems.length > 8 && !silent.length, silent.map(item => `${item.key ?? item} ${item.get_accessible().get_role()}`));
    const icon = dock.icons.find(i => i.windows.length);
    check('an app says that it is running', icon.accessible_name.endsWith('(running)'), icon.accessible_name);

    // ---- High contrast ----
    const background = () => {
        const {red, green, blue, alpha} = dock.look.backdrop.bgActor.get_theme_node().get_background_color();
        return [red, green, blue, alpha].join();
    };
    const [before, chosen] = [background(), s.get_string('dock-colour')];
    theirs.set_boolean('high-contrast', true);
    await waitFor(() => docks.contrast.on, 3000);
    await sleep(900);
    check('with GNOME’s high contrast the dock is black, with an edge', before !== '0,0,0,255' && background() === '0,0,0,255' && dock.look.border.width === 2, `${before} ${background()}`);
    check('and the user’s colour is kept', s.get_string('dock-colour') === chosen);
    await test._shot('access-contrast');
    const start = dock.widgetFor('show-start-menu');
    await mouse.click(start);
    await sleep(700);
    await test._shot('access-contrast-start');
    await press(K.KEY_Escape);
    await sleep(500);
    s.set_boolean('taskbar', true);
    await sleep(1200);
    await test._shot('access-contrast-taskbar');
    s.set_boolean('taskbar', false);
    await sleep(900);
    s.set_string('contrast', 'never');
    await sleep(500);
    check('unless the user never wants it', !docks.contrast.on && background() === before, background());
    theirs.set_boolean('high-contrast', false);
    s.set_string('contrast', 'always');
    await sleep(500);
    check('or always', docks.contrast.on && background() === '0,0,0,255');
    s.set_string('contrast', 'gnome');
    await sleep(500);
    check('afterwards it looks as it did', background() === before && !Main.uiGroup.has_style_class_name('dockster-contrast'), background());

    // ---- By keyboard ----
    await mouse.move(m.x + 800, m.y + 200);
    s.set_string('hide-mode', 'autohide');
    win.activate(global.get_current_time());
    await waitFor(() => !dock.autohide.shown, 4000);
    await sleep(800);
    const group = Main.ctrlAltTabManager._items.find(item => item.root === dock);
    check('Ctrl+Alt+Tab has the dock', group?.name === 'Dock');
    Main.ctrlAltTabManager.focusGroup(group, global.get_current_time());
    await sleep(900);
    const at = () => dock.placedItems.indexOf(global.stage.key_focus);
    const first = at();
    check('chosen there, a hidden dock comes out, and is in use', dock.autohide.shown && first >= 0, `${dock.autohide.shown} ${first}`);
    await press(K.KEY_Right);
    await sleep(200);
    check('the arrow keys go along it', at() === first + 1, `${first} ${at()}`);
    await test._shot('access-keyboard');
    await sleep(4500);
    check('it stays out meanwhile', dock.autohide.shown);
    await press(K.KEY_Menu);
    await sleep(600);
    check('the Menu key opens a menu', Boolean(dock.menuManager.activeMenu));
    await press(K.KEY_Escape);
    await sleep(500);
    check('and Escape closes that first', !dock.menuManager.activeMenu && at() === first + 1, at());
    await press(K.KEY_Escape);
    await sleep(500);
    check('and then goes back to the window', !dock._hasKeys && global.display.focus_window === win, global.display.focus_window?.get_title());
    await waitFor(() => !dock.autohide.shown, 4000);
    check('the dock hides again', !dock.autohide.shown);
    win.minimize();
    await sleep(500);
    Main.ctrlAltTabManager.focusGroup(group, global.get_current_time());
    await sleep(700);
    const its = dock.icons.find(i => i.windows.includes(win));
    its.grab_key_focus();
    await sleep(200);
    await press(K.KEY_Return);
    await waitFor(() => !win.minimized, 3000);
    check('Enter opens an app', !win.minimized, `${its.has_key_focus()} ${global.stage.key_focus} ${its.windows.length}`);
    check('nothing of it is left on', St.Settings.get().high_contrast === false);
}
