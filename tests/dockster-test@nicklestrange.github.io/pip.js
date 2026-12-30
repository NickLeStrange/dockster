// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "pip" (extension.js): picture in picture, of a test app with a video on a page (testvideo.py).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const VIDEO = 'io.github.dockster.Video.desktop';
const read = path => {
    try {
        return new TextDecoder().decode(GLib.file_get_contents(path)[1]);
    } catch {
        return '';
    }
};

export async function pipChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock, {pip} = docks;
    const mouse = hand(sleep), near = (a, b, by = 2) => Math.abs(a - b) <= by;
    const box = () => ['x', 'y', 'width', 'height'].map(key => Math.round(pip.actor[key])), log = () => read('/tmp/video.log').trim().split('\n');
    const frames = async () => {
        const before = Number(read('/tmp/video.frames'));
        await sleep(1000);
        return Number(read('/tmp/video.frames')) - before;
    };
    const away = () => mouse.move(m.x + 1500, m.y + 80), into = () => mouse.move(pip.actor.x + pip.actor.width / 2, pip.actor.y + pip.actor.height * 0.4);
    const colourAt = async (x, y) => {
        const [c] = await new Shell.Screenshot().pick_color(x, y);
        return [c.red, c.green, c.blue];
    };
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    Main.overview.hide();
    const app = await waitFor(() => Shell.AppSystem.get_default().lookup_app(VIDEO)?.get_windows().length && Shell.AppSystem.get_default().lookup_app(VIDEO), 9000);
    const [video] = app.get_windows();
    video.move_resize_frame(false, m.x + 80, m.y + 80, 800, 560);
    await away();
    const player = await waitFor(() => dock.docks.players.for(app, video), 5000);
    check('the app with the video is known by what it lets others control', player?.playing && player.title === 'The Sea' && player.canSeek, `${player?.name} ${player?.title}`);
    check('an app that plays nothing has no picture in picture in its menu', !pip.plays(dock.icons.find(i => i.app !== app)?.app ?? app) || dock.icons.length < 2);

    // ---- Opening it, from the menu ----
    const icon = await waitFor(() => dock.iconFor(VIDEO), 3000), menu = icon.openMenu();
    const labels = () => menu._getMenuItems().flatMap(item => item._getMenuItems?.() ?? [item]).filter(item => item.label);
    labels().find(item => item.label.text === 'Picture in Picture')?.activate(Clutter.get_current_event());
    menu.close();
    await sleep(500);
    check('it opens from the app’s menu', pip.window === video);
    const [x, y, width, height] = box(), shown = dock.placement.shownRect();
    check('at first right above the dock, in the middle', near(x + width / 2, m.x + m.width / 2) && y + height <= shown.y && y + height > shown.y - 30, `${box()} dock ${shown.y}`);
    await test._shot('pip-whole');
    check('it keeps off unredirected windows, over all others', Main.layoutManager.uiGroup.get_children().indexOf(pip.actor) > Main.layoutManager.uiGroup.get_children().indexOf(global.window_group));
    const {picture} = pip.actor;
    const found = await waitFor(() => picture.crop, 9000);
    await sleep(500);
    const frame = video.get_frame_rect();
    const seen = found && [found.x * frame.width, found.y * frame.height, found.width * frame.width, found.height * frame.height].map(Math.round);
    await test._shot('pip-video');
    check('soon only the video shows', found && near(seen[0], 60, 7) && near(seen[2], 480, 10) && near(seen[3], 270, 10), `${seen}`);
    check('in the video’s own shape, still above the dock', near(pip.actor.aspect, 480 / 270, 0.08) && near(box()[1] + box()[3], y + height, 2), `${box()} ${pip.actor.aspect}`);

    // ---- The controls ----
    const {controls} = pip.actor;
    check('nothing is over it while the pointer is elsewhere', controls.opacity === 0);
    await into();
    await sleep(80);
    const middle = controls.opacity;
    await sleep(400);
    await test._shot('pip-controls');
    check('the controls fade in under the pointer', middle > 0 && middle < 255 && controls.opacity === 255, `${middle} ${controls.opacity}`);
    await mouse.click(controls.play);
    const paused = await waitFor(() => !player.playing, 2000);
    check('pause pauses it, and the button then plays', paused && log().includes('PlayPause') && controls.play.accessible_name === 'Play', log());
    await mouse.click(controls.play);
    await waitFor(() => player.playing, 2000);
    check('and it goes on', player.playing && controls.play.accessible_name === 'Pause');
    await mouse.click(controls.skips[0]);
    await mouse.click(controls.skips[1]);
    await waitFor(() => log().includes('Seek 10000000'), 2000);
    check('it goes 10 seconds back, and ahead', log().includes('Seek -10000000') && log().includes('Seek 10000000'), log());
    s.set_int('pip-skip-ahead', 250);
    s.set_string('pip-skip-unit', 'ms');
    check('how far is a setting, in milliseconds if you like', controls.skips[1].accessible_name === 'Ahead 250 milliseconds', controls.skips[1].accessible_name);
    await mouse.click(controls.skips[1]);
    check('and it goes that far', await waitFor(() => log().includes('Seek 250000'), 2000), log());
    const sound = await waitFor(() => docks.sounds.allOf(app)[0], 6000);
    if (GLib.getenv('DOCKSTER_TEST_SOUND') || sound) {
        await sleep(300);
        await mouse.click(controls.mute);
        check('the loudspeaker mutes it', await waitFor(() => sound.silent, 2000) && controls.mute.accessible_name === 'Unmute');
        await test._shot('pip-muted');
        await mouse.click(controls.mute);
        check('and lets it be heard again', await waitFor(() => !sound.silent, 2000));
        const [sx, sy] = controls.slider.get_transformed_position(), [sw, sh] = controls.slider.get_transformed_size();
        await mouse.move(sx + sw / 2, sy + sh / 2);
        await mouse.button('PRESSED');
        await mouse.move(sx + sw * 0.3, sy + sh / 2);
        await mouse.button('RELEASED');
        check('the slider sets how loud it is', await waitFor(() => sound.volume > 0.15 && sound.volume < 0.45, 2000), sound.volume);
    }
    await away();
    await sleep(900);
    check('and out again when it goes', controls.opacity === 0);
    const [playX, playY] = controls.play.get_transformed_position();
    check('out of sight they are in nobody’s way', !controls.contains(global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, playX + 8, playY + 8)));

    // ---- Moving it, and its size ----
    const from = box();
    await into();
    await mouse.button('PRESSED');
    await mouse.move(m.x + 500, m.y + 300, 12);
    await mouse.button('RELEASED');
    const moved = box();
    check('it can be dragged anywhere', moved[2] === from[2] && !near(moved[0], from[0], 40) && !near(moved[1], from[1], 40), `${from} -> ${moved}`);
    await mouse.move(moved[0] + moved[2] - 3, moved[1] + moved[3] - 3);
    await mouse.button('PRESSED');
    await mouse.move(moved[0] + moved[2] + 150, moved[1] + moved[3] + 40, 12);
    await mouse.button('RELEASED');
    const larger = box();
    check('a corner makes it larger, in the same shape', larger[0] === moved[0] && larger[1] === moved[1] && near(larger[2], moved[2] + 153, 6) &&
        near(larger[2] / larger[3], moved[2] / moved[3], 0.03), `${moved} -> ${larger}`);
    await mouse.move(larger[0] + 3, larger[1] + larger[3] / 2);
    await mouse.button('PRESSED');
    await mouse.move(larger[0] + 100, larger[1] + larger[3] / 2, 12);
    await mouse.button('RELEASED');
    const smaller = box();
    check('so does an edge; what is opposite stays', near(smaller[0] + smaller[2], larger[0] + larger[2]) && smaller[2] < larger[2] - 80, `${larger} -> ${smaller}`);
    await test._shot('pip-moved');

    // ---- Full screen and back ----
    await into();
    await sleep(300);
    await mouse.click(controls.full);
    await sleep(500);
    await test._shot('pip-full');
    check('the full screen button fills the screen', box().join() === [m.x, m.y, m.width, m.height].join() && controls.full.accessible_name === 'Back to its size', box());
    await mouse.click(controls.full);
    await sleep(500);
    check('and brings it back as it was', box().join() === smaller.join(), `${box()} ${smaller}`);

    // ---- Over everything ----
    Main.activateWindow(win);
    win.make_fullscreen();
    await waitFor(() => win.is_fullscreen(), 3000);
    await away();
    await sleep(900);
    await test._shot('pip-over-fullscreen');
    const spot = await colourAt(pip.actor.x + 20, pip.actor.y + 12);
    check('a full screen has it on top', spot[0] > 150 && spot[2] < 180, `${spot}`);
    const behind = await frames();
    check('the video plays on while another window covers all of its own', behind > 15, `${behind} pictures in a second`);
    win.unmake_fullscreen();
    await sleep(600);
    video.minimize();
    await sleep(1200);
    const minimised = await frames();
    check('and while its window is minimised', minimised > 15, `${minimised} pictures in a second, suspended ${video.suspend_state}`);
    const first = await colourAt(pip.actor.x + pip.actor.width / 2, pip.actor.y + pip.actor.height * 0.55);
    let changes = 0;
    for (let i = 0; i < 6; i++) {
        await sleep(120);
        const now = await colourAt(pip.actor.x + pip.actor.width / 2, pip.actor.y + pip.actor.height * 0.55);
        changes += now.join() === first.join() ? 0 : 1;
    }
    check('which shows', changes > 2, `${changes} of 6 different`);
    await test._shot('pip-minimised');

    // ---- What shows ----
    await into();
    await sleep(300);
    await mouse.click(controls.crop);
    await sleep(400);
    check('choosing what shows starts with all of the window', !picture.crop && pip.actor.choosing);
    const [px, py] = picture.get_transformed_position();
    await mouse.move(px + 20, py + 60);
    await mouse.button('PRESSED');
    await mouse.move(px + 220, py + 160, 10);
    await test._shot('pip-choosing');
    await mouse.button('RELEASED');
    await sleep(500);
    check('then the box drawn on it', picture.crop && !pip.actor.choosing && near(pip.actor.aspect, 2, 0.1), JSON.stringify(picture.crop));
    await test._shot('pip-chosen');

    // ---- It is remembered ----
    const [px2, py2] = box();
    await mouse.move(px2 + 60, py2 + 40);
    await mouse.button('PRESSED');
    await mouse.move(m.x + 260, m.y + 200, 12);
    await mouse.button('RELEASED');
    const left = box();
    pip.close();
    check('closed, nothing of it is left', !pip.window && !Main.layoutManager.uiGroup.get_children().some(c => c.style_class === 'dockster-pip'));
    Main.activateWindow(video);
    await sleep(700);
    pip.toggleAny();
    await sleep(400);
    check('opened again, by hotkey, it is where it was left, as wide', pip.window === video && near(box()[0], left[0]) && near(box()[2], left[2]) && near(box()[1], left[1]), `${left} -> ${box()}`);
    await into();
    await sleep(300);
    video.minimize();
    await sleep(500);
    await mouse.click(controls === pip.actor.controls ? controls.play : pip.actor.controls.get_first_child().get_first_child());
    await sleep(700);
    check('its first button goes to the window, and it closes', !video.minimized && !pip.window && global.display.focus_window === video);
    await browserChecks({check, test, dock, video, app, m, near, mouse}, {sleep, waitFor});
    pip.open(video);
    await sleep(200);
    video.delete(global.get_current_time());
    check('it goes with its window', await waitFor(() => !pip.window && app.get_windows().length === 0, 4000));
}

