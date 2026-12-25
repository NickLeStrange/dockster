// SPDX-License-Identifier: GPL-2.0-or-later
//
// The parts "motion" (what icons do while their app starts, and under the pointer) and "marks" (those that are drawn) of extension.js.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const OUT = GLib.getenv('DOCKSTER_TEST_OUT');
const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';
const SIMPLE = 10; // styles that aren't drawn

const choices = (s, key) => s.settings_schema.get_key(key).get_range().recursiveUnpack()[1];

/** Nothing moves, and nothing is left of what did. */
function leftovers({_motion: motion, image, frame}) {
    const still = image.scale_x === 1 && image.scale_y === 1 && !image.translation_x && !image.translation_y && !image.rotation_angle_z && image.opacity === 255;
    return [motion?.running && 'still running', !still && 'not at rest', Object.keys(motion?._layers ?? {}).length && 'layers', motion?._copies && 'copies',
        image.get_effects().length && 'effects', frame.opacity !== 255 && 'faded'].filter(Boolean).join(', ');
}

/** The two test apps pinned on a dock without zoom, and what both parts need. */
async function prepare(test, dock, {sleep, waitFor}) {
    const s = dock.settings, m = dock.monitor, mouse = hand(sleep);
    const icon = id => dock.icons.find(i => i.app.get_id() === id), away = () => mouse.move(m.x + 800, m.y + 200, 4);
    /** A picture of what is around an icon. */
    const shot = async (name, actor) => {
        const [x, y] = mouse.middle(actor), stream = Gio.File.new_for_path(`${OUT}/${name}.png`).replace(null, false, Gio.FileCreateFlags.NONE, null);
        const left = Math.max(0, Math.round(x - 90)), top = Math.min(m.height - 150, Math.max(0, Math.round(y - 100)));
        await new Shell.Screenshot().screenshot_area(left, top, 180, 150, stream);
        stream.close(null);
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    await away();
    await waitFor(() => icon(TEST) && icon(OTHER), 3000);
    await sleep(800);

    return {check: (...args) => test._check(...args), s, m, mouse, icon, away, shot, launchMotion: dock.docks.launchMotion, markClock: dock.docks.markClock};
}

export async function motionChecks(test, dock, _win, tools) {
    const {check, s, mouse, icon, away, shot, launchMotion} = await prepare(test, dock, tools), {sleep, waitFor} = tools;
    // ---- Starting ----
    const item = () => icon(TEST), {app} = item(), open = app.get_n_windows();
    const bad = [], still = [];
    for (const name of choices(s, 'launch-effect')) {
        s.set_string('launch-effect', name);
        launchMotion.begin(app);
        const moves = item()._motion?.running ?? false;
        if (moves !== (name !== 'none'))
            bad.push(name);
        if (name === 'none')
            continue;
        await sleep(350);
        await shot(`launch-${name}-1`, item());
        await sleep(350);
        await shot(`launch-${name}-2`, item());
        app.get_n_windows = () => open + 1; // (as if its window had come)
        app.emit('windows-changed');
        delete app.get_n_windows;
        if (name === 'confetti') {
            await waitFor(() => item().motion._launch?.finale > 0.25, 4000);
            await shot('launch-confetti-3', item());
        }
        await waitFor(() => !item().motion.running, 6000);
        const left = leftovers(item());
        if (left)
            still.push(`${name}: ${left}`);
    }
    check('20 things an icon does while its app starts', choices(s, 'launch-effect').length === 21 && !bad.length, bad.join());
    check('all end once its window is there, and leave nothing', !still.length && !launchMotion._starting.size, still.join('; '));
    s.set_string('launch-effect', 'pulse');
    launchMotion.begin(app);
    launchMotion.begin(app);
    check('it starts only once', launchMotion._starting.size === 1);
    await sleep(300);
    dock.redisplay?.();
    launchMotion._end(app, false);
    await waitFor(() => !item().motion.running, 4000);
    check('an app that opens no window: it ends too', !leftovers(item()), leftovers(item()));
    await mouse.click(icon(OTHER), Clutter.BUTTON_MIDDLE);
    check('a middle click on an app starts another', icon(OTHER).motion.launching);
    await away();
    launchMotion._starting.forEach((_v, one) => launchMotion._end(one, false));
    await waitFor(() => !icon(OTHER).motion.running, 4000);

    // ---- Under the pointer ----
    const wrong = [], rest = [];
    for (const taskbar of [false, true]) {
        s.set_boolean('taskbar', taskbar);
        await sleep(900);
        s.set_boolean('icon-zoom', false);
        for (const name of choices(s, 'hover-effect')) {
            s.set_string('hover-effect', name);
            await mouse.move(...mouse.middle(icon(OTHER)), 4);
            await sleep(120);
            await mouse.move(...mouse.middle(icon(TEST)), 4);
            await sleep(60);
            if (name === 'slide')
                await shot(`hover-slide-${taskbar}-0`, icon(TEST));
            await sleep(140);
            if ((icon(TEST)._motion?.hovering !== null) !== (name !== 'none') || icon(TEST).height !== icon(OTHER).height)
                wrong.push(name);
            await shot(`hover-${name}-${taskbar}`, icon(TEST));
            await away();
            await sleep(500);
            for (const one of [icon(TEST), icon(OTHER)]) {
                const left = one._motion ? leftovers(one) : '';
                if (left)
                    rest.push(`${name}: ${left}`);
            }
        }
    }
    check('20 things an icon does under the pointer, on a dock and on a taskbar', choices(s, 'hover-effect').length === 21 && !wrong.length, wrong.join());
    check('and nothing is left when the pointer goes', !rest.length, rest.join('; '));
    s.set_string('hover-effect', 'aura');
    await mouse.move(...mouse.middle(icon(TEST)), 4);
    await sleep(700);
    check('with the pointer still on it nothing runs, once it is as it should be', icon(TEST).motion.hovering && !icon(TEST).motion.running);
    await away();
    await sleep(400);
    s.set_boolean('icon-zoom', true);
    await mouse.move(...mouse.middle(icon(TEST)), 4);
    await sleep(400);
    check('with the zoom there is no other effect', !icon(TEST).motion.hovering);
    await away();
    await sleep(500);
    s.set_boolean('icon-zoom', false);
    St.Settings.get().inhibit_animations();
    s.set_string('hover-effect', 'lift');
    await mouse.move(...mouse.middle(icon(TEST)), 4);
    launchMotion.begin(app);
    await sleep(300);
    check('with animations off in GNOME, icons stand still', !icon(TEST).motion.running && !icon(TEST).motion.hovering && !launchMotion._starting.size);
    St.Settings.get().uninhibit_animations();
    await away();

    // ---- In the middle of it all ----
    s.set_string('indicator-style', 'eyes');
    launchMotion.begin(app);
    await mouse.move(...mouse.middle(icon(TEST)), 4);
    s.set_boolean('taskbar', true);
    await sleep(50);
    global.settings.set_strv('favorite-apps', [OTHER]);
    await sleep(900);
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    await sleep(900);
    launchMotion._starting.forEach((_v, one) => launchMotion._end(one, false));
    check('icons may go while they move', Boolean(icon(TEST)));
    ['taskbar', 'position', 'icon-zoom', 'hover-effect', 'launch-effect', 'indicator-style'].forEach(key => s.reset(key));
}

export async function markChecks(test, dock, win, tools) {
    const {check, s, m, mouse, away, shot, launchMotion, markClock} = await prepare(test, dock, tools), {sleep, waitFor} = tools;
    // ---- The drawn marks ----
    win.activate(global.get_current_time());
    await sleep(500);
    const running = () => dock.icons.find(i => i.windows.includes(win)), styles = choices(s, 'indicator-style').slice(SIMPLE);
    const marks = [], beats = [];
    for (const taskbar of [false, true]) {
        s.set_boolean('taskbar', taskbar);
        await sleep(900);
        for (const name of styles) {
            s.set_string('indicator-style', name);
            await sleep(400);
            const {frame} = running(), drawn = frame._drawn, {image} = running();
            const [x, y] = drawn?.get_transformed_position() ?? [], [w, h] = drawn?.get_transformed_size() ?? [], [ix, iy] = image.get_transformed_position();
            const isBeside = drawn && !drawn.look.around, isBelow = y >= iy + image.height;
            if (!drawn?.mapped || Math.abs(x + w / 2 - ix - image.width / 2) > 1 || isBeside && !isBelow || y + h > m.y + m.height)
                marks.push(`${name} (${taskbar}): ${[x, y, w, h]} on ${[ix, iy, image.width, image.height]}`);
            if (markClock.running !== Boolean(drawn?.look.moves || drawn?.look.follows))
                beats.push(name);
            await shot(`mark-${name}-${taskbar}`, running());
        }
    }
    check('20 drawn marks, under the icon or around it', styles.length === 20 && !marks.length, marks.join('; '));
    check('only those that move keep something running', !beats.length, beats.join());
    s.set_string('indicator-style', 'equaliser');
    await sleep(300);
    win.minimize();
    await sleep(900);
    check('and only the mark of the app in use', !running().frame._drawn.moving);
    win.unminimize();
    win.activate(global.get_current_time());
    await sleep(700);
    s.set_boolean('taskbar', false);
    const sides = [];
    for (const position of ['left', 'right', 'top', 'bottom']) {
        s.set_string('position', position);
        for (const name of ['pill', 'arc', 'flame', 'lightbar']) {
            s.set_string('indicator-style', name);
            s.set_string('indicator-side', position);
            await sleep(500);
            const drawn = running().frame._drawn, size = running().image.height, isUpright = ['left', 'right'].includes(position);
            if (!drawn.look.around && Math.round(isUpright ? drawn.height : drawn.width) !== Math.round(size))
                sides.push(`${position} ${name}: ${drawn.width} x ${drawn.height}`);
            await shot(`side-${position}-${name}`, running());
        }
        s.set_string('hover-effect', 'lift');
        await mouse.move(...mouse.middle(running()), 4);
        await sleep(300);
        const {translation_x: tx, translation_y: ty} = running().image;
        if (!({left: tx > 0 && !ty, right: tx < 0 && !ty, top: ty > 0 && !tx, bottom: ty < 0 && !tx}[position]))
            sides.push(`lift ${position}: ${tx}, ${ty}`);
        await away();
        s.set_string('launch-effect', 'rocket');
        const one = running().app;
        launchMotion.begin(one);
        await sleep(1000);
        await shot(`side-${position}-rocket`, running());
        launchMotion._end(one, false);
        await waitFor(() => !running().motion.running, 5000);
    }
    check('all goes away from the edge, on every side of the screen', !sides.length, sides.join('; '));
    ['taskbar', 'position', 'icon-zoom', 'hover-effect', 'launch-effect', 'indicator-style', 'indicator-side'].forEach(key => s.reset(key));
}
