// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "moving" (extension.js): looks that move, what makes them do so, and when they stand still.

import GLib from 'gi://GLib';
import St from 'gi://St';

const WIDGETS = ['start-menu', 'workspaces', 'cpu', 'notes', 'clipboard', 'passwords', 'screenshot', 'background-apps', 'notifications', 'tray',
    'weather', 'digital-clock', 'analog-clock', 'calendar', 'trash', 'magnifier'];
const LARGE = ['digital-clock', 'analog-clock', 'calendar', 'weather', 'cpu', 'notifications'];
const MEASURED_S = 5;

/** Seconds of processor time GNOME has used. */
function used() {
    const [, text] = GLib.file_get_contents('/proc/self/stat'), fields = new TextDecoder().decode(text).split(') ')[1].split(' ');
    return (Number(fields[11]) + Number(fields[12])) / 100;
}

export async function movingChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock, {desktop, lookClock: clock} = docks;
    const choices = key => s.settings_schema.get_key(key).get_range().recursiveUnpack()[1];
    const keys = s.settings_schema.list_keys().filter(key => key.endsWith('-look') && !['stack-look', 'taskbar-tile-look', 'fly-out-look', 'music-sound-look'].includes(key));
    const own = keys.filter(key => !key.startsWith('desktop-')), larger = keys.filter(key => key.startsWith('desktop-'));
    const followers = () => [...clock._followers.keys()], moves = widget => followers().some(actor => widget.contains(actor));
    const seen = () => followers().filter(actor => actor.mapped && clock._isSeen(actor));
    const busy = async () => {
        const before = used();
        await sleep(MEASURED_S * 1000);
        return Math.round((used() - before) / MEASURED_S * 1000) / 10;
    };
    const {launchEffect} = await import(`file://${GLib.get_user_data_dir()}/gnome-shell/extensions/dockster@nicklestrange.github.io/shared/iconEffects.js`);
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    win?.minimize();
    WIDGETS.forEach(name => s.set_boolean(`show-${name}`, true));
    await sleep(2000);
    check('at first nothing moves, and no clock runs', !clock.running && !followers().length);
    const calm = await busy();

    // ---- On the dock ----
    s.set_strv('animated-looks', own);
    await sleep(500);
    const still = [];
    for (const i of [0, 1, 2, 5, 12, 25, 45]) {
        own.forEach(key => s.set_string(key, choices(key)[i]));
        await sleep(600);
        still.push(...dock.widgets.filter(widget => widget.mapped && widget.width && !moves(widget)).map(widget => `${i}: ${widget.key}`));
        await test._shot(`moving-dock-${i}`);
    }
    // (without apps in the background there is only a faint sign)
    check('each widget moves, whichever its look', clock.running && !still.filter(name => !name.includes('background')).length, still);
    const moving = Math.min(await busy(), await busy()); // (the PC may have had something else to do)
    check('that takes little of the processor', moving - calm < 4 * WIDGETS.length, `${calm}% still, ${moving}% with ${dock.widgets.length} widgets moving, drawn without a graphics card`);

    // ---- On battery ----
    const battery = clock._battery, beatsIn = async ms => {
        let beats = 0;
        const actor = seen()[0], follower = clock._followers.get(actor), {beat} = follower;
        follower.beat = () => {
            beats++;
            beat();
        };
        await sleep(ms);
        follower.beat = beat;
        return beats;
    };
    const plugged = await beatsIn(2000);
    clock._battery = {inUse: true, stop() {}};
    clock.wake();
    const usual = await beatsIn(2000);
    check('on battery all goes on as usual', usual > plugged * 0.8, `${usual} times in 2 s, ${plugged} plugged in`);
    s.set_boolean('looks-save-battery', true);
    const onBattery = await beatsIn(2000), saved = await busy();
    check('unless the user wants to save it: then all is drawn less often', onBattery > 15 && onBattery < plugged * 0.75, `${onBattery} times in 2 s, ${plugged} plugged in, ${saved}% and ${moving}%`);
    const guest = new St.Widget({width: 5, height: 5});
    dock.get_parent().add_child(guest);
    clock.follow(guest, () => {}, {isShort: true});
    const smooth = await beatsIn(2000);
    guest.destroy();
    check('but what is soon over stays smooth', smooth > plugged * 0.8, `${smooth} times`);
    s.reset('looks-save-battery');
    clock._battery = battery;
    clock.wake();

    // ---- When it stands still ----
    St.Settings.get().inhibit_animations();
    await sleep(300);
    check('with animations off all stands still', !clock.running && clock.time === 0);
    await test._shot('moving-off');
    St.Settings.get().uninhibit_animations();
    await sleep(300);
    check('and goes on when they are on again', clock.running && clock.time > 0);
    s.set_string('hide-mode', 'autohide');
    const gone = await waitFor(() => !dock.autohide.shown, 5000);
    await waitFor(() => !dock.autohide.inSight, 3000);
    await sleep(100);
    check('nothing is drawn on a hidden dock, and no clock runs', gone && followers().length > 0 && !seen().length && !clock.running && !clock._lookId, seen().length);
    const icon = dock.icons[0], effect = launchEffect('ripple'), {progress} = icon.frame;
    const busyBar = {width: 48, colours: [[255, 255, 255]], track: 'black'}, glides = () => progress._fill.get_transition('glide')?.is_playing() ?? false;
    icon.motion.launch(effect);
    progress.setState('busy', busyBar);
    check('an app that starts or is busy meanwhile waits too', icon.motion.launching && !icon.motion.running && !glides());
    s.set_string('hide-mode', 'fixed');
    await waitFor(() => dock.autohide.shown, 3000);
    check('all goes on at once as it comes back', clock.running && icon.motion.running && glides() && seen().length > 0);
    await waitFor(() => !dock.autohide._moving, 3000);
    check('and it comes back as it always does', dock.translation_y === 0 && dock.opacity === 255);
    if (win) {
        win.unminimize();
        win.activate(global.get_current_time());
        win.make_fullscreen();
        const covered = await waitFor(() => !dock.mapped, 5000);
        await sleep(300);
        const stopped = !clock.running && !icon.motion.running && !glides();
        const quiet = await busy();
        check('nothing runs behind a fullscreen window', covered && stopped && quiet < calm + 5, `${covered} ${stopped}, ${quiet}%, ${calm}% still`);
        win.unmake_fullscreen();
        const back = await waitFor(() => dock.mapped, 5000);
        check('and all goes on once that is gone', back && clock.running && icon.motion.running && glides(), `${back} ${clock.running}`);
        win.make_fullscreen();
        await waitFor(() => !dock.mapped, 5000);
        icon.motion.finish(true);
        check('an app that opened behind it is not shown starting later', !icon.motion.launching);
        win.unmake_fullscreen();
        await waitFor(() => dock.mapped, 5000);
        win.minimize();
    }
    icon.motion.finish(false);
    progress.setState(null, busyBar);
    await waitFor(() => !icon.motion.launching, 4000);
    s.set_strv('animated-looks', ['trash-look']);
    await sleep(500);
    check('only those chosen move', dock.widgets.filter(moves).map(widget => widget.key).join() === 'show-trash', dock.widgets.filter(moves).map(widget => widget.key));
    s.set_strv('animated-looks', []);
    await sleep(700);
    check('and none if none is', !clock.running && !followers().length, followers().length);

    // ---- On the desktop ----
    s.set_strv('animated-looks', larger);
    larger.forEach(key => s.set_string(key, choices(key)[1]));
    LARGE.forEach((name, i) => desktop.bring(`widget:show-${name}`, {x: m.x + 230 + i % 3 * 380, y: m.y + 160 + Math.floor(i / 3) * 260}));
    const icons = () => LARGE.map(name => desktop.itemFor(`widget:show-${name}`)?.icon);
    check('what is new on the desktop moves at once', await waitFor(() => icons().every(Boolean) && clock.running && seen().length > 0, 3000));
    await sleep(1000);
    check('and goes on', clock.running && seen().length >= LARGE.length, seen().length);
    for (const i of [1, 4, 8, 20]) {
        larger.forEach(key => s.set_string(key, choices(key)[i]));
        await sleep(700);
        await test._shot(`moving-desktop-${i}`);
    }
    check('they move on the desktop too', icons().every(moves), icons().filter(icon => !moves(icon)).map(icon => icon.key));
    check('and only there', !dock.widgets.some(moves));
    const time = clock.time, large = await busy();
    check('all the time', clock.time - time > MEASURED_S * 0.8, clock.time - time);
    check('that takes little too', large - calm < 60, `${large}%`);
    if (win) {
        win.unminimize();
        win.move_resize_frame(false, m.x, m.y + 40, m.width, m.height - 40);
        await sleep(1200);
        check('nothing is drawn behind a window, and no clock runs', !seen().length && !clock.running, seen().length);
        win.minimize();
        check('until that is gone', await waitFor(() => clock.running && seen().length > 0, 1500));
    }
    larger.forEach(key => s.set_string(key, 'same'));
    s.set_strv('animated-looks', ['calendar-look']);
    await sleep(800);
    check('one that looks as on the dock moves as that does', icons().filter(moves).map(icon => icon.key).join() === 'show-calendar', icons().filter(moves).map(icon => icon.key));
    [...keys, 'animated-looks', 'desktop-items', 'hide-mode', ...WIDGETS.map(name => `show-${name}`)].forEach(key => s.reset(key));
    await sleep(800);
    check('all is as it was', !clock.running && !followers().length);
}
