// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-more" (extension.js): tall corners and orbs make room for windows, all rests behind a full-screen
// window, and the radial dock wears the theme too.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const APPS = ['io.github.dockster.Test.desktop', 'io.github.dockster.Other.desktop'];
const WIDGETS = ['show-start-menu', 'show-cpu', 'show-memory', 'show-gpu', 'show-weather', 'show-notifications',
    'show-digital-clock'];

export async function superMoreChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks, skin} = dock;
    const mouse = hand(sleep), {press} = typist(sleep), {quiet, lookClock: clock, radial} = docks;
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    global.settings.set_strv('favorite-apps', APPS);
    WIDGETS.forEach(key => s.set_boolean(key, true));
    s.set_boolean('super-themes', true);
    s.set_boolean('taskbar', true);
    Main.overview.hide();
    await mouse.move(m.x + 800, m.y + 200);
    const idle = () => !skin.pictures.isBusy && skin._dock.autohide.shown;
    const ready = () => skin.on && skin._bar && idle() && dock.zoomItems.every(item => !item.slot || item.slot._key);
    const sign = () => Main.layoutManager.uiGroup.get_children().find(actor => actor.name === 'docksterLoading');
    check('while its theme loads the dock is out of sight', dock.opacity === 0 && !dock.isThere, dock.opacity);
    check('and a sign says so', await waitFor(() => sign()?.opacity > 200, 6000));
    const [box] = sign()?.get_children() ?? [], [, track] = box?.get_children() ?? [];
    const parts = [], seen = [], {superLoading} = dock.docks;
    if (box) {
        const [x, y] = box.get_transformed_position();
        const under = global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x + 20, y + 10);
        check('which lets clicks through', !sign().contains(under), under);
        await test._shot('more-loading');
    }
    for (let i = 0; i < 1500 && !(ready() && dock.opacity === 255); i++) {
        if (superLoading.has(dock))
            parts.push(superLoading._part);
        else
            seen.push(dock.opacity);
        await sleep(20);
    }
    check('its bar only gets longer', parts.every((part, i) => !i || part >= parts[i - 1]) && parts.at(-1) > 0.3 && track,
        parts.filter((part, i) => part !== parts[i - 1]).map(part => part.toFixed(2)).join(' '));
    check('the taskbar is dressed', ready());
    check('it fades in', seen.some(opacity => opacity > 0 && opacity < 255), seen.join());
    check('and the sign goes', await waitFor(() => !sign(), 3000));

    // ---- Badges ----
    const clicks = [], {badges} = dock.icons[0]._frame;
    const state = {count: 12, sound: 'on', media: 'playing', name: 'it', toggles: {sound: () => clicks.push('sound'),
        media: () => clicks.push('media')}};
    s.set_int('icon-size', 32);
    for (const name of ['teahouse', 'lagoon', 'moongarden', 'gravelight']) {
        s.set_string('super-theme', name);
        await waitFor(() => skin.name === name && ready(), 30000);
        const drawn = () => {
            badges.setState(state, dock.iconSize, dock.iconZoomMax);
            return badges.get_n_children() === 3 && !badges._images.length;
        };
        check(`${name}: the badges are the theme’s`, await waitFor(drawn, 8000), badges._images.length);
        await sleep(200);
        const slot = dock.icons[0].get_transformed_extents(), all = badges.get_children().map(one => one.get_transformed_extents());
        check(`${name}: they are large enough, and in the slot`, all.every(box => box.get_height() >= 18 &&
            box.get_x() >= slot.get_x() - 4 && box.get_x() + box.get_width() <= slot.get_x() + slot.get_width() + 4 &&
            box.get_y() >= slot.get_y() - 4 && box.get_y() + box.get_height() <= slot.get_y() + slot.get_height() + 4),
        all.map(box => `${box.get_x() - slot.get_x()},${box.get_y() - slot.get_y()} ${box.get_width()}x${box.get_height()}`).join(' '));
        const middle = actor => actor.get_transformed_extents().get_center().y;
        check(`${name}: and the icon stays in its middle`, Math.abs(middle(dock.icons[0]) - middle(dock.icons[0].image)) <= 1.5,
            `${middle(dock.icons[0])} ${middle(dock.icons[0].image)}`);
        await sleep(500);
        drawn();
        await sleep(100);
        await test._shot(`more-badges-${name}`);
    }
    badges.get_children().filter(one => one instanceof St.Button).forEach(one => one.emit('clicked', Clutter.BUTTON_PRIMARY));
    check('nothing of the slot is over them', badges.get_parent().get_last_child() === badges);
    check('and their buttons work', clicks.sort().join() === 'media,sound', clicks.join());
    s.reset('icon-size');
    dock.icons[0].sync?.();
    await waitFor(ready, 20000);
    await sleep(600);

    // ---- Out of sight ----
    const layers = () => [skin._under, skin._over], [endTop] = [() => Math.min(...['left', 'right'].map(side =>
        skin._ends.get(side).get_transformed_extents().get_y() - 62 * skin.unit))]; // (its stones reach that far over it)
    s.set_string('hide-mode', 'autohide');
    await waitFor(() => !dock.autohide.shown, 4000);
    await waitFor(() => !dock.autohide.inSight, 4000);
    check('hidden, nothing of the theme is left on the screen', layers().every(layer => !layer.visible) &&
        endTop() >= m.y + m.height, `${endTop()} ${m.y + m.height}`);
    await test._shot('more-hidden');
    s.set_string('hide-mode', 'fixed');
    check('and all of it comes back', await waitFor(() => layers().every(layer => layer.visible && layer.translation_y === 0),
        4000), layers().map(layer => `${layer.visible} ${layer.translation_y}`).join());

    // ---- Room for windows ----
    const end = side => skin._ends.get(side), top = side => {
        const box = end(side).get_transformed_extents();
        return Math.round(box.get_y());
    };
    const settled = () => waitFor(() => !skin._lowering.get_transition('value'), 3000);
    const low = () => skin.isLow && ['left', 'right'].every(side => top(side) >= dock.y - 1);
    const high = () => !skin.isLow && ['left', 'right'].every(side => top(side) < dock.y - 40);
    const rect = {x: m.x + 500, y: m.y + 60, width: 500, height: 400};
    // The first time a window is maximised, painting is held up for a moment, with this or without: not what is measured.
    win.maximize();
    await sleep(1200);
    win.unmaximize();
    Main.activateWindow(win);
    const put = async ({x, y, width, height}) => {
        win.move_resize_frame(true, x, y, width, height);
        await sleep(700);
        await settled();
    };
    await put(rect);
    check('with nothing near, the corners stand up', high(), `${top('left')} ${dock.y}`);
    await test._shot('more-high');
    const icon = dock.icons[0].get_transformed_position()[0];
    const sizes = new Set(), shadows = new Set();
    const watch = global.stage.connect('after-paint', () => {
        sizes.add(end('left').scale_x);
        skin._barZoom.bar.get_children().flatMap(bar => bar._states.get('raised') ?? [])
            .forEach(({opacity}) => shadows.add(opacity));
    });
    win.maximize();
    await waitFor(() => skin.isLow, 4000);
    await sleep(60);
    await test._shot('more-lowering');
    await settled();
    await sleep(100);
    global.stage.disconnect(watch);
    const between = (all, from, to) => [...all].filter(one => one > from && one < to).length;
    check('the shadow over the bar goes bit by bit too', between(shadows, 0, 255) > 2, [...shadows].join());
    await sleep(500);
    check('for a maximised window they sink into the bar', low(), `${top('left')} ${top('right')} ${dock.y}`);
    check('bit by bit', between(sizes, end('left').scale_x, 1) > 2, [...sizes].join());
    check('they stay in the corners of the screen', end('left').get_transformed_extents().get_x() === m.x &&
        Math.abs(end('right').get_transformed_extents().get_x() + end('right').get_transformed_extents().get_width() -
            m.x - m.width) <= 1);
    check('the icons move out into the room', dock.icons[0].get_transformed_position()[0] <= icon);
    const {_low: small, _holder: tall} = end('left');
    check('what stands there now was drawn for it', small.opacity === 255 && !tall.visible && small.get_n_children() === 2 &&
        Math.abs(small.scale_x * end('left').scale_x - 1) < 0.01, `${small.opacity} ${tall.visible} ${small.scale_x}`);
    const [glass] = small.get_children().flatMap(look => look._liquids);
    check('and shows the same level', glass && Math.abs(glass._target - tall.get_children().at(-1)._liquids[0]._target) < 0.001);
    const bars = skin._barZoom.bar.get_children().filter(bar => bar.visible);
    check('one bar is seen, not two', bars.length === 1 && bars[0] === skin._bar, bars.length);
    await test._shot('more-low');
    win.unmaximize();
    await put(rect);
    check('and rise again after it', high(), `${top('left')} ${end('left').scale_x}`);
    await put({x: m.x, y: m.y + 200, width: 400, height: dock.y - m.y - 210});
    check('also for a window that is only over one of them', low());
    s.set_boolean('super-lower', false);
    await sleep(700);
    check('switched off, they stay up', high());
    s.reset('super-lower');
    await put(rect);
    s.set_boolean('taskbar', false);
    await waitFor(ready, 30000);
    await sleep(600);
    win.maximize();
    await waitFor(() => skin.isLow, 4000);
    await sleep(900);
    await waitFor(() => !superLoading.has(dock) && dock.opacity === 255, 20000); // (the pictures of its new shape)
    check('the orbs of a dock do so too', low(), `${top('left')} ${dock.y}`);
    await test._shot('more-low-dock');
    s.set_boolean('taskbar', true);
    for (const name of ['lagoon', 'moongarden']) {
        s.set_string('super-theme', name);
        await waitFor(() => skin.name === name && ready(), 30000);
        await waitFor(() => skin.isLow && end('left')._low.get_n_children(), 8000);
        await sleep(900);
        await test._shot(`more-low-${name}`);
    }
    win.unmaximize();
    await put(rect);
    check('one theme’s after another’s', await waitFor(high, 4000), `${skin.isLow} ${top('left')} ${dock.y}`);
    s.set_string('super-theme', 'lagoon');
    await waitFor(() => skin.name === 'lagoon' && ready(), 30000);
    await sleep(900);
    await test._shot('more-high-lagoon');
    s.reset('super-theme');
    await waitFor(() => skin.name === 'gravelight' && ready(), 30000);

    // ---- Full screen ----
    const meter = dock.widgets.find(({key}) => key === 'show-gpu'), measures = () => Boolean(meter._timeoutId);
    check('usually things move', clock.running && measures() && !quiet.on);
    win.make_fullscreen();
    await waitFor(() => m.inFullscreen && quiet.on, 5000);
    await sleep(400);
    let frames = 0;
    const count = global.stage.connect('before-paint', () => frames++);
    const at = clock._time;
    await sleep(2000);
    check('behind a full-screen window nothing moves, and nothing is measured', quiet.on && !clock.running &&
        clock._time === at && !measures() && !clock._watch, `${quiet.on} ${clock.running} ${measures()}`);
    check('nor is anything drawn', frames <= 4, `${frames} frames in 2 s`);
    global.stage.disconnect(count);
    win.unmake_fullscreen();
    await waitFor(() => !quiet.on, 5000);
    check('after it all goes on', await waitFor(() => clock.running && measures(), 3000));
    await put(rect);

    // ---- The radial dock ----
    s.set_strv('radial-widgets', ['show-cpu', 'show-digital-clock', 'show-weather', 'show-notifications', 'show-trash']);
    const there = () => waitFor(() => radial.ring?.settled && radial.ring, 4000);
    await press(Clutter.KEY_Super_L, Clutter.KEY_r);
    const ring = await there();
    const dressed = () => ring._art && ring.items.every(item => item.slot?._key) && idle();
    check('the radial dock wears the theme', await waitFor(dressed, 20000), `${Boolean(ring._art)}`);
    await sleep(500);
    await test._shot('more-radial-apps');
    const crowded = () => ring.items.some((one, i) => ring.items.some((other, j) => j > i &&
        Math.hypot(one.x - other.x, one.y - other.y) < one.width * 0.98));
    check('no slot is over another', !crowded());
    for (let i = 0; i < ring.pages.length && ring.pages[ring.page].title !== 'Widgets'; i++) {
        ring.turn(1);
        await sleep(700);
    }
    check('widgets too, with orbs for meters', await waitFor(dressed, 20000) && !crowded() &&
        ring.items.some(item => item.key === 'show-cpu' && item.filling.opacity === 0 && item.slot._looks[0]._liquids.length));
    await sleep(500);
    await test._shot('more-radial-widgets');
    await press(Clutter.KEY_Escape);
    await waitFor(() => !radial.ring, 4000);
    await sleep(600);
    const wornBefore = skin.name;
    // It is made beforehand, also when there are more things on it: it never opens in the usual look first.
    const pins = global.settings.get_strv('favorite-apps'), others = Shell.AppSystem.get_default().get_installed()
        .filter(app => app.should_show() && !pins.includes(app.get_id())).map(app => app.get_id());
    for (const more of [0, 3, 6]) {
        global.settings.set_strv('favorite-apps', [...pins, ...others.slice(0, more)]);
        await sleep(1600);
        await waitFor(() => !dock.skin.pictures.isBusy, 20000);
        const {asked} = dock.skin.pictures;
        radial.toggle(dock);
        const {ring: now} = radial;
        check(`with ${more} more, it opens in its theme at once`, now._art && now.items.length > more && now.items.every(item => item.slot) &&
            now.arrows.every(button => button.has_style_class_name('dockster-super-arrow')) && dock.skin.pictures.asked === asked,
        `${Boolean(now._art)}, ${now.items.filter(item => item.slot).length} of ${now.items.length}, ${dock.skin.pictures.asked - asked} asked for`);
        await sleep(700);
        radial.toggle(dock);
        await waitFor(() => !radial.ring, 4000);
        await sleep(700);
    }
    global.settings.set_strv('favorite-apps', pins);
    // While a theme loads, all that will open is prepared as well.
    s.set_boolean('show-start-menu', true);
    await sleep(800);
    s.set_string('super-theme', skin.name === 'moongarden' ? 'teahouse' : 'moongarden');
    await waitFor(() => docks.superLoading.has(dock), 5000);
    await waitFor(() => !docks.superLoading.has(dock), 40000);
    const {asked: before} = skin.pictures;
    radial.toggle(dock);
    const {ring: first} = radial, start = dock.widgetFor('show-start-menu');
    check('with another theme, the radial dock and the start menu are ready when the dock comes back', first._art && first.items.every(item => item.slot) &&
        skin.pictures.asked === before && !skin.pictures.isBusy && start.bubble?._rows.size > 0, `${Boolean(first._art)}, ${skin.pictures.asked - before} asked for, ${start.bubble?._rows.size} rows`);
    await sleep(700);
    radial.toggle(dock);
    await waitFor(() => !radial.ring, 4000);
    s.set_boolean('show-start-menu', false);
    s.set_string('super-theme', wornBefore);
    await waitFor(() => skin.name === wornBefore && idle(), 40000);
    await sleep(700);
    check('nothing of it is left', !Main.uiGroup.get_children().some(({name}) => name?.startsWith('docksterRadial')));

    win.make_fullscreen();
    await waitFor(() => quiet.on, 5000);
    await press(Clutter.KEY_Super_L, Clutter.KEY_r);
    check('over a full-screen window it comes awake', await there() && !quiet.on);
    await press(Clutter.KEY_Escape);
    check('and rests again after it', await waitFor(() => quiet.on, 4000));
    win.unmake_fullscreen();
    await waitFor(() => !quiet.on, 5000);

    s.set_boolean('super-themes', false);
    s.set_boolean('taskbar', false);
    await sleep(900);
    await press(Clutter.KEY_Super_L, Clutter.KEY_r);
    const usual = await there();
    check('without a super theme it is as it was', usual && !usual._art && usual.items.every(item => !item.slot));
    await press(Clutter.KEY_Escape);
    await sleep(700);
}
