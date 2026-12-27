// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "sound" (extension.js): badges for notifications, the loudspeaker on apps that play sound, and their volume.
// The sounds are real ones, played by processes of the test app into a loudspeaker that isn't there (tests/sound.sh).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const DOCK = 'dockster@nicklestrange.github.io';
const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';

export async function soundChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks} = dock, {sounds} = docks;
    const act = name => Gio.DBus.session.call('io.github.dockster.Test', '/io/github/dockster/Test', 'org.gtk.Actions', 'Activate',
        new GLib.Variant('(sava{sv})', [name, [], {}]), null, 0, 5000, null, null); // (it calls GNOME Shell back)
    Main.messageTray.bannerBlocked = true;
    const icon = () => dock.icons.find(i => i.app.get_windows().includes(win));
    const badges = i => i._frame.badges.get_children();
    const kinds = i => badges(i).map(b => b.has_style_class_name?.('dockster-sound') ? 'sound' : 'badge').join();
    const middle = actor => {
        const [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
        return [x + w / 2, y + h / 2];
    };
    const count = () => docks.badgesOf([icon().app]).count;
    const {badgesFor, badgeAspect} = await import(`${Main.extensionManager.lookup(DOCK).dir.get_uri()}/shared/badges.js`);
    const mouse = hand(sleep);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_int('hover-delay', 50);
    s.set_int('preview-delay', 50);
    await sleep(500);

    // ---- Notifications ----
    check('nothing over an icon at first', badges(icon()).length === 0, kinds(icon()));
    act('notify');
    await waitFor(() => count() === 1, 3000);
    act('notify');
    await waitFor(() => count() === 2, 3000);
    await sleep(300);
    check('a badge counts an app\'s notifications', count() === 2 && kinds(icon()) === 'badge', `${count()} ${kinds(icon())}`);
    await test._shot('sound-badge');
    const others = dock.icons.filter(i => i !== icon());
    check('and only on that app', others.every(i => !badges(i).length));
    const at = {};
    for (const place of ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'centre']) {
        s.set_string('badge-place', place);
        await sleep(150);
        const [x, y] = middle(badges(icon())[0]), [ix, iy] = middle(icon().image);
        at[place] = [Math.sign(Math.round((x - ix) / 4)), Math.sign(Math.round((y - iy) / 4))].join();
    }
    check('it goes to each corner and the centre', JSON.stringify(Object.values(at)) === '["-1,-1","1,-1","-1,1","1,1","0,0"]', JSON.stringify(at));
    s.reset('badge-place');
    for (const shape of ['circle', 'rounded', 'square', 'diamond', 'triangle', 'hexagon', 'star']) {
        s.set_string('badge-shape', shape);
        await sleep(150);
        await test._shot(`sound-shape-${shape}`);
    }
    s.reset('badge-shape');
    const what = () => badgesFor(s, {count: count(), sound: null})[0]?.[1][0].what;
    const number = what();
    s.set_string('badge-content', 'blank');
    const blank = what();
    s.reset('badge-content');
    check('with a number in it, or blank', number === '2' && blank === '', `${number}, ${blank}`);
    act('clear');
    await waitFor(() => count() === 1, 3000);
    const one = count();
    act('unread');
    await sleep(400);
    const many = [count(), what()];
    check('it goes down again; an app can say how many are unread', one === 1 && many.join() === '120,99+' && badgeAspect('circle', '99+') > 1.5, `${one}; ${many}`);
    s.set_boolean('show-badges', false);
    await sleep(200);
    const off = badges(icon()).length;
    s.reset('show-badges');
    check('switched off, there is none', off === 0);

    // ---- Sound ----
    act('song');
    const heard = await waitFor(() => sounds.stateOf([icon().app]) === 'on', 6000);
    await sleep(300);
    check('an app that plays sound, from a process of its own, gets a loudspeaker', heard && kinds(icon()).includes('sound'), kinds(icon()));
    const [song] = sounds.playedBy(icon().app);
    check('it knows what is played', song?.title === 'A song', song?.title);
    const place = kind => badges(icon())[kinds(icon()).split(',').indexOf(kind)];
    s.set_string('sound-place', 'top-right');
    await sleep(200);
    const [first, second] = [place('badge'), place('sound')].map(b => [...b.get_transformed_position(), ...b.get_transformed_size()]);
    await test._shot('sound-together');
    check('in the same place they are side by side, the notifications first', Math.abs(first[0] + first[2] - second[0]) <= 2 &&
        Math.abs(first[1] - second[1]) < 1 && Math.abs(first[3] - second[3]) < 1, `${first.map(Math.round)}; ${second.map(Math.round)}`);
    s.reset('sound-place');
    await sleep(200);

    // A real click on it: mutes, and doesn't reach the icon.
    const focus = global.display.focus_window, minimised = win.minimized;
    await mouse.click(place('sound'));
    const muted = await waitFor(() => song.stream.is_muted && sounds.stateOf([icon().app]) === 'silent', 3000);
    await test._shot('sound-muted');
    check('a click on it mutes the app, and does nothing else', muted && global.display.focus_window === focus && win.minimized === minimised);
    await mouse.click(place('sound'));
    const again = await waitFor(() => !song.stream.is_muted && sounds.stateOf([icon().app]) === 'on', 3000);
    check('another lets it be heard again', again);
    await mouse.click(place('sound'), Clutter.BUTTON_SECONDARY);
    check('a right click on it still opens the app\'s menu', icon().menu?.isOpen);
    icon().menu?.close();
    await mouse.move(800, 300);
    await sleep(700);

    // ---- The slider ----
    await mouse.over(icon());
    const panel = await waitFor(() => dock.previews.volumePanel, 3000);
    await sleep(400);
    await test._shot('sound-slider');
    check('resting on the app shows a slider', panel?.visible && panel.rows.length === 1 && !panel.all.visible);
    const [row] = panel.rows, {slider} = row;
    const spot = part => {
        const [x, y] = slider.get_transformed_position(), [w, h] = slider.get_transformed_size();
        return [x + 8 + (w - 16) * part, y + h / 2];
    };
    await mouse.move(...spot(1 / 1.5));
    await mouse.button('PRESSED');
    await mouse.move(...spot(0.3));
    await sleep(200);
    const low = song.volume;
    await mouse.move(...spot(1.0));
    await sleep(200);
    const loud = song.volume;
    await test._shot('sound-boost');
    // Off the popup, while it is held.
    await mouse.move(spot(0.5)[0], 200);
    await sleep(700);
    const held = dock.previews.volumePanel === panel;
    await mouse.move(...spot(0));
    await mouse.button('RELEASED');
    await sleep(400);
    check('dragging it changes the volume, up to 150 %', Math.abs(low - 0.45) < 0.04 && Math.abs(loud - 1.5) < 0.02, `${low}, ${loud}`);
    check('and the popup stays while it is held', held);
    check('at none, the app counts as muted', song.stream.is_muted && sounds.stateOf([icon().app]) === 'silent', `${song.volume}`);
    await test._shot('sound-zero');
    await mouse.click(row.button);
    await waitFor(() => !song.silent, 2000);
    check('and its button brings back the volume it had', Math.abs(song.volume - 1) < 0.02, `${song.volume}`);
    s.set_boolean('volume-boost', false);
    dock.previews.close();
    dock.previews.open(icon());
    const limit = dock.previews.volumePanel?.rows[0]?.slider.maximumValue;
    s.reset('volume-boost');
    check('without louder than 100 %, the slider ends there', limit === 1, limit);

    // The wheel, over the icon.
    const wheel = async (direction, times) => {
        for (let i = 0; i < times; i++) {
            mouse.device.notify_discrete_scroll(GLib.get_monotonic_time(), Clutter.ScrollDirection[direction], Clutter.ScrollSource.WHEEL);
            await sleep(60);
        }
        await sleep(300);
    };
    song.volume = 0.5;
    await mouse.over(icon());
    await sleep(300);
    await wheel('UP', 4);
    const up = song.volume;
    await wheel('UP', 7);
    const boosted = song.volume;
    await wheel('DOWN', 40);
    const none = song.silent;
    await test._shot('sound-wheel');
    await wheel('UP', 1);
    const some = song.volume;
    s.set_string('wheel-on-app', 'nothing');
    await wheel('UP', 3);
    const same = song.volume;
    s.reset('wheel-on-app');
    check('the wheel over the icon changes the volume, a notch at a time', Math.abs(up - 0.7) < 0.02 && Math.abs(boosted - 1.05) < 0.02, `${up} ${boosted}`);
    check('down to none, and up from there; or not at all', none && Math.abs(some - 0.05) < 0.02 && same === some, `${none} ${some} ${same}`);
    song.volume = 1;
    await mouse.move(800, 300);

    // Two at once.
    act('game');
    await waitFor(() => sounds.playedBy(icon().app).length === 2, 6000);
    dock.previews.close();
    dock.previews.open(icon());
    const both = dock.previews.volumePanel;
    await sleep(400);
    const titles = both.rows.map(r => r.title.text).sort().join();
    const game = sounds.playedBy(icon().app).find(x => x.title === 'A game');
    game.volume = 0.5;
    song.volume = 1;
    await sleep(400);
    await test._shot('sound-two');
    check('an app with two sounds has a slider for each, and one for all', both.all.visible && titles === 'A game,A song', titles);
    both.all.slider.value = 0.8;
    await sleep(300);
    check('which keeps the one softer than the other', Math.abs(song.volume - 0.8) < 0.02 && Math.abs(game.volume - 0.4) < 0.02, `${song.volume}, ${game.volume}`);
    dock.previews.close();

    // In an app folder, and on the desktop.
    const {app} = icon();
    global.settings.set_strv('favorite-apps', [...global.settings.get_strv('favorite-apps'), TEST, OTHER]);
    await sleep(400);
    s.set_value('app-groups', new GLib.Variant('a(ssas)', [['1', 'Work', [OTHER, TEST]]]));
    const group = await waitFor(() => dock.groupIcons[0], 3000);
    await sleep(500);
    const on = kinds(group);
    const stack = group.toggleStack();
    await sleep(600);
    await test._shot('sound-folder');
    const inside = stack.items.map(i => badges(i).length).join();
    stack.close();
    check('an app folder shows them for its apps, and so does each app in it', on === 'badge,sound' && inside === '0,2', `${on}; ${inside}`);
    dock.previews.open(group);
    await sleep(400);
    await test._shot('sound-folder-previews');
    check('and has their volume over it', dock.previews.volumePanel?.rows.length === 2);
    dock.previews.close();
    s.reset('app-groups');
    win.minimize();
    s.set_value('desktop-items', new GLib.Variant('a(ssii)', [[TEST, dock.connector, 1500, 800]]));
    const there = await waitFor(() => docks.desktop.itemFor(TEST)?.icon, 3000);
    await sleep(500);
    await test._shot('sound-desktop');
    check('and so does an app on the desktop', kinds(there) === 'badge,sound', kinds(there));
    await mouse.click(badges(there)[1]);
    check('where a click on the loudspeaker mutes it too', await waitFor(() => sounds.stateOf([app]) === 'silent', 3000));
    s.reset('desktop-items');
    await sleep(300);

    // ---- Paused, and over ----
    const {works} = sounds._pipewire;
    GLib.spawn_command_line_async('sh -c "for l in $(pw-link -I -l | grep -o \'^ *[0-9]*  *|->  *[0-9]*\' | grep -o \'^ *[0-9]*\'); do pw-link -d $l; done"');
    const paused = await waitFor(() => sounds.stateOf([app]) === null, 6000);
    check('what is open but isn\'t heard, as on pause, has no loudspeaker', works && paused === true && sounds._sounds.size === 2, `${works} ${paused} ${sounds._sounds.size}`);
    act('quiet');
    const over = await waitFor(() => !sounds._sounds.size && !sounds._pipewire.works, 5000);
    check('with no sound open, nothing is followed any more', over, `${sounds._sounds.size}`);
}
