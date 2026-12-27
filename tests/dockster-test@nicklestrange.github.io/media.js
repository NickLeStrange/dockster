// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "media" (extension.js): pausing a video from its app's icon and preview (testvideo.py).

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const VIDEO = 'io.github.dockster.Video.desktop';
const asked = () => {
    try {
        return new TextDecoder().decode(GLib.file_get_contents('/tmp/video.log')[1]).split('\n').filter(line => line === 'PlayPause').length;
    } catch {
        return 0;
    }
};

export async function mediaChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, mouse = hand(sleep), {players} = dock.docks;
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    Main.overview.hide();
    s.set_string('hide-mode', 'fixed');
    s.set_int('hover-delay', 100);
    s.set_int('preview-delay', 100);
    const system = Shell.AppSystem.get_default();
    const app = await waitFor(() => system.lookup_app(VIDEO)?.get_windows().length && system.lookup_app(VIDEO), 9000);
    const [video] = app.get_windows(), away = () => mouse.move(m.x + 1500, m.y + 80), icon = () => dock.iconFor(VIDEO);
    await away();
    await waitFor(() => players.stateOf([app]), 5000);
    await sleep(700);
    const buttons = (of = icon()) => of._frame.badges.get_children().filter(child => child instanceof St.Button);
    const button = () => buttons().find(b => /^(Play|Pause) /.test(b.accessible_name));
    await test._shot('media-playing');
    check('an app that plays a video has a pause button', button()?.accessible_name === 'Pause Test Video', buttons().map(b => b.accessible_name));
    const near = [button(), icon()].map(actor => mouse.middle(actor));
    check('at the lower left of the icon', near[0][0] < near[1][0] && near[0][1] > near[1][1], near);
    check('beside its loudspeaker, on the other side', buttons().some(b => b.accessible_name === 'Mute Test Video'), buttons().map(b => b.accessible_name));
    check('other apps have none', !buttons(dock.icons.find(i => i !== icon())).length);
    const focus = global.display.focus_window;
    await mouse.click(button());
    await waitFor(() => players.stateOf([app]) === 'paused', 3000);
    await away();
    await sleep(500);
    await test._shot('media-paused');
    check('a click pauses it, and no more', asked() === 1 && button().accessible_name === 'Play Test Video' && global.display.focus_window === focus && !video.minimized,
        `${asked()} ${button()?.accessible_name}`);
    await mouse.click(button());
    await waitFor(() => players.stateOf([app]) === 'playing', 3000);
    check('another lets it go on', asked() === 2 && players.stateOf([app]) === 'playing');
    await away();
    for (const place of ['top-left', 'top-right', 'bottom-right', 'centre']) {
        s.set_string('media-place', place);
        await sleep(200);
        const [[bx, by], [ix, iy]] = [button(), icon()].map(actor => mouse.middle(actor));
        const ok = {'top-left': bx < ix && by < iy, 'top-right': bx > ix && by < iy, 'bottom-right': by > iy, centre: Math.abs(bx - ix) < 2 && Math.abs(by - iy) < 6}[place];
        check(`it can be elsewhere: ${place}`, ok, `${bx - ix} ${by - iy}`);
    }
    s.set_string('media-shape', 'hexagon');
    s.set_string('media-colour', '#ffffff');
    await sleep(300);
    await test._shot('media-look');
    s.set_boolean('show-media', false);
    await sleep(300);
    check('or not be there', !button());
    ['media-shape', 'media-colour', 'media-place', 'show-media'].forEach(key => s.reset(key));

    // ---- The preview ----
    for (const used of [win, video]) {
        used.activate(global.get_current_time());
        await sleep(500);
        await mouse.over(icon());
        await waitFor(() => dock.previews._cards.size, 3000);
        await sleep(600);
        const [{mediaButton: inside}] = dock.previews._cards.values(), before = asked();
        await test._shot(`media-preview-${used === video}`);
        check(`its preview has one: ${used === video ? 'in use' : 'another app in use'}`, inside.visible && inside.accessible_name === 'Pause' && inside.child.icon_name.includes('pause'));
        await mouse.click(inside);
        await waitFor(() => players.stateOf([app]) === 'paused', 3000);
        check('that pauses it, and stays', asked() === before + 1 && inside.accessible_name === 'Play' && dock.previews.isOpen && global.display.focus_window === used);
        await mouse.click(inside);
        await waitFor(() => players.stateOf([app]) === 'playing', 3000);
        check('and lets it go on', asked() === before + 2 && inside.accessible_name === 'Pause');
        await away();
        await waitFor(() => !dock.previews.isOpen, 3000);
    }
    video.activate(global.get_current_time());
    await sleep(400);
    await mouse.over(dock.icons.find(i => i.windows[0] === win));
    await sleep(700);
    check('a window that plays nothing has none', dock.previews._cards.size === 1 && ![...dock.previews._cards.values()][0].mediaButton.visible,
        `${dock.icons.map(i => i.app.get_id())} ${dock.previews._cards.size}`);
    await away();
    video.delete(global.get_current_time());
    check('it goes with the app', await waitFor(() => !players.stateOf([app]), 6000));
}
