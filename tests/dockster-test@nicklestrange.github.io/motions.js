// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "motions" (extension.js): what goes on under the pointer, icons and marks that move by themselves, and what widgets
// on the desktop are on.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const BLUR = 'blur-my-shell@aunetx';
const MEASURED_MS = 2000;

const choices = (s, key) => s.settings_schema.get_key(key).get_range().recursiveUnpack()[1];
const poseOf = a => [a.translation_x, a.translation_y, a.scale_x, a.scale_y, a.rotation_angle_z, a.opacity].map(v => Math.round(v * 1000)).join();

export async function motionsChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock, {desktop, lookClock: clock} = docks, mouse = hand(sleep);
    Main.overview.hide();
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    ['trash', 'digital-clock', 'cpu'].forEach(name => s.set_boolean(`show-${name}`, true));
    await sleep(1500);

    // ---- Under the pointer ----
    let beats = 0;
    s.set_strv('animated-looks', ['trash-look', 'digital-clock-look']);
    await sleep(500);
    const own = new St.Widget({width: 5, height: 5});
    Main.uiGroup.add_child(own);
    const watched = [...clock._followers.keys()][0], {beat} = clock._followers.get(watched);
    clock._followers.get(watched).beat = () => {
        beats++;
        beat();
    };
    const count = async () => {
        beats = 0;
        await sleep(MEASURED_MS);
        return beats;
    };
    const item = () => dock.icons.find(icon => icon.windows.includes(win));
    await mouse.move(m.x + 800, m.y + 200, 4);
    const away = await count();
    await mouse.move(...mouse.middle(item()), 6);
    const on = await count();
    check('what moves goes on while the pointer is on an icon', dock.hover && away > 15 && on > away * 0.7, `${away} beats, ${on} there`);
    s.set_boolean('looks-pause', true);
    await sleep(200);
    const before = clock.time, paused = await count();
    check('unless the user wants a pause', !paused && clock.time === before, `${paused} beats`);
    await mouse.move(m.x + 800, m.y + 200, 4);
    const again = await count();
    check('which ends when it leaves, from where it was', again > 15 && clock.time - before < MEASURED_MS / 1000 + 1.5, `${again} beats, ${clock.time - before} s`);
    s.reset('looks-pause');
    s.set_strv('animated-looks', []);
    own.destroy();
    const idle = [];
    for (const [name, key] of [['light', 'show-digital-clock'], ['light', 'show-trash'], ['tilt', 'show-trash'], ['magnet', 'show-trash']]) {
        const widget = dock.widgetFor(key); // (the log has to stay empty too)
        s.set_string('hover-effect', name);
        await mouse.move(...mouse.middle(widget), 4);
        await sleep(300);
        if (!widget.motion.hovering || !widget.motion._pointer.every(Number.isFinite))
            idle.push(`${name} ${key}`);
        await mouse.move(m.x + 800, m.y + 200, 4);
        await sleep(400);
    }
    check('effects that follow the pointer do so on a widget too', !idle.length, idle);
    s.reset('hover-effect');
    await sleep(300);

    // ---- The icons ----
    const apps = () => dock.icons.filter(icon => icon.mapped), middle = icon => icon.frame._middle, bad = [];
    const rest = poseOf(middle(apps()[0]));
    check('icons stand still at first, and no clock runs', !clock.running);
    for (const name of choices(s, 'icon-motion').slice(1)) {
        s.set_string('icon-motion', name);
        const poses = new Set();
        for (let i = 0; i < 65 && poses.size < 4; i++) {
            await sleep(100);
            poses.add(poseOf(middle(apps()[0])));
        }
        if (poses.size < 4)
            bad.push(`${name}: ${poses.size}`);
    }
    check('each way to move icons moves them', !bad.length, bad.join('; '));
    s.set_string('icon-motion', 'float');
    s.set_string('position', 'left');
    let [across, along] = [0, 0];
    for (let i = 0; i < 20; i++) {
        await sleep(100);
        across = Math.max(across, Math.abs(middle(apps()[0]).translation_x));
        along = Math.max(along, i > 2 ? Math.abs(middle(apps()[0]).translation_y) : 0);
    }
    check('at another edge they move away from that one', across > 0.5 && along < 0.01, `${across} px across, ${along} px along`);
    s.reset('position');
    s.set_string('icon-motion', 'breathe');
    await sleep(700);
    await test._shot('motions-icons');
    const widgets = dock.widgets.filter(widget => widget.frame?._middle);
    check('but not the widgets', widgets.length > 2 && widgets.every(widget => poseOf(middle(widget)) === rest));
    St.Settings.get().inhibit_animations();
    await sleep(400);
    check('nothing moves with animations off', apps().every(icon => poseOf(middle(icon)) === rest));
    St.Settings.get().uninhibit_animations();
    s.set_string('icon-motion', 'none');
    await sleep(400);
    check('and they are at rest again after', apps().every(icon => poseOf(middle(icon)) === rest) && !clock.running);

    // ---- The marks ----
    const marks = () => {
        const {frame} = item();
        return frame._drawn ? [frame._drawn] : frame.marks.get_children().length ? frame.marks.get_children() : [frame._halo];
    };
    const wrong = [];
    for (const style of ['dots', 'diamonds', 'glow', 'pill', 'flame']) {
        s.set_string('indicator-style', style);
        await sleep(300);
        const [still] = marks().map(poseOf);
        for (const name of choices(s, 'indicator-motion').slice(1)) {
            s.set_string('indicator-motion', name);
            const poses = new Set();
            for (let i = 0; i < 40 && poses.size < 4; i++) {
                await sleep(60);
                poses.add(poseOf(marks()[0]));
            }
            if (poses.size < 4)
                wrong.push(`${style} ${name}: ${poses.size}`);
        }
        s.set_string('indicator-motion', 'none');
        await sleep(200);
        if (poseOf(marks()[0]) !== still)
            wrong.push(`${style}: ${poseOf(marks()[0])}, was ${still}`);
    }
    check('marks move in each way, and rest as they were', !wrong.length, wrong.join('; '));
    s.set_string('indicator-style', 'dots');
    const {app} = item(), late = [];
    for (const name of choices(s, 'indicator-arrival').slice(1)) {
        s.set_string('indicator-arrival', name);
        await sleep(150);
        const still = poseOf(marks()[0]);
        docks.launchMotion._opened.set(app, GLib.get_monotonic_time());
        item().frame.show(item().windows.map(window => ({app, window})));
        await sleep(120);
        const early = poseOf(marks()[0]);
        await test._shot(`motions-arrival-${name}`);
        await sleep(1300);
        if (early === still || poseOf(marks()[0]) !== still || clock.running)
            late.push(`${name}: ${still} / ${early} / ${poseOf(marks()[0])} ${clock.running}`);
    }
    check('marks arrive in each way, and then nothing runs', !late.length, late.join('; '));
    await arrivalChecks(test, dock, {sleep, waitFor});
    ['indicator-arrival', 'indicator-style'].forEach(key => s.reset(key));

    // ---- On the desktop ----
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 4000);
    win.minimize();
    desktop.bring('widget:show-digital-clock', {x: m.x + 300, y: m.y + 250});
    desktop.bring('widget:show-cpu', {x: m.x + 800, y: m.y + 250});
    const clockItem = () => desktop.itemFor('widget:show-digital-clock');
    await waitFor(() => clockItem() && desktop.itemFor('widget:show-cpu'), 3000);
    await sleep(500);
    check('widgets on the desktop are solid, and on nothing', clockItem().icon.frame.opacity === 255 && !clockItem().panel);
    s.set_int('desktop-widget-transparency', 50);
    check('they can be see-through', Math.abs(clockItem().icon.frame.opacity - 128) < 2, clockItem().icon.frame.opacity);
    s.reset('desktop-widget-transparency');
    s.set_boolean('desktop-panel', true);
    await sleep(500);
    const lies = actor => {
        const [x, y] = actor.get_transformed_position(), [ix, iy] = clockItem().icon.get_transformed_position(), {icon} = clockItem();
        return x < ix && y < iy && x + actor.width > ix + icon.width && y + actor.height > iy + icon.height;
    };
    const skin = () => clockItem().panel.skin;
    check('and on a panel, that lies round them', skin().mapped && lies(skin()),
        JSON.stringify([skin(), clockItem(), clockItem().icon].map(a => [a.mapped, ...a.get_transformed_position(), a.width, a.height])));
    const siblings = desktop._layer.get_children();
    check('it is behind its widget', siblings.indexOf(skin()) < siblings.indexOf(clockItem().get_parent()));
    await test._shot('motions-panel');
    desktop.bring('widget:show-digital-clock', {x: m.x + 500, y: m.y + 400});
    await sleep(800);
    check('it goes along with the widget', clockItem().panel && lies(skin()));
    const known = Main.extensionManager.lookup(BLUR);
    if (known) {
        Main.extensionManager.enableExtension(BLUR);
        const blurred = await waitFor(() => skin().blurred, 8000);
        await sleep(800);
        check('Blur my Shell blurs behind it', blurred, skin().style_class);
        await test._shot('motions-blurred');
        s.set_boolean('desktop-blur', false);
        check('the switch for it works', await waitFor(() => !skin().blurred, 3000));
        s.set_boolean('desktop-blur', true);
        check('and back', await waitFor(() => skin().blurred, 3000));
        Main.extensionManager.disableExtension(BLUR);
        await sleep(1500);
        check('without Blur my Shell the plain panel is back', !skin().blurred);
    }
    s.set_boolean('desktop-panel', false);
    await sleep(300);
    check('and off again', !clockItem().panel && !desktop._layer.get_children().some(a => a.name === 'docksterPanel'));
    ['desktop-panel', 'desktop-items', 'hide-mode', 'icon-zoom', 'animated-looks', 'show-trash', 'show-digital-clock', 'show-cpu'].forEach(key => s.reset(key));
    win.unminimize();
    await sleep(800);
}

