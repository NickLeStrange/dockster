// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "radial" (extension.js): the radial dock, by hotkey, mouse and keyboard.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop', SUPER = Clutter.KEY_Super_L;

export async function radialChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {radial} = dock.docks;
    const {down, up, press} = typist(sleep), mouse = hand(sleep), K = Clutter;
    const cx = m.x + m.width / 2, cy = m.y + m.height / 2;
    const middle = item => {
        const [x, y] = item.get_transformed_position(), [w, h] = item.get_transformed_size();
        return [x + w / 2, y + h / 2];
    };
    const away = item => Math.hypot(middle(item)[0] - cx, middle(item)[1] - cy);
    const call = () => press(SUPER, K.KEY_r), there = () => waitFor(() => radial.ring?.settled && radial.ring, 4000);
    const gone = () => waitFor(() => !radial.ring && !Main.uiGroup.get_children().some(c => c.name === 'docksterRadial'), 4000);
    const titles = ring => ring.pages.map(({title}) => title).join();
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    Main.overview.hide();
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', [OTHER]);
    for (const key of ['show-digital-clock', 'show-calendar', 'show-trash', 'show-notes', 'show-start-menu', 'show-screenshot'])
        s.set_boolean(key, true);
    Main.activateWindow(win);
    await mouse.move(cx, m.y + 60);
    await waitFor(() => dock.runningIcons.length && dock.widgets.length === 6, 4000);
    await sleep(700);
    const onRing = () => radial.ring.pages.filter(({title}) => title === 'Widgets').flatMap(({keys}) => keys).join().replaceAll('widget:show-', '');
    await call();
    await there();
    check('at first no widgets but the start menu and Show Apps, whatever is on the dock', onRing() === 'start-menu,show-apps', onRing());
    s.set_strv('radial-widgets', ['show-weather', 'show-trash']);
    await sleep(500);
    check('those that are switched on come, on the dock or not', onRing() === 'start-menu,show-apps,trash,weather' && !dock.widgetFor('show-weather'), onRing());
    await press(K.KEY_Escape);
    await gone();
    const chosen = ['show-digital-clock', 'show-calendar', 'show-trash', 'show-notes', 'show-screenshot'];
    s.set_strv('radial-widgets', chosen);

    // ---- Coming, staying, going ----
    check('nothing of it at first', !radial.ring);
    s.set_int('radial-time', 1200);
    await call();
    await sleep(350);
    const early = radial.ring?.items.map(away) ?? [];
    await test._shot('radial-coming');
    let ring = await there();
    check('the hotkey brings it, out of the middle', ring && early.every(d => d < away(ring.items[0]) - 5), `${early}`);
    s.set_int('radial-time', 300);
    await sleep(300);
    ring = await there();
    check('it stays when the hotkey is let go', ring?.isOpen);
    check('it is in the middle of the screen, in a circle', ring.items.every(i => Math.abs(away(i) - away(ring.items[0])) < 3) && Math.abs(middle(ring.items[0])[0] - cx) < 2,
        `${ring.items.map(i => away(i).toFixed(0))}`);
    check('pinned apps, open ones and widgets, each a page', titles(ring) === 'Pinned,Open,Widgets', titles(ring));
    check('first the pinned one', ring.items.length === 1 && ring.items[0].key === OTHER);
    await press(K.KEY_Escape);
    check('Escape closes it', await gone());
    await call();
    await there();
    await call();
    check('and so does the hotkey', await gone());

    // ---- Pages ----
    await call();
    ring = await there();
    await mouse.click(ring.arrows[1]);
    await waitFor(() => ring.settled, 2000);
    check('the arrow on the right goes on', ring.page === 1 && ring.items[0].key === TEST, `${ring.page} ${ring.items[0]?.key}`);
    await test._shot('radial-open-apps');
    await press(K.KEY_Page_Down);
    await waitFor(() => ring.settled, 2000);
    check('so does Page Down, to the widgets', ring.page === 2 && ring.items.some(i => i.placeKey === 'widget:show-calendar') && ring.items.length === 7 && ring.items[0].key === 'show-start-menu', `${ring.items.map(i => i.placeKey)}`);
    check('icons keep apart', ring.items.every((a, i) => ring.items.every((b, j) => i === j || Math.hypot(middle(a)[0] - middle(b)[0], middle(a)[1] - middle(b)[1]) > 60)));
    const calendar = ring.items.find(i => i.placeKey === 'widget:show-calendar'), before = calendar.get_transformed_size()[0];
    await mouse.move(...middle(calendar));
    await sleep(500);
    check('what the pointer is on is larger', calendar.get_transformed_size()[0] > before * 1.2, `${before} ${calendar.get_transformed_size()[0]}`);
    await test._shot('radial-widgets-zoomed');
    await mouse.move(cx, cy);
    await sleep(500);
    check('and goes back', Math.abs(calendar.get_transformed_size()[0] - before) < 1.5, `${before} ${calendar.get_transformed_size()[0]}`);
    await mouse.click(ring.arrows[0]);
    await waitFor(() => ring.settled, 2000);
    check('the left arrow goes back', ring.page === 1);
    await mouse.move(m.x + 30, cy);
    await mouse.button('PRESSED');
    await mouse.button('RELEASED');
    check('a click beside it closes it', await gone());

    // ---- Using it ----
    win.minimize();
    await sleep(700);
    await call();
    ring = await there();
    await mouse.click(ring.arrows[1]);
    await waitFor(() => ring.settled, 2000);
    await mouse.click(ring.items[0]);
    check('a click on an open app brings its window, and the ring goes', await gone() && !win.minimized && global.display.focus_window === win, `${win.minimized}`);
    await call();
    ring = await there();
    await mouse.click(ring.items[0], Clutter.BUTTON_SECONDARY);
    await sleep(500);
    check('a right click opens the menu, and the ring stays', radial.ring === ring && ring.menuManager.activeMenu?.isOpen);
    await test._shot('radial-menu');
    await press(K.KEY_Escape);
    await sleep(400);
    check('Escape first closes just the menu', radial.ring === ring && !ring.menuManager.activeMenu);
    s.set_strv('radial-widgets', chosen.filter(name => name !== 'show-notes'));
    await sleep(500);
    check('one that is switched off goes from the ring, not from the dock', radial.ring === ring && !onRing().includes('notes') && dock.arrangement.order.includes('widget:show-notes'), onRing());
    await press(K.KEY_Down);
    check('the keyboard goes round it', global.stage.key_focus === ring.items[0]);
    await press(K.KEY_Page_Down);
    check('with it, the first of the next page is chosen', global.stage.key_focus === ring.items[0] && ring.page === 1);
    await press(K.KEY_Page_Up);
    await press(K.KEY_Page_Up);
    await waitFor(() => ring.settled, 2000);
    check('before the first page comes the last', ring.page === 2 && ring.items.length === 6, `${ring.page} ${ring.items.length}`);
    await mouse.click(ring.items.find(i => i.placeKey === 'widget:show-start-menu'));
    await sleep(700);
    check('a widget opens beside its icon', ring.menuManager.activeMenu?.isOpen && radial.ring === ring);
    await test._shot('radial-widget-open');
    await press(K.KEY_Escape);
    await sleep(300);
    await press(K.KEY_Escape);
    await gone();

    // ---- The keyboard ----
    win.minimize(); // (while it is open, another window coming to the front would close it)
    await sleep(700);
    await call();
    ring = await there();
    const focus = () => ring.items.indexOf(global.stage.key_focus), {length: many} = (ring.turn(-1), ring.items);
    await waitFor(() => ring.settled, 2000);
    const went = [];
    for (const key of [K.KEY_Down, K.KEY_Right, K.KEY_Up, K.KEY_Down]) {
        await press(key);
        went.push(focus());
    }
    check('the arrow keys go to what is that way', went.join() === '3,2,1,2' && many === 6, went.join());
    await sleep(500);
    check('it is larger, and named in the middle', ring.items[2].scale_x > 1.2 && ring._name.visible && ring._name.text === ring.items[2].labelText, `${ring.items[2].scale_x} ${ring._name.text}`);
    await test._shot('radial-keyboard');
    const spots = [];
    for (const key of [K.KEY_Home, K.KEY_End, K.KEY_Tab, K.KEY_ISO_Left_Tab]) {
        await press(...key === K.KEY_ISO_Left_Tab ? [K.KEY_Shift_L, K.KEY_Tab] : [key]);
        spots.push(focus());
    }
    check('Home, End, Tab and Shift+Tab', spots.join() === '0,5,0,5', spots.join());
    for (let i = 0; i < 3; i++)
        await press(K.KEY_Right);
    await waitFor(() => ring.settled, 2000);
    check('past the right side comes the next page', ring.page === 0 && focus() === 0, `${ring.page} ${focus()}`);
    await press(K.KEY_c);
    await waitFor(() => ring.settled, 2000);
    check('a letter finds what begins with it, on any page', ring.page === 2 && global.stage.key_focus.key === 'show-calendar', `${ring.page} ${global.stage.key_focus?.key}`);
    await press(K.KEY_Menu);
    await sleep(500);
    check('the Menu key opens its menu', ring.menuManager.activeMenu?.isOpen);
    await press(K.KEY_Escape);
    await sleep(300);
    await mouse.move(cx + 5, cy + 5);
    check('the mouse takes over again', focus() < 0);
    const found = [];
    for (let i = 0; i < 2 || i < 4 && found.at(-1) !== TEST; i++) {
        await press(K.KEY_t);
        await waitFor(() => ring.settled, 2000);
        found.push(global.stage.key_focus?.key);
    }
    check('the same letter goes on to the next', found.includes(TEST) && found.includes('show-trash') && found.at(-1) === TEST, found);
    const onWhat = `${global.stage.key_focus?.key ?? global.stage.key_focus} ${focus()} ${ring.isOpen}`;
    await press(K.KEY_Return);
    const left = Boolean(await gone());
    check('Enter opens it', left && await waitFor(() => !win.minimized, 2000), `minimised: ${win.minimized}, gone: ${left}, was on: ${onWhat}`);

    // ---- What is on it ----
    s.set_boolean('radial-start-menu', false);
    s.set_boolean('radial-show-apps', false);
    await call();
    ring = await there();
    ring.turn(-1);
    await waitFor(() => ring.settled, 2000);
    check('without the start menu and Show Apps', ring.items.length === 4 && !ring.items.some(i => ['show-apps', 'widget:show-start-menu'].includes(i.placeKey)), ring.items.map(i => i.placeKey));
    s.set_boolean('show-start-menu', false);
    s.set_boolean('show-apps', false);
    ['radial-start-menu', 'radial-show-apps'].forEach(key => s.reset(key));
    await sleep(500);
    check('or with them, even if they aren’t on the dock', ring.items.slice(0, 2).map(i => i.placeKey).join() === 'widget:show-start-menu,show-apps' && dock.arrangement.order.join().includes('calendar') && !dock.contains(dock.showApps),
        ring.items.map(i => i.placeKey));
    await press(K.KEY_Escape);
    await gone();
    s.set_boolean('show-start-menu', true);
    s.reset('show-apps');

    // ---- The real Blur my Shell ----
    const blur = 'blur-my-shell@aunetx';
    if (Main.extensionManager.lookup(blur)) {
        s.set_string('dock-colour', '#1e1e1e');
        s.reset('dock-colour');
        await Main.extensionManager.enableExtension(blur);
        await sleep(1500);
        await call();
        ring = await there();
        const {backdrop} = ring, clear = () => backdrop.bgActor.get_theme_node().get_background_color().alpha === 0;
        await waitFor(() => backdrop.blurred, 2000);
        await sleep(400);
        await test._shot('radial-blurred');
        const behind = backdrop.get_children().find(c => c.name === 'bms-dash-backgroundgroup')?.get_first_child(), clip = behind?.get_clip() ?? [];
        check('Blur my Shell blurs behind the circle', backdrop.blurred && clear() && Math.abs(clip[2] - backdrop.width) <= 2 && Math.abs(clip[3] - backdrop.height) <= 2, `${backdrop.blurred} ${clip} ${backdrop.width}`);
        await press(K.KEY_Escape);
        await gone();
        s.set_boolean('radial-blur', false);
        await call();
        ring = await there();
        await sleep(400);
        check('unless that is switched off', !ring.backdrop.blurred && ring.backdrop.bgActor.get_theme_node().get_background_color().alpha > 0);
        await press(K.KEY_Escape);
        await gone();
        s.reset('radial-blur');
        await Main.extensionManager.disableExtension(blur);
    }
    check('its background goes with it', !Main.uiGroup.get_children().some(c => c.name === 'DhruvaContainer' && c !== dock.look.backdrop));

    // ---- Held down ----
    s.set_boolean('radial-hold', true);
    await down(SUPER);
    await press(K.KEY_r);
    ring = await there();
    await sleep(400);
    check('while the hotkey is held it stays', ring && radial.ring === ring);
    await up(SUPER);
    check('and goes when that is let go', await gone());
    check('without the overview', !Main.overview.visible);
    s.reset('radial-hold');

    // ---- Badges, zoom off, a light dock, more than fit on a page ----
    const app = dock.runningIcons[0].app, marked = dock.docks.notices.countFor.bind(dock.docks.notices);
    dock.docks.notices.countFor = a => a === app ? 3 : marked(a);
    s.set_boolean('icon-zoom', false);
    s.set_string('dock-colour', '#f4f4f4');
    s.set_int('radial-items', 4);
    await sleep(300);
    await call();
    ring = await there();
    check('widgets that don’t fit get another page', titles(ring) === 'Pinned,Open,Widgets,Widgets', titles(ring));
    ring.turn(1);
    await waitFor(() => ring.settled, 2000);
    await mouse.move(...middle(ring.items[0]));
    await sleep(400);
    check('without the zoom, it is lit instead', ring.items[0].hover && Math.abs(ring.items[0].scale_x - 1) < 0.001 && ring.items[0].get_theme_node().get_background_color().alpha > 0);
    check('notifications are counted there too', ring.items[0].frame.badges.visible !== false && ring.items[0].frame.badges.get_children().some(b => b.visible));
    await test._shot('radial-light');
    await press(K.KEY_Escape);
    await gone();
    delete dock.docks.notices.countFor;
    ['icon-zoom', 'dock-colour', 'radial-items'].forEach(key => s.reset(key));

    // ---- Each animation ----
    s.set_int('radial-time', 900);
    for (const name of ['vacuum', 'grow', 'whirl', 'fan', 'pop']) {
        s.set_string('radial-animation', name);
        await call();
        ring = radial.ring;
        ring?.turn(-1);
        const opened = await there();
        await press(K.KEY_Escape);
        await sleep(400);
        await test._shot(`radial-going-${name}`);
        check(`it comes and goes: ${name}`, opened && await gone());
    }
    ['radial-animation', 'radial-time'].forEach(key => s.reset(key));
    St.Settings.get().inhibit_animations();
    await call();
    check('without animations it is there at once', radial.ring?.settled);
    await press(K.KEY_Escape);
    check('and gone at once', await waitFor(() => !Main.uiGroup.get_children().some(c => c.name === 'docksterRadial'), 300));
    St.Settings.get().uninhibit_animations();

    // ---- Over a full screen; and instead of the dock ----
    win.make_fullscreen();
    await sleep(700);
    await call();
    ring = await there();
    check('it shows over a full-screen window', ring?.visible && ring.mapped);
    await press(K.KEY_Escape);
    await gone();
    win.unmake_fullscreen();
    await mouse.move(cx, cy);
    s.set_string('radial-dock', 'edge');
    await waitFor(() => !dock.autohide.shown, 2000);
    check('the normal dock can stay away', !dock.autohide.shown);
    await call();
    check('while the ring still comes', await there());
    await press(K.KEY_Escape);
    await gone();
    Main.overview.show();
    check('it is in the overview', await waitFor(() => dock.autohide.shown, 2000));
    Main.overview.hide();
    await waitFor(() => !dock.autohide.shown, 3000);
    const push = async () => {
        await mouse.move(cx, m.y + m.height - 1, 10);
        await sleep(700);
        const came = dock.autohide.shown;
        await mouse.move(cx, cy);
        await sleep(300);
        return came;
    };
    check('and at the edge of the screen', await push());
    await waitFor(() => !dock.autohide.shown, 4000);
    for (const mode of ['fixed', 'autohide']) {
        s.set_string('hide-mode', mode);
        s.set_string('radial-dock', 'never');
        await waitFor(() => !dock.autohide.shown, 2000);
        await sleep(500);
        const edge = await push();
        Main.overview.show();
        await sleep(1200);
        await test._shot(`radial-no-dock-${mode}`);
        check(`or never to be seen: ${mode}`, !edge && !dock.autohide.shown && dock.opacity === 0, `${edge} ${dock.autohide.shown} ${dock.opacity}`);
        Main.overview.hide();
        await sleep(700);
        dock.docks.hotkeys._toggleDocks();
        check('but for its own hotkey', await waitFor(() => dock.autohide.shown && dock.opacity === 255, 2000));
        dock.docks.hotkeys._toggleDocks();
        await waitFor(() => !dock.autohide.shown, 2000);
        s.set_string('radial-dock', 'shown');
        await sleep(300);
    }
    s.set_string('hide-mode', 'fixed');
    check('and comes back', await waitFor(() => dock.autohide.shown && dock.opacity === 255, 2000));
    check('nothing is left over', !Main.uiGroup.get_children().some(c => c.name === 'docksterRadial'));
}
