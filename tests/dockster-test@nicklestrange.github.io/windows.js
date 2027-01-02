// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "windows" (extension.js): windows opening and closing by each effect.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const DOCK = 'dockster@nicklestrange.github.io';

export async function windowChecks(test, dock, win, {sleep}) {
    /** Until it is so, looking often: these are short. */
    const waitFor = async (isSo, ms) => {
        for (const until = GLib.get_monotonic_time() + ms * 1000; GLib.get_monotonic_time() < until; await sleep(8)) {
            if (isSo())
                return true;
        }
        return false;
    };
    const check = (...args) => test._check(...args), s = dock.settings, st = St.Settings.get(), {openClose} = dock.docks;
    const {WINDOW_EFFECTS} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/dock/windowEffects.js`);
    const another = () => Gio.DBus.session.call('io.github.dockster.Test', '/io/github/dockster/Test', 'org.gtk.Actions', 'Activate',
        new GLib.Variant('(sava{sv})', ['another', [], {}]), null, 0, 5000, null, null);
    const running = () => openClose.running[0] ?? null;
    const flying = () => global.window_group.get_children().filter(actor => actor.constructor.name === 'FlyingWindow').length;
    // (By its name: GNOME Shell may say halfway that they are another app's.)
    const other = () => global.display.list_all_windows().find(window => window !== win && window.get_title() === `${win.get_title()} 2`);
    const quiet = () => !running() && !flying() && !openClose._waiting.size && !Main.wm._mapping.size && !Main.wm._destroying.size;
    const isWhole = actor => actor.visible && actor.opacity === 255 && actor.scale_x === 1 && actor.scale_y === 1;
    /** Another window of the app; once: until when to wait */
    const open = async (once = () => other() && quiet()) => {
        another();
        return waitFor(once, 6000);
    };
    const close = async (once = () => !other() && quiet()) => {
        other().delete(global.get_current_time());
        return waitFor(once, 6000);
    };
    st.uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    Main.overview.hide();
    s.set_string('hide-mode', 'fixed');
    await waitFor(() => !Main.overview.visible, 4000);
    await sleep(500);

    // ---- As GNOME does it, unless one is chosen ----
    let taken = 0;
    const watch = async done => {
        for (let i = 0; i < 400 && !done(); i++) {
            taken += openClose.running.length;
            await sleep(10);
        }
    };
    const [came] = await Promise.all([open(), watch(() => other() && quiet())]);
    const [went] = await Promise.all([close(), watch(() => !other() && quiet())]);
    check('windows open and close as GNOME has it, unless an effect is chosen', s.get_string('open-effect') === 'gnome' && came && went && !taken, `${came} ${went} ${taken}`);
    if (!came)
        return;

    // ---- Another extension's minimise effect: it asks the window where its icon is as it starts, GNOME does nothing ----
    const own = Main.wm._shouldAnimateActor, told = [];
    Main.wm._shouldAnimateActor = () => false;
    let asked = null;
    const ask = (_wm, actor) => {
        asked = actor.meta_window === win ? win.get_icon_geometry() : asked;
    };
    const ids = ['minimize', 'unminimize'].map(signal => global.window_manager.connect(signal, ask));
    const monitor = Main.layoutManager.monitors[dock.monitorIndex];
    const [right, bottom] = [monitor.x + monitor.width, monitor.y + monitor.height];
    for (const [side, taskbar, mode] of [['bottom', false, 'fixed'], ['bottom', true, 'fixed'], ['left', false, 'fixed'],
        ['right', false, 'fixed'], ['top', false, 'fixed'], ['bottom', false, 'autohide']]) {
        s.set_boolean('taskbar', taskbar);
        s.set_string('position', side);
        s.set_string('hide-mode', mode);
        await sleep(1200);
        for (const way of ['minimize', 'unminimize']) {
            asked = null;
            const {x, y} = dock.docks.minimizeEffect.target(win), upright = side === 'left' || side === 'right';
            win[way]();
            await waitFor(() => asked, 3000);
            const [known, at] = asked ?? [false];
            const middle = known && (upright ? at.y + at.height / 2 - y : at.x + at.width / 2 - x);
            const atEdge = known && {left: at.x === monitor.x, top: at.y === monitor.y,
                right: at.x + at.width === right, bottom: at.y + at.height === bottom}[side];
            const inside = known && at.width > 0 && at.height > 0 && at.x >= monitor.x && at.y >= monitor.y &&
                at.x + at.width <= right && at.y + at.height <= bottom;
            if (!known || Math.abs(middle) > 2 || !atEdge || !inside)
                told.push(`${way} ${side} ${taskbar} ${mode}: ${known} ${known && [at.x, at.y, at.width, at.height]} for ${[x, y]}`);
            await sleep(600);
        }
    }
    check('other minimise effects are told where the icon is, out to the edge of the screen', !told.length, told.join('; '));
    ids.forEach(id => global.window_manager.disconnect(id));
    Main.wm._shouldAnimateActor = own;
    ['taskbar', 'position'].forEach(key => s.reset(key));
    s.set_string('hide-mode', 'fixed');
    await sleep(1000);

    // ---- Each effect ----
    for (const [id, effect] of Object.entries(WINDOW_EFFECTS)) {
        s.set_string('open-effect', id);
        s.set_string('close-effect', id);
        st.slow_down_factor = 2;
        const half = () => running()?.flying.progress > 0 && running().flying.progress < 0.6;
        const came = await open(half), used = running()?.flying._effect === effect;
        const isHidden = other()?.get_compositor_private().opacity === 0;
        await test._shot(`windows-${id}-open`);
        const whole = await waitFor(() => other() && quiet(), 6000), window = other(), actor = window?.get_compositor_private();
        const isBack = whole && isWhole(actor);
        await sleep(100);
        const went = await close(() => running()?.flying.progress > 0.4), closes = running()?.flying._effect === effect;
        await test._shot(`windows-${id}-close`);
        const gone = Boolean(await waitFor(() => !other() && quiet(), 6000));
        check(`${id}: opens and closes a window, and leaves nothing behind`, came && used && isHidden && isBack && went && closes && gone,
            `came ${came} (this effect ${used}, itself hidden ${isHidden}), whole ${isBack}, went ${went} (${closes}), gone ${gone}`);
    }

    // ---- Interrupted ----
    st.slow_down_factor = 3;
    s.set_string('open-effect', 'jelly');
    s.set_string('close-effect', 'flames');
    const opening = () => running()?.flying.progress < 0.8 && other();
    await open(opening);
    await close();
    check('closed while it opens', !other() && quiet());
    await open(opening);
    other().minimize();
    const down = await waitFor(() => other().minimized && quiet() && !dock.docks.minimizeEffect._running.size, 8000);
    const hidden = !other().get_compositor_private().visible;
    other().unminimize();
    await sleep(100);
    await waitFor(() => quiet() && !dock.docks.minimizeEffect._running.size && !Main.wm._unminimizing.size, 8000);
    check('minimised while it opens, and brought back', down && hidden && isWhole(other().get_compositor_private()), `${Boolean(down)} ${hidden}`);
    await close();
    await open(opening);
    other().maximize(3);
    const grown = await waitFor(quiet, 8000);
    await sleep(1200);
    check('maximised while it opens', grown && isWhole(other().get_compositor_private()));
    other().unmaximize(3);
    await sleep(1200);
    await close();
    await open(opening);
    dock.docks.openClose.destroy();
    check('switched off while it opens: the window is just there', !flying() && isWhole(other().get_compositor_private()) && !Main.wm._mapping.size);
    dock.docks.openClose = new openClose.constructor(s);
    await sleep(300);
    other().delete(global.get_current_time());
    await waitFor(() => !other() && !flying(), 6000);

    // ---- Speed, scale, and who has none ----
    const {docks} = dock, now = () => docks.openClose.running[0];
    const settled = () => !now() && !flying() && !Main.wm._mapping.size && !Main.wm._destroying.size;
    st.slow_down_factor = 1;
    s.set_string('open-effect', 'spin');
    s.set_int('effect-scale', 200);
    const times = [];
    for (const speed of [50, 300]) {
        s.set_int('effect-speed', speed);
        await open(now);
        const from = GLib.get_monotonic_time(), {scale} = now().flying.move;
        await waitFor(() => other() && settled(), 6000);
        times.push({ms: Math.round((GLib.get_monotonic_time() - from) / 1000), scale});
        await close(() => !other() && settled());
    }
    check('the speed and the scale', times[0].ms > times[1].ms * 3 && times.every(({scale}) => scale === 2), JSON.stringify(times));
    ['effect-scale', 'effect-speed'].forEach(key => s.reset(key));

    Main.overview.show();
    await sleep(900);
    another();
    await waitFor(other, 4000);
    await waitFor(() => !Main.overview.visible, 5000);
    const after = await waitFor(() => settled() && !docks.openClose._waiting.size, 6000);
    check('opened from the overview', after && isWhole(other().get_compositor_private()), Boolean(after));
    st.inhibit_animations();
    await close(() => !other());
    let any = false;
    another();
    await waitFor(() => (any ||= Boolean(now())) || other(), 4000);
    await sleep(300);
    check('none with animations switched off', !any && !now() && isWhole(other().get_compositor_private()));
    other().delete(global.get_current_time());
    await waitFor(() => !other(), 4000);
    ['open-effect', 'close-effect', 'hide-mode'].forEach(key => s.reset(key));
}
