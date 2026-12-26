// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "place" (extension.js): a dock at the ends of each edge, and one that floats where the user drags it.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const EDGES = ['bottom', 'top', 'left', 'right'], NEAR = 3; // px

export async function placeChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {move, button} = hand(sleep);
    const area = () => Main.layoutManager.getWorkAreaForMonitor(dock.monitorIndex);
    const at = () => [dock.x, dock.y, dock.width, dock.height].map(Math.round);
    const settled = () => sleep(700);
    const close = (a, b) => Math.abs(a - b) <= NEAR;
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    const leave = () => waitFor(() => Main.overview.hide() || !Main.overview.visible, 5000);
    await leave();
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('taskbar', false);
    win?.minimize();
    await sleep(1200);
    check('the overview is closed', await leave());

    // ---- At the ends ----
    const wrong = [], rooms = [];
    for (const edge of EDGES) {
        const upright = edge === 'left' || edge === 'right';
        for (const alignment of ['start', 'centre', 'end']) {
            s.set_string('position', edge);
            s.set_string('dock-alignment', alignment);
            await settled();
            const [x, y, w, h] = at(), top = dock.placement.topEdge, {gap} = dock.placement;
            const is = upright ? y : x, end = upright ? m.y + m.height - h - gap : m.x + m.width - w - gap;
            const wanted = {start: (upright ? top : m.x) + gap, end, centre: upright ? m.y + (m.height - h) / 2 : m.x + (m.width - w) / 2}[alignment];
            if (!close(is, wanted))
                wrong.push(`${edge} ${alignment}: ${is}, not ${wanted}`);
            const room = area(), taken = {left: room.x - m.x, right: m.x + m.width - room.x - room.width, bottom: m.y + m.height - room.y - room.height};
            for (const [side, px] of Object.entries(taken)) {
                if (px > 0 !== (side === edge))
                    rooms.push(`${edge} ${alignment}: ${side} ${px}`);
            }
            await test._shot(`place-${edge}-${alignment}`);
        }
    }
    check('it goes to either end and the middle of each edge', !wrong.length, wrong.join('; '));
    check('windows only leave room at its own edge', !rooms.length, rooms.join('; '));
    s.set_boolean('floating', false);
    s.set_string('position', 'bottom');
    s.set_string('dock-alignment', 'start');
    await settled();
    const corner = area();
    check('in the very corner too', dock.x === m.x && corner.x === m.x && corner.width === m.width && corner.height < m.height, `${dock.x} ${corner.x} ${corner.width}`);
    await test._shot('place-corner');
    s.set_boolean('icon-zoom', true);
    s.set_int('icon-zoom-size', 200);
    await settled();
    await move(dock.x + 30, dock.y + dock.height / 2);
    await sleep(600);
    const first = dock.zoomItems[0], [left] = first.get_transformed_position();
    check('zoomed icons stay on the screen there', dock.zoom.strength > 0.9 && left >= m.x - 1, `${dock.zoom.strength} ${left}`);
    await test._shot('place-corner-zoom');
    await move(m.x + m.width / 2, m.y + m.height / 2);
    ['icon-zoom', 'icon-zoom-size', 'floating'].forEach(key => s.reset(key));
    await settled();

    // ---- The menu ----
    const menu = dock.dockMenu;
    menu.openAt(dock.x + 4, dock.y + 4);
    await sleep(500);
    const entries = () => menu.placeMenu.menu._getMenuItems().filter(item => item.label?.text);
    menu.placeMenu.menu.open(BoxPointer.PopupAnimation.NONE);
    await sleep(300);
    await test._shot('place-menu');
    check('its menu has all places', entries().length === 13, entries().map(item => item.label.text).join(', '));
    entries().find(item => item.label.text === 'Bottom Right').activate(null);
    await settled();
    check('and puts it there', s.get_string('dock-alignment') === 'end' && dock.x > m.x + m.width / 2, String(dock.x));
    menu.openAt(dock.x + 4, dock.y + 4);
    await sleep(400);
    entries().find(item => item.label.text === 'Float Freely').activate(null);
    await settled();

    // ---- Free ----
    check('it floats, with a handle, and windows have all the room', dock.free.on && dock.free.handle.mapped && !dock.placement.stuckEdge &&
        area().height >= m.height - (dock.placement.topEdge - m.y), at().join());
    const drag = async (x, y) => {
        const [hx, hy] = dock.free.handle.get_transformed_position(), {width, height} = dock.free.handle, from = [hx + width / 2, hy + height / 2];
        const [dx, dy] = [x - dock.x, y - dock.y];
        await move(...from);
        await button('PRESSED');
        await move(from[0] + dx, from[1] + dy, 20);
        const during = at();
        await button('RELEASED');
        await sleep(600);
        return during;
    };
    const goal = [m.x + 300, m.y + 200], during = await drag(...goal);
    check('it goes with the pointer', close(during[0], goal[0]) && close(during[1], goal[1]), `${during} for ${goal}`);
    check('and stays there', at().join() === during.join(), `${at()} after ${during}`);
    check('what opens goes by the nearest edge', dock.position === 'top', dock.position);
    await test._shot('place-free');
    const {connector} = dock, kept = s.get_value('dock-places').deepUnpack();
    check('it is remembered for this display', Boolean(kept[connector]), JSON.stringify(kept));
    const before = at();
    s.set_boolean('dock-free', false);
    await settled();
    check('back at its edge, it is where it was there', dock.y > m.y + m.height / 2 && dock.x > m.x + m.width / 2 && !dock.free.handle.mapped, at().join());
    s.set_boolean('dock-free', true);
    await settled();
    check('and free again, where that was', close(dock.x, before[0]) && close(dock.y, before[1]), `${at()} for ${before}`);
    await drag(m.x + m.width + 500, m.y + m.height + 500);
    check('it can’t be dragged off the screen', dock.x + dock.width <= m.x + m.width && dock.y + dock.height <= m.y + m.height &&
        dock.x + dock.width >= m.x + m.width - NEAR, at().join());
    await drag(m.x + 500, m.y - 300);
    check('nor under the top bar', dock.y >= dock.placement.topEdge, `${dock.y} ${dock.placement.topEdge}`);
    await drag(m.x + 400, m.y + 500);
    const icon = dock.appIcons[0];
    icon.openMenu();
    await sleep(500);
    await test._shot('place-free-menu');
    const opened = dock.menuManager.activeMenu, [, boxY] = opened.actor.get_transformed_position();
    check('a menu stays clear of it', boxY >= dock.y + dock.height - 12 || boxY + opened.actor.height <= dock.y + 12, `${boxY} ${opened.actor.height} ${at()}`);
    opened.close(BoxPointer.PopupAnimation.NONE);
    const spot = at();
    Main.overview.show();
    await sleep(1200);
    check('in the overview it is at its edge', close(dock.y + dock.height, m.y + m.height - dock.placement.gap) || dock.y <= dock.placement.topEdge + 10, at().join());
    await test._shot('place-overview');
    Main.overview.hide();
    await sleep(1200);
    check('and back after it', at().join() === spot.join(), `${at()} for ${spot}`);
    s.set_boolean('dock-upright', true);
    await settled();
    check('it can stand', dock.vertical && dock.height > dock.width && dock.y + dock.height <= m.y + m.height, at().join());
    await drag(m.x + 500, m.y + 150);
    check('and be dragged like that', close(dock.x, m.x + 500) && dock.position === 'left', `${at()} ${dock.position}`);
    await test._shot('place-upright');
    s.set_boolean('locked', true);
    await settled();
    const locked = at();
    await move(dock.x + dock.width / 2, dock.y + 3);
    await button('PRESSED');
    await move(dock.x + 200, dock.y + 100);
    await button('RELEASED');
    await sleep(300);
    check('locked, it stays, without a handle', at().join() === locked.join() && !dock.free.handle.mapped, `${at()} for ${locked}`);
    s.set_boolean('locked', false);

    // ---- Hiding, and what a file could hold ----
    s.set_string('hide-mode', 'autohide');
    await move(m.x + m.width - 100, m.y + m.height - 100);
    const gone = await waitFor(() => !dock.autohide.shown, 4000);
    await sleep(600);
    await test._shot('place-free-hidden');
    dock.autohide.reveal();
    await sleep(600);
    check('it can hide and come back', gone && dock.autohide.shown && dock.opacity === 255 && dock.translation_x === 0 && dock.translation_y === 0,
        `${gone} ${dock.opacity} ${dock.translation_x}`);
    s.set_string('hide-mode', 'fixed');
    s.set_value('dock-places', new GLib.Variant('a{s(dd)}', {[connector]: [NaN, 9]}));
    await settled();
    const [x, y, w, h] = at();
    check('a place that makes no sense does no harm', x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height, at().join());
    s.set_boolean('taskbar', true);
    await settled();
    check('a taskbar has its edge, whatever is set', !dock.free.on && close(dock.width, m.width), at().join());
    ['taskbar', 'dock-free', 'dock-upright', 'dock-places', 'position', 'dock-alignment'].forEach(key => s.reset(key));
    await settled();
}
