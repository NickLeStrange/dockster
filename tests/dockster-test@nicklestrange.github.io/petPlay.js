// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "pet-play" (extension.js): the cat's toys and its tree, and what it scratches.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

export async function petPlayChecks(test, dock, win, {sleep, waitFor}) {
    const {docks} = dock, {pets} = docks, s = dock.settings, m = dock.monitor, {mind} = pets;
    const check = (...args) => test._check(...args), mouse = hand(sleep), away = () => mouse.move(m.x + 1500, m.y + 40);
    const cat = () => pets.pet, widget = () => dock.widgetFor('show-pet'), near = (a, b, by = 3) => Math.abs(a - b) <= by;
    const where = () => cat() && [Math.round(cat().x), Math.round(cat().y), cat().doing, cat()._shown.move];
    const settled = () => waitFor(() => cat()?.on && !['fall', 'leap', 'dive', 'climb'].includes(cat()._step.kind), 5000);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    St.Settings.get().uninhibit_animations(); // (GNOME has none without a graphics card)
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 3000);
    s.set_boolean('pet-box', false); // (petBox.js)
    s.set_boolean('show-pet', true);
    await away();
    await settled();

    // ---- Its toys ----
    const rested = {energy: 0.9, fun: 0.9, love: 0.9, food: 0.9, water: 0.9, relief: 0.9, _passing: null};
    const quick = async (done, seconds) => { // time goes faster
        for (let i = 0; i < seconds * 20 && !done(); i++) {
            cat()._live(0.05);
            for (const toy of pets.toys?.all ?? []) {
                if (toy.isMoving)
                    pets.toys._move(toy, 0.05);
            }
            if (i % 4 === 0)
                await sleep(5);
        }
        return done();
    };
    const calm = () => {
        Object.assign(mind, rested);
        cat().follow('drop');
        return settled();
    };
    const {toys} = pets, [yarn, mouseToy] = toys.all, still = () => toys.all.every(toy => !toy.isMoving);
    const floor = () => pets.surfacesAt(cat().x, cat().y).filter(one => !one.rect && !one.part).sort((a, b) => b.y - a.y)[0].y;
    win.move_resize_frame(false, m.x + 500, m.y + 150, 600, 420);
    mind._random = () => 0.99; // it doesn't feel like it
    await waitFor(still, 8000);
    check('a ball and a mouse fall in, and lie still', yarn.actor.mapped && mouseToy.actor.mapped && still(), [yarn.x, yarn.y, mouseToy.x, mouseToy.y]);
    check('then nothing runs for them', !docks.lookClock._followers.has(yarn.actor));
    toys.push(yarn, 0, 0);
    Object.assign(yarn, {x: m.x + 200, y: floor()});
    toys._place(yarn);
    await sleep(100);
    const thrown = [yarn.actor.x + yarn.actor.width / 2, yarn.actor.y + yarn.actor.height / 2];
    await mouse.move(...thrown);
    await mouse.button('PRESSED');
    await mouse.move(thrown[0] + 20, thrown[1] - 150);
    const held = [yarn.isHeld, near(yarn.x, thrown[0] + 20)];
    mouse.device.notify_absolute_motion(GLib.get_monotonic_time(), thrown[0] + 60, thrown[1] - 190);
    await sleep(16);
    mouse.device.notify_absolute_motion(GLib.get_monotonic_time(), thrown[0] + 100, thrown[1] - 230);
    await sleep(16);
    mouse.device.notify_button(GLib.get_monotonic_time(), Clutter.BUTTON_PRIMARY, Clutter.ButtonState.RELEASED);
    await sleep(60);
    const flies = [yarn.isMoving, yarn.vx > 0];
    let furthest = 0;
    await waitFor(() => (furthest = Math.max(furthest, yarn.x)) && still(), 12000);
    await away();
    check('a toy can be picked up and thrown', held.every(Boolean) && flies.every(Boolean) && furthest > thrown[0] + 110 && still(), [held, flies, furthest, thrown]);
    await calm();
    mind._random = () => 0;
    const before = yarn.x;
    cat().thrown = yarn;
    cat().follow('play');
    await quick(() => cat()._shown.move === 'batup', 60);
    const far = Math.abs(cat().x - yarn.x);
    check('the cat runs up to it', cat()._shown.move === 'batup' && far < 52, [where(), yarn.x, yarn.y]);
    await sleep(350);
    await test._shot('pet-plays');
    await quick(() => yarn.x !== before, 5);
    check('and bats it away', yarn.x !== before && cat()._shown.move === 'bat', [before, yarn.x, where()]);
    await quick(() => cat().doing !== 'play', 60);
    check('it had fun, and comes to an end', cat().doing !== 'play' && mind.fun > 0.9, [where(), mind.fun]);
    await waitFor(still, 9000);
    Object.assign(mouseToy, {x: m.x + 800, y: m.y + 120});
    toys.push(mouseToy, 0, 0);
    await waitFor(still, 9000);
    check('a toy can lie on a window', near(mouseToy.y, m.y + 150), mouseToy.y);
    win.move_resize_frame(false, m.x + 100, m.y + 200, 400, 300);
    await sleep(700);
    await waitFor(still, 9000);
    check('and falls when that goes', mouseToy.y > m.y + 500, mouseToy.y);

    // ---- Two more ways to play ----
    const sounds = [], player = global.display.get_sound_player(), say = pets.voice._play;
    pets.voice._play = function (sound, ...more) {
        sounds.push(sound);
        say.call(this, sound, ...more);
    };
    const spent = () => (pets.voice._last.clear(), sounds.splice(0));
    win.move_resize_frame(false, m.x + 1000, m.y + 150, 600, 420);
    await sleep(400);
    const plays = async (plan, toy) => {
        for (let i = 0; i < 6; i++) {
            await waitFor(still, 9000);
            await calm();
            cat().thrown = toy;
            cat().follow(plan);
            if (await quick(() => cat().toy === toy, 60))
                return true;
        }
        return false;
    };
    check('it gets onto a toy, over on its back with it', await plays('wrestle', yarn) && cat()._shown.move === 'hug yarn' && !yarn.actor.visible, where());
    await quick(() => cat()._shown.move === 'kick yarn', 10);
    await sleep(300);
    await test._shot('pet-kicks');
    await quick(() => !cat().toy, 30);
    check('kicks it, and lets go of it', !cat().toy && yarn.actor.visible && !yarn.isHeld && Math.abs(yarn.x - cat().x) < 120, [where(), yarn.x]);
    check('it picks up a toy', await plays('bring', mouseToy) && cat()._shown.move === 'pick mouse', where());
    await quick(() => cat()._shown.move === 'carry mouse', 10);
    const carriedFrom = cat().x;
    await quick(() => Math.abs(cat().x - carriedFrom) > 60, 10);
    await sleep(200);
    await test._shot('pet-brings');
    spent();
    await quick(() => cat()._shown.move === 'meow', 90);
    const [pointerX] = global.get_pointer(), end = Math.min(cat().on.right, Math.max(cat().on.left, pointerX));
    check('brings it to the pointer, and says so', !cat().toy && Math.abs(mouseToy.x - end) < 100 && sounds.includes('meow'), [where(), mouseToy.x, end, sounds]);
    check('picked up, it lets go of what it has', await plays('bring', mouseToy) && (cat()._take(), !cat().toy && mouseToy.actor.visible && !mouseToy.isHeld));
    cat()._letGo();

    // ---- Apps on the dock ----
    await calm();
    const jiggled = [], {jiggle} = pets;
    pets.jiggle = one => {
        jiggled.push(one.icon);
        jiggle.call(pets, one);
    };
    check('it knows the apps on the dock', pets.icons.length > 0 && pets.icons.every(({x}) => x > dock.placement.shownRect().x), pets.icons.length);
    for (let i = 0; i < 6 && !jiggled.length; i++) {
        cat().follow('icons');
        await quick(() => jiggled.length, 90);
    }
    await sleep(120);
    const uiOrder = Main.layoutManager.uiGroup.get_children();
    check('it taps one, which jiggles', jiggled.length > 0 && jiggled[0].motion.running && cat().on?.isDock, [where(), jiggled.length]);
    check('with its paw before the dock', uiOrder.indexOf(pets._layer) > uiOrder.indexOf(dock) && cat().actor.y + cat().actor.height <= dock.placement.shownRect().y + 6, [cat().actor.y + cat().actor.height, dock.placement.shownRect().y]);
    await test._shot('pet-taps');
    await quick(() => cat().doing !== 'icons', 90);
    await calm();
    const nowOrder = Main.layoutManager.uiGroup.get_children();
    check('and then it is under the dock again', nowOrder.indexOf(pets._layer) < nowOrder.indexOf(dock));

    // ---- Curiosity ----
    const {sort_windows_by_stacking: sorted} = global.display, {on: windowsOn} = pets._watch, frames = [[300, 560, 420, 380], [900, 430, 380, 300], [760, 620, 300, 330]];
    global.display.sort_windows_by_stacking = list => list;
    const made = frames.map(([x, y, width, height], i) => ({get_id: () => 9000 + i, get_frame_rect: () => ({x: m.x + x, y: m.y + y, width, height})}));
    pets._watch.on = () => made.slice(0, 2);
    pets.forget();
    await calm();
    cat().follow('sit');
    cat().look();
    pets._watch.on = () => made;
    pets.forget();
    mind._random = () => 0;
    spent();
    cat().look();
    check('a new window makes it curious', cat().doing === 'explore', where());
    const been = new Set();
    for (let i = 0; i < 12 && been.size < 3; i++) {
        await quick(() => (cat().on?.rect && been.add(cat().on.rect.id), been.size === 3 || cat().doing !== 'explore'), 200);
        if (cat().doing !== 'explore')
            cat().follow('explore');
    }
    check('it goes to see all of them', been.size === 3, [[...been], where()]);
    check('with a trill', sounds.includes('trill'), sounds);
    await quick(() => cat()._shown.move === 'snoop', 60);
    await test._shot('pet-snoops');
    global.display.sort_windows_by_stacking = sorted;
    delete global.display.sort_windows_by_stacking;
    pets._watch.on = windowsOn;
    delete pets._watch.on;
    pets.forget();

    // ---- Its voice ----
    await calm();
    spent();
    mind.patience = 1;
    cat()._stroke(cat().x);
    cat()._stroke(cat().x);
    check('petted, it purrs; once at a time', sounds.join() === 'purr', sounds);
    pets.voice.hush();
    spent();
    s.set_boolean('pet-sounds', false);
    const {play_from_file: plain} = player, files = [];
    player.play_from_file = file => files.push(file.get_basename());
    pets.voice.say('mew', true);
    s.set_boolean('pet-sounds', true);
    pets.voice.say('mew', true);
    check('its sounds can be switched off', files.join() === 'mew.ogg', files);
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
    desktop.set_boolean('show-banners', false);
    spent();
    files.length = 0;
    pets.voice.say('plead');
    const quiet = files.length;
    desktop.set_boolean('show-banners', true);
    pets.voice.say('plead');
    pets.voice.say('plead');
    check('it doesn’t speak up while notifications are off, and doesn’t go on about it', quiet === 0 && files.join() === 'plead.ogg', [quiet, files]);
    player.play_from_file = plain;
    delete player.play_from_file;
    delete pets.voice._play;
    delete pets.jiggle;
    mind._random = () => 0.99;

    // ---- Its tree ----
    const {care} = pets, tree = () => care._things.tree;
    win.move_resize_frame(false, m.x + 500, m.y + 150, 600, 420);
    await sleep(400);
    await calm();
    check('a cat tree stands behind the windows', tree().actor.mapped && tree().actor.get_parent() === care._back);
    check('hidden behind something, it isn’t something to stand on', !care.perches.length);
    const climbTree = async part => {
        cat()._plan = null;
        cat().follow('perch');
        return quick(() => cat().on?.part === part && cat()._shown.move === 'sit', 60);
    };
    let isUp = false;
    for (let i = 0; i < 8 && !isUp; i++)
        isUp = await climbTree('top');
    check('it gets up to the top', isUp, [where(), cat().on]);
    check('with the tree in front of the windows', tree().actor.get_parent() === pets._layer &&
        pets._layer.get_children().indexOf(tree().actor) < pets._layer.get_children().indexOf(cat().actor));
    cat().follow('sit');
    await sleep(600);
    await test._shot('pet-on-tree');
    check('and it stays in front while the cat is on it', tree().actor.get_parent() === pets._layer && cat().on?.part === 'top', where());
    cat().follow('down');
    await quick(() => !cat().on?.part && cat()._shown.move === 'sit', 30);
    await calm();
    check('down again, it goes back', !cat().on.part && tree().actor.get_parent() === care._back, where());
    Object.assign(cat(), {x: tree().x + 14, y: tree().y - 170});
    cat()._isHeld = true;
    cat()._letGo();
    await settled();
    check('dropped over its tree, it lands on that', cat().on?.part === 'top', where());
    const treeAt = tree().x;
    await mouse.move(tree().x - 38, tree().y - 6);
    await mouse.button('PRESSED');
    await mouse.move(tree().x - 238, tree().y - 6);
    await mouse.button('RELEASED');
    await away();
    await settled();
    check('drag the tree away, and the cat falls down', tree().x < treeAt - 100 && !cat().on.part && tree().actor.get_parent() === care._back, [treeAt, tree().x, where()]);
    await calm();
    await mouse.move(tree().x - 38, tree().y - 6);
    await mouse.button('PRESSED');
    await mouse.button('RELEASED');
    await away();
    check('a click on the tree sends the cat there', cat().doing === 'perch', where());
    await calm();
    mind.energy = 0.05;
    let sleeps = false;
    for (let i = 0; i < 10 && !sleeps; i++) {
        cat().follow('sleep');
        await quick(() => cat().isAsleep, 60);
        sleeps = cat().on?.part === 'top';
    }
    check('it sleeps up there', sleeps && cat().isAsleep, where());
    await sleep(700);
    await test._shot('pet-sleeps-on-tree');

    s.set_value('pet-places', new GLib.Variant('a{sd}', {tree: (dock.placement.shownRect().x + 20 - m.x) / m.width}));
    pets.forget();
    care.place();
    check('on the dock’s end all of it is on the dock', tree().actor.x >= dock.placement.shownRect().x - 1 && tree().y < floor() - 20,
        [tree().actor.x, dock.placement.shownRect().x]);
    s.set_value('pet-places', new GLib.Variant('a{sd}', {}));

    // ---- Scratching ----
    const scratches = async (move, wanted) => {
        for (let i = 0; i < 12; i++) {
            cat().follow('scratch');
            await quick(() => cat()._shown.move === move || cat().doing !== 'scratch', 60);
            if (cat()._shown.move === move && wanted())
                return true;
            await calm();
        }
        return false;
    };
    await calm();
    check('it scratches its post', await scratches('scratch', () => tree().actor.get_parent() === pets._layer), where());
    await sleep(500);
    await test._shot('pet-post');
    s.set_boolean('pet-tree', false);
    await sleep(100);
    check('the tree can be switched off', !care._back && !pets.care.has('tree') && pets.care.has('food'));
    await calm();
    const {x: dockX, y: dockY} = dock.placement.shownRect(), edge = dockX + 260; // it is on the dock, beside the window
    win.move_resize_frame(false, edge, m.y + 300, 560, dockY - 12 - m.y - 300);
    await sleep(500);
    pets.forget();
    Object.assign(cat(), {x: dockX + 60, y: dockY - 60});
    await calm();
    check('it scratches the side of a window', await scratches('scratch', () => near(cat().x, edge - 24, 4)), [where(), edge, (r => [r.x, r.y, r.width, r.height])(win.get_frame_rect()), dockX, dockY, pets.surfacesAt(cat().x, cat().y).map(o => [o.y, o.left, o.right, Boolean(o.rect)])]);
    await quick(() => cat()._signs.size > 0, 6);
    await test._shot('pet-window');
    check('and leaves marks', cat()._signs.size > 0);
    Object.assign(cat(), {x: edge + 200, y: m.y + 200});
    await calm();
    check('and the window it is on', cat().on?.rect && await scratches('claw', () => true), where());
    await sleep(500);
    await quick(() => cat()._shown.move !== 'claw', 6);
    await test._shot('pet-claws');

    // ---- Off ----
    s.set_boolean('pet-toys', false);
    await sleep(100);
    check('without toys there are none', !pets.toys && !yarn.actor && !docks.lookClock._followers.has(yarn.actor));
    s.set_boolean('pet-toys', true);
    s.set_boolean('pet-tree', true);
    St.Settings.get().inhibit_animations();
    await sleep(300);
    check('with animations off, the toys lie on the ground', pets.toys.all.every(toy => !toy.isMoving && toy.y > m.y + 200));
    St.Settings.get().uninhibit_animations();
    await sleep(100);
    s.set_boolean('show-pet', false);
    await sleep(300);
    check('switched off, all of it is gone', !pets.toys && !pets.care && !pets._layer);
    s.set_boolean('show-pet', true);
    await sleep(200);
}
