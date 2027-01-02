// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "background" (extension.js): the icons of apps that run in the background, with made-up apps, each with a
// connection of its own to the session bus.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Ornament} from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {hand} from './desktop.js';
import {items} from './displays.js';
import {typist} from './keys.js';

const WATCHER = 'org.kde.StatusNotifierWatcher';
const ITEM = `<node><interface name="org.kde.StatusNotifierItem">
  ${['Id', 'Title', 'Status', 'IconName', 'IconThemePath', 'AttentionIconName'].map(name => `<property name="${name}" type="s" access="read"/>`).join('')}
  <property name="IconPixmap" type="a(iiay)" access="read"/><property name="Menu" type="o" access="read"/><property name="ItemIsMenu" type="b" access="read"/>
  <method name="Activate"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
  <method name="SecondaryActivate"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
  <method name="Scroll"><arg type="i" direction="in"/><arg type="s" direction="in"/></method>
  <signal name="NewIcon"/><signal name="NewStatus"><arg type="s"/></signal></interface></node>`;
const MENU = `<node><interface name="com.canonical.dbusmenu">
  <method name="GetLayout"><arg type="i" direction="in"/><arg type="i" direction="in"/><arg type="as" direction="in"/><arg type="u" direction="out"/><arg type="(ia{sv}av)" direction="out"/></method>
  <method name="Event"><arg type="i" direction="in"/><arg type="s" direction="in"/><arg type="v" direction="in"/><arg type="u" direction="in"/></method>
  <method name="AboutToShow"><arg type="i" direction="in"/><arg type="b" direction="out"/></method>
  <signal name="LayoutUpdated"><arg type="u"/><arg type="i"/></signal></interface></node>`;

const connect = () => new Promise((resolve, reject) => Gio.DBusConnection.new_for_address(Gio.dbus_address_get_for_bus_sync(Gio.BusType.SESSION, null),
    Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION, null, null, (_s, res) => {
        try {
            resolve(Gio.DBusConnection.new_for_address_finish(res));
        } catch (e) {
            reject(e);
        }
    }));

const node = (id, props, children = []) => new GLib.Variant('(ia{sv}av)', [id,
    Object.fromEntries(Object.entries(props).map(([key, value]) => [key, new GLib.Variant({string: 's', boolean: 'b', number: 'i'}[typeof value], value)])), children]);

export class App {
    constructor(title, own = {}) {
        Object.assign(this, {Id: title.toLowerCase(), Title: title, Status: 'Active', IconName: 'folder', IconThemePath: '', AttentionIconName: '', IconPixmap: [],
            Menu: '/NO_DBUSMENU', ItemIsMenu: false, did: [], on: true, ...own});
    }

    /** byPath: at a path of its own, or at this one; silent: reports it to nobody */
    async start(byPath, silent = false) {
        const path = byPath === true ? '/org/test/Item' : byPath || '/StatusNotifierItem';
        this.bus = await connect();
        this.item = Gio.DBusExportedObject.wrapJSObject(ITEM, this);
        this.item.export(this.bus, path);
        if (this.Menu !== '/NO_DBUSMENU') {
            this.menu = Gio.DBusExportedObject.wrapJSObject(MENU, {
                GetLayoutAsync: (_a, inv) => inv.return_value(GLib.Variant.new_tuple([new GLib.Variant('u', 1), this.layout()])),
                EventAsync: ([id, what], inv) => {
                    this.did.push(`${what} ${id}`);
                    inv.return_value(null);
                },
                AboutToShowAsync: (_a, inv) => inv.return_value(new GLib.Variant('(b)', [false])),
            });
            this.menu.export(this.bus, this.Menu);
        }
        if (silent)
            return this;
        const name = byPath ? path : this.bus.get_unique_name();
        this.bus.call(WATCHER, '/StatusNotifierWatcher', WATCHER, 'RegisterStatusNotifierItem', new GLib.Variant('(s)', [name]), null, 0, -1, null, null);
        return this;
    }

