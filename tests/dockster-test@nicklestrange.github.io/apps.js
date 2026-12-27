// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "apps" (extension.js): what can be done with a single app. The terminal, the password prompt and the programs
// are stand-ins that write down what they were asked (shell.sh); the window for choosing a file is one here.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {find, items} from './displays.js';
import {typist} from './keys.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';
const ECHO = 'org.test.Echo.desktop', SYSTEM = 'org.test.System.desktop';
const PORTAL = `<node><interface name="org.freedesktop.portal.FileChooser"><method name="OpenFile">
<arg type="s" direction="in"/><arg type="s" direction="in"/><arg type="a{sv}" direction="in"/><arg type="o" direction="out"/></method></interface></node>`;

export async function appChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks} = dock;
    const mouse = hand(sleep), {press} = typist(sleep);
    const ran = async what => {
        const file = `/tmp/ran-${what}`;
        await waitFor(() => GLib.file_test(file, GLib.FileTest.EXISTS), 4000);
        await sleep(150);
        const text = GLib.file_test(file, GLib.FileTest.EXISTS) ? new TextDecoder().decode(GLib.file_get_contents(file)[1]) : '';
        GLib.unlink(file);
        return text.trim().split('\n');
    };
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', [TEST, OTHER, ECHO, SYSTEM]);
    await waitFor(() => dock.icons.length === 4, 5000);
    await sleep(500);
    const icon = id => dock.icons.find(i => i.app.get_id() === id);
    const inMenu = async (id, list, label) => {
        const menu = icon(id).openMenu();
        await sleep(300);
        const sub = list ? find(menu, list) : null;
        sub?.menu.open(false);
        const entry = sub ? sub.menu._getMenuItems().find(i => i.label.text.startsWith(label)) : find(menu, label);
        return {menu, sub, entry, labels: items(menu).map(i => i.label?.text).filter(Boolean), inside: sub?.menu._getMenuItems().map(i => i.label.text) ?? []};
    };
    const choose = async (...args) => {
        const {entry, menu} = await inMenu(...args);
        entry?.activate(Clutter.get_current_event());
        menu.close(false);
        return Boolean(entry);
    };
    const dialog = () => Main.uiGroup.get_children().concat(Main.layoutManager.modalDialogGroup.get_children()).findLast(a => a.buttonLayout && a.visible);
    const button = label => dialog().buttonLayout.get_children().find(b => b.label === label || b.get_accessible_name?.() === label);

    // ---- Ways to open ----
    const {menu, labels, inside} = await inMenu(SYSTEM, 'More Ways', 'In a Terminal');
    await sleep(300);
    await test._shot('apps-menu');
    menu.close(false);
    check('the menu has the ways to open an app, its icon, and hiding it', ['More Ways to Open', 'Change Icon…', 'Hide Icon'].every(l => labels.includes(l)) &&
        !labels.includes('If It Won’t Quit') && inside.length === 4, `${labels}; ${inside}`);
    await choose(ECHO, 'More Ways', 'In a Terminal');
    const plain = await ran('terminal');
    check('it opens in the terminal, which stays for reading', plain[0] === 'sh' && plain.at(-1) === '/tmp/bin/echo-args' && plain.join(' ').includes('read'), plain);
    await choose(SYSTEM, 'More Ways', 'In a Terminal, as');
    const full = await ran('terminal');
    check('or there as administrator, with the way to the screen but not the user’s own folder', full.includes('pkexec') &&
        full.at(-2).endsWith('/true') && full.some(w => w.startsWith('WAYLAND_DISPLAY=/')) && !full.some(w => w.startsWith('XDG_RUNTIME')), full.slice(3));
    await choose(SYSTEM, 'More Ways', 'As Administrator');
    const admin = await ran('pkexec');
    check('as administrator, the system is asked, which asks for the password', admin[0] === 'env' && admin.at(-1) === '--%f 100%' && admin.at(-2).endsWith('/true'), admin);
    const unsafe = await inMenu(ECHO, 'More Ways', 'As Administrator');
    unsafe.menu.close(false);
    check('not a program that others could have changed', !unsafe.entry && unsafe.inside.length === 2, unsafe.inside);

    // ---- Start options ----
    icon(ECHO).activate();
    const without = await ran('echo');
    await choose(ECHO, 'More Ways', 'Start Options');
    await waitFor(dialog, 2000);
    await sleep(300);
    dialog().entry.text = '--name "two words';
    dialog().save();
    await sleep(200);
    const refused = Boolean(dialog()?.entry);
    dialog().entry.text = '--name "two words" 50%';
    await sleep(200);
    await test._shot('apps-options');
    await press(Clutter.KEY_Return);
    await sleep(700);
    const kept = s.get_value('app-arguments').deepUnpack()[ECHO];
    icon(ECHO).activate();
    const given = await ran('echo');
    check('an app gets the options the user typed, as they are', without.join() === '0' && given.join('|') === '3|--name|two words|50%', `${without}; ${given}`);
    check('a missing quotation mark isn’t let through', refused && kept === '--name "two words" 50%', kept);
    await choose(ECHO, 'More Ways', 'In a Terminal');
    const both = await ran('terminal');
    check('in a terminal too', both.slice(-3).join('|') === '--name|two words|50%', both);
    s.reset('app-arguments');

    // ---- Its icon ----
    const node = Gio.DBusNodeInfo.new_for_xml(PORTAL).interfaces[0], asked = [];
    let answer = [0, {uris: new GLib.Variant('as', ['file:///usr/share/icons/hicolor/index.theme'])}];
    const image = '/tmp/own.svg';
    GLib.file_set_contents(image, '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="30" fill="#00c040"/></svg>');
    answer[1].uris = new GLib.Variant('as', [`file://${image}`]);
    Gio.DBus.session.register_object('/org/freedesktop/portal/desktop', node, (_c, sender, _p, _i, _m, params, invocation) => {
        const [, title, options] = params.recursiveUnpack();
        asked.push(title);
        const path = `/org/freedesktop/portal/desktop/request/${sender.slice(1).replaceAll('.', '_')}/${options.handle_token}`;
        invocation.return_value(new GLib.Variant('(o)', [path]));
        Gio.DBus.session.emit_signal(null, path, 'org.freedesktop.portal.Request', 'Response', new GLib.Variant('(ua{sv})', answer));
    }, null, null);
    Gio.bus_own_name(Gio.BusType.SESSION, 'org.freedesktop.portal.Desktop', Gio.BusNameOwnerFlags.REPLACE, null, null, null);
    await sleep(500);
    const picture = i => i.image.pictures[0].gicon?.to_string() ?? '';
    const before = picture(icon(ECHO));
    await choose(ECHO, null, 'Change Icon');
    await waitFor(() => picture(icon(ECHO)).endsWith('own.svg'), 3000);
    await sleep(400);
    await test._shot('apps-icon');
    const after = picture(icon(ECHO)), colour = dock.markColours(icon(ECHO).app)[0];
    check('an app can have the user’s own image, chosen in the usual window', asked.join() === 'Icon for Echo' && after.endsWith('own.svg') &&
        !before.endsWith('own.svg'), `${asked}: ${before} -> ${after}`);
    check('its marks take that colour', colour[1] > 150 && colour[0] < 100, colour);
    answer = [1, {}];
    await choose(ECHO, null, 'Change Icon');
    await sleep(400);
    const cancelled = picture(icon(ECHO)) === after;
    GLib.unlink(image);
    icon(ECHO).setIconSize(dock.iconSize);
    const lost = await waitFor(() => !picture(icon(ECHO)).endsWith('own.svg'), 3000);
    await choose(ECHO, null, 'Use Its Own Icon');
    await sleep(300);
    check('it stays if that is cancelled; gone, or taken back, the app has its own', cancelled && lost && !s.get_value('app-icons').n_children(), `${cancelled} ${lost}`);

    // ---- Hiding ----
    await choose(ECHO, null, 'Hide Icon');
    await sleep(500);
    const hidden = !icon(ECHO) && global.settings.get_strv('favorite-apps').includes(ECHO);
    s.reset('hidden-icons');
    await sleep(500);
    check('hidden from the menu, it stays pinned, and comes back', hidden && icon(ECHO));

    // ---- The middle button ----
    const middle = async (action, id = TEST) => {
        s.set_string('middle-click', action);
        await mouse.click(icon(id), Clutter.BUTTON_MIDDLE);
        await sleep(500);
    };
    Main.activateWindow(win);
    await middle('minimize');
    const small = win.minimized;
    await middle('minimize');
    check('a middle click can minimise and bring back', small && !win.minimized, `${small} ${win.minimized}`);
    await middle('terminal', ECHO);
    check('or open in a terminal', (await ran('terminal')).at(-1) === '/tmp/bin/echo-args');
    await middle('nothing', ECHO);
    const nothing = !GLib.file_test('/tmp/ran-echo', GLib.FileTest.EXISTS);
    await middle('new-window', ECHO);
    check('or nothing, or a new window as usual', nothing && (await ran('echo')).join() === '0');
    let muted = null;
    const {toggle} = docks.sounds;
    docks.sounds.toggle = apps => (muted = apps[0].get_id());
    await middle('mute');
    docks.sounds.toggle = toggle;
    await middle('hide', ECHO);
    const off = !icon(ECHO);
    s.reset('hidden-icons');
    check('or mute it, or hide its icon', muted === TEST && off, `${muted} ${off}`);
    await sleep(400);

    // ---- Stopping it ----
    const windows = id => Shell.AppSystem.get_default().lookup_app(id).get_windows().length;
    const {labels: open, menu: m2, inside: stops} = await inMenu(OTHER, 'If It Won’t Quit', 'Kill');
    await sleep(200);
    await test._shot('apps-stop');
    m2.close(false);
    check('an open app can be made to stop', open.includes('Quit') && stops.join() === 'End Process…,Kill…', stops);
    await choose(OTHER, 'If It Won’t Quit', 'Kill');
    await waitFor(dialog, 2000);
    await sleep(400);
    await test._shot('apps-kill');
    await press(Clutter.KEY_Escape);
    await sleep(500);
    const spared = windows(OTHER) === 1;
    await choose(OTHER, 'If It Won’t Quit', 'Kill');
    await waitFor(dialog, 2000);
    await sleep(300);
    button('Kill').emit('clicked', 1);
    const killed = await waitFor(() => windows(OTHER) === 0, 5000);
    check('killed only after asking, and nothing else with it', spared && killed && windows(TEST) === 1, `${spared} ${killed} ${windows(TEST)}`);
    await choose(TEST, 'If It Won’t Quit', 'End Process');
    await waitFor(dialog, 2000);
    await sleep(300);
    button('End Process').emit('clicked', 1);
    check('and its process ended', await waitFor(() => windows(TEST) === 0, 5000));
}
