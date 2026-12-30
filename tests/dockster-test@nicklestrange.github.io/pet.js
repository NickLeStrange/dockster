// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "pet" (extension.js): the cat on the screen.

import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const KEY = 'show-pet';

export async function petChecks(test, dock, win, {sleep, waitFor}) {
    const {docks} = dock, {pets} = docks, s = dock.settings, m = dock.monitor, {mind} = pets;
    const check = (...args) => test._check(...args), mouse = hand(sleep), away = () => mouse.move(m.x + 1500, m.y + 40);
    const cat = () => pets.pet, widget = () => dock.widgetFor(KEY), near = (a, b, by = 3) => Math.abs(a - b) <= by;
    const where = () => cat() && [Math.round(cat().x), Math.round(cat().y), cat().doing, cat()._shown.move];
    const settled = () => waitFor(() => cat()?.on && !cat().isHeld && !['fall', 'leap', 'dive', 'climb'].includes(cat()._step.kind), 5000);
    const body = () => {
        const {x, y, width, height} = cat().actor;
        return {x, y, width, height};
    };
    /** Back and forth over it. */
    const stroke = async times => {
        for (let i = 0; i < times; i++) {
            const {x, y, width, height} = body();
            await mouse.move(x + width * (i % 2 ? 0.75 : 0.35), y + height * 0.6);
            await sleep(60);
        }
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    St.Settings.get().uninhibit_animations(); // (GNOME has none without a graphics card)
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 3000);
    check('off, there is no cat', !pets.pet && !widget());
    s.set_boolean('pet-box', false); // (petBox.js)
    s.set_boolean(KEY, true);
    await sleep(600);
    await away();

    // ---- It is there ----
    await settled();
    check('switched on, it drops in and lands', cat()?.on && near(cat().y, cat().on.y), where());
    check('its button says how it feels', widget().labelText === 'Your cat: Playful', widget().labelText);
    s.set_string('pet-name', 'Miso');
    check('by its name', widget().labelText === 'Miso: Playful' && widget().accessible_name === 'Miso: Playful', widget().labelText);
    cat().follow('sit');
    await sleep(60);
    check('it gets into that bit by bit, frame by frame', cat()._blend && cat()._isFollowing, where());
    await sleep(500);
    await test._shot('pet-sits');
    const box = body();
    check('no larger to the pointer than it looks', box.width < 45 * 2 && box.height < 45 * 2, box);
    check('while it sits only a timer runs', cat()._timerId && !docks.lookClock._followers.has(cat().actor));
    const behind = global.stage.get_actor_at_pos(1, box.x - 20, box.y + 10);
    check('beside it a click goes to what is behind', behind !== cat().actor && !cat().actor.contains(behind), String(behind));

    // ---- It walks, and gets onto things ----
    const from = cat().x;
    cat().follow('stroll');
    await waitFor(() => cat().doing !== 'stroll' || Math.abs(cat().x - from) > 20, 8000);
    check('it walks', Math.abs(cat().x - from) > 5, [from, where()]);
    win.move_resize_frame(false, m.x + 300, m.y + 500, 600, 420);
    await sleep(400);
    pets._seen.clear();
    const top = pets.surfacesAt(cat().x, cat().y).find(one => one.rect);
    check('it knows the window', top?.y === m.y + 500 && top.left === m.x + 300, top);
    cat().x = m.x + 240;
    cat().y = m.y + m.height - 200;
    cat().follow('drop');
    await settled();
    cat().follow('explore');
    await waitFor(() => cat()._step.kind === 'climb', 9000);
    await sleep(700);
    await test._shot('pet-climbs');
    await waitFor(() => cat().on?.rect && cat()._step.kind === 'stay', 20000);
    check('it climbs the side of a window, and sits on top', near(cat().y, m.y + 500), where());
    await sleep(300);
    await test._shot('pet-on-window');

    // ---- Down again: it measures, thinks twice, slides, and jumps ----
    const seen = [], high = cat().y;
    let [least, most] = [high, high];
    cat().follow('down');
    await waitFor(() => {
        const {move} = cat()._shown;
        if (seen.at(-1) !== move)
            seen.push(move);
        [least, most] = [Math.min(least, cat().y), Math.max(most, cat().y)];
        return seen.includes('land');
    }, 25000);
    const order = seen.join().replace(/^walk,/, '');
    check('down from a window: it measures, thinks twice, slides, and jumps', order === 'measure,hesitate,measure,slide,dive,land', seen);
    check('never higher than it was', least === high && most > high + 200, [least, most, high]);
    await settled();
    check('and lands on what is below', cat().on && !cat().on.rect && near(cat().y, cat().on.y), where());
    cat().x = m.x + 330;
    cat().y = m.y + 480;
    cat().follow('drop');
    await settled();
    cat().follow('down');
    await waitFor(() => cat()._shown.move === 'slide', 15000);
    await sleep(500);
    await test._shot('pet-slides');
    await waitFor(() => cat()._step.kind === 'dive', 3000);
    await sleep(380);
    await test._shot('pet-jumps');
    await settled();

    // ---- Parkour ----
    const kicks = new Set();
    cat().x = m.x + 200;
    cat().y = m.y + m.height - 200;
    cat().follow('drop');
    await settled();
    const ground = cat().y;
    cat().follow('zoomies');
    await waitFor(() => {
        const {kind, fromX} = cat()._step;
        if (kind === 'kick')
            kicks.add(Math.round(fromX - m.x));
        if (cat().doing !== 'zoomies' || kicks.size < 2 && cat().x > m.x + 560) { // it went elsewhere: again
            [cat().x, cat().y] = [m.x + 200, ground];
            cat().follow('zoomies');
        }
        return kicks.has(300) && kicks.has(1);
    }, 40000);
    check('the zoomies: it kicks itself off a window and off the side of the display', kicks.has(300) && kicks.has(1), [...kicks]);
    await waitFor(() => cat()._step.kind === 'kick', 15000);
    await test._shot('pet-kicks');
    cat().follow('drop');
    await settled();
    check('and is on its feet after that', cat().on && near(cat().y, cat().on.y), where());
    cat().x = m.x + 500;
    cat().y = m.y + 480;
    cat().follow('drop');
    await settled();
    // ---- Another window comes before that ----
    Gio.Subprocess.new(['python3', '/tmp/src/tests/testapp.py', 'io.github.dockster.Front', 'In Front'], Gio.SubprocessFlags.NONE);
    const inFront = () => global.get_window_actors().map(({meta_window: w}) => w).find(w => w.title === 'In Front');
    const front = await waitFor(inFront, 9000);
    await sleep(600);
    front.move_resize_frame(false, m.x + 1000, m.y + 600, 500, 380);
    win.activate(global.get_current_time());
    await sleep(500);
    cat().x = m.x + 240;
    cat().y = m.y + m.height - 200;
    cat().follow('drop');
    await settled();
    cat().follow('explore');
    await waitFor(() => cat()._step.kind === 'climb', 9000);
    await sleep(500);
    front.move_resize_frame(false, m.x + 100, m.y + 600, 1100, 380);
    front.activate(global.get_current_time());
    await waitFor(() => cat()._step.kind !== 'climb', 1500);
    check('a window comes before the one it climbs: it lets go', ['fall', 'stay', 'once'].includes(cat()._step.kind) &&
        !near(cat().y, m.y + 500), where());
    await settled();
    await sleep(300);
    const hidden = pets.surfacesAt(cat().x, cat().y).find(one => one.rect?.id === win.get_id());
    check('it knows how far down that one shows', hidden?.y === m.y + 500 && hidden.sides.every(y => y === front.get_frame_rect().y),
        JSON.stringify([hidden, front.get_frame_rect().y]));
    await test._shot('pet-window-behind');
    front.delete(global.get_current_time());
    await waitFor(() => !inFront(), 4000);
    win.activate(global.get_current_time());
    await sleep(500);
    cat().x = m.x + 500;
    cat().y = m.y + 460;
    cat().follow('drop');
    await waitFor(() => cat().on?.rect, 4000);

    cat().follow('rest');
    win.move_resize_frame(false, m.x + 300, m.y + 650, 600, 270);
    await waitFor(() => near(cat().y, m.y + 650), 4000);
    check('the window goes: it drops onto what is below', near(cat().y, m.y + 650), where());
    cat().follow('rest');
    win.minimize();
    await waitFor(() => cat().on && !cat().on.rect, 4000);
    check('and to the ground if that is gone', cat().on && !cat().on.rect, where());
    s.set_boolean('pet-climbs', false);
    win.unminimize();
    await sleep(800);
    pets._seen.clear();
    check('not on windows, if that is not wanted', !pets.surfacesAt(cat().x, cat().y).some(one => one.rect));
    s.set_boolean('pet-climbs', true);
    win.minimize();
    await sleep(500);

    // ---- Its ways ----
    await settled();
    /** Its moves in a plan, with time going faster. */
    const movesOf = async plan => {
        const moves = new Set();
        cat().follow(plan);
        for (let i = 0; i < 6000 && cat().doing === plan; i++) {
            moves.add(cat()._shown.move);
            cat()._live(0.05);
            if (i % 50 === 0)
                await sleep(1);
        }
        return [...moves];
    };
    const chasing = await movesOf('chase');
    check('it chases its tail, falls over and chews it', chasing.join() === 'look,chase,flop,chew,rest', chasing);
    const washing = await movesOf('wash');
    check('it washes in at least two ways', washing.filter(move => move.startsWith('wash')).length > 1, washing);
    Object.assign(mind, {energy: 0, love: 1});
    const ways = new Set();
    for (let i = 0; i < 12 && ways.size < 3; i++) {
        Object.assign(mind, {energy: 0.6, love: 1, food: 1, water: 1, relief: 1}); // (hungry it would wake up)
        (await movesOf('sleep')).filter(move => ['curl', 'loaf', 'back'].includes(move)).forEach(move => ways.add(move));
    }
    check('it sleeps curled up, as a loaf and on its back', ways.size === 3 && mind.energy > 0.9, [...ways]);
    cat()._begin({kind: 'stay', move: 'back', seconds: 5});
    check('asleep in any of them', cat().isAsleep);
    cat()._begin({kind: 'stay', move: 'back', seconds: 60});
    [...cat()._signs].forEach(sign => sign.destroy());
    const zs = [];
    for (let i = 0; i < 80; i++) {
        zs.push(cat()._signs.size);
        await sleep(100);
    }
    check('one Z at a time over its head, again and again', Math.max(...zs) === 1 && zs.filter((n, i) => n && !zs[i - 1]).length > 1, zs.join(''));
    await test._shot('pet-sleeps');
    mind.energy = 0.8;

    // ---- The user's hand ----
    await settled();
    cat().follow('rest');
    Object.assign(mind, {love: 0.5, patience: 1});
    await stroke(8);
    check('petting: it enjoys that', cat().doing === 'enjoy' && mind.love > 0.5 && mind.mood === 'happy', [where(), mind.love]);
    check('and shows a heart', cat()._signs.size > 0);
    await test._shot('pet-enjoys');
    check('its button knows', widget().labelText === 'Miso: Happy', widget().labelText);
    mind.patience = 0.3;
    await stroke(6);
    check('too much: it flicks its tail first', cat().doing === 'warn', where());
    mind.patience = 0.01;
    mind._random = () => 0.1;
    await stroke(6);
    check('then the zoomies', cat().doing === 'zoomies' && mind.mood === 'zoomies', where());
    await sleep(500);
    await test._shot('pet-runs');
    check('running, it follows the frames of the screen', docks.lookClock._followers.has(cat().actor));
    await away();
    mind._passing = null;
    mind._random = () => 0.99;
    mind.patience = 0.01;
    cat().follow('rest');
    await stroke(6);
    check('or it is angry', mind.mood === 'angry' && ['angry', 'swat'].includes(cat().doing), where());
    await sleep(300);
    await test._shot('pet-angry');
    const swats = new Set();
    for (let i = 0; i < 40 && cat().doing !== 'zoomies'; i++) {
        await stroke(4);
        swats.add(cat()._shown.move);
    }
    check('petted on and on it swats, and then it has the zoomies after all', swats.has('swat') && cat().doing === 'zoomies', [[...swats], where()]);
    await away();
    mind._random = Math.random;
    mind._passing = null;
    mind.patience = 1;
    cat().follow('drop');
    await settled();
    cat().follow('rest');
    await sleep(600);
    const before = body(), at = [before.x + before.width / 2, before.y + before.height / 2];
    const inwards = at[0] > m.x + m.width / 2 ? -1 : 1;
    await mouse.move(...at);
    await mouse.button('PRESSED');
    for (let i = 1; i <= 10; i++)
        await mouse.move(at[0] + 20 * i * inwards, at[1] - 40 * i);
    check('it can be picked up', cat().isHeld && cat()._shown.move === 'held' && near(cat().actor.x + cat().actor.width / 2, at[0] + 200 * inwards, 30), where());
    await sleep(200);
    await test._shot('pet-held');
    await mouse.button('RELEASED');
    check('and dropped', !cat().isHeld, where());
    await settled();
    check('it lands on its feet', near(cat().y, cat().on.y), where());

    // ---- Called, and to bed ----
    [cat().x, cat().y] = [m.x + 150, m.y + m.height - 200]; // beside the dock: it has to get onto that
    cat().follow('drop');
    await settled();
    const call = async () => { // from what its button opens
        await mouse.click(widget());
        await sleep(500);
        await mouse.click(widget().bubble.callButton);
    };
    await call();
    await waitFor(() => cat().doing === 'come' && cat()._step.move === 'sit', 12000);
    check('called, it comes to the pointer', near(cat().x, global.get_pointer()[0], 40), [where(), global.get_pointer()]);
    const menu = widget().makeMenu();
    const names = menu._getMenuItems().map(item => item.label?.text);
    check('its menu calls it, and sends it to bed', names.includes('Call') && names.includes('Go to Bed'), names);
    menu.destroy();
    pets.isInBed = true;
    await sleep(200);
    check('in bed it is out of sight', !pets.pet && widget().labelText === 'Miso: In bed', widget().labelText);
    await call();
    await sleep(300);
    check('its button gets it up', cat() && !pets.isInBed);

    // ---- Out of the way ----
    await settled();
    Main.overview.show();
    await sleep(700);
    check('in the overview it is hidden, and does nothing', !cat().actor.mapped && !cat()._timerId && !docks.lookClock._followers.has(cat().actor));
    Main.overview.hide();
    await sleep(900);
    check('after that it is back', cat().actor.mapped && (cat()._timerId || cat()._isFollowing));
    win.unminimize();
    await sleep(500);
    win.make_fullscreen();
    await waitFor(() => !cat().actor.mapped, 3000);
    check('hidden while something fills the screen', !cat().actor.mapped);
    win.unmake_fullscreen();
    await waitFor(() => cat().actor.mapped, 3000);
    check('and back', cat().actor.mapped);

    // ---- Settings ----
    for (const [i, coat] of ['grey', 'tuxedo', 'siamese'].entries()) {
        s.set_string('pet-coat', coat);
        s.set_int('pet-size', [1, 3, 2][i]);
        cat().follow('sit');
        await sleep(700);
        await test._shot(`pet-${coat}`);
    }
    await settled();
    cat().follow('sit');
    await sleep(700);
    const {height} = body();
    s.set_int('pet-size', 3);
    await sleep(100);
    await settled();
    cat().follow('sit');
    await sleep(700);
    check('it can be larger', near(body().height, height * 1.5, 9), [height, body().height, where()]);
    s.set_int('pet-size', 2);
    St.Settings.get().inhibit_animations();
    await sleep(100);
    cat().follow('stroll');
    await sleep(300);
    const still = cat().x;
    await sleep(1500);
    check('with animations off it stays where it is', cat().x === still && !cat()._isFollowing && cat().on, [still, where(), cat()._isFollowing, Boolean(cat().on)]);
    St.Settings.get().uninhibit_animations();
    await sleep(100);

    // ---- Left alone it does all sorts of things, and never gets lost ----
    const done = new Set(), lost = [];
    for (let i = 0; i < 200; i++) {
        done.add(cat().doing);
        const {x, y} = cat();
        if (!(x >= m.x && x <= m.x + m.width && y >= m.y && y <= m.y + m.height))
            lost.push(where());
        for (let k = 0; k < 40; k++) // time goes faster
            cat()._live(0.05);
        await sleep(8);
    }
    check('left alone it keeps itself busy, on the screen', done.size > 3 && !lost.length, [[...done], lost]);
    s.set_boolean(KEY, false);
    await sleep(500);
    check('switched off, nothing of it is left', !pets.pet && !pets._layer && !pets._watch && !pets.care);
    check('how it was is kept', 'food' in s.get_value('pet-state').recursiveUnpack());
    s.set_boolean(KEY, true); // it is there when the test ends, and Dockster is switched off
    await sleep(300);
}