/** An app that really starts: no frame has its marks in full before they arrive. */
async function arrivalChecks(test, dock, {sleep, waitFor}) {
    const s = dock.settings, id = 'io.github.dockster.Arrives.desktop', system = Shell.AppSystem.get_default(), favourites = AppFavorites.getAppFavorites();
    const synced = new Set(), all = dock.appIcons;
    all.forEach(icon => {
        icon.sync = () => synced.add(icon);
    });
    dock._syncFocus();
    const inUse = all.filter(icon => icon.windows?.includes(global.display.focus_window));
    all.forEach(icon => delete icon.sync);
    test._check('another window in use only changes the icons it is about', synced.size <= Math.max(1, inUse.length) && synced.size < all.length,
        `${synced.size} of ${all.length}`);
    const program = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('testapp.py').get_path();
    const folder = `${GLib.get_home_dir()}/.local/share/applications`;
    GLib.mkdir_with_parents(folder, 0o755);
    GLib.file_set_contents(`${folder}/${id}`, `[Desktop Entry]\nType=Application\nName=Arrives\nExec=python3 ${program} io.github.dockster.Arrives\nIcon=folder\nStartupNotify=true\n`);
    await waitFor(() => system.lookup_app(id), 10000);
    const wrong = [];
    s.set_string('indicator-arrival', 'rise');
    s.set_string('icon-motion', 'float'); // (a new icon moves before it has a place)
    for (const [style, pinned] of [['dots', true], ['dots', false], ['pill', true], ['glow', true]]) {
        s.set_string('indicator-style', style);
        if (pinned)
            favourites.addFavorite(id);
        else
            favourites.removeFavorite(id);
        await sleep(600);
        const seen = [], drawn = global.stage.connect('after-paint', () => {
            const frame = dock.iconFor(id)?.frame, mark = !frame?.mapped ? null : frame._drawn ?? frame.marks.get_first_child() ?? (frame._halo.visible ? frame._halo : null);
            if (mark)
                seen.push(mark.opacity);
        });
        const app = system.lookup_app(id);
        app.activate();
        await waitFor(() => seen.length && app.get_n_windows(), 15000);
        await sleep(1500);
        global.stage.disconnect(drawn);
        if (!(seen[0] < 60) || seen.at(-1) < 170 || seen.some((shade, i) => shade < seen[i - 1]))
            wrong.push(`${style} ${pinned ? 'pinned' : 'not pinned'}: ${seen.slice(0, 40)}`);
        app.request_quit();
        await waitFor(() => !app.get_n_windows(), 5000);
        await sleep(400);
    }
    favourites.removeFavorite(id);
    test._check('marks of an app that starts are not there before they arrive', !wrong.length, wrong.join('; '));
}