    layout() {
        return node(0, {'children-display': 'submenu'}, [node(1, {label: '_Open'}), node(2, {type: 'separator'}),
            node(3, {label: 'Mute', 'toggle-type': 'checkmark', 'toggle-state': this.on ? 1 : 0}), node(4, {label: 'Hidden', visible: false}),
            node(5, {label: 'Status', 'children-display': 'submenu'}, [node(6, {label: 'Away', 'toggle-type': 'radio', 'toggle-state': 1}), node(7, {label: 'Busy', enabled: false})]),
            node(8, {label: 'Quit'})]);
    }

    ActivateAsync(_a, inv) {
        this.did.push('activate');
        inv.return_value(null);
    }

    SecondaryActivateAsync(_a, inv) {
        this.did.push('secondary');
        inv.return_value(null);
    }

    ScrollAsync([delta], inv) {
        this.did.push(`scroll ${delta}`);
        inv.return_value(null);
    }

    quit() {
        this.item.unexport();
        this.menu?.unexport();
        this.bus.close_sync(null);
    }
}

export async function backgroundChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, mouse = hand(sleep), key = 'show-background-apps';
    const widget = () => dock.widgetFor(key), titles = () => widget().items.map(item => item.title).join(), away = () => mouse.move(m.x + 800, m.y + 300);
    const owner = () => new Promise(resolve => Gio.DBus.session.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'GetNameOwner',
        new GLib.Variant('(s)', [WATCHER]), null, 0, -1, null, (bus, res) => {
            try {
                resolve(bus.call_finish(res).deepUnpack()[0]);
            } catch {
                resolve('');
            }
        }));
    const has = async (what, ms = 4000) => {
        for (let i = 0; i < ms / 100; i++) {
            if (await what())
                return true;
            await sleep(100);
        }
        return false;
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    await sleep(1500);
    check('without the widget, Dockster keeps out of it', !await owner());
    s.set_boolean(key, true);
    const watching = await has(async () => await owner());
    await away();
    await test._shot('background-none');
    check('with it, apps have somewhere to report to', watching && widget().labelText === 'No apps in the background', widget().labelText);

    const red = [], [size] = [32];
    for (let i = 0; i < size * size; i++)
        red.push(255, 224, 27, 36);
    const chat = await new App('Chat', {IconName: 'user-available', Menu: '/MenuBar'}).start(), cloud = await new App('Cloud', {IconName: '', IconPixmap: [[size, size, red]]}).start(true);
    const music = await new App('Music', {ItemIsMenu: true, Menu: '/MenuBar', IconName: 'audio-x-generic'}).start();
    const came = await has(() => widget().items.length === 3);
    await sleep(300);
    await test._shot('background-three');
    check('their icons are there, side by side', came && titles() === 'Chat,Cloud,Music' && widget().cells.length === 3, titles());
    const cell = i => widget().cells[i], point = async i => {
        await mouse.move(...mouse.middle(cell(i)), 8);
        await sleep(200);
    };
    await point(1);
    check('pointed at, each has its name', widget().labelText === 'Cloud' && cell(1).has_style_class_name('dockster-background-over'), widget().labelText);
    const press = async (which = Clutter.BUTTON_PRIMARY) => {
        mouse.button('PRESSED', which);
        mouse.button('RELEASED', which);
        await sleep(700);
    };
    await press();
    await point(0);
    await press(Clutter.BUTTON_MIDDLE);
    check('a click goes to the app, a middle click too', cloud.did.join() === 'activate' && chat.did.join() === 'secondary', `${cloud.did}; ${chat.did}`);
    mouse.device.notify_discrete_scroll(global.get_current_time() * 1000, Clutter.ScrollDirection.UP, Clutter.ScrollSource.WHEEL);
    await sleep(300);
    check('and the wheel', chat.did.includes('scroll 120'), chat.did);

    await point(2);
    await press();
    const labels = menu => items(menu).map(item => item.label?.text).filter(Boolean);
    await test._shot('background-app-menu');
    const own = widget().appMenu;
    check('one that only has a menu opens it', own?.isOpen && labels(own).join().startsWith('Open,Mute,Status') && !labels(own).includes('Hidden'), own && labels(own));
    items(own).find(i => i.label?.text === 'Quit').activate(Clutter.get_current_event());
    await sleep(400);
    check('and hears what is chosen', music.did.includes('clicked 8') && !own.isOpen, music.did);
    await point(0);
    await press(Clutter.BUTTON_SECONDARY);
    const menu = dock.menuManager.activeMenu;
    await test._shot('background-menu');
    check('a right click opens it with the dock’s own entries', menu?.isOpen && labels(menu).includes('Mute') && labels(menu).length > 5, menu && labels(menu));
    chat.on = false;
    chat.menu.emit_signal('LayoutUpdated', new GLib.Variant('(ui)', [2, 0]));
    await sleep(400);
    const mute = menu && items(menu).find(i => i.label?.text === 'Mute');
    check('and follows what changes in it', mute?._ornament === Ornament.NONE, mute?._ornament);
    menu?.close(false);
    await away();

    chat.Status = 'Passive';
    chat.item.emit_signal('NewStatus', new GLib.Variant('(s)', ['Passive']));
    const less = await has(() => titles() === 'Cloud,Music');
    chat.Status = 'NeedsAttention';
    chat.item.emit_signal('NewStatus', new GLib.Variant('(s)', ['NeedsAttention']));
    const back = await has(() => titles() === 'Chat,Cloud,Music');
    check('an app can hide its icon, or ask for attention', less && back && cell(0).has_style_class_name('dockster-background-urgent'), titles());

    // ---- What GNOME knows of itself: Flatpak apps ----
    const appId = 'io.github.dockster.Other', desktop = Shell.AppSystem.get_default().lookup_app(`${appId}.desktop`);
    const three = 'Chat,Cloud,Music';
    // (its real list, which is empty here, is there: only what is in it is made up)
    const proxy = dock.docks.statusItems._gnome._proxy, setList = apps => {
        proxy.set_cached_property('BackgroundApps', new GLib.Variant('aa{sv}', apps.map(app =>
            Object.fromEntries(Object.entries(app).map(([name, value]) => [name, new GLib.Variant('s', value)])))));
        proxy.emit('g-properties-changed', new GLib.Variant('a{sv}', {}), []);
    };
    check('GNOME’s own list is followed', Boolean(proxy?.g_name_owner), proxy?.g_name_owner);
    setList([{app_id: appId}, {app_id: appId, message: 'Waiting'}, {app_id: 'org.test.Unknown'}]);
    const listed = await has(() => widget().items.length === 4), last = widget().items.at(-1);
    check('the apps GNOME lists are there too, once each', listed && last.title === desktop.get_name() && last.hint === 'Waiting', titles());
    await sleep(700); // the dock makes room for it
    await point(3);
    await press(Clutter.BUTTON_SECONDARY);
    await test._shot('background-gnome');
    const entries = dock.menuManager.activeMenu ? labels(dock.menuManager.activeMenu) : [];
    check('with a menu to open or quit it', entries[0] === `Open ${desktop.get_name()}` && entries[1] === `Quit ${desktop.get_name()}`, entries);
    dock.menuManager.activeMenu?.close(false);
    await away();
    dock.docks.statusItems._items.values().next().value._group = `0::/app.slice/app-flatpak-${appId}-12.scope\n`;
    check('but not one that has an icon of its own', titles() === three, titles());
    setList([]);
    dock.docks.statusItems._items.values().next().value._group = '';
    check('and gone when GNOME says so', await has(() => titles() === three), titles());

    // ---- All behind one, and at the side ----
    s.set_string('background-apps-look', 'single');
    await sleep(500);
    widget().activate();
    await sleep(600);
    await test._shot('background-list');
    const {bubble} = widget();
    check('behind one icon, a click lists them', bubble.isOpen && bubble.rows.length === 3 && widget().cells.length === 1, bubble.rows?.length);
    await mouse.click(bubble.rows[2]);
    await sleep(700);
    await test._shot('background-list-menu');
    check('with the menu of one beside it', bubble.isOpen && bubble.menu?.isOpen && labels(bubble.menu).includes('Quit'), bubble.menu && labels(bubble.menu));
    bubble.close(false);
    await sleep(300);
    s.reset('background-apps-look');
    s.set_string('position', 'left');
    await sleep(900);
    await test._shot('background-left');
    check('at a side they are stacked', widget().cells.length === 3 && widget().cells[1].get_transformed_position()[1] > widget().cells[0].get_transformed_position()[1] + 20);
    s.reset('position');

    // ---- On a taskbar: before the bell and the tray ----
    ['show-notifications', 'show-tray'].forEach(k => s.set_boolean(k, true));
    s.set_boolean('taskbar', true);
    await sleep(900);
    await test._shot('background-taskbar');
    const order = dock.placedItems.map(i => i.placeKey), at = name => order.indexOf(`widget:show-${name}`);
    check('on a taskbar they are left of the bell and the tray', at('background-apps') + 1 === at('notifications') && at('notifications') + 1 === at('tray'), order);
    s.reset('taskbar');

    // ---- In the radial dock ----
    const {radial} = dock.docks;
    s.set_strv('radial-widgets', ['show-background-apps']);
    radial.toggle(dock);
    await waitFor(() => radial.ring?.settled, 4000);
    await typist(sleep).press(Clutter.KEY_Page_Up); // the last page: the widgets
    await sleep(200);
    await waitFor(() => radial.ring?.settled, 2000);
    await test._shot('background-radial');
    const found = radial.ring?.items.find(i => i.placeKey === `widget:${key}`);
    check('in the radial dock too, as one icon', found?.cells.length === 1 && found.cells[0].width === found.cells[0].height, radial.ring?.items.map(i => i.placeKey));
    radial.close();
    await waitFor(() => !radial.ring, 4000);
    s.reset('radial-widgets');

    // ---- Another extension wants to do it ----
    const theirs = await connect(), id = Gio.bus_own_name_on_connection(theirs, WATCHER, Gio.BusNameOwnerFlags.NONE, null, null);
    await sleep(300);
    Main.extensionManager.emit('extension-state-changed', {uuid: 'other@test', state: 1, type: 2, metadata: {}, path: '', error: '', hasPrefs: false, hasUpdate: false, canChange: true, enabled: true, sessionModes: ['user']});
    const gave = await has(async () => await owner() === theirs.get_unique_name());
    check('another extension that wants to can have it', gave);
    Gio.bus_unown_name(id);
    await has(async () => await owner() && await owner() !== theirs.get_unique_name());

    // ---- One that passes on what the apps said themselves, which may be only a path that several have (as Steam does) ----
    const said = ['/org/test/Item'], list = Gio.DBusExportedObject.wrapJSObject(`<node><interface name="${WATCHER}">
      <method name="RegisterStatusNotifierItem"><arg type="s" direction="in"/></method>
      <property name="RegisteredStatusNotifierItems" type="as" access="read"/>
      <signal name="StatusNotifierItemRegistered"><arg type="s"/></signal><signal name="StatusNotifierItemUnregistered"><arg type="s"/></signal>
      </interface></node>`, {
        RegisteredStatusNotifierItems: said,
        RegisterStatusNotifierItem(service) {
            said.push(service);
            list.emit_signal('StatusNotifierItemRegistered', new GLib.Variant('(s)', [service]));
        },
    });
    list.export(theirs, '/StatusNotifierWatcher');
    const second = Gio.bus_own_name_on_connection(theirs, WATCHER, Gio.BusNameOwnerFlags.NONE, null, null);
    await sleep(300);
    Main.extensionManager.emit('extension-state-changed', {uuid: 'other@test', state: 1, type: 2, metadata: {}, path: '', error: '', hasPrefs: false, hasUpdate: false, canChange: true, enabled: true, sessionModes: ['user']});
    const all = 'Chat,Cloud,Music', taken = await has(async () => await owner() === theirs.get_unique_name());
    await sleep(500);
    check('with another extension’s list the same ones are there, once each', taken && titles() === all, titles());
    const games = await new App('Games', {IconName: 'user-available'}).start(true);
    const four = await has(() => titles() === `${all},Games`), names = titles();
    games.quit();
    said.pop();
    list.emit_signal('StatusNotifierItemUnregistered', new GLib.Variant('(s)', ['/org/test/Item']));
    check('one of which it only tells the path is found', four && await has(() => titles() === all), `${names}; ${titles()}`);

    // ---- Nobody says anything: the apps are found all the same ----
    const quiet = await new App('Quiet', {IconName: 'user-available'}).start(false, true);
    const still = await new App('Still', {IconName: 'user-available'}).start('/org/ayatana/NotificationItem/still', true);
    const odd = await new App('Odd', {IconName: 'user-available'}).start(true, true);
    const usual = await has(() => titles() === `${all},Quiet,Still`, 6000), before = titles();
    odd.item.emit_signal('NewIcon', null);
    const spoke = await has(() => titles() === `${all},Quiet,Still,Odd`);
    check('apps nobody tells of are found, at an unusual place once they say something', usual && spoke, `${before}; ${titles()}`);
    still.item.unexport();
    list.emit_signal('StatusNotifierItemUnregistered', new GLib.Variant('(s)', ['x']));
    const without = await has(() => titles() === `${all},Quiet,Odd`);
    [quiet, still, odd].forEach(app => app.bus.close_sync(null));
    check('and gone when they are', without && await has(() => titles() === all), titles());

    list.unexport();
    Gio.bus_unown_name(second);
    const again = await has(async () => await owner() && await owner() !== theirs.get_unique_name());
    check('and when that one is gone, it is Dockster’s again', again);
    theirs.close_sync(null);

    chat.quit();
    cloud.quit();
    music.quit();
    check('apps that quit are gone', await has(() => widget().items.length === 0), titles());
    // ---- Beside Ubuntu's own, on a PC that has it ----
    const ubuntu = 'ubuntu-appindicators@ubuntu.com', manager = Main.extensionManager;
    if (manager.lookup(ubuntu)) {
        const ours = await owner();
        manager.enableExtension(ubuntu);
        check('Ubuntu’s extension gets to do it', await has(async () => await owner() && await owner() !== ours, 6000));
        const both = await new App('Both', {IconName: 'user-available', Menu: '/MenuBar'}).start();
        const seen = await has(() => widget().items.length === 1), top = await has(() => Object.keys(Main.panel.statusArea).some(name => name.startsWith('appindicator-')));
        await test._shot('background-ubuntu');
        check('and an app has its icon in both places', seen && top, `${titles()}; ${Object.keys(Main.panel.statusArea)}`);
        both.quit();
        manager.disableExtension(ubuntu);
        check('switched off, Dockster takes over', await has(async () => await owner() && widget().items.length === 0, 6000));
        const later = await new App('Later', {IconName: 'user-available'}).start();
        check('and apps report to it', await has(() => titles() === 'Later'), titles());
        later.quit();
        await has(() => widget().items.length === 0);
    }
    let off = false;
    widget().connect('destroy', () => (off = true));
    s.set_boolean(key, false);
    check('switched off, nothing is left on the bus', await has(async () => !await owner()) && off);
}
