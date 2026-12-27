// SPDX-License-Identifier: GPL-2.0-or-later
//
// The parts "hiding", "hiding-more" and "hiding-two" (extension.js): the pointer brings the hidden dock back, once, and it stays until the pointer goes.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const ANIMATIONS = ['slide', 'slide-fade', 'fade', 'shrink', 'bounce', 'glide', 'sink', 'recede', 'curtain', 'tilt'];

/** test: the driver, with _check(); docks: the extension's */
export async function hidingChecks(test, docks, win, part, {sleep, waitFor}) {
    const s = docks.settings;
    if (part === 'hiding-two') { // a laptop's screen and another display
        s.set_string('displays', 'all');
        await test._setScale(1.25);
        await sleep(1000);
    }
    const other = part === 'hiding-more';
    if (part !== 'hiding') {
        for (const k of ['isolate-displays', 'isolate-workspaces', 'show-start-menu', 'separators', 'show-labels', 'preview-focused-app'])
            s.set_boolean(k, true);
        s.set_int('icon-zoom-size', 165);
        s.set_int('hover-delay', 900);
        s.set_int('preview-delay', 900);
        s.set_string('indicator-style', 'dots');
        await sleep(500);
    }
    if (other) {
        s.set_string('displays', 'all');
        await sleep(1000);
        win.move_to_monitor(1 - Main.layoutManager.primaryIndex);
        await sleep(500);
    }
    const dock = other ? docks.all.find(d => d !== docks.main) : docks.main, m = dock.monitor;
    const {default: Shell} = await import('gi://Shell');
    const appId = Shell.WindowTracker.get_default().get_window_app(win).get_id();
    const mouse = global.stage.get_context().get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    const go = async (x, y, steps = 8) => {
        const [x0, y0] = global.get_pointer();
        for (let i = 1; i <= steps; i++) {
            mouse.notify_absolute_motion(GLib.get_monotonic_time(), x0 + (x - x0) * i / steps, y0 + (y - y0) * i / steps);
            await sleep(12);
        }
    };
    const maximise = on => {
        const act = on ? 'maximize' : 'unmaximize';
        win.set_maximize_flags ? win[act]() : win[act](3);
    };
    /** How often it goes from shown to hidden in `ms`, the pointer never quite still, as in a hand. */
    const log = [];
    const hides = async (ms, pressing = false) => {
        const push = {left: [-1, 0], right: [1, 0], bottom: [0, 1]}[dock.position];
        let count = 0, was = dock.autohide.shown, step = 0, over = dock.hover;
        for (const end = GLib.get_monotonic_time() + ms * 1000; GLib.get_monotonic_time() < end;) {
            await sleep(20);
            // A push, then a hand at rest: along the dock, and now and then a few px off the edge and back.
            const n = step++, along = n % 4 < 2 ? 1 : -1, press = pressing && n < 15 ? 6 : pressing && part === 'hiding-two' && n % 8 < 5 ? n % 8 === 0 ? -4 : n % 8 === 4 ? 6 : 0 : 0;
            mouse.notify_relative_motion(GLib.get_monotonic_time(), push[0] * press + (dock.vertical ? 0 : along), push[1] * press + (dock.vertical ? along : 0));
            if (dock.autohide.shown !== was || dock.hover !== over) {
                over = dock.hover;
                log.push(`${step * 20} ${over ? 'over' : 'off'} ${dock.autohide.shown ? 'shown' : 'hidden'} at ${global.get_pointer().slice(0, 2)}`);
            }
            const now = dock.autohide.shown;
            count += was && !now ? 1 : 0;
            was = now;
        }
        return count;
    };
    const away = () => go(m.x + m.width / 2, m.y + m.height / 3);
    const gone = () => waitFor(() => !dock.autohide.shown && !dock.autohide._moving, 4000);

    // The new mouse starts in the hot corner.
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    await away();
    await sleep(300);
    Main.overview.hide();
    if (!await waitFor(() => !Main.overview.visible, 4000)) {
        test._check('the overview closes', false);
        return;
    }
    St.Settings.get().uninhibit_animations();
    if (part !== 'hiding') {
        s.set_int('show-time', 700);
        s.set_int('hide-time', 500);
    }
    /** The pointer goes to the very edge, `along` the dock, and stays there; then onto the dock; then away. */
    const visit = async (name, along, bad) => {
        await away();
        if (!await gone()) {
            const a = dock.autohide;
            bad.push(`${name}: never hid, shown ${a.shown}, moving ${a._moving}, hover ${dock.hover}, busy ${dock.busy}, revealed ${a._revealed}, overview ${Main.overview.visible}, pointer ${global.get_pointer()}`);
            return;
        }
        const r = dock.placement.shownRect();
        const [x, y] = {
            bottom: [r.x + r.width * along, m.y + m.height - 1],
            left: [m.x, r.y + r.height * along],
            right: [m.x + m.width - 1, r.y + r.height * along],
        }[dock.position];
        log.length = 0;
        await go(x, y);
        const atEdge = await hides(3200, true), up = dock.autohide.shown;
        await go(...{bottom: [x, r.y + r.height / 2], left: [r.x + r.width / 2, y], right: [r.x + r.width / 2, y]}[dock.position]);
        const on = await hides(300);
        await away();
        const left = await gone();
        if (atEdge || !up || on || !left)
            bad.push(`${name}: hid ${atEdge} times at the edge, up ${up}, ${on} on the dock, gone after ${left} (${log.slice(0, 8).join(', ')})`);
    };

    // A maximised window, as a taskbar and as a dock, against the edge and floating.
    const looks = {
        'hiding': [['dodge', false, true]],
        'hiding-more': [['intellihide', false, true]],
        'hiding-two': [['dodge', false, false]],
    }[part];
    for (const [mode, stretch, floating] of looks) {
        s.set_string('hide-mode', mode);
        s.set_boolean('stretch', stretch);
        s.set_boolean('floating', floating);
        maximise(true);
        await sleep(900);
        const bad = [];
        for (const animation of ANIMATIONS) {
            s.set_string('hide-animation', animation);
            const r = dock.placement.shownRect(), icon = dock.iconFor(appId);
            await visit(animation, part === 'hiding' ? 0.06 : (icon.get_transformed_position()[0] - dock.get_transformed_position()[0] + icon.width / 2) / r.width, bad);
        }
        test._check(`${mode}, ${stretch ? 'stretched' : 'not stretched'}, ${floating ? 'floating' : 'at the edge'}: comes once and stays`, !bad.length, bad.join('; '));
    }
    // The sides, and the taskbar.
    if (part === 'hiding') {
        const bad = [];
        s.set_string('hide-mode', 'autohide');
        for (const position of ['left', 'right']) {
            s.set_string('position', position);
            s.set_string('hide-animation', 'bounce');
            await sleep(600);
            await visit(position, 0.1, bad);
        }
        s.reset('position');
        s.set_boolean('stretch', true);
        await sleep(600);
        await visit('stretched', 0.06, bad);
        test._check('the same at the sides, and stretched', !bad.length, bad.join('; '));
    }
}
