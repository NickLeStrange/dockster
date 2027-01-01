// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "displays" (extension.js): two displays side by side, what shows on which, moving things about, and hiding.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

export const items = menu => menu._getMenuItems().flatMap(i => i instanceof PopupMenu.PopupMenuSection ? items(i) : [i]);
export const find = (menu, label) => items(menu).find(i => i.label?.text.startsWith(label));
const choose = item => item.activate(Clutter.get_current_event());

/** test: the driver, with _check() and _shot(); docks: the extension's */
export async function displayChecks(test, docks, win, {sleep, waitFor}) {
    const s = docks.settings, {monitors} = Main.layoutManager;
    const id = Shell.WindowTracker.get_default().get_window_app(win).get_id();
    const [first, second] = [Main.layoutManager.primaryIndex, monitors.findIndex((_m, i) => i !== Main.layoutManager.primaryIndex)];
    const within = (actor, m) => {
        const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
        return x >= m.x - 1 && y >= m.y - 1 && x + w <= m.x + m.width + 1 && y + h <= m.y + m.height + 1;
    };
    const labels = dock => dock.placedItems.map(i => i.placeKey);

    const apps = Shell.AppSystem.get_default().get_installed().filter(app => app.should_show()).slice(0, 4).map(app => app.get_id());
    global.settings.set_strv('favorite-apps', apps);
    await sleep(500);
    test._check('one dock, on the main display, unless asked for more', docks.all.length === 1 && docks.on(first) === docks.main,
        `${monitors.length} displays, ${docks.all.length} docks`);
    s.set_string('hide-mode', 'fixed');
    s.set_string('displays', 'all');
    s.set_boolean('show-trash', true);
    s.set_boolean('show-workspaces', true);
    s.set_boolean('show-tray', true);
    const uri = Gio.File.new_for_path('/usr/share').get_uri();
    docks.main.pinFolder(uri);
    await sleep(1200);
    const [one, two] = [docks.on(first), docks.on(second)];
    await test._shot('displays-two');
    test._check('a dock on each display, each on its own', one && two && within(one, monitors[first]) && within(two, monitors[second]) &&
        labels(one).join() === labels(two).join(), `${labels(one)}`);
    const areas = [first, second].map(i => {
        const area = Main.layoutManager.getWorkAreaForMonitor(i);
        return monitors[i].y + monitors[i].height - area.y - area.height;
    });
    test._check('windows keep clear of both', areas.every(a => a > 60), areas);

    // What is opened on a display stays there.
    const menus = [];
    for (const dock of [one, two]) {
        const m = dock.monitor;
        const folder = dock.items.folders.get(uri), trash = dock.widgetFor('show-trash'), tray = dock.widgetFor('show-tray');
        for (const [name, open, close, actor] of [
            ['menu', () => dock.iconFor(id).openMenu(), () => dock.iconFor(id).menu.close(false), () => dock.iconFor(id).menu.actor],
            ['folder', () => folder.toggleStack(), () => folder.stack.close(false), () => folder.stack.actor],
            ['trash', () => trash.openMenu(), () => trash.menu.close(false), () => trash.menu.actor],
            ['tray', () => tray.activate(), () => tray.activate(), () => Main.panel.statusArea.quickSettings.menu._boxPointer],
            ['previews', () => dock.previews.open(dock.iconFor(id)), () => dock.previews.close(), () => dock.previews._popup],
        ]) {
            open();
            await sleep(500);
            if (!within(actor(), m))
                menus.push(`${name} on ${dock.monitorIndex}: ${actor().get_transformed_position()}`);
            if (dock === two && name === 'folder')
                await test._shot('displays-folder');
            close();
            await sleep(250);
        }
    }
    test._check('menus, folders, the tray and previews open on the display they were clicked on', !menus.length, menus.join('; '));

    // Keeping windows apart.
    const marks = dock => dock.windowsFor(dock.iconFor(id)?.app ?? {get_id: () => '', get_windows: () => []}).length;
    win.move_to_monitor(first);
    s.set_boolean('isolate-displays', true);
    await sleep(500);
    const apart = [marks(one), marks(two)];
    win.move_to_monitor(second);
    await sleep(700);
    apart.push(marks(one), marks(two));
    s.set_boolean('isolate-displays', false);
    await sleep(400);
    apart.push(marks(one), marks(two));
    test._check('a dock can keep to the windows of its own display, and follows them', apart.join() === '1,0,0,1,1,1', apart);
    win.move_to_monitor(first);

    St.Settings.get().uninhibit_animations();
    const {workspace_manager: spaces} = global;
    s.set_boolean('isolate-workspaces', true);
    spaces.get_workspace_by_index(1).activate(global.get_current_time());
    await sleep(700);
    const away = marks(one);
    const widgetThere = Boolean(one.widgetFor('show-trash'));
    // The trash and the folder on the second display and the first workspace only.
    const trashMenu = two.widgetFor('show-trash').openMenu();
    await sleep(300);
    const listed = items(find(trashMenu, 'Show On').menu).map(i => i.label.text);
    choose(find(find(trashMenu, 'Show On').menu, two.docks.connected[first].name));
    await test._shot('displays-show-on');
    trashMenu.close(false);
    await sleep(500);
    const only = [one, two].map(dock => Boolean(dock.widgetFor('show-trash')));
    s.set_value('item-places', new GLib.Variant('a(sasai)', [[`folder:${uri}`, [], [0]], [id, [two.connector], []]]));
    await sleep(500);
    const spacesOnly = [Boolean(one.items.folders.get(uri))];
    spaces.get_workspace_by_index(0).activate(global.get_current_time());
    await sleep(700);
    spacesOnly.push(Boolean(one.items.folders.get(uri)), Boolean(one.iconFor(id)), Boolean(two.iconFor(id)));
    test._check('the dock can keep to the windows of the current workspace', away === 0 && marks(two) === 1, `${away}, ${marks(two)}`);
    test._check('“Show On” in the menu puts a widget on some displays only', widgetThere && only.join() === 'false,true', `${listed}; ${only}`);
    test._check('folders and apps too, and by workspace', spacesOnly.join() === 'false,true,false,true', spacesOnly);
    s.reset('item-places');
    s.reset('isolate-workspaces');
    await sleep(500);

    // Centring, here and on the other display.
    const centred = index => {
        const r = win.get_frame_rect(), a = win.get_work_area_for_monitor(index);
        return Math.abs(r.x + r.width / 2 - a.x - a.width / 2) <= 1 && Math.abs(r.y + r.height / 2 - a.y - a.height / 2) <= 1;
    };
    win.move_frame(true, 20, 60);
    const centres = [];
    for (const index of [first, second, first]) {
        if (index === first && centres.length)
            win.maximize();
        await sleep(400);
        const menu = one.iconFor(id).openMenu();
        const {name} = docks.connected.find(d => d.index === index);
        choose(items(find(menu, 'Centre Window').menu).find(i => i.label.text === `On ${name}`) ?? items(find(menu, 'Centre Window').menu)[index]);
        await sleep(900);
        centres.push(centred(index));
    }
    test._check('Centre Window: on its display, on the other, and when it was maximised', centres.every(Boolean), centres);

    // An app that is slow to answer: it may still get large when it shouldn't be any more.
    const {centre} = await import(`file://${GLib.get_user_data_dir()}/gnome-shell/extensions/dockster@nicklestrange.github.io/dock/windows.js`);
    const tell = signal => Gio.Subprocess.new(['kill', `-${signal}`, `${win.get_pid()}`], Gio.SubprocessFlags.NONE).wait(null);
    const {width: own} = win.get_frame_rect(), slow = [];
    const isRight = index => centred(index) && win.get_frame_rect().width === own;
    for (const [n, ms] of [0, 5, 5, 5, 5, 10].entries()) {
        const index = n % 2 ? second : first;
        win.maximize();
        await sleep(ms);
        centre(win, index);
        await sleep(900);
        slow.push(isRight(index));
    }
    win.maximize();
    await sleep(500);
    tell('STOP');
    centre(win, first);
    await sleep(1200);
    tell('CONT');
    await sleep(900);
    slow.push(isRight(first));
    test._check('and when its app is slow to answer', slow.every(Boolean), slow);
    win.maximize();
    await sleep(500);
    centre(win, first);
    win.maximize();
    await sleep(1000);
    test._check('one that is maximised again meanwhile stays so', win.is_maximized() && win.get_frame_rect().width > own);
    win.unmaximize();
    await sleep(500);

    // The order: a folder first, a widget among the apps, Show Apps in the middle.
    const usual = labels(one);
    const pinnedShown = () => global.settings.get_strv('favorite-apps').filter(app => usual.includes(app));
    one.arrangement.place(`folder:${uri}`, usual[0]);
    one.arrangement.place('widget:show-trash', usual[2]);
    one.arrangement.place('show-apps', usual[1]);
    await sleep(600);
    await test._shot('displays-order');
    const mixed = labels(one), want = [`folder:${uri}`, usual[0], 'show-apps', usual[1], 'widget:show-trash'];
    const same = labels(two).join() === mixed.join();
    one.arrangement.place(usual[1], `folder:${uri}`); // an app before it all
    await sleep(400);
    const appFirst = labels(one)[0] === usual[1] && pinnedShown()[0] === usual[1];
    s.reset('dock-order');
    test._check('folders, widgets and Show Apps go anywhere, on every dock', mixed.slice(0, 5).join() === want.join() && same, mixed.slice(0, 6));
    test._check('and apps before them, still in GNOME’s order of favourites', appFirst, pinnedShown());

    // By hand: the folder dragged to the start.
    s.set_boolean('icon-zoom', false);
    await sleep(500);
    const mouse = global.stage.get_context().get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    const go = async (x, y, steps = 12) => {
        const [x0, y0] = global.get_pointer();
        for (let i = 1; i <= steps; i++) {
            mouse.notify_absolute_motion(GLib.get_monotonic_time(), x0 + (x - x0) * i / steps, y0 + (y - y0) * i / steps);
            await sleep(16);
        }
        await sleep(150);
    };
    const button = state => mouse.notify_button(GLib.get_monotonic_time(), Clutter.BUTTON_PRIMARY, state);
    const middle = actor => {
        const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
        return [x + w / 2, y + h / 2];
    };
    const drag = async (from, x, y, shot) => {
        await go(...middle(from));
        button(Clutter.ButtonState.PRESSED);
        await sleep(100);
        await go(x, y, 24);
        if (shot)
            await test._shot(shot);
        const {text} = one.iconDrops.preview;
        button(Clutter.ButtonState.RELEASED);
        await sleep(900);
        return text;
    };
    const [fx, fy] = one.placedItems[0].get_transformed_position();
    await drag(one.items.folders.get(uri), fx + 4, fy + 20, 'displays-drag-folder');
    test._check('dragging a folder to the start of the dock puts it there', labels(one)[0] === `folder:${uri}`, labels(one).slice(0, 4));
    const trash = one.widgetFor('show-trash'), [tx, ty] = one.placedItems[2].get_transformed_position();
    await drag(trash, tx + 3, ty + 20);
    test._check('and a widget between two apps', labels(one)[2] === 'widget:show-trash', labels(one).slice(0, 5));
    s.reset('dock-order');
    await sleep(500);

    // An app onto the workspace switcher.
    const switcher = one.widgetFor('show-workspaces');
    const text = await drag(one.iconFor(id), ...middle(switcher._marks.get_children()[1]), 'displays-drag-workspace');
    test._check('an app dropped on a workspace moves its windows there', win.get_workspace().index() === 1, `${text}; on ${win.get_workspace().index()}`);
    const menu = one.iconFor(id).openMenu();
    choose(items(find(menu, 'Move to Workspace').menu)[0]);
    await sleep(500);
    test._check('so does Move to Workspace in its menu', win.get_workspace().index() === 0, win.get_workspace().index());

    // The switcher's looks, and everything in line.
    await go(700, 300);
    const heights = [];
    for (const look of ['dots', 'bars', 'numbers', 'names', 'screens', 'single']) {
        s.set_string('workspaces-look', look);
        await sleep(450);
        heights.push(Math.round(switcher.height));
        await test._shot(`displays-switcher-${look}`);
    }
    test._check('the switcher has six looks, none higher than an icon', heights.every(h => h === Math.round(one.icons[0].height)), heights);
    s.reset('workspaces-look');
    const line = item => Math.round(middle(item.image)[1] * 10) / 10;
    const lines = [one.icons[0], one.items.folders.get(uri), one.widgetFor('show-trash'), one.widgetFor('show-tray'), one.showApps].map(line);
    test._check('widgets, folders, apps and Show Apps are in one line', new Set(lines).size === 1, lines);

    s.set_boolean('show-apps', false);
    await sleep(400);
    const gone = !one.showApps.get_parent();
    {
        s.set_boolean('icon-zoom', true);
        await sleep(300);
        await go(...middle(one.icons[0]));
        await sleep(500);
        test._check('without Show Apps on the dock, all else goes on', gone && one.icons[0].scale_x > 1.2, one.icons[0].scale_x);
    }
    s.reset('show-apps');
    s.reset('icon-zoom');
    await go(700, 300);

    // Dodging, to the pixel.
    St.Settings.get().uninhibit_animations();
    s.set_boolean('stretch', false);
    s.set_string('hide-mode', 'dodge');
    s.set_int('dodge-distance', 37);
    const top = one.placement.shownRect().y, dodged = [];
    for (const gap of [200, 37, 36, 37, -10]) {
        const {height} = win.get_frame_rect();
        win.move_frame(true, 500, top - gap - height);
        await sleep(900);
        dodged.push(one.autohide.shown);
    }
    test._check('it dodges a window that is nearer than set, to the pixel', dodged.join() === 'true,true,false,true,false', dodged);
    test._check('and only the dock of that display', two.autohide.shown);
    win.move_frame(true, 200, 60);
    await sleep(700);

    // Each animation: gone but for a strip on its own display, and all there again.
    s.set_string('hide-mode', 'autohide');
    const bad = [], half = [];
    for (const position of ['bottom', 'right', 'left']) {
        s.set_string('position', position);
        s.set_int('hide-time', 300);
        s.set_int('show-time', 300);
        for (const animation of ['slide', 'slide-fade', 'fade', 'shrink', 'bounce']) {
            s.set_string('hide-animation', animation);
            for (const dock of position === 'bottom' ? [one] : [one, two]) {
                dock.autohide.reveal();
                dock.autohide._revealed = false;
                await sleep(420);
                const [x, y] = dock.get_transformed_position();
                const whole = dock.scale_x === 1 && !dock.translation_x && !dock.translation_y && dock.opacity === 255;
                dock.autohide._hide();
                await sleep(150);
                half.push(dock.opacity !== 255 || dock.scale_x !== 1 || dock.translation_x !== 0 || dock.translation_y !== 0);
                await sleep(300);
                const m = dock.monitor, [hx, hy] = dock.get_transformed_position(), [hw, hh] = dock.get_transformed_size();
                const seen = {bottom: m.y + m.height - hy, right: m.x + m.width - hx, left: hx + hw - m.x}[position];
                const spills = monitors.some(o => o !== m && hx < o.x + o.width - 0.01 && o.x < hx + hw - 0.01 && hy < o.y + o.height && o.y < hy + hh);
                if (!whole || Math.abs(seen - 1) > 0.05 || spills)
                    bad.push(`${position} ${animation} on ${dock.monitorIndex}: whole ${whole} at ${x},${y}, ${seen} px left, spills ${spills}, busy ${dock.menuOpen} ${dock.previews.isOpen} ${dock.dragging} hover ${dock.hover} shown ${dock.autohide.shown} revealed ${dock.autohide._revealed}`);
            }
        }
    }
    test._check('five ways to hide: each comes back whole, and leaves a strip on its own display', !bad.length && half.every(Boolean),
        bad.join('; ') || half.join());
    for (const key of ['position', 'hide-animation', 'hide-time', 'show-time', 'hide-mode', 'dodge-distance'])
        s.reset(key);

    // One display chosen, by its name; and back to one.
    s.set_strv('chosen-displays', [two.connector]);
    s.set_string('displays', 'chosen');
    await waitFor(() => docks.all.length === 1, 3000);
    await sleep(500);
    const chosen = docks.main.monitorIndex === second && Main.overview.dash.visible;
    s.set_strv('chosen-displays', ['GONE-1']);
    await sleep(700);
    test._check('a dock on a chosen display only; if that isn’t connected, on the main one', chosen && docks.main.monitorIndex === first,
        `${chosen}, ${docks.main.monitorIndex}`);
    // The bin of the icon theme in use.
    s.set_int('icon-size', 96);
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    for (const theme of ['Yaru-magenta-dark', 'Adwaita']) {
        desktop.set_string('icon-theme', theme);
        await sleep(700);
        await test._shot(`displays-trash-${theme}`);
    }
}
