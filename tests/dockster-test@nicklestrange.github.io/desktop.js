// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "desktop" (extension.js): dragging things off the dock, what is on the desktop, and locking the dock.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {find, items} from './displays.js';

const DOCK = 'dockster@nicklestrange.github.io';
const texts = menu => items(menu).map(i => i.label?.text).filter(Boolean);

/** A mouse of its own, that drags as a hand does. */
export function hand(sleep) {
    const mouse = global.stage.get_context().get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    let at = [800, 400];
    const move = async (x, y, steps = 12) => {
        const [x0, y0] = at;
        for (let i = 1; i <= steps; i++) {
            mouse.notify_absolute_motion(GLib.get_monotonic_time(), x0 + (x - x0) * i / steps, y0 + (y - y0) * i / steps);
            await sleep(16);
        }
        at = [x, y];
    };
    const button = async (state, which = Clutter.BUTTON_PRIMARY) => {
        mouse.notify_button(GLib.get_monotonic_time(), which, Clutter.ButtonState[state]);
        await sleep(80);
    };
    const middle = actor => {
        const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
        return [x + w / 2, y + h / 2];
    };
    const over = async actor => {
        await move(...middle(actor));
        await sleep(250); // (the zoom)
        await move(...middle(actor), 3);
    };
    return {
        device: mouse, move, button, middle, over,
        async click(actor, which) {
            await over(actor);
            await button('PRESSED', which);
            await button('RELEASED', which);
            await sleep(400);
        },
        async pick(actor) {
            await over(actor);
            await button('PRESSED');
            await move(at[0], at[1] - 25, 6);
        },
        async drop() {
            await button('RELEASED');
            await sleep(700);
        },
    };
}

