// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-pictures" (extension.js): a theme made of files of its own, with frames, shaders and all that moves.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const APPS = ['io.github.dockster.Test.desktop', 'io.github.dockster.Other.desktop'];
const WIDGETS = ['show-start-menu', 'show-cpu', 'show-memory', 'show-gpu', 'show-weather', 'show-notes', 'show-notifications',
    'show-calendar', 'show-digital-clock'];

export async function superPictureChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks, skin} = dock;
    const mouse = hand(sleep), {press} = typist(sleep), {radial} = docks;
    const module = name => import(`file://${dock.docks.extension?.path ?? Main.extensionManager.lookup(
        'dockster@nicklestrange.github.io').path}/${name}`);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', APPS);
    WIDGETS.forEach(key => s.set_boolean(key, true));
    s.set_string('super-theme', 'moongarden');
    s.set_boolean('super-themes', true);
    s.set_boolean('taskbar', true);
    Main.overview.hide();
    await mouse.move(m.x + 800, m.y + 200);
    const idle = () => !skin.pictures.isBusy && skin._dock.autohide.shown;
    const ready = () => skin.on && skin._bar && idle() && dock.zoomItems.every(item => !item.slot || item.slot._key);
    const all = actor => [actor, ...actor.get_children().flatMap(all)];

    // ---- What Dockster brings, made of pictures ----
    check('a theme made of pictures is worn', await waitFor(ready, 30000) && skin.theme.name === 'Moon Garden');
    await sleep(900);
    await test._shot('pictures-taskbar');
    const end = skin._ends.get('left'), bar = all(skin._bar), shader = bar.find(actor => actor.get_effects().length);
    check('its shader is drawn', Boolean(shader), bar.length);
    const turning = () => all(end).filter(actor => actor.rotation_angle_z).map(actor => actor.rotation_angle_z).join();
    const flying = () => bar.map(actor => actor.translation_x).join();
    const [turn, flight] = [turning(), flying()];
    await sleep(600);
    check('its wheels turn', turn && turning() !== turn, turn);
    check('and groups move along', flying() !== flight);
    // What makes a whole desktop slow: GNOME that has to get up for nothing, or to draw far more than what moves
    const count = {updates: 0, paints: 0}, {lookClock: clock} = skin._dock.docks;
    const ids = [['before-update', 'updates'], ['paint-view', 'paints']].map(([signal, what]) =>
        global.stage.connect(signal, () => count[what]++));
    await sleep(1500);
    ids.forEach(id => global.stage.disconnect(id));
    check('GNOME is woken only when there is something to draw', count.paints > 15 && count.paints < 80 &&
        count.updates <= count.paints + 8, JSON.stringify(count));
    const drawn = clock._seen.map(actor => actor.get_paint_box()), px = m.width * m.height;
    const part = drawn.reduce((sum, [, box]) => sum + (box.x2 - box.x1) * (box.y2 - box.y1), 0) / px;
    check('and draws little more than what moves', drawn.every(([isKnown]) => isKnown) && part < 0.2, part);
    s.set_boolean('taskbar', false);
    await waitFor(ready, 30000);
    await sleep(900);
    await test._shot('pictures-dock');

    // ---- Fly-outs and the radial dock ----
    const calendar = dock.widgets.find(({key}) => key === 'show-calendar');
    await mouse.click(calendar);
    const swinging = () => all(Main.uiGroup).filter(actor => actor.constructor.name === 'SuperLook' && actor.mapped &&
        !dock.contains(actor)).flatMap(all).map(actor => actor.rotation_angle_z).filter(Boolean).join();
    const swung = await waitFor(swinging, 6000) && swinging();
    await sleep(400);
    check('an ornament on a fly-out swings', swung && swinging() && swinging() !== swung, swung);
    await test._shot('pictures-flyout');
    await press(Clutter.KEY_Escape);
    await sleep(500);
    s.set_strv('radial-widgets', ['show-cpu', 'show-digital-clock', 'show-weather', 'show-notifications', 'show-notes']);
    await press(Clutter.KEY_Super_L, Clutter.KEY_r);
    await waitFor(() => radial.ring?.settled, 4000);
    const {ring} = radial;
    ring.turn(1);
    check('the wheel and its arrows are pictures', await waitFor(() => ring._art && idle() &&
        ring.arrows.every(arrow => arrow.has_style_class_name('dockster-super-arrow')), 20000));
    await sleep(900);
    await test._shot('pictures-radial');
    await press(Clutter.KEY_Escape);
    await waitFor(() => !radial.ring, 4000);

    // ---- One of the user's own ----
    const {copyTheme, themeFile, themeNames} = await module('shared/superThemes.js');
    const name = copyTheme('moongarden'), folder = themeFile(name).get_parent();
    check('a copy has its pictures with it', name === 'my-moongarden' && themeNames().includes(name) &&
        folder.get_child('pictures').get_child('wheel.svg').query_exists(null), name);
    s.set_string('super-theme', name);
    check('and can be worn', await waitFor(() => ready() && skin.name === name, 30000) && skin.theme.name === 'My Moon Garden');
    await sleep(500);
    const {folder: before} = skin._bar && {folder: skin._barFolder};
    const drawing = folder.get_child('pictures').get_child('bar.svg').get_path();
    const lines = new TextDecoder().decode(GLib.file_get_contents(drawing)[1]);
    GLib.file_set_contents(drawing, lines.replaceAll('#26346a', '#8a2a4a'));
    check('a picture that is saved again shows at once', await waitFor(() => ready() && skin._barFolder !== before, 20000));
    await sleep(500);
    await test._shot('pictures-changed');
    const path = themeFile(name).get_path(), text = new TextDecoder().decode(GLib.file_get_contents(path)[1]);
    for (const [from, to, says] of [['pictures/tile.svg', 'pictures/tiel.svg', 'There is no picture'],
        ['pictures/tile.svg', '../../secret.png', 'isn’t the name of a picture'],
        ['float wave', 'for (;;) {} float wave', '“for” isn’t known in a shader']]) {
        skin._told = null;
        GLib.file_set_contents(path, text.replace(from, to));
        check(`told: ${says}`, await waitFor(() => skin._told?.includes(says), 5000) && skin.on && skin._bar, skin._told);
        GLib.file_set_contents(path, text);
        await waitFor(() => !skin._told && ready(), 5000);
    }
    s.set_boolean('super-themes', false);
    await sleep(700);
    check('off, nothing is left', !skin._under && !skin.on);
}