/** The test app as a browser: with a window of its own for its video, and telling where that is on its page. */
async function browserChecks({check, test, dock, video, app, m, near, mouse}, {sleep, waitFor}) {
    const s = dock.settings, {pip} = dock.docks, asks = pip._video, desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    const {setBrowserAccess} = await import(`file://${GLib.get_user_data_dir()}/gnome-shell/extensions/dockster@nicklestrange.github.io/shared/accessibility.js`);
    const actions = Gio.DBusActionGroup.get(Gio.DBus.session, app.get_id().replace('.desktop', ''), '/io/github/dockster/Video');
    actions.list_actions();
    const pop = () => actions.activate_action('pop', null), rect = () => {
        const {x, y, width, height} = pip._own.window.get_frame_rect();
        return [x, y, width, height];
    };
    const own = () => waitFor(() => pip._own?.window.is_above() && pip._own.window, 4000);
    let asked = 0, could = true, scrolled = 0;
    pip._video = {
        toggle: () => {
            asked++;
            if (could)
                pop();
            return Promise.resolve(could);
        },
        find: () => Promise.resolve({place: () => Promise.resolve({x: 0.1, y: 0.2 - scrolled, width: 0.6, height: 0.5})}),
    };
    await sleep(500);
    pip.open(video);
    check('a browser isn’t asked while GNOME doesn’t let it answer', pip.actor && !asked);
    pip.close();
    s.reset('pip-place');
    setBrowserAccess(s, 'pip-from-browser', true);
    check('the settings turn that on', desktop.get_boolean('toolkit-accessibility') && s.get_boolean('accessibility-was-off'));

    pip.toggle(video);
    let window = await own();
    await sleep(500);
    await test._shot('pip-browser');
    const shown = dock.placement.shownRect();
    check('then the browser’s own window has the video, over others and on all workspaces', window && !pip.actor && window.on_all_workspaces && asked === 1);
    check('and not among its windows on the dock', dock.windowsFor(app).length === 1 && pip.window === video, dock.windowsFor(app).length);
    const [x, y, width, height] = rect();
    check('it is where the picture would be', near(x + width / 2, m.x + m.width / 2, 3) && near(y + height, shown.y - 12, 3) && near(width, 440, 3), `${rect()} dock ${shown.y}`);
    window.move_resize_frame(true, m.x + 90, m.y + 70, 600, 338);
    await sleep(400);
    global.display.emit('grab-op-end', window, 0);
    pip.toggle(video);
    check('closing it has the browser put the video back', await waitFor(() => !pip._own && app.get_windows().length === 1, 3000) && asked === 2);
    pip.toggle(video);
    window = await own();
    await sleep(400);
    check('it comes back where it was left, as large', near(rect()[0], m.x + 90, 3) && near(rect()[1], m.y + 70, 3) && near(rect()[2], 600, 3), rect());
    window.delete(global.get_current_time());
    check('closed by itself, it is gone here too', await waitFor(() => !pip._own && !pip.window, 3000));

    could = false;
    pip.toggle(video);
    const crop = await waitFor(() => pip.actor?.picture.crop, 4000), box = crop && {...crop};
    check('a browser that has no such window says where the video is', box && near(box.x, 0.1, 0.001) && near(box.height, 0.5, 0.001) && !pip._finder, JSON.stringify(box));
    scrolled = 0.1;
    check('also after the page is scrolled', await waitFor(() => near(pip.actor.picture.crop.y, 0.1, 0.001), 2000));
    pop();
    check('the user can take it out in the browser: then the picture makes room', await own() && !pip.actor && pip.window === video);
    ({window} = pip._own);
    s.set_boolean('pip-from-browser', false);
    check('switched off, that is a window as any other', !pip._own && !window.is_above() && !window.on_all_workspaces && !window.skip_taskbar);
    s.set_boolean('pip-from-browser', true);
    check('and on again, it is looked after', await own() === window);
    pip.stop();
    check('it stays when Dockster goes', !window.is_above() && !window.skip_taskbar);
    dock.docks.pip = new pip.constructor(dock.docks);
    await mouse.move(m.x + 1500, m.y + 80);
    check('and is known when it comes back', dock.docks.pip._own?.window === window);
    pop();
    await waitFor(() => app.get_windows().length === 1, 3000);
    dock.docks.pip.stop();
    dock.docks.pip = pip;
    pip._video = asks;
    setBrowserAccess(s, 'pip-from-browser', false);
    check('GNOME’s setting goes off again with it', !desktop.get_boolean('toolkit-accessibility') && !s.get_boolean('accessibility-was-off'));
}
