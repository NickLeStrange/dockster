// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "mouse" (extension.js): what clicks and the wheel do, looking at a window from its preview, windows that ask for
// attention, and the dock over a window that fills the screen.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';

export async function mouseChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {attention} = dock.docks;
    const mouse = hand(sleep), keys = typist(sleep), icon = () => dock.iconFor(TEST), away = () => mouse.move(m.x + 1500, m.y + 80);
    const wheel = async direction => {
        mouse.device.notify_discrete_scroll(GLib.get_monotonic_time(), Clutter.ScrollDirection[direction], Clutter.ScrollSource.WHEEL);
        await sleep(500);
    };
    const focused = () => global.display.focus_window;
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    s.set_int('hover-delay', 100);
    s.set_int('preview-delay', 100);
    s.set_boolean('stack-spread', false); // clicks are for the app (stacks.js has the rest)
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    Gio.DBusActionGroup.get(Gio.DBus.session, 'io.github.dockster.Test', '/io/github/dockster/Test').activate_action('another', null);
    const second = await waitFor(() => icon().windows.find(window => window !== win), 6000);
    second.move_resize_frame(false, m.x + 700, m.y + 150, 640, 420);
    win.move_resize_frame(false, m.x + 60, m.y + 150, 640, 420);
    await away();
    const use = async window => {
        window.activate(global.get_current_time());
        await waitFor(() => focused() === window, 3000);
        await sleep(400);
    };

    // ---- Clicks ----
    await use(second);
    s.set_string('click-in-use', 'cycle');
    await mouse.click(icon());
    const next = focused();
    await mouse.click(icon());
    check('a click on the app in use can go to its next window, and the next again', next === win && focused() === second, `${next?.get_title()}, ${focused()?.get_title()}`);
    s.set_string('click-in-use', 'nothing');
    await mouse.click(icon());
    check('or do nothing', focused() === second && !second.minimized);
    s.set_string('click-in-use', 'previews');
    await away();
    await sleep(600);
    await mouse.click(icon());
    check('or show its windows', dock.previews.isOpen && !second.minimized);
    await away();
    await waitFor(() => !dock.previews.isOpen, 3000);
    s.reset('click-in-use');
    await use(second);
    await keys.down(Clutter.KEY_Shift_L);
    await mouse.click(icon());
    await keys.up(Clutter.KEY_Shift_L);
    check('a click with Shift puts its windows away', win.minimized && second.minimized);
    await mouse.click(icon());
    await waitFor(() => !win.minimized && !second.minimized, 3000);
    s.set_string('ctrl-click', 'nothing');
    await use(second);
    await keys.down(Clutter.KEY_Control_L);
    await mouse.click(icon());
    await keys.up(Clutter.KEY_Control_L);
    check('and one with Ctrl does what is chosen for that: here nothing', !second.minimized && focused() === second);
    s.reset('ctrl-click');

    // ---- The wheel ----
    s.set_string('wheel-on-app', 'windows');
    await mouse.over(icon());
    await wheel('DOWN');
    const turned = focused();
    await wheel('UP');
    check('the wheel on an app goes through its windows', turned === win && focused() === second, `${turned?.get_title()}, ${focused()?.get_title()}`);
    s.reset('wheel-on-app');
    const workspaces = global.workspace_manager, at = () => workspaces.get_active_workspace_index();
    await waitFor(() => workspaces.n_workspaces > 1, 2000);
    const [x, y] = dock.get_transformed_position(), edge = [x + 3, y + dock.height / 2];
    await mouse.move(...edge);
    await wheel('DOWN');
    const without = at();
    s.set_boolean('wheel-on-dock', true);
    await wheel('DOWN');
    await sleep(600);
    const down = at();
    await wheel('UP');
    await sleep(600);
    check('that on the dock itself goes to another workspace, if it is turned on', without === 0 && down === 1 && at() === 0, `${without} ${down} ${at()}`);
    s.reset('wheel-on-dock');
    await away();

    // ---- A window from its preview ----
    await use(second);
    await mouse.over(icon());
    await waitFor(() => dock.previews._cards.size === 2, 3000);
    await sleep(500);
    const {peek} = dock.previews, card = dock.previews._cards.get(win);
    await mouse.over(card.actor ?? card);
    const shown = await waitFor(() => peek.window === win, 3000);
    await sleep(400);
    await test._shot('mouse-peek');
    const clone = peek.picture?.get_last_child(), [cx] = clone?.get_transformed_position() ?? [];
    check('staying on a preview shows that window where it is, while the one in use stays so', shown && focused() === second &&
        Math.abs(cx - win.get_buffer_rect().x) < 2, `${peek.window?.get_title()} at ${cx}`);
    await away();
    await waitFor(() => !dock.previews.isOpen && !peek.picture, 3000);
    await sleep(400);
    check('moving away, all is as it was', !peek.picture && !peek._pictures.size && focused() === second);
    s.set_boolean('peek', false);
    await mouse.over(icon());
    await waitFor(() => dock.previews._cards.size === 2, 3000);
    await sleep(400);
    await mouse.over(dock.previews._cards.get(win).actor ?? dock.previews._cards.get(win));
    await sleep(1000);
    check('or not, if it is turned off', !peek.picture);
    s.reset('peek');
    await away();
    await waitFor(() => !dock.previews.isOpen, 3000);

    // ---- Every icon waits its own time ----
    s.set_int('preview-delay', 900);
    const {previews} = dock, neighbour = dock.iconFor(OTHER), timeOf = () => GLib.get_monotonic_time() / 1000;
    await mouse.over(icon());
    await waitFor(() => previews._cards.size === 2, 3000);
    let began = 0;
    const hoverId = neighbour.connect('notify::hover', () => (began ||= timeOf()));
    await mouse.over(neighbour);
    await waitFor(() => !previews.isOpen, 800);
    const gone = timeOf() - began, isAway = !previews.isOpen;
    await waitFor(() => previews.isOpen && previews._icon === neighbour, 3000);
    const came = timeOf() - began;
    neighbour.disconnect(hoverId);
    check('from one app\'s previews to the next, that one waits its time too', isAway && came >= 850 && came < 1500 && previews._cards.size > 0,
        `gone after ${Math.round(gone)}, there after ${Math.round(came)} ms`);
    await sleep(400);
    const [px, py] = mouse.middle(previews.popup);
    await mouse.move(...mouse.middle(icon()), 4);
    await mouse.move(px, py, 8);
    await sleep(1300);
    check('crossing another icon on the way to the previews keeps them', previews._icon === neighbour && previews.popup?.hover, `${previews._icon?.labelText}`);
    s.set_int('preview-delay', 100);
    await away();
    await waitFor(() => !previews.isOpen, 3000);

    // ---- Windows that ask ----
    const other = await waitFor(() => dock.iconFor(OTHER).windows[0], 3000);
    await use(win);
    s.set_string('hide-mode', 'autohide');
    await waitFor(() => !dock.autohide.inSight, 5000);
    let moved = 0;
    const {motion} = dock.iconFor(OTHER), once = motion.once.bind(motion);
    motion.once = effect => {
        moved++;
        once(effect);
    };
    global.display.emit('window-demands-attention', other);
    const out = await waitFor(() => dock.autohide.inSight, 2000);
    await sleep(300);
    await test._shot('mouse-attention');
    check('a window that asks for attention: its icon moves, and a hidden dock comes out', out && moved === 1 && attention.windows.includes(other), `${out} ${moved}`);
    const back = await waitFor(() => !dock.autohide.inSight, 9000);
    check('for a moment', back);
    await use(other);
    check('until it has been looked at', !attention.windows.length && !attention._timeoutId);
    s.set_boolean('attention-reveal', false);
    s.set_boolean('attention-motion', false);
    await use(win);
    global.display.emit('window-demands-attention', other);
    await sleep(700);
    check('neither, if they are turned off', !dock.autohide.inSight && moved === 1);
    await use(other);
    delete motion.once;
    ['attention-reveal', 'attention-motion'].forEach(key => s.reset(key));

    // ---- Over a window that fills the screen ----
    await use(win);
    const push = async () => {
        await mouse.move(m.x + m.width / 2, m.y + m.height - 200);
        for (let i = 0; i < 40 && !(dock.mapped && dock.autohide.inSight); i++) {
            mouse.device.notify_relative_motion(GLib.get_monotonic_time(), 0, 30);
            await sleep(16);
        }
        await sleep(700);
        return dock.mapped && dock.autohide.inSight;
    };
    for (const mode of ['fixed', 'autohide']) {
        s.set_string('hide-mode', mode);
        s.set_boolean('over-fullscreen', false);
        win.make_fullscreen();
        await waitFor(() => dock.monitor.inFullscreen, 4000);
        await sleep(800);
        const hidden = !await push();
        s.set_boolean('over-fullscreen', true);
        await sleep(600);
        await mouse.move(m.x + 800, m.y + 200);
        await waitFor(() => !dock.autohide.inSight, 3000);
        const waits = !dock.autohide.inSight, comes = await push();
        await test._shot(`mouse-fullscreen-${mode}`);
        await mouse.move(m.x + 800, m.y + 200);
        const goes = await waitFor(() => !dock.autohide.inSight, 4000);
        check(`${mode}: over a window that fills the screen it stays away, or comes out at the edge`, hidden && waits && comes && goes, `${hidden} ${waits} ${comes} ${goes}`);
        win.unmake_fullscreen();
        await waitFor(() => !dock.monitor.inFullscreen, 4000);
        await sleep(600);
        check(`${mode}: afterwards it is as before`, dock.visible && dock.autohide.inSight === (mode === 'fixed'), `${dock.visible} ${dock.autohide.inSight}`);
        s.reset('over-fullscreen');
    }
}
