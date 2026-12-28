// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "grouping" (extension.js): windows under another app's icon, by menu and by themselves, and AppImages dropped on
// the dock (testappimage.py).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {find, items} from './displays.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop', STRAY = 'io.github.dockster.Stray';
const DOCK = 'dockster@nicklestrange.github.io';

export async function groupingChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, mouse = hand(sleep), {docks} = dock;
    const apps = () => dock.icons.map(i => i.app.get_name()).join(), titles = icon => icon.windows.map(w => w.get_title()).sort().join();
    const rules = () => s.get_value('window-groups').recursiveUnpack();
    const program = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('testapp.py').get_path();
    const start = (id, title) => Gio.Subprocess.new(['python3', program, id, title], 0);
    const away = () => mouse.move(m.x + 1500, m.y + 80);
    const choose = async (icon, label) => {
        const menu = icon.openMenu();
        await sleep(300);
        const list = find(menu, 'Group Windows');
        list.menu.open(false);
        await sleep(300);
        await test._shot(`grouping-menu-${label.split(' ')[0].toLowerCase()}`);
        const item = find(list.menu, label), all = items(list.menu).map(i => i.label?.text).filter(Boolean);
        item?.activate(Clutter.get_current_event());
        menu.close(false);
        await sleep(700);
        return all;
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    Main.overview.hide();
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', []);
    await away();
    await waitFor(() => dock.icons.length === 2, 5000);
    const icon = id => dock.iconFor(id);

    // ---- By menu ----
    const {whoIsApp} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/dock/windowGroups.js`);
    const nameless = {get_id: () => 'window:9', is_window_backed: () => true, get_name: () => 'Unknown', get_windows: () => [{get_wm_class: () => null}]};
    check('a window that hasn’t said what it is can’t be put anywhere', whoIsApp(nameless) === null && whoIsApp(nameless, {get_wm_class: () => 'A'}) === 'class:A');
    let stray = start(STRAY, 'Settings of it');
    await waitFor(() => dock.icons.length === 3, 9000);
    await waitFor(() => apps().includes(STRAY), 5000);
    await sleep(500);
    check('a window that counts as another app has its own icon', apps().split(',').length === 3 && !Object.keys(rules()).length, apps());
    const strange = () => dock.icons.find(i => i.app.is_window_backed());
    const offered = await choose(strange(), 'Dockster Test'.slice(9));
    check('its menu offers the open apps to put it under', offered.includes('Test') && offered.includes('Other') && !offered.includes('Windows This App Opens'), offered);
    check('there it goes under that icon', !strange() && icon(TEST).windows.length === 2 && titles(icon(TEST)) === 'Dockster Test,Settings of it' && icon(TEST).stackCount === 2,
        `${apps()}: ${titles(icon(TEST))}`);
    check('by its class, as it has no launcher', rules()[`class:${STRAY}`] === TEST, JSON.stringify(rules()));
    await mouse.over(icon(TEST));
    await waitFor(() => dock.previews.isOpen, 3000);
    await sleep(500);
    await test._shot('grouping-previews');
    check('both are in the previews', dock.previews._cards.size === 2, dock.previews._cards.size);
    await away();
    const member = icon(TEST).windows.find(w => w.get_title() === 'Settings of it');
    check('it is minimised into that icon', docks.minimizeEffect.target(member).icon === icon(TEST));
    member.activate(global.get_current_time());
    await sleep(400);
    icon(TEST).activate();
    await sleep(900);
    check('a click minimises them all', icon(TEST).windows.length === 2 && icon(TEST).windows.every(w => w.minimized));
    icon(TEST).activate();
    await sleep(900);
    check('and brings them all back', icon(TEST).windows.every(w => !w.minimized));
    s.set_boolean('stack-windows', false);
    await sleep(500);
    check('without stacks each window has an icon', dock.windowIcons.all.length === 1 && dock.windowIcons.all[0].app === icon(TEST).app, dock.windowIcons.all.length);
    s.reset('stack-windows');
    stray.force_exit();
    await waitFor(() => icon(TEST).windows.length === 1, 5000);
    check('closed, it is one less', icon(TEST).stackCount === 1);
    stray = start(STRAY, 'Settings again');
    await waitFor(() => icon(TEST).windows.length === 2, 9000);
    await sleep(300);
    check('it is remembered for the next time', titles(icon(TEST)) === 'Dockster Test,Settings again' && dock.icons.length === 2, apps());
    global.settings.set_strv('favorite-apps', [TEST]);
    await sleep(600);
    check('also under a pinned one', icon(TEST).windows.length === 2 && dock.icons.length === 2, apps());
    s.set_value('app-groups', new GLib.Variant('a(ssas)', [['g', 'Tools', [TEST, OTHER]]]));
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    await sleep(600);
    check('and one in an app folder', dock.groupIcons.length === 1 && !dock.icons.length, apps());
    s.reset('app-groups');
    global.settings.set_strv('favorite-apps', []);
    await sleep(600);
    const hosts = await choose(icon(TEST), 'Ungroup');
    check('the menu gives it its own icon again', hosts.includes('Windows This App Opens') && strange()?.windows.length === 1 && icon(TEST).windows.length === 1 &&
        !Object.keys(rules()).length, `${hosts}; ${apps()}`);
    stray.force_exit();
    await waitFor(() => !strange(), 5000);

    // An app with a launcher.
    await choose(icon(OTHER), 'Test');
    check('an app with a launcher goes under another too', rules()[OTHER] === TEST && dock.icons.length === 1 && icon(TEST).windows.length === 2, apps());
    global.settings.set_strv('favorite-apps', [OTHER]);
    await sleep(600);
    check('unless it is pinned', dock.icons.length === 2 && icon(OTHER).windows.length === 1 && icon(TEST).windows.length === 1, apps());
    global.settings.set_strv('favorite-apps', []);
    s.reset('window-groups');
    await sleep(600);
    check('without the rule it is as before', dock.icons.length === 2);

    // ---- By itself ----
    win.activate(global.get_current_time());
    await sleep(500);
    stray = start(STRAY, 'Not yet');
    await waitFor(strange, 9000);
    stray.force_exit();
    await waitFor(() => !strange(), 5000);
    check('nothing is grouped by itself unless asked for', !Object.keys(rules()).length);
    await choose(icon(TEST), 'Windows This App Opens');
    check('asked for in the menu', s.get_strv('group-openers').join() === TEST);
    win.activate(global.get_current_time());
    await sleep(500);
    stray = start(STRAY, 'Opened by it');
    await waitFor(() => icon(TEST).windows.length === 2, 9000);
    await sleep(300);
    await test._shot('grouping-by-itself');
    check('what appears while the app is in use goes under it', !strange() && rules()[`class:${STRAY}`] === TEST && titles(icon(TEST)) === 'Dockster Test,Opened by it',
        `${JSON.stringify(rules())} ${titles(icon(TEST))}`);
    icon(TEST).openMenu();
    await sleep(300);
    find(icon(TEST).menu, 'Quit 2 Windows')?.activate(Clutter.get_current_event());
    check('Quit closes them all', await waitFor(() => !icon(TEST), 6000));
    const again = start('io.github.dockster.Test', 'Dockster Test');
    await waitFor(() => icon(TEST)?.windows.length === 1, 9000);
    await sleep(700);
    s.reset('window-groups');
    const [other] = icon(OTHER).windows;
    other.activate(global.get_current_time());
    await sleep(500);
    stray = start(STRAY, 'By another');
    await waitFor(strange, 9000);
    check('not what appears while another is', Boolean(strange()) && !Object.keys(rules()).length, JSON.stringify(rules()));
    stray.force_exit();
    await waitFor(() => !strange(), 5000);
    const {launches} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/dock/launching.js`);
    icon(TEST).windows[0].activate(global.get_current_time());
    await sleep(500);
    Object.assign(launches, {id: OTHER, time: GLib.get_monotonic_time()});
    other.delete(global.get_current_time());
    await waitFor(() => !icon(OTHER), 5000);
    icon(TEST).windows[0].activate(global.get_current_time());
    const reopened = start('io.github.dockster.Other', 'Other App');
    await waitFor(() => icon(OTHER), 9000);
    check('nor what the user starts from the dock', Boolean(icon(OTHER)) && !Object.keys(rules()).length, JSON.stringify(rules()));
    s.reset('group-openers');

    // ---- An AppImage ----
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    const folder = Gio.File.new_for_path(`${GLib.get_home_dir()}/Inbox`);
    folder.make_directory_with_parents(null);
    dock.pinFolder(folder.get_uri());
    const source = icon(TEST).windows[0];
    source.move_resize_frame(false, m.x + 480, m.y + 200, 640, 420);
    source.activate(global.get_current_time());
    await sleep(900);
    const pick = async () => {
        await mouse.move(m.x + 800, m.y + 430);
        await sleep(150);
        await mouse.button('PRESSED');
        await mouse.move(m.x + 840, m.y + 470, 14);
    };
    const between = async () => {
        const [x] = mouse.middle(icon(TEST)), [x2, y] = mouse.middle(icon(OTHER));
        await mouse.move((x + x2) / 2, y, 20);
        await sleep(300);
        await mouse.move((x + x2) / 2 + 2, y, 3);
        await sleep(300);
    };
    const {preview} = dock.iconDrops, drops = dock.fileDrops;
    win = source;
    await pick();
    await between();
    await test._shot('grouping-appimage-over');
    check('an AppImage dragged over the dock has a place there', preview.text === 'Pin “Some App” to the dock' && preview.target?.before === OTHER, `${preview.text} ${preview.target?.before}`);
    await mouse.move(...mouse.middle(dock.items.folders.get(folder.get_uri())), 12);
    await sleep(300);
    check('a folder takes it as any file', drops.icon?.file.equal(folder) && !preview.target, `${drops.label?.text} ${JSON.stringify(preview.target)}`);
    for (let i = 0; i < 4; i++)
        await mouse.move(...mouse.middle(dock.items.folders.get(folder.get_uri())), 2);
    check('and stays marked', drops.icon?.file.equal(folder) && !preview.target);
    await mouse.move(m.x + 800, m.y + 600, 12);
    await sleep(300);
    check('away from the dock it is let go of', !preview.target && !drops.icon);
    await mouse.button('RELEASED');
    await sleep(500);
    check('dropped elsewhere, nothing happens', !preview.active && dock.icons.length === 2);
    s.set_boolean('locked', true);
    await pick();
    await between();
    check('nor on a locked dock', !preview.active);
    await mouse.button('RELEASED');
    s.reset('locked');
    await sleep(500);
    await pick();
    await between();
    // (slower than here, to see what is there meanwhile)
    const {_appIsThere: appIsThere} = drops, there = [];
    drops._appIsThere = async (...args) => {
        await appIsThere.apply(drops, args);
        await sleep(1500);
    };
    const order = () => dock.zoomItems.map(item => item.place ? 'pending' : item.placeKey).filter(Boolean);
    const watchId = global.stage.connect('after-paint', () => there.push(order().slice(0, order().indexOf(OTHER) + 1).length));
    await mouse.button('RELEASED');
    const favourites = () => global.settings.get_strv('favorite-apps');
    const pending = await waitFor(() => dock.items.pending[0], 1000);
    await sleep(600);
    await away();
    await test._shot('grouping-appimage-pending');
    const at = order();
    check('until it is ready, something is in its place', pending?.labelText === 'Adding Some App…' && pending.mapped && at[at.indexOf('pending') + 1] === OTHER &&
        at[at.indexOf('pending') - 1] === TEST && favourites().length === 2 && dock.busy, at);
    await mouse.click(pending, Clutter.BUTTON_SECONDARY);
    check('which does nothing when it is clicked', !dock.menuOpen && !pending.menu);
    await waitFor(() => favourites().length === 3, 12000);
    await sleep(300);
    global.stage.disconnect(watchId);
    const from = there.findIndex(count => count > Math.min(...there));
    check('then its icon comes at once, with no gap', !dock.items.pending.length && new Set(there.slice(from)).size === 1, there.slice(from).join(' '));
    await sleep(800);
    await away();
    const [, id] = favourites(), dropped = icon(id), info = dropped?.app.get_app_info();
    await test._shot('grouping-appimage');
    check('let go there, it is pinned there', id?.startsWith('dockster-appimage-some-app-') && dock.icons.length === 3, favourites());
    check('with the name and picture that are in the file', dropped?.app.get_name() === 'Some App Indeed' && info.get_icon()?.get_file?.()?.get_path().endsWith('.svg') &&
        info.get_startup_wm_class() === 'io.github.dockster.Dropped', `${dropped?.app.get_name()} ${info?.get_icon()?.to_string()}`);
    const path = `${GLib.get_home_dir()}/Some_App-1.0-x86_64.AppImage`;
    check('which can be started, and hasn’t been', info?.get_commandline() === `'${path}' '--its-own' %F` && GLib.file_test(path, GLib.FileTest.IS_EXECUTABLE) &&
        !GLib.file_test('/tmp/it-ran', GLib.FileTest.EXISTS), info?.get_commandline());
    drops._appIsThere = () => Promise.reject(new Error('A made-up problem.'));
    const failing = drops._pin([Gio.File.new_for_path(path)], {before: null, area: null});
    const had = dock.items.pending.length;
    await failing;
    await sleep(300);
    check('if it can’t be added, that goes away', had === 1 && !dock.items.pending.length && dock.icons.length === 3, `${had} ${dock.items.pending.length}`);
    delete drops._appIsThere;
    const nothing = Gio.File.new_for_path(`${GLib.get_home_dir()}/nothing.AppImage`), modeOf = file => file.query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode');
    const [wasMode, iconsBefore] = [modeOf(nothing), dock.icons.length];
    await drops._pin([nothing], {before: null, area: null});
    await sleep(300);
    check('a file that only has the name of one isn’t pinned, nor made a program', modeOf(nothing) === wasMode && dock.icons.length === iconsBefore && !dock.items.pending.length,
        `${wasMode} ${modeOf(nothing)}, ${iconsBefore} ${dock.icons.length}, ${dock.items.pending.length}`);
    await drops._pin(['Sly', 'broken-thing-2.1'].map(name => Gio.File.new_for_path(`${GLib.get_home_dir()}/${name}.AppImage`)), {before: null, area: null});
    await sleep(800);
    await test._shot('grouping-appimages');
    const [, , , sly, broken] = favourites().map(key => icon(key)?.app);
    check('a picture outside of the file isn’t followed', sly?.get_name() === 'Some App Indeed' && !sly.get_app_info().get_icon().to_string().includes('/'), sly?.get_app_info().get_icon().to_string());
    check('one that can’t be read has its file’s name, and the picture of an unknown file', broken?.get_name() === 'Broken thing' && Boolean(broken.get_app_info().get_icon()),
        `${broken?.get_name()} ${broken?.get_app_info().get_icon()?.to_string()}`);
    const menu = dropped.openMenu(), uninstall = await waitFor(() => find(menu, 'Uninstall…')?.visible && find(menu, 'Uninstall…'), 4000);
    check('it can have another icon, and be uninstalled', Boolean(find(menu, 'Change Icon…')) && Boolean(uninstall));
    menu.close(false);
    await sleep(300);
    Object.defineProperty(menu, 'room', {value: [600, 250], configurable: true}); // as on a small screen
    menu.open(false);
    const long = find(menu, 'More Ways to Open').menu;
    long.open(false);
    await sleep(400);
    await test._shot('grouping-small');
    const [bottom, edge] = [long.actor, menu._scroll].map(actor => Math.round(actor.get_transformed_position()[1] + actor.height));
    check('on a small screen, what is unfolded in a menu scrolls', menu.actor.height <= 330 && bottom <= edge + 1 && long.actor.height > 50 &&
        menu._scroll.vadjustment.upper > menu._scroll.vadjustment.page_size,
        `${menu.actor.height} high, ${long.actor.height} of it unfolded, down to ${bottom} of ${edge}`);
    delete menu.room;
    menu.close(false);
    const {remove} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/dock/uninstall.js`);
    await remove(id, info.get_filename());
    await waitFor(() => !Shell.AppSystem.get_default().lookup_app(id), 9000);
    await sleep(500);
    check('then its launcher is gone, and the file is still there', !icon(id) && GLib.file_test(path, GLib.FileTest.EXISTS) && !GLib.file_test(info.get_filename(), GLib.FileTest.EXISTS));
    [again, reopened].forEach(process => process.force_exit());
}