export async function desktopChecks(test, dock, win, {sleep}) {
    const s = dock.settings, {docks} = dock, {desktop, dragOff} = docks;
    const check = (...args) => test._check(...args);
    const {move, middle, over, click, pick, drop} = hand(sleep);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    new Gio.Settings({schema_id: 'org.gnome.desktop.app-folders'}).set_strv('folder-children', []);
    new Gio.Settings({schema_id: 'org.gnome.desktop.background'}).set_string('primary-color', '#3d5a80');
    s.set_string('hide-mode', 'fixed');
    win.minimize();
    const apps = Shell.AppSystem.get_default().get_installed().filter(a => a.should_show()).map(a => a.get_id()).slice(0, 6);
    const [a, b, c, d, e, f] = apps;
    const uri = Gio.File.new_for_path('/usr/share').get_uri(), group = 'group:g';
    global.settings.set_strv('favorite-apps', apps);
    s.set_value('app-groups', new GLib.Variant('a(ssas)', [['g', 'Tools', [d, e, f]]]));
    dock.pinFolder(uri);
    for (const key of ['show-notes', 'show-analog-clock', 'show-start-menu', 'show-digital-clock'])
        s.set_boolean(key, true);
    await sleep(1200);
    const onDock = () => dock.placedItems.map(i => i.placeKey);
    const icon = key => dock.placedItems.find(i => i.placeKey === key);
    const spot = key => {
        const item = desktop.itemFor(key);
        return item ? middle(item.icon.image).map(Math.round) : null;
    };
    const near = (at, x, y, by = 24) => Boolean(at) && Math.abs(at[0] - x) <= by && Math.abs(at[1] - y) <= by;
    const idle = () => !dock.dragging && !dock.iconDrops.preview.active && !dragOff.label;

    // ---- Off the dock ----
    const before = onDock().join();
    await pick(icon(a));
    await move(700, 880, 6);
    const [, dockY] = dock.get_transformed_position();
    await move(700, dockY - 20, 4);
    await sleep(150);
    const close = dragOff.label?.text;
    await move(500, 350);
    await sleep(200);
    const label = dragOff.label?.text;
    await test._shot('desktop-dragging');
    await drop();
    const asked = dragOff.menu?.isOpen && texts(dragOff.menu);
    await test._shot('desktop-asking');
    check('dragged well away from the dock, a label says what can be done; not right beside it', !close && /^Remove .* or put it on the desktop$/.test(label), `${close}, ${label}`);
    check('let go, a menu asks', asked && asked.slice(-3).join() === 'Remove from Dock,Put on the Desktop,Cancel', asked);
    dragOff.menu.close(false);
    await sleep(300);
    check('closed without choosing, nothing changes', onDock().join() === before && !desktop.itemFor(a) && idle(), onDock());

    await pick(icon(a));
    await move(500, 350);
    await drop();
    find(dragOff.menu, 'Remove from Dock').activate(null);
    await sleep(500);
    const removed = !onDock().includes(a) && !global.settings.get_strv('favorite-apps').includes(a);
    const notice = MessageTray.getSystemSource().notifications.at(-1);
    notice?.actions[0]?.activate();
    await sleep(500);
    check('removed, and back again with Undo', removed && onDock().join() === before, `${notice?.title}; ${onDock()}`);

    await pick(icon(a));
    await move(500, 350);
    await drop();
    find(dragOff.menu, 'Put on the Desktop').activate(null);
    await sleep(600);
    check('put on the desktop, it is where it was let go and not on the dock', !onDock().includes(a) && near(spot(a), 500, 350, 40), spot(a));

    s.set_string('drag-off', 'desktop');
    const names = [];
    for (const [key, x, y] of [[group, 700, 350], [`folder:${uri}`, 900, 350], ['widget:show-notes', 1100, 350], ['widget:show-analog-clock', 500, 550],
        ['widget:show-digital-clock', 700, 550], ['widget:show-start-menu', 250, 600]]) {
        await pick(icon(key));
        await move(x, y);
        await sleep(100);
        names.push(dragOff.label?.text);
        await drop();
        const gone = !onDock().includes(key);
        check(`${key.slice(0, 24)} goes on the desktop`, gone && near(spot(key), x, y, 60) && idle(), `${gone}, ${spot(key)}`);
    }
    await move(1300, 200);
    await sleep(300);
    await test._shot('desktop-items');
    check('the start menu gone, Show Apps is on the dock again', onDock().includes('show-apps'), onDock());

    check('each is called by its name', ['Tools', 'share', 'Sticky Notes', 'Analogue Clock', 'Digital Clock', 'Start Menu']
        .every((name, i) => names[i] === `Put ${name} on the desktop`), names);

    // ---- Behind the windows ----
    const order = () => global.window_group.get_children();
    const layer = desktop._layer, actor = win.get_compositor_private();
    win.unminimize();
    win.move_resize_frame(false, 400, 250, 500, 300);
    await sleep(900);
    const behind = order().indexOf(layer) < order().indexOf(actor) && order().indexOf(layer) > 0;
    const [ax, ay] = spot(a);
    const covered = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, ax, ay);
    check('all of it is behind the windows', behind && !layer.contains(covered), `${order().map(o => o.constructor.name)}`);
    win.minimize();
    await sleep(600);
    if (win.set_type) { // an extension's desktop icons are such a window
        win.unminimize();
        win.set_type(Meta.WindowType.DESKTOP);
        win.lower();
        await sleep(600);
        check('but in front of a window with desktop icons', order().indexOf(layer) > order().indexOf(actor), `type ${win.get_window_type()}: ${order().map(o => o.constructor.name)}`);
        win.set_type(Meta.WindowType.NORMAL);
        win.minimize();
        await sleep(600);
    }

    // ---- Using it ----
    const started = [], app = desktop.itemFor(a).icon.app;
    app.activate = () => started.push(a);
    app.open_new_window = () => started.push(a);
    await click(desktop.itemFor(a).icon);
    delete app.activate;
    delete app.open_new_window;
    check('a click opens an app', started.length === 1, started);
    const m = dock.monitor;
    const fits = menu => {
        const [x, y] = menu._boxPointer.get_transformed_position(), [w, h] = menu._boxPointer.get_transformed_size();
        return x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height;
    };
    const folder = desktop.itemFor(`folder:${uri}`).icon;
    await click(folder);
    const fanned = folder.stack.isOpen && folder.stack.items.length > 3 && fits(folder.stack);
    await test._shot('desktop-folder');
    folder.stack.close(false);
    const start = desktop.itemFor('widget:show-start-menu').icon;
    await sleep(300);
    await click(start);
    const startFits = start.bubble?.isOpen && fits(start.bubble);
    await test._shot('desktop-start');
    start.bubble?.close(false);
    await sleep(300);
    check('a folder and the start menu open beside where they are, on the screen', fanned && startFits, `${fanned}, ${startFits}`);
    const clock = desktop.itemFor('widget:show-analog-clock');
    await over(clock.icon);
    await sleep(200);
    check('a widget says what it is while pointed at', clock._name.opacity === 255 && clock._name.text, clock._name.text);
    const small = clock.icon.width;
    s.set_int('desktop-icon-size', 128);
    await sleep(500);
    const large = clock.icon.width;
    await test._shot('desktop-large');
    s.reset('desktop-icon-size');
    await sleep(400);
    check('all of it can be larger', large > small + 50 && !desktop.itemFor('widget:show-notes')._name.opacity, `${small} to ${large}`);

    await pick(desktop.itemFor(a).icon);
    await move(300, 300);
    await drop();
    check('it is moved by dragging', near(spot(a), 300, 300, 40) && desktop.itemFor(a).opacity === 255, spot(a));
    await pick(desktop.itemFor(a).icon);
    await move(...spot(`folder:${uri}`));
    await drop();
    const [fx, fy] = spot(`folder:${uri}`), [nx, ny] = spot(a);
    check('never onto another', Math.hypot(fx - nx, fy - ny) > 50, `${[fx, fy]}, ${[nx, ny]}`);

    s.set_boolean('show-clipboard', true);
    await sleep(500);
    const {clipboard} = docks, watcher = clipboard._watcher;
    desktop.bring('widget:show-clipboard', {x: 1300, y: 500});
    await sleep(500);
    const kept = Boolean(watcher) && clipboard._watcher === watcher && !s.get_boolean('show-clipboard');
    desktop.remove('widget:show-clipboard');
    await sleep(500);
    check('the clipboard goes on keeping what is copied while it is on the desktop, and stops when it is removed', kept && !clipboard._watcher, kept);

    // ---- App folders there ----
    const tools = () => desktop.itemFor(group)?.icon;
    desktop.renameGroup(group, 'Things');
    await sleep(300);
    const named = tools().labelText;
    tools().toggleStack();
    await sleep(500);
    const inside = tools().stack.items.map(i => i.app.get_id());
    await pick(tools().stack.items[0]);
    await move(1000, 600);
    await drop();
    check('an app folder keeps its apps, and one can be dragged out', named === 'Things' && inside.join() === [d, e, f].join() &&
        near(spot(d), 1000, 600, 40) && tools().group.apps.join() === [e, f].join(), `${inside}; ${spot(d)}; ${tools().group.apps}`);
    tools().dock.takeOut(e);
    await sleep(400);
    check('with one app left it is that app', !tools() && desktop.itemFor(e) && desktop.itemFor(f) && !s.get_value('desktop-groups').n_children());

    // ---- Back ----
    const right = desktop.itemFor(a).icon.openMenu();
    await sleep(400);
    const own = texts(right);
    await test._shot('desktop-menu');
    right.close(false);
    check('its menu has ways off the desktop, and none for the dock', own.includes('Put Back on the Dock') && own.includes('Remove from Desktop') &&
        !own.some(t => /Pin|Show On|from Dock/.test(t)), own);
    await sleep(300);
    await pick(desktop.itemFor(a).icon);
    const [cx, cy] = middle(icon(c));
    await move(cx - 18, cy, 30);
    await sleep(400);
    const {text} = dock.iconDrops.preview;
    await test._shot('desktop-back');
    await drop();
    const at = onDock().indexOf(a);
    check('dragged onto the dock, it goes where shown and is off the desktop', at >= 0 && !desktop.itemFor(a) && [b, c].includes(onDock()[at + 1] ?? onDock()[at - 1]) &&
        text === 'Put it on the dock', `${onDock()}; ${text}`);
    for (const [item, label] of [[folder, 'Put Back on the Dock'], [desktop.itemFor('widget:show-notes').icon, 'Remove from Desktop']]) {
        const menu = item.openMenu();
        await sleep(300);
        find(menu, label).activate(null);
        await sleep(400);
    }
    check('back or gone with the menu', onDock().includes(`folder:${uri}`) && !desktop.itemFor(`folder:${uri}`) &&
        !desktop.itemFor('widget:show-notes') && !s.get_boolean('show-notes'), onDock());

    // ---- What dragging off does ----
    s.set_string('drag-off', 'nothing');
    await pick(icon(b));
    await move(600, 300);
    const none = dragOff.label;
    await drop();
    const stayed = onDock().includes(b);
    s.set_string('drag-off', 'remove');
    await pick(icon(b));
    await move(600, 300);
    await drop();
    check('it can do nothing, or remove at once', !none && stayed && !onDock().includes(b) && !dragOff.menu?.isOpen, `${none?.text}, ${stayed}, ${onDock()}`);
    const running = Shell.WindowTracker.get_default().get_window_app(win);
    s.reset('drag-off');
    check('an app that is only open can’t be removed', running.is_window_backed() ? dragOff._describe(icon(running.get_id()) ?? {app: running, placeKey: 'x', dock}) === null
        : dragOff._describe(icon(running.get_id())).removable === false, running.get_id());

    // ---- Locked ----
    dock.dockMenu.openAt(m.x + 20, m.y + m.height - 40);
    await sleep(300);
    const free = texts(dock.dockMenu);
    find(dock.dockMenu, 'Lock the Dock').activate(null);
    await sleep(400);
    dock.dockMenu.openAt(m.x + 20, m.y + m.height - 40);
    await sleep(300);
    const locked = texts(dock.dockMenu);
    await test._shot('desktop-locked');
    dock.dockMenu.close(false);
    check('the dock’s menu locks it, and then offers to unlock', s.get_boolean('locked') && free.includes('Add Folder to Dock') &&
        locked.includes('Unlock the Dock') && !locked.includes('Add Folder to Dock'), locked);
    const was = onDock().join(), place = `${spot(d)}`;
    let begun = 0;
    const {begin} = dragOff;
    dragOff.begin = () => begun++;
    await pick(icon(c));
    await move(600, 300);
    await drop();
    await pick(desktop.itemFor(d).icon);
    await move(600, 300);
    await drop();
    delete dragOff.begin;
    dock.menuManager.activeMenu?.close(false);
    check('locked, nothing can be dragged', begin && !begun && onDock().join() === was && `${spot(d)}` === place && idle(), `${begun}, ${onDock()}, ${spot(d)}`);
    const source = {app: Shell.AppSystem.get_default().lookup_app(b), getDragActor: () => new Clutter.Actor()};
    dock._delegate.handleDragOver(source, null, 30, 30);
    const refused = !dock._delegate.acceptDrop(source, null, 30, 30) && !dock.iconDrops.preview.active;
    check('nor dropped on it from the app grid', refused);
    const menus = [];
    for (const item of [icon(c), icon(`folder:${uri}`), icon('show-apps'), desktop.itemFor(d).icon, desktop.itemFor('widget:show-analog-clock').icon]) {
        const menu = item.openMenu();
        await sleep(250);
        menus.push(...texts(menu));
        menu.close(false);
        await sleep(150);
    }
    check('and no menu adds, removes or moves', menus.includes('Open in Files') && !menus.some(t => /Pin|Remove|Put Back|Show On|Separate|Take Out/.test(t)), menus);
    s.set_boolean('locked', false);
    await sleep(200);
    await pick(icon(c));
    const again = dock.dragging;
    await move(...middle(icon(c)));
    await drop();
    check('unlocked, it can be dragged again', again);

    // ---- A display that isn't there ----
    const wanted = s.get_value('desktop-items').deepUnpack(), [first] = wanted;
    const guest = [`folder:${GLib.filename_to_uri(GLib.get_tmp_dir(), null)}`, 'GONE-1', first[2], first[3]];
    s.set_value('desktop-items', new GLib.Variant('a(ssii)', [guest, ...wanted]));
    await sleep(900);
    const spots = desktop._spread().filter(item => [guest[0], first[0]].includes(item.key));
    const isApart = ([p, q]) => Math.abs(p.x - q.x) >= (p.size[0] + q.size[0]) / 2 || Math.abs(p.y - q.y) >= (p.size[1] + q.size[1]) / 2;
    check('what was on a display that is gone isn’t on top of others, and keeps its place there', spots.length === 2 && isApart(spots) &&
        spots.find(({key}) => key === first[0]).x === first[2] && s.get_value('desktop-items').deepUnpack()[0].join() === guest.join(), JSON.stringify(spots));
    // Two from a larger display, beyond the edge of this one.
    const far = ['Music', 'Videos'].map((name, i) => [`folder:${GLib.filename_to_uri(`${GLib.get_home_dir()}/${name}`, null)}`, 'GONE-1', 4000 + i * 256, 3000]);
    far.forEach(([key]) => GLib.mkdir_with_parents(Gio.File.new_for_uri(key.slice(7)).get_path(), 0o755));
    s.set_value('desktop-items', new GLib.Variant('a(ssii)', [...wanted, ...far]));
    await sleep(900);
    const boxes = far.map(([key]) => desktop._areas.map(area => area.itemFor(key)).find(Boolean)).map(item => item && [item.x, item.y, item.width, item.height]);
    const [p, q] = boxes;
    check('two that were beyond the edge are next to each other', p && q && (Math.abs(p[0] - q[0]) >= Math.min(p[2], q[2]) - 8 || Math.abs(p[1] - q[1]) >= Math.min(p[3], q[3]) - 8), JSON.stringify(boxes));
    s.set_value('desktop-items', new GLib.Variant('a(ssii)', wanted));
    await sleep(600);
    const {confirm, closeQuestion} = await import(`file://${Main.extensionManager.lookup(DOCK).path}/dock/confirm.js`);
    const question = confirm({title: 'Sure?', description: '', label: 'Yes', action: () => {}}), isAsking = question.visible;
    closeQuestion();
    await sleep(500);
    check('a question goes with the dock', isAsking && !Main.modalCount, Main.modalCount);

    // ---- Off and on ----
    const there = desktop.areas.flatMap(area => area.items).length;
    Main.extensionManager.disableExtension(DOCK);
    await sleep(800);
    const left = order().filter(o => !(o instanceof Meta.BackgroundGroup) && !o.meta_window).length;
    Main.extensionManager.enableExtension(DOCK);
    await sleep(1800);
    const now = Main.extensionManager.lookup(DOCK).stateObj._docks.desktop.areas.flatMap(area => area.items).length;
    check('turned off it leaves nothing behind; turned on, all is where it was', !left && there > 0 && now === there, `${left}; ${there}, ${now}`);
}
