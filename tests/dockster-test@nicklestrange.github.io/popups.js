// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "popups" (extension.js): where GNOME's notifications, its pop-ups and apps' own ones appear.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

const PLACES = ['top', 'top-left', 'top-right', 'bottom', 'bottom-left', 'bottom-right'];

export async function popupChecks(test, dock, _win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, tray = Main.messageTray;
    const boxOf = actor => {
        const [x, y] = actor.get_transformed_position(), [width, height] = actor.get_transformed_size();
        return {x, y, width, height, right: x + width, bottom: y + height};
    };
    const partOf = ({x, right, y, bottom}) => {
        const [cx, cy] = [(x + right) / 2 - m.x, (y + bottom) / 2 - m.y];
        const across = Math.abs(cx - m.width / 2) < 100 ? '' : cx < m.width / 2 ? '-left' : '-right';
        return (Math.abs(cy - m.height / 2) < 100 ? 'centre' : cy < m.height / 2 ? 'top' : 'bottom') + across;
    };
    const clear = box => {
        const dockBox = dock.placement.shownRect();
        return box.right <= dockBox.x || box.x >= dockBox.x + dockBox.width || box.bottom <= dockBox.y || box.y >= dockBox.y + dockBox.height;
    };
    const show = async title => {
        const source = new MessageTray.Source({title: 'Mail', iconName: 'mail-unread-symbolic'});
        tray.add(source);
        source.addNotification(new MessageTray.Notification({source, title, body: 'Lunch at noon?', isTransient: true}));
        const ys = [];
        for (let i = 0; i < 60 && !(tray._banner && tray._notificationState === MessageTray.State.SHOWN); i++) {
            if (tray._banner)
                ys.push(tray._bannerBin.y);
            await sleep(30);
        }
        await sleep(200);
        return {box: boxOf(tray._banner), ys};
    };
    const hide = async () => {
        const ys = [];
        tray._expireNotification();
        for (let i = 0; i < 60 && tray._banner; i++) {
            ys.push(tray._bannerBin.y);
            await sleep(30);
        }
        await sleep(200);
        return ys;
    };
    St.Settings.get().uninhibit_animations();
    tray.bannerBlocked = false;
    dock.docks.notices.list().forEach(notification => notification.destroy()); // GNOME's own, about this test's session
    await waitFor(() => !tray._banner && !tray.queueCount, 8000);
    s.set_boolean('show-trash', true);

    for (const [taskbar, mode, side] of [[false, 'fixed', 'bottom'], [true, 'fixed', 'bottom'], [true, 'intellihide', 'bottom'], [true, 'fixed', 'left'], [false, 'intellihide', 'right']]) {
        s.set_boolean('taskbar', taskbar);
        s.set_string('hide-mode', mode);
        s.set_string('position', side);
        await sleep(900);
        const wrong = [], from = [];
        for (const place of PLACES) {
            s.set_string('notifications-at', place);
            const {box, ys} = await show(`At the ${place}`);
            if (side === 'bottom')
                await test._shot(`popup-${taskbar ? 'taskbar' : 'dock'}-${mode}-${place}`);
            const below = m.y + m.height - box.bottom;
            if (partOf(box) !== place || !clear(box) || box.x < m.x || box.right > m.x + m.width || side === 'bottom' && place.startsWith('bottom') && below > dock.height + 40)
                wrong.push(`${place}: ${partOf(box)} ${clear(box)} ${JSON.stringify(box)}`);
            const gone = await hide();
            from.push([place, ys[0] ?? 0, gone.at(-1) ?? 0]);
        }
        check(`notifications in all six places, clear of a ${taskbar ? 'taskbar' : 'dock'} on the ${side} (${mode})`, !wrong.length, wrong.join('; '));
        check('they come from the nearest edge, and go back there', from.every(([place, a, b]) => place.startsWith('bottom') ? a >= 0 && b > 0 : a <= 0 && b < 0), JSON.stringify(from));
    }
    s.reset('position');
    s.set_string('hide-mode', 'fixed');
    await sleep(900);

    // ---- GNOME's own ----
    const osd = Main.osdWindowManager._osdWindows[dock.monitorIndex], icon = Gio.ThemedIcon.new('audio-volume-high-symbolic');
    for (const taskbar of [false, true]) {
        s.set_boolean('taskbar', taskbar);
        await sleep(700);
        const wrong = [];
        for (const place of [...PLACES, 'centre']) {
            s.set_string('system-popups-at', place);
            Main.osdWindowManager.showAll(icon, null, 0.6, 1);
            await sleep(400);
            await test._shot(`osd-${taskbar ? 'taskbar' : 'dock'}-${place}`);
            const box = boxOf(osd._hbox);
            if (partOf(box) !== place || !clear(box) || box.y < Main.layoutManager.panelBox.height)
                wrong.push(`${place}: ${partOf(box)} ${clear(box)} ${JSON.stringify(box)}`);
            await waitFor(() => !osd.visible, 4000);
        }
        check(`the volume pop-up in all seven places, clear of the ${taskbar ? 'taskbar' : 'dock'}`, !wrong.length, wrong.join('; '));
    }

    // ---- Apps' own: only old ones (X11) can say what a window is ----
    if (GLib.getenv('DOCKSTER_TEST_X11')) {
        s.set_string('notifications-at', 'bottom-left');
        const {toast} = {toast: `${GLib.get_home_dir()}/.local/share/gnome-shell/extensions/dockster-test@nicklestrange.github.io/toast.py`};
        for (const name of ['One', 'Two'])
            Gio.Subprocess.new(['env', 'GDK_BACKEND=x11', 'python3', toast, name], Gio.SubprocessFlags.NONE);
        const toasts = () => global.display.list_all_windows().filter(w => w.get_window_type() === Meta.WindowType.NOTIFICATION);
        await waitFor(() => toasts().length === 2, 20000);
        await sleep(1000);
        await test._shot('popup-toasts');
        const boxes = toasts().map(w => w.get_frame_rect()).map(r => ({...{x: r.x, y: r.y}, right: r.x + r.width, bottom: r.y + r.height}));
        check('an app’s own go there too, one above the other', boxes.length === 2 && boxes.every(b => partOf(b) === 'bottom-left' && clear(b)) &&
            (boxes[0].bottom <= boxes[1].y || boxes[1].bottom <= boxes[0].y), JSON.stringify(boxes));
        s.set_string('notifications-at', 'top-right');
        await sleep(800);
        check('and along when that changes', toasts().every(w => partOf({...w.get_frame_rect(), x: w.get_frame_rect().x, y: w.get_frame_rect().y, right: w.get_frame_rect().x + w.get_frame_rect().width,
            bottom: w.get_frame_rect().y + w.get_frame_rect().height}) === 'top-right'));
    }

    // ---- As it was ----
    for (const key of ['notifications-at', 'system-popups-at', 'taskbar'])
        s.reset(key);
    await sleep(600);
    const {box, ys} = await show('Usual');
    check('as it came: in the middle at the top, as GNOME has it', partOf(box) === 'top' && (ys[0] ?? 0) <= 0);
    await hide();
}
