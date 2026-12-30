// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super" (extension.js): a super theme on a taskbar and on a dock, one of the user's own with a mistake in
// it, and all as it was once they are off.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const APPS = ['io.github.dockster.Test.desktop', 'io.github.dockster.Other.desktop'];
const WIDGETS = ['show-start-menu', 'show-cpu', 'show-memory', 'show-gpu', 'show-network', 'show-weather',
    'show-notifications', 'show-digital-clock'];

export async function superChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor;
    const mouse = hand(sleep), away = () => mouse.move(m.x + 800, m.y + 300);
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', APPS);
    WIDGETS.forEach(key => s.set_boolean(key, true));
    await away();
    await waitFor(() => dock.icons.length === 2 && dock.widgets.length === WIDGETS.length, 4000);
    await sleep(900);
    const sizes = () => dock.zoomItems.map(item => `${item.width}x${item.height}`).join();
    const before = [dock.width, dock.height, sizes()].join(' ');
    check('without a super theme there is nothing of one', !dock.skin.on && !dock.skin._under);

    const {skin} = dock, ends = () => [...skin._ends.values()];
    const ready = () => skin._bar && skin._barFolder && !skin.pictures.isBusy && skin._dock.autohide.shown &&
        dock.zoomItems.every(item => !item.slot || item.slot._key);
    s.set_boolean('taskbar', true);
    s.set_boolean('super-themes', true);
    const from = GLib.get_monotonic_time();
    check('the taskbar is dressed', await waitFor(ready, 20000), `${(GLib.get_monotonic_time() - from) / 1e6} s`);
    await sleep(1500);
    await test._shot('super-taskbar');
    check('it goes from edge to edge', dock.x === m.x && dock.width === m.width, `${dock.x} ${dock.width}`);
    check('processor and memory are in the corners', ends().map(end => end.widget?.key).join() === 'show-cpu,show-memory',
        ends().map(end => end.widget?.key).join());
    const [left, right] = ends().map(end => end.get_transformed_extents());
    check('the corners are in the corners', left.get_x() === m.x && Math.abs(right.get_x() + right.get_width() - m.width) < 2 &&
        Math.abs(left.get_y() + left.get_height() - m.height) < 2, `${left.get_x()} ${right.get_x()} ${right.get_width()} ${left.get_y()} ${left.get_height()}`);
    const drawn = ends().map(end => end._holder.get_first_child().get_transformed_position()[0]);
    check('and so are their pictures', drawn[0] === m.x && Math.abs(drawn[1] - right.get_x()) < 1, drawn.join());
    const boxes = dock.zoomItems.filter(item => item.slot).map(item => item.get_transformed_extents());
    check('nothing is over anything else', boxes.every((box, i) => !i || box.get_x() >= boxes[i - 1].get_x() + boxes[i - 1].get_width() - 1),
        boxes.map(b => `${b.get_x()}+${b.get_width()}`).join(' '));
    await mouse.move(left.get_x() + left.get_width() * 0.4, left.get_y() + left.get_height() * 0.5);
    await sleep(700);
    check('pointing at an orb shows its number', ends()[0]._holder.get_children().some(look => look._shown.has('numbers')));
    await test._shot('super-pointed');
    await away();

    Main.overview.hide(); // (the cat waits behind it)
    await waitFor(() => !Main.overview.visible, 3000);
    s.set_boolean('show-pet', true);
    s.set_value('pet-places', new GLib.Variant('a{sd}', {tree: 0.97, food: 0.03}));
    const things = () => Object.values(dock.docks.pets?.care?._things ?? {}).filter(thing => thing.actor);
    await waitFor(() => things().length > 3, 6000);
    await sleep(1500);
    await test._shot('super-cat');
    const {before: first, after: last} = skin.ends;
    check('the cat’s things stand between the corners', first > 50 && things().length > 3 && things().every(({actor}) =>
        actor.x >= m.x + first && actor.x + actor.width <= m.x + m.width - last),
    `${first} ${last} ${things().map(({kind, actor}) => `${kind} ${actor.x} ${actor.width}`)}`);
    s.reset('pet-places');
    await sleep(1500);
    await test._shot('super-cat-home');
    const stands = things().map(({actor}) => actor).sort((a, b) => a.x - b.x);
    check('and beside each other where they start', stands.every((one, i) => !i ||
        one.x >= stands[i - 1].x + stands[i - 1].width - 12), stands.map(({x, width}) => `${x} ${width}`).join());
    s.set_boolean('show-pet', false);
    await waitFor(() => dock.widgets.length === WIDGETS.length, 4000);

    s.set_boolean('taskbar', false);
    await sleep(600);
    check('the dock is dressed', await waitFor(ready, 20000));
    await sleep(1500);
    await test._shot('super-dock');
    check('it is in the middle', Math.abs(dock.x + dock.width / 2 - m.x - m.width / 2) <= 1, `${dock.x} ${dock.width}`);

    const lines = dock.items.separators.filter(line => line.mapped);
    check('separators are the theme’s', lines.length && lines.every(line => line.get_first_child()?.has_allocation() &&
        line.width > 4), lines.map(line => `${line.width}x${line.height}`).join());

    const parts = GLib.build_filenamev([GLib.get_user_cache_dir(), 'dockster', 'super-themes']);
    const [, found] = GLib.spawn_command_line_sync(`find ${parts} -name *.part`);
    check('no picture was made twice', !found.length, new TextDecoder().decode(found));

    // ---- An update while it runs ----
    const {themeFile} = await import(`file://${Main.extensionManager.lookup('dockster@nicklestrange.github.io').path}/shared/superThemes.js`);
    const brought = themeFile(skin.name).get_path(), [, was] = GLib.file_get_contents(brought), worn = skin.theme;
    GLib.file_set_contents(brought, new TextDecoder().decode(was).replace('<dock ', '<newer/><dock '));
    s.set_boolean('super-lower', false);
    await sleep(700);
    s.set_boolean('super-themes', true);
    skin.load();
    check('the next version’s themes are left alone until the next login', skin.on && skin.theme === worn && !skin._told, skin._told);
    s.reset('super-lower');
    GLib.file_set_contents(brought, was);

    // ---- One of the user's own ----
    const folder = GLib.build_filenamev([GLib.get_user_data_dir(), 'dockster', 'super-themes']);
    GLib.mkdir_with_parents(folder, 0o755);
    const own = GLib.build_filenamev([folder, 'mine.xml']);
    const plain = colour => `<supertheme name="Mine"><material name="wood" dark="#201008" base="${colour}" light="#ffe0b0"/>
<dock height="120" slots-at="10" padding="10" gap="6"><plate w="w" h="h" round="20" material="wood"/></dock>
<slot for="*"><plate w="w" h="h" round="20" material="wood" bevel="6"/><icon inset="14"/></slot></supertheme>`;
    GLib.file_set_contents(own, plain('#805030'));
    s.set_string('super-theme', 'mine');
    await sleep(500);
    check('one of the user’s own works', await waitFor(ready, 10000) && skin.theme.name === 'Mine');
    await sleep(500);
    await test._shot('super-own');
    GLib.file_set_contents(own, plain('#805030').replace('<icon inset="14"/>', '<icno inset="14"/>'));
    check('a mistake is told, with its line', await waitFor(() => skin._told?.startsWith('Line 3'), 5000), skin._told);
    check('and the last good one stays', skin.on && skin.theme.name === 'Mine' && skin._bar);
    GLib.file_set_contents(own, plain('#306080'));
    check('a change shows once it is saved', await waitFor(() => skin.theme.key.includes('#306080') && ready(), 10000));

    // ---- Off again ----
    s.set_boolean('super-themes', false);
    await sleep(1200);
    const after = [dock.width, dock.height, sizes()].join(' ');
    check('off, all is as it was', after === before && !skin._under, `${before} | ${after}`);
    await test._shot('super-off');
    for (let i = 0; i < 6; i++) {
        s.set_boolean('super-themes', i % 2 === 0);
        s.set_boolean('taskbar', i % 3 === 0);
        await sleep(120);
    }
    s.set_boolean('taskbar', false);
    s.set_boolean('super-themes', false);
    await sleep(900);
    check('switched quickly too', [dock.width, dock.height, sizes()].join(' ') === before, [dock.width, dock.height, sizes()].join(' '));
    Gio.File.new_for_path(own).delete(null);
}
