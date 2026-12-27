// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "magnifier" (extension.js): the button, the wheel over it and anywhere, and that GNOME's own settings for it
// stay as they were.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

export async function magnifierChecks(test, dock, _win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), {docks: {magnifier}, settings: s, monitor: m} = dock, mouse = hand(sleep);
    const seat = global.stage.get_context().get_backend().get_default_seat();
    const keys = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const hold = (state, ...held) => held.forEach(key => keys.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState[state]));
    const wheel = async (direction, times = 1) => {
        for (let i = 0; i < times; i++) {
            mouse.device.notify_discrete_scroll(GLib.get_monotonic_time(), Clutter.ScrollDirection[direction], Clutter.ScrollSource.WHEEL);
            await sleep(60);
        }
        await sleep(200);
    };
    const theirs = new Gio.Settings({schema_id: 'org.gnome.desktop.a11y.magnifier'});
    const told = () => ['mag-factor', 'lens-mode', 'screen-position'].map(key => theirs.get_value(key).print(false)).join();
    const [before, zoomed] = [told(), () => magnifier.zoom.toFixed(2)], region = () => Main.magnifier.getZoomRegions()[0];
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    s.set_boolean('show-magnifier', true);
    const widget = await waitFor(() => dock.widgetFor('show-magnifier'), 3000);
    await sleep(500);
    check('the magnifier is on the dock, and off', widget && !Main.magnifier.isActive() && widget.labelText === 'Magnifier');
    await mouse.click(widget);
    await sleep(500);
    check('a click makes everything twice as large', Main.magnifier.isActive() && zoomed() === '2.00' && widget.labelText === 'Magnifier: 2×', `${zoomed()} ${widget.labelText}`);
    await test._shot('magnifier-screen');
    await wheel('UP', 2);
    check('the wheel over it zooms in', zoomed() === '2.50', zoomed());
    await wheel('DOWN', 1);
    check('and out', zoomed() === '2.25', zoomed());
    s.set_double('magnifier-most', 3);
    await wheel('UP', 6);
    check('as far as the user wants', zoomed() === '3.00', zoomed());
    s.set_double('magnifier-step', 1);
    await wheel('DOWN', 3);
    check('back at the normal size it is off', !Main.magnifier.isActive() && widget.labelText === 'Magnifier', zoomed());
    s.reset('magnifier-most');
    s.reset('magnifier-step');

    await mouse.move(m.x + 800, m.y + 300);
    const {workspace_manager: spaces} = global;
    spaces.append_new_workspace(false, global.get_current_time());
    hold('PRESSED', Clutter.KEY_Super_L, Clutter.KEY_Control_L);
    await sleep(100);
    await wheel('UP', 3);
    hold('RELEASED', Clutter.KEY_Control_L, Clutter.KEY_Super_L);
    await sleep(200);
    check('with Super and Ctrl the wheel zooms anywhere', zoomed() === '1.75' && spaces.get_active_workspace_index() === 0, `${zoomed()} ${spaces.get_active_workspace_index()}`);
    s.set_string('magnifier-shape', 'lens');
    await sleep(400);
    const {width} = region().getROI ? region()._viewPortWidth && {width: region()._viewPortWidth} : {};
    check('it can be a lens at the pointer', region().isLensMode() && width < m.width / 2, width);
    await test._shot('magnifier-lens');
    magnifier.toggle();
    await sleep(300);
    s.set_boolean('magnifier-wheel', false);
    hold('PRESSED', Clutter.KEY_Super_L, Clutter.KEY_Control_L);
    await sleep(100);
    await wheel('DOWN');
    hold('RELEASED', Clutter.KEY_Control_L, Clutter.KEY_Super_L);
    await sleep(900);
    check('switched off, the wheel is GNOME’s again', !Main.magnifier.isActive() && spaces.get_active_workspace_index() === 1, spaces.get_active_workspace_index());
    spaces.get_workspace_by_index(0).activate(global.get_current_time());
    s.reset('magnifier-wheel');
    await sleep(500);
    check('GNOME’s own settings for it stay as they were', told() === before && !region().isLensMode() && region().getMagFactor()[0] === 2, `${before} ${told()} ${region().getMagFactor()}`);
    for (const look of ['happy', 'owl', 'neon', 'circuitboard']) {
        s.set_string('magnifier-look', look);
        await sleep(200);
        await test._shot(`magnifier-look-${look}`);
    }
    const menu = widget.openMenu();
    await sleep(300);
    const labels = menu._getMenuItems().map(item => item.label?.text).filter(Boolean);
    menu.close(false);
    check('its menu has the sizes', labels.includes('Switch On') && labels.includes('3× as Large'), labels);
    magnifier.setZoom(2);
    await sleep(300);

    magnifier.stop();
    check('it is off once Dockster is', !Main.magnifier.isActive());
}
