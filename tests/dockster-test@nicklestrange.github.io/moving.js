// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "moving" (extension.js): looks that move, what makes them do so, and when they stand still.

import GLib from 'gi://GLib';
import St from 'gi://St';

const WIDGETS = ['start-menu', 'workspaces', 'cpu', 'notes', 'clipboard', 'passwords', 'screenshot', 'background-apps', 'notifications', 'tray',
    'weather', 'digital-clock', 'analog-clock', 'calendar', 'trash'];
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
    const keys = s.settings_schema.list_keys().filter(key => key.endsWith('-look') && !['stack-look', 'taskbar-tile-look', 'fly-out-look'].includes(key));
    const own = keys.filter(key => !key.startsWith('desktop-')), larger = keys.filter(key => key.startsWith('desktop-'));
    const followers = () => [...clock._followers.keys()], moves = widget => followers().some(actor => widget.contains(actor));
    const seen = () => followers().filter(actor => actor.mapped && clock._isSeen(actor));
    const busy = async () => {
        const before = used();
        await sleep(MEASURED_S * 1000);
        return Math.round((used() - before) / MEASURED_S * 1000) / 10;
    };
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
    const moving = await busy();
    check('that takes little of the processor', moving - calm < 60, `${calm}% still, ${moving}% with ${dock.widgets.length} widgets moving, drawn without a graphics card`);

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
    check('nothing is drawn on a hidden dock', gone && followers().length > 0 && !seen().length, seen().length);
    s.set_string('hide-mode', 'fixed');
    await waitFor(() => dock.autohide.shown, 3000);
    await sleep(500);
    check('until it is back', seen().length > 0);
    s.set_strv('animated-looks', ['trash-look']);
    await sleep(500);
    check('only those chosen move', dock.widgets.filter(moves).map(widget => widget.key).join() === 'show-trash', dock.widgets.filter(moves).map(widget => widget.key));
    s.set_strv('animated-looks', []);
    await sleep(700);
    check('and none if none is', !clock.running && !followers().length, followers().length);

    // ---- On the desktop ----
    LARGE.forEach((name, i) => desktop.bring(`widget:show-${name}`, {x: m.x + 230 + i % 3 * 380, y: m.y + 160 + Math.floor(i / 3) * 260}));
    const icons = () => LARGE.map(name => desktop.itemFor(`widget:show-${name}`)?.icon);
    await waitFor(() => icons().every(Boolean), 3000);
    s.set_strv('animated-looks', larger);
    for (const i of [1, 4, 8, 20]) {
        larger.forEach(key => s.set_string(key, choices(key)[i]));
        await sleep(700);
        await test._shot(`moving-desktop-${i}`);
    }
    check('they move on the desktop too', icons().every(moves), icons().filter(icon => !moves(icon)).map(icon => icon.key));
    check('and only there', !dock.widgets.some(moves));
    const large = await busy();
    check('that takes little too', large - calm < 60, `${large}%`);
    if (win) {
        win.unminimize();
        win.move_resize_frame(false, m.x, m.y + 40, m.width, m.height - 40);
        await sleep(1200);
        check('nothing is drawn behind a window', !seen().length, seen().length);
        win.minimize();
        await sleep(1000);
        check('until that is gone', seen().length > 0);
    }
    larger.forEach(key => s.set_string(key, 'same'));
    s.set_strv('animated-looks', ['calendar-look']);
    await sleep(800);
    check('one that looks as on the dock moves as that does', icons().filter(moves).map(icon => icon.key).join() === 'show-calendar', icons().filter(moves).map(icon => icon.key));
    [...keys, 'animated-looks', 'desktop-items', 'hide-mode', ...WIDGETS.map(name => `show-${name}`)].forEach(key => s.reset(key));
    await sleep(800);
    check('all is as it was', !clock.running && !followers().length);
}
