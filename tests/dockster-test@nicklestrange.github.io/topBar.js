// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "topbar" (extension.js): GNOME's top bar, hidden in several ways.

import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

export async function topBarChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {topBar} = dock.docks, box = Main.layoutManager.panelBox;
    const mouse = hand(sleep), m = Main.layoutManager.primaryMonitor, full = box.height;
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    const drawn = () => box.mapped && box.scale_y > 0 && box.translation_y === 0 && box.opacity === 255;
    const gone = () => waitFor(() => box.scale_y === 0 && !topBar.shown, 3000), there = () => waitFor(() => topBar.shown && drawn(), 3000);
    const room = () => Main.layoutManager.getWorkAreaForMonitor(m.index).y - m.y;
    const put = (x, y, w = 600, h = 400) => win.move_resize_frame(false, m.x + x, m.y + y, w, h);
    win.unmaximize();
    put(300, 300);
    await sleep(600);
    check('at first the top bar is as GNOME has it', drawn() && room() === full && !topBar._watch, `${room()} of ${full}`);

    // ---- Never ----
    s.set_string('top-bar', 'never');
    const never = await gone();
    await sleep(300);
    await test._shot('topbar-never');
    check('never: it goes, and windows may use its place', never && room() === 0, `${room()}`);
    await mouse.move(m.x + 500, m.y + 2);
    for (let i = 0; i < 20; i++) {
        mouse.device.notify_relative_motion(global.get_current_time() * 1000, 0, -30);
        await sleep(16);
    }
    await sleep(300);
    check('never: nor does pushing against the top bring it back', !topBar.shown);
    Main.overview.show();
    await sleep(700);
    check('never: nor does the overview', !topBar.shown);
    Main.overview.hide();
    await sleep(700);
    Main.panel.toggleCalendar();
    await sleep(500);
    const {menu} = Main.panel.statusArea.dateMenu;
    await test._shot('topbar-never-calendar');
    check('never: GNOME’s hotkey for the calendar still opens it, on the screen', menu.isOpen &&
        menu.actor.get_transformed_position()[1] >= m.y - 1, `${menu.isOpen} ${menu.actor.get_transformed_position()}`);
    menu.close(false);
    await sleep(200);

    // ---- Covered, and dodging ----
    s.set_string('top-bar', 'smart');
    check('smart: it comes back while nothing is over it', await there());
    put(300, 5);
    const covered = await gone();
    check('smart: and goes when a window is', covered);
    await mouse.move(m.x + 500, m.y + 2);
    topBar._pressure.emit('trigger');
    const pushed = await there();
    await test._shot('topbar-pushed');
    await sleep(700);
    const stays = topBar.shown;
    await mouse.move(m.x + 500, m.y + 400);
    const left = await gone();
    check('smart: pushed against the top it comes, stays while pointed at, and goes', pushed && stays && left, `${pushed} ${stays} ${left}`);
    check('smart: the push has something to push against', Boolean(topBar._barrier));
    put(300, full + 20);
    const back = await there();
    s.set_int('top-bar-distance', 60);
    s.set_string('top-bar', 'dodge');
    const dodged = await gone();
    put(300, full + 90);
    check('dodge: it goes before a window gets to it, and comes back', back && dodged && await there(), `${back} ${dodged}`);
    put(300, full + 20);
    await gone();
    Main.overview.show();
    check('dodge: it is there in the overview', await there());
    Main.overview.hide();
    check('and goes with it', await gone());

    // As with another display above it, where it must not turn up.
    Object.defineProperty(topBar, '_below', {get: () => true, configurable: true});
    put(300, 300);
    await there();
    put(300, 5);
    await sleep(150);
    const stood = box.translation_y === 0;
    check('below another display it fades instead', stood && await gone() && box.opacity === 255, `${box.translation_y} ${box.opacity}`);
    delete topBar._below;

    // ---- With a maximised window ----
    s.set_string('top-bar', 'maximised');
    put(300, 300);
    await gone();
    const without = topBar.shown;
    win.maximize();
    const comes = await there();
    await sleep(500);
    await test._shot('topbar-maximised');
    const top = win.get_frame_rect().y - m.y;
    check('maximised: only then it shows, with the window under it', !without && comes && top === full, `${without} ${comes} ${top}`);
    win.make_fullscreen();
    await sleep(700);
    await test._shot('topbar-fullscreen');
    check('maximised: not in fullscreen', !box.visible || !drawn(), `${box.visible}`);
    win.unmake_fullscreen();
    await sleep(700);
    win.unmaximize();
    check('maximised: gone again after', await gone());
    // As if it were a game.
    const {app} = dock.icons.find(i => i.app.get_windows().includes(win)), info = app.get_app_info();
    check('the test app has a launcher, to be a game with', info?.get_categories() !== undefined, `${info}`);
    info.get_categories = () => 'Game;ActionGame;';
    app.get_app_info = () => info;
    win.maximize();
    await sleep(1200);
    const {y, height} = win.get_frame_rect();
    await test._shot('topbar-game');
    check('maximised: not for a game, which gets all the height', !topBar.shown && y === m.y, `${topBar.shown} ${y} ${height}`);
    delete app.get_app_info;
    win.unmaximize();
    await sleep(500);

    // ---- As it was ----
    s.reset('top-bar');
    await sleep(600);
    await test._shot('topbar-back');
    check('always shown: all is as GNOME had it', drawn() && room() === full && !topBar._watch && !topBar._barrier && !Main.uiGroup.get_children().some(c => c.name === 'docksterTopRoom'),
        `${drawn()} ${room()}`);
    s.set_int('top-bar-distance', 40); // as when the defaults or a backup come back
    await sleep(300);
    check('always shown: its distance changes nothing', drawn() && !topBar._checkId && !topBar._watch);
    s.reset('top-bar-distance');
    s.set_string('top-bar', 'never');
    await gone();
    dock.docks.topBar.stop();
    check('and so it is when Dockster stops', drawn() && room() === full, `${room()}`);
}
