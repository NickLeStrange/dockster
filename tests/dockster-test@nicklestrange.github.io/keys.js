// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "keys" (extension.js): the hotkeys, the numbers on the dock, hidden icons, and the start menu by keyboard, all
// with a keyboard of its own.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';
const SUPER = Clutter.KEY_Super_L;

export function typist(sleep) {
    const keyboard = global.stage.get_context().get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const send = async (key, state) => {
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState[state]);
        await sleep(50);
    };
    const down = key => send(key, 'PRESSED'), up = key => send(key, 'RELEASED');
    const press = async (...keys) => {
        for (const key of keys)
            await down(key);
        for (const key of keys.reverse())
            await up(key);
    };
    const type = async text => {
        for (const letter of text)
            await press(letter.charCodeAt(0));
    };
    return {down, up, press, type};
}

export async function keyChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks} = dock, {hotkeys} = docks;
    const {down, up, press} = typist(sleep), mouse = hand(sleep), {dockKeys} = hotkeys;
    const K = Clutter;
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    await mouse.move(800, 300);
    await waitFor(() => dock.icons.length === 2, 3000);
    await sleep(600);
    const icon = id => dock.icons.find(i => i.app.get_id() === id);
    const labels = () => dock.placedItems.map(i => i.frame._key.visible ? i.frame._key.text : '-').join('');

    // ---- Numbers ----
    check('no numbers at first', !dockKeys.isOpen && !/\d/.test(labels()), labels());
    await down(SUPER);
    await press(K.KEY_z);
    await sleep(300);
    await test._shot('keys-numbers');
    const all = labels();
    check('the hotkey puts a number on everything', dockKeys.isOpen && all === '1234567890'.slice(0, all.length) && all.length >= 3, all);
    global.settings.set_strv('favorite-apps', [OTHER]);
    await sleep(400);
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    await waitFor(() => dock.icons.length === 2, 3000);
    await sleep(400);
    check('and on what comes while they are there', dockKeys.isOpen && labels() === all &&
        [...dockKeys.items.values()].every((item, i) => item === dock.usableItems[i]), labels());
    Main.activateWindow(win);
    win.minimize();
    await sleep(400);
    await press(K.KEY_1);
    await sleep(500);
    check('held down, a number uses that app', !win.minimized && !dockKeys.isOpen && !/\d/.test(labels()), `${win.minimized} ${labels()}`);
    await up(SUPER);
    await down(SUPER);
    await press(K.KEY_z);
    await sleep(700);
    await up(SUPER);
    await sleep(100);
    check('let go without a choice, they go', !dockKeys.isOpen);
    await press(SUPER, K.KEY_z);
    await sleep(700);
    const stay = dockKeys.isOpen;
    win.minimize();
    await sleep(300);
    await press(K.KEY_1);
    await sleep(500);
    check('pressed shortly, they stay until one is chosen', stay && !dockKeys.isOpen && !win.minimized, `${stay} ${win.minimized}`);
    await press(SUPER, K.KEY_z);
    await press(K.KEY_Escape);
    const escaped = !dockKeys.isOpen;
    await press(SUPER, K.KEY_z);
    await press(SUPER, K.KEY_z);
    const again = !dockKeys.isOpen;
    check('Escape closes them, and so does the hotkey', escaped && again && Main.modalCount === 0, `${escaped} ${again} ${Main.modalCount}`);
    s.set_string('dock-keys-style', 'letters');
    await press(SUPER, K.KEY_z);
    const letters = labels();
    await press(K.KEY_Escape);
    s.reset('dock-keys-style');
    check('they can be letters', letters.startsWith('AB'), letters);

    // ---- Muting and hiding with them ----
    const {sounds} = docks, toggled = [];
    const {toggle} = sounds;
    sounds.toggle = apps => toggled.push(apps.map(a => a.get_id()).join());
    await down(SUPER);
    await press(K.KEY_z);
    await down(K.KEY_2);
    await press(K.KEY_m); // GNOME's own Super+M opens the notifications
    await up(K.KEY_2);
    const open = dockKeys.isOpen;
    await press(K.KEY_m);
    await press(K.KEY_1);
    await up(SUPER);
    sounds.toggle = toggle;
    await sleep(200);
    check('a number with M mutes that app, in either order', toggled.join(' ') === `${OTHER} ${TEST}` && open && !dockKeys.isOpen, `${toggled} ${open}`);
    check('and nothing of GNOME’s own opens', !Main.panel.statusArea.dateMenu.menu.isOpen && !win.minimized);
    const count = dock.placedItems.length;
    await press(SUPER, K.KEY_z);
    await down(K.KEY_2);
    await press(K.KEY_h);
    await up(K.KEY_2);
    await sleep(500);
    const hidden = !icon(OTHER) && dock.placedItems.length === count - 1;
    await press(SUPER, K.KEY_z);
    await sleep(300);
    await test._shot('keys-hidden');
    const faded = icon(OTHER)?.opacity;
    await down(K.KEY_2);
    await press(K.KEY_h);
    await up(K.KEY_2);
    await sleep(500);
    check('a number with H hides an icon', hidden, `${dock.placedItems.length} of ${count}`);
    check('hidden, it shows faintly with the numbers, and the same brings it back', faded === 110 && icon(OTHER)?.opacity === 255, `${faded} ${icon(OTHER)?.opacity}`);

    // ---- The icon of the app in use ----
    Main.activateWindow(win);
    await sleep(300);
    await press(SUPER, K.KEY_i);
    await sleep(500);
    const gone = !icon(TEST), running = Boolean(win.get_compositor_private());
    await press(SUPER, K.KEY_i);
    await sleep(500);
    check('a hotkey hides the icon of the app in use, and shows it again', gone && running && icon(TEST), `${gone} ${running}`);
    s.set_boolean('locked', true);
    await press(SUPER, K.KEY_i);
    await sleep(400);
    check('but not on a locked dock', Boolean(icon(TEST)));
    s.set_boolean('locked', false);

    // ---- The dock away and back ----
    const strut = () => Main.layoutManager.getWorkAreaForMonitor(dock.monitorIndex).height;
    const room = strut();
    await press(SUPER, K.KEY_b);
    await sleep(700);
    await test._shot('keys-away');
    const away = !dock.autohide.shown, more = strut() > room;
    await sleep(700);
    const stays = !dock.autohide.shown;
    await press(SUPER, K.KEY_z);
    await sleep(500);
    const out = dock.autohide.shown;
    await press(K.KEY_Escape);
    await sleep(1200);
    const back = !dock.autohide.shown;
    check('a hotkey puts the dock away, even one that is always there, and windows get its room', away && more && stays, `${away} ${more} ${stays}`);
    check('the numbers bring it out for as long as they show', out && back, `${out} ${back}`);
    await press(SUPER, K.KEY_b);
    await sleep(700);
    check('the same hotkey brings it back', dock.autohide.shown && strut() === room, `${strut()} ${room}`);
    s.set_string('hide-mode', 'autohide');
    await sleep(1500);
    const autohidden = !dock.autohide.shown;
    await press(SUPER, K.KEY_b);
    await sleep(1500);
    const kept = dock.autohide.shown;
    await press(SUPER, K.KEY_b);
    await sleep(900);
    check('one that hides by itself stays out until the hotkey again', autohidden && kept && !dock.autohide.shown, `${autohidden} ${kept}`);

    // ---- The start menu, or all apps ----
    const grid = () => Main.overview.visible && Main.overview.dash.showAppsButton.checked;
    await press(SUPER, K.KEY_x);
    await waitFor(grid, 3000);
    await sleep(500);
    const shown = grid();
    await press(SUPER, K.KEY_x);
    await waitFor(() => !Main.overview.visible, 3000);
    check('without a start menu, the hotkey shows all apps, and closes them', shown && !Main.overview.visible);
    s.set_boolean('start-menu-replaces', false);
    s.set_boolean('show-start-menu', true);
    await sleep(600);
    await press(SUPER, K.KEY_x);
    await waitFor(grid, 3000);
    const both = grid();
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 3000);
    check('with both on the dock too', both);
    s.set_boolean('start-menu-replaces', true);
    await sleep(1500);
    const start = () => dock.widgetFor('show-start-menu');
    const wasHidden = !dock.autohide.shown;
    await press(SUPER, K.KEY_x);
    const {bubble} = await waitFor(() => start().bubble?.isOpen && start(), 3000) ?? {};
    await sleep(500);
    await test._shot('keys-start');
    const [, by] = bubble?._boxPointer.get_transformed_position() ?? [], [, bh] = bubble?._boxPointer.get_transformed_size() ?? [];
    check('with the start menu instead, it opens that, over a dock that comes out for it', wasHidden && bubble?.isOpen && !Main.overview.visible &&
        by + bh <= dock.placement.shownRect().y + 12, `${wasHidden} ${by + bh} ${dock.placement.shownRect().y}`);

    // ---- The start menu by keyboard ----
    const at = () => global.stage.key_focus, name = () => at()?.accessible_name;
    const rows = () => bubble._list.get_children().filter(r => r.app);
    const t0 = GLib.get_monotonic_time();
    await press(K.KEY_Down);
    await waitFor(() => at() === rows()[0], 8000);
    const took = Math.round((GLib.get_monotonic_time() - t0) / 1000);
    const first = at() === rows()[0];
    const now = `${at()} ${bubble.columns.map(c => `${c.rows.length}${c.apps}`)} ${took} ms`;
    await press(K.KEY_Down);
    await press(K.KEY_Down);
    const third = at() === rows()[2];
    await press(K.KEY_Up);
    const second = at() === rows()[1];
    await press(K.KEY_End);
    const last = at() === rows().at(-1);
    await sleep(300);
    const box = bubble._scroll.get_transformed_position()[1] + bubble._scroll.height;
    const inView = at().get_transformed_position()[1] + at().height <= box + 1;
    await press(K.KEY_Home);
    await press(K.KEY_Up);
    check('the arrows go through the apps, and back to the search', first && second && third && last && bubble.search.contains(at()), [first, third, second, last, now]);
    check('scrolling along', inView);
    await press(K.KEY_Left);
    const chosen = name();
    await press(K.KEY_Down);
    const next = name(), listed = rows().length;
    await sleep(200);
    await test._shot('keys-category');
    check('left of them are the categories, which show their apps at once', chosen && next && chosen !== next && bubble._category !== 'all', `${chosen}, ${next}: ${listed}`);
    await press(K.KEY_Home);
    await press(K.KEY_Right);
    await press(K.KEY_Right);
    const side = bubble._row.get_last_child().contains(at());
    await press(K.KEY_t);
    await press(K.KEY_e);
    await press(K.KEY_s);
    await sleep(300);
    check('right of them the folders and power buttons', side);
    check('typing anywhere searches', bubble.search.text === 'tes' && bubble.search.contains(at()), bubble.search.text);
    win.minimize();
    await sleep(300);
    const found = rows().findIndex(r => r.app.get_id() === TEST);
    for (let i = 0; i <= found; i++)
        await press(K.KEY_Down);
    await press(K.KEY_Return);
    await sleep(700);
    check('Enter opens the app', found >= 0 && !bubble.isOpen && !win.minimized, `${found} ${bubble.isOpen} ${win.minimized}`);
    await press(SUPER, K.KEY_x);
    await waitFor(() => bubble.isOpen, 3000);
    await sleep(300);
    await press(SUPER, K.KEY_x);
    await sleep(400);
    check('the hotkey closes the start menu too', !bubble.isOpen);
    s.set_strv('hidden-icons', ['widget:show-start-menu']);
    await sleep(500);
    await press(SUPER, K.KEY_x);
    await waitFor(grid, 3000);
    const alone = grid();
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 3000);
    s.reset('hidden-icons');
    check('with both hidden, it shows all apps', alone);

    // ---- Its icon ----
    await sleep(500);
    const startIcon = () => start().image.pictures[0].get_children().find(actor => actor instanceof St.Icon);
    const picture = () => startIcon().gicon?.to_string() ?? startIcon().icon_name;
    const own = picture();
    s.set_string('start-menu-icon', 'logo:ubuntu');
    await sleep(300);
    await test._shot('keys-logo');
    const logo = picture();
    s.set_string('start-menu-icon', 'system');
    await sleep(200);
    const system = picture();
    s.set_string('start-menu-icon', 'file:///nowhere.png');
    await sleep(200);
    const missing = picture();
    s.reset('start-menu-icon');
    check('the start menu has the icon the user chose, or GNOME’s own if it is gone', logo.endsWith('/logos/ubuntu.svg') &&
        system.includes('distributor-logo') && missing === own, `${own}; ${logo}; ${system}; ${missing}`);

    // ---- Changed hotkeys ----
    let settings = 0;
    const {openSettings} = docks;
    docks.openSettings = () => settings++;
    await press(SUPER, K.KEY_comma);
    const once = settings;
    s.set_strv('key-settings', ['<Control><Alt>j']);
    await sleep(300);
    await press(SUPER, K.KEY_comma);
    await press(K.KEY_Control_L, K.KEY_Alt_L, K.KEY_j);
    const twice = settings;
    s.set_strv('key-settings', []);
    await sleep(300);
    await press(K.KEY_Control_L, K.KEY_Alt_L, K.KEY_j);
    delete docks.openSettings;
    check('a hotkey opens the settings; it can be another, or none', once === 1 && twice === 2 && settings === 2 && openSettings, `${once} ${twice} ${settings}`);
}
