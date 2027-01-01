// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "finding" (extension.js): files dropped on an app, those opened last with it, files in the start menu, and drives.
// There are no drives in the sandbox: folders stand in for them here.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {find, items} from './displays.js';

const ECHO = 'org.test.Echo.desktop', SYSTEM = 'org.test.System.desktop';

const texts = actor => [actor.text ?? '', ...actor.get_children().flatMap(texts)];

export async function findingChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock;
    const mouse = hand(sleep), away = () => mouse.move(m.x + 1500, m.y + 80), home = GLib.get_home_dir();
    const opened = async () => {
        const file = '/tmp/ran-echo';
        await waitFor(() => GLib.file_test(file, GLib.FileTest.EXISTS), 4000);
        await sleep(100);
        const text = GLib.file_test(file, GLib.FileTest.EXISTS) ? new TextDecoder().decode(GLib.file_get_contents(file)[1]) : '';
        GLib.unlink(file);
        return decodeURIComponent(text.trim().split('\n').slice(1).join());
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    global.settings.set_strv('favorite-apps', [ECHO, SYSTEM]);
    await waitFor(() => dock.icons.length >= 3, 5000);
    const names = ['drag me.txt', 'holiday plans.txt', 'budget.ods'];
    names.forEach(name => GLib.file_set_contents(`${home}/${name}`, 'hello'));

    // ---- Dropped on an app ----
    win.move_resize_frame(false, 480, 200, 640, 420);
    win.activate(global.get_current_time());
    await sleep(800);
    const drops = dock.fileDrops, drag = async icon => {
        await mouse.move(800, 430);
        await sleep(150);
        await mouse.button('PRESSED');
        await mouse.move(840, 470);
        await mouse.over(icon);
        await sleep(300);
    };
    await drag(dock.iconFor(ECHO));
    const text = drops.label?.text;
    await test._shot('finding-drop');
    await mouse.drop();
    const dropped = await opened();
    check('a file dropped on an app is opened with it', text === 'Open “drag me.txt” with “Echo”' && dropped.endsWith('/drag me.txt'), `${text}; ${dropped}`);
    await drag(dock.icons.find(icon => icon.app.get_windows().includes(win)));
    const refused = drops.label?.text;
    await mouse.drop();
    check('an app that can’t says so', refused?.includes('can’t open files'), refused);
    await away();

    // ---- Opened last ----
    const bookmark = (name, app, day) => `<bookmark href="${Gio.File.new_for_path(`${home}/${name}`).get_uri()}" added="2026-01-0${day}T10:00:00Z" ` +
        `modified="2026-01-0${day}T10:00:00Z" visited="2026-01-0${day}T10:00:00Z"><info><metadata owner="http://freedesktop.org">` +
        `<mime:mime-type type="text/plain"/><bookmark:applications><bookmark:application name="${app}" exec="&apos;x %u&apos;" ` +
        `modified="2026-01-0${day}T10:00:00Z" count="1"/></bookmark:applications></metadata></info></bookmark>`;
    GLib.file_set_contents(`${home}/.local/share/recently-used.xbel`, '<?xml version="1.0" encoding="UTF-8"?><xbel version="1.0" ' +
        'xmlns:bookmark="http://www.freedesktop.org/standards/desktop-bookmarks" xmlns:mime="http://www.freedesktop.org/standards/shared-mime-info">' +
        `${bookmark('budget.ods', 'Echo', 1)}${bookmark('gone.txt', 'Echo', 4)}${bookmark('holiday plans.txt', 'Echo', 2)}${bookmark('drag me.txt', 'Someone', 3)}</xbel>`);
    const recent = async id => {
        const menu = dock.iconFor(id).openMenu();
        await sleep(700);
        return {menu, list: find(menu, 'Recent Files')};
    };
    const {menu, list} = await recent(ECHO);
    list?.menu.open(false);
    await sleep(300);
    await test._shot('finding-recent');
    const rows = list?.menu._getMenuItems() ?? [], shown = rows.map(row => row.label.text).join();
    check('an app’s menu has the files opened last with it, those still there', list?.visible && shown === 'holiday plans.txt,budget.ods', shown);
    rows[0]?.activate(null);
    const again = await opened();
    menu.close(false);
    check('and opens them', again.endsWith('/holiday plans.txt'), again);
    const none = await recent(SYSTEM);
    check('an app without any has no such list', !none.list?.visible, items(none.menu).map(i => i.label?.text));
    none.menu.close(false);
    const privacy = new Gio.Settings({schema_id: 'org.gnome.desktop.privacy'});
    privacy.set_boolean('remember-recent-files', false);
    const secret = await recent(ECHO);
    check('nor if the user wants nothing remembered', !secret.list?.visible);
    secret.menu.close(false);
    privacy.reset('remember-recent-files');

    // ---- In the start menu ----
    s.set_boolean('show-start-menu', true);
    const start = await waitFor(() => dock.widgetFor('show-start-menu'), 3000);
    await sleep(500);
    start.activate();
    await sleep(600);
    const {bubble} = start;
    bubble._search.text = 'holiday';
    const files = await waitFor(() => bubble._files.rows.length && bubble._files.rows, 12000);
    await test._shot('finding-start');
    check('the start menu finds files too', files?.some(row => row.file.get_basename() === 'holiday plans.txt'), files?.map(row => row.file.get_uri()));
    bubble._search.text = '';
    await sleep(500);
    check('only while something is typed', !bubble._files.rows.length && !bubble._files._timeoutId);
    s.set_boolean('start-menu-files', false);
    bubble.close(false);
    start.activate();
    await sleep(500);
    bubble._search.text = 'holiday';
    await sleep(1500);
    check('not if that is turned off', !bubble._files.rows.length && bubble._search.hint_text === 'Search apps', bubble._search.hint_text);
    bubble.close(false);
    s.reset('start-menu-files');

    // ---- Drives ----
    const gone = [];
    const drive = (name, removable) => {
        GLib.mkdir_with_parents(`${home}/${name}`, 0o755);
        const location = Gio.File.new_for_path(`${home}/${name}`);
        return {
            name, get_name: () => name, get_icon: () => new Gio.ThemedIcon({name: 'drive-removable-media'}), get_default_location: () => location, get_drive: () => null,
            can_eject: () => removable, can_unmount: () => true, is_shadowed: () => false,
            eject_with_operation: () => Promise.resolve(gone.push(name)), unmount_with_operation: () => Promise.reject(new Gio.IOErrorEnum({code: Gio.IOErrorEnum.BUSY, message: 'It is busy'})),
        };
    };
    const {drives} = docks, monitor = drives._monitor;
    let there = [drive('Stick', true), drive('Inside', false)];
    drives._monitor = {get_mounts: () => there, disconnectObject: () => monitor.disconnectObject(drives)};
    GLib.file_set_contents(`${home}/Stick/photo.txt`, 'hello');
    const changed = () => dock.queueRedisplay(), icons = () => dock.items.drives;
    changed();
    await waitFor(() => icons().size === 1, 3000);
    await sleep(500);
    await test._shot('finding-drive');
    const [stick] = icons().values();
    check('a stick that is put in is on the dock, a drive inside isn’t', icons().size === 1 && stick.labelText === 'Stick' && stick.placeKey.startsWith('drive:'), [...icons().keys()]);
    await mouse.click(stick);
    await sleep(600);
    const popup = Main.uiGroup.get_children().some(actor => actor.visible && texts(actor).some(text => text?.includes('photo')));
    await test._shot('finding-drive-open');
    check('a click shows what is on it', popup);
    await mouse.click(stick);
    await sleep(500);
    s.set_string('show-drives', 'all');
    const both = await waitFor(() => icons().size === 2, 3000);
    const inside = [...icons().values()].find(icon => icon.mount.name === 'Inside');
    const drivesMenu = inside.openMenu();
    await sleep(300);
    const labels = items(drivesMenu).map(i => i.label?.text).filter(Boolean);
    drivesMenu.close(false);
    check('all drives can be, with Eject in their menu', both && ['Open in Files', 'Eject'].every(label => labels.includes(label)), labels);
    const ejectMenu = stick.openMenu();
    await sleep(300);
    await test._shot('finding-drive-menu');
    find(ejectMenu, 'Eject').activate(null);
    await sleep(500);
    const titles = Main.messageTray.getSources().flatMap(source => source.notifications.map(note => note.title));
    check('which takes it out, and says so', gone.join() === 'Stick' && titles.includes('Stick can be unplugged now'), `${gone}; ${titles}`);
    there = [];
    changed();
    check('then it is off the dock', await waitFor(() => icons().size === 0, 3000));
    there = [drive('Stick', true)];
    changed();
    await waitFor(() => icons().size === 1, 3000);
    const lastMenu = [...icons().values()][0].openMenu();
    await sleep(300);
    find(lastMenu, 'Don’t Show Drives').activate(null);
    await sleep(500);
    const told = Main.messageTray.getSources().flatMap(source => source.notifications.map(note => note.title));
    check('from its menu, drives are kept off for good', !icons().size && s.get_string('show-drives') === 'none' &&
        told.includes('Drives are off your dock'), told);
    drives._monitor = monitor;
    s.reset('show-drives');
}
