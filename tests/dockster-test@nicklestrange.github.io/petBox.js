// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "pet-box" (extension.js): the cat's cardboard box, and the ball on its tree.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

export async function petBoxChecks(test, dock, win, {sleep, waitFor}) {
    const {pets} = dock.docks, s = dock.settings, m = dock.monitor, {mind} = pets;
    const check = (...args) => test._check(...args), mouse = hand(sleep), away = () => mouse.move(m.x + 1500, m.y + 40);
    const cat = () => pets.pet, where = () => cat() && [Math.round(cat().x), Math.round(cat().y), cat().doing, cat()._shown.move];
    const settled = () => waitFor(() => cat()?.on && !['fall', 'leap', 'dive', 'climb'].includes(cat()._step.kind), 5000);
    const quick = async (done, seconds) => { // time goes faster
        for (let i = 0; i < seconds * 20 && !done(); i++) {
            cat()._live(0.05);
            if (i % 4 === 0)
                await sleep(5);
        }
        return done();
    };
    const calm = () => {
        Object.assign(mind, {energy: 0.9, fun: 0.9, love: 0.9, food: 0.9, water: 0.9, relief: 0.9, _passing: null});
        cat().follow('drop');
        return settled();
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    St.Settings.get().uninhibit_animations(); // (GNOME has none without a graphics card)
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 3000);
    win.move_resize_frame(false, m.x + 900, m.y + 100, 600, 420);
    s.set_boolean('pet-toys', false);
    s.set_boolean('show-pet', true);
    mind._random = () => 0;
    await away();
    await settled();
    const {care} = pets, box = () => care._things.box, isIn = () => care.isInBox();
    const isBehind = () => box().actor.get_parent() === care._back && !box().front.visible;

    // ---- In its box ----
    check('a cardboard box stands behind the windows', box().actor.mapped && isBehind());
    Object.assign(cat(), {x: box().x + 260});
    await calm();
    await mouse.move(box().x, box().y - 8);
    await mouse.button('PRESSED');
    await mouse.button('RELEASED');
    await away();
    check('a click on it sends the cat there', cat().doing === 'box', where());
    await quick(isIn, 60);
    const order = pets._layer.get_children(), at = actor => order.indexOf(actor);
    check('it jumps in, between the back and the front', isIn() && at(box().actor) < at(cat().actor) && at(cat().actor) < at(box().front), where());
    await quick(() => cat()._shown.move === 'sit', 5);
    await sleep(500);
    await test._shot('pet-in-box');
    cat().follow('peep');
    await quick(() => cat()._shown.index > 10, 5);
    check('it hides in there', isIn() && cat()._shown.move === 'peep' && cat().actor.height < 12 * pets.px, [where(), cat().actor.height]);
    await quick(() => cat()._shown.index > 26, 5);
    await test._shot('pet-peeps');
    cat().follow('rummage');
    await quick(() => cat()._shown.move === 'rummage', 5);
    check('and plays in there', isIn() && cat()._shown.move === 'rummage', where());
    cat().follow('sit');
    const [boxAt, catAt] = [box().x, cat().x];
    await mouse.move(box().x, box().y - 8);
    await mouse.button('PRESSED');
    await mouse.move(box().x + 150, box().y - 8);
    const rides = [box().x - boxAt, cat().x - catAt, isIn()];
    await mouse.button('RELEASED');
    await away();
    check('drag the box, and the cat rides along', rides[0] > 100 && Math.abs(rides[0] - rides[1]) < 3 && rides[2] && isIn(), [rides, where()]);
    mind.energy = 0.05;
    cat().follow('sleep');
    await quick(() => cat().isAsleep, 20);
    check('it sleeps in its box', isIn() && cat()._shown.move === 'doze', where());
    await sleep(500);
    await test._shot('pet-dozes');
    mind.energy = 0.96;
    await quick(() => !isIn() && cat()._step.kind !== 'leap', 120);
    check('and gets out when it wakes up', !isIn(), where());
    await calm();
    check('then the box is behind the windows again', isBehind(), where());
    Object.assign(cat(), {x: box().x + 20, y: box().y - 420});
    cat()._isHeld = true;
    cat()._letGo();
    await settled();
    check('dropped over the box, it lands in it', isIn(), where());
    cat().follow('stroll');
    await quick(() => !isIn() && cat()._step.kind === 'walk', 20);
    check('for anything else it first jumps out', !isIn() && Math.abs(cat().x - box().x) > 20 * pets.px, where());

    // ---- Windows over them ----
    const all = () => Object.values(care._things).map(({actor}) => actor), {uiGroup} = Main.layoutManager;
    const isBefore = () => {
        const layers = uiGroup.get_children();
        return layers.indexOf(care._back) > layers.indexOf(global.window_group) && layers.indexOf(care._back) < layers.indexOf(pets._layer) &&
            all().every(actor => actor.mapped);
    };
    /** What a click there would get. */
    const isOnTop = ({x, y}) => box().actor.contains(global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x, y - 8));
    await calm();
    win.move_resize_frame(false, m.x + 60, m.y + 200, m.width - 120, m.height - 200);
    await sleep(500);
    win.raise();
    await sleep(300);
    check('a large window that isn’t maximised doesn’t cover them', isBefore() && isOnTop(box()));
    await test._shot('pet-large-window');
    pets.isInFront = true;
    const wasInFront = uiGroup.get_children().indexOf(pets._layer) > uiGroup.get_children().indexOf(care._back) + 1;
    pets.isInFront = false;
    check('and after the cat reached over the dock, they are still behind the cat', wasInFront && isBefore());
    win.maximize();
    await waitFor(() => win.is_maximized(), 4000);
    await sleep(500);
    check('nor does a maximised one', isBefore() && isOnTop(box()));
    await test._shot('pet-maximised');
    await mouse.move(box().x, box().y - 8);
    await mouse.button('PRESSED');
    await mouse.button('RELEASED');
    await away();
    check('and they can be clicked there', cat().doing === 'box', where());
    Main.overview.show();
    await sleep(700);
    check('in the overview they are out of the way', !care._back.mapped);
    Main.overview.hide();
    await sleep(900);
    check('and back after that', isBefore() && care._back.mapped);

    // ---- Something fills the screen ----
    const fills = async () => {
        win.make_fullscreen();
        return waitFor(() => pets.isPaused, 4000);
    };
    const back = async () => {
        win.unmake_fullscreen();
        await waitFor(() => !pets.isPaused, 4000);
        await sleep(200);
    };
    const followers = () => [cat().actor, ...pets.toys?.all.map(({actor}) => actor) ?? []].filter(actor => dock.docks.lookClock._followers.has(actor)).length;
    s.set_boolean('pet-toys', true);
    await calm();
    mind.supplies.litter = 2; // it has fumes
    care.sync();
    cat().follow('zoomies');
    const [yarn] = pets.toys.all;
    pets.toys.push(yarn, 400, -300);
    await sleep(300);
    check('all of it moves', followers() >= 2 && care._fumeId > 0, [followers(), care._fumeId]);
    await fills();
    await sleep(300);
    mind.energy = 0.3;
    const food = mind.food;
    const runs = () => [cat()._timerId, care._fumeId, care.ball._timerId, pets._moodId, followers(), pets.voice._sound ?? 0];
    check('full screen: the cat sleeps, out of sight, and nothing at all runs', cat().isAsleep && !cat().actor.mapped && !care._back.mapped && runs().every(id => !id), [where(), runs()]);
    let lived = 0;
    const {_live: live} = cat();
    cat()._live = function (...args) {
        lived++;
        live.apply(this, args);
    };
    pets.forget();
    cat().look();
    pets.call();
    await sleep(1500);
    check('and it stays so', lived === 0 && cat().isAsleep && runs().every(id => !id), [lived, where(), runs()]);
    delete cat()._live;
    cat()._pausedAt -= 300e6; // five minutes ago
    await back();
    check('after that the cat wakes up, rested and no hungrier', cat().doing === 'wake' && cat().actor.mapped && mind.energy > 0.8 && Math.abs(mind.food - food) < 0.01 && pets._moodId > 0, [where(), mind.energy, food, mind.food]);
    await quick(() => cat().doing !== 'wake', 20);
    check('and goes on', cat().doing !== 'wake' && Boolean(cat()._timerId || cat()._isFollowing), where());
    s.set_boolean('pet-toys', false);
    win.unmaximize();
    await sleep(500);
    check('and they stay in front', isBefore());
    win.move_resize_frame(false, m.x + 900, m.y + 100, 600, 420);

    // ---- The ball on its tree ----
    await calm();
    const {ball} = care, tree = () => care._things.tree;
    check('a ball hangs from the tree', ball.actor.mapped && ball.actor.get_parent() === tree().actor && !ball._timerId);
    const seen = new Set();
    let furthest = 0, hits = 0;
    const {knock} = ball;
    ball.knock = speed => {
        hits++;
        knock.call(ball, speed);
    };
    for (let i = 0; i < 12 && !(seen.has('snoop') && seen.has('bat') && seen.has('swipe')); i++) {
        await calm();
        cat().follow('ball');
        await quick(() => {
            seen.add(cat()._shown.move);
            furthest = Math.max(furthest, Math.abs(ball._angle));
            return cat().doing !== 'ball';
        }, 90);
    }
    check('it sniffs at the ball, bats it, and jumps at it', ['snoop', 'batup', 'bat', 'swipe'].every(move => seen.has(move)) && hits > 3, [[...seen], hits]);
    check('which swings', furthest > 0.4, furthest);
    ball.knock(5);
    const [uiX] = ball.actor.get_transformed_position(), wanted = tree().x - 12 * pets.px;
    check('from where it hangs', Math.abs(uiX + ball.actor.width / 2 - wanted) <= pets.px, [uiX, wanted]);
    await calm();
    check('until it hangs still, and nothing runs', await waitFor(() => !ball._timerId, 9000) && ball._angle === 0);
    ball.knock(5);
    s.set_boolean('pet-tree', false);
    await sleep(100);
    check('without a tree there is no ball', !ball.actor && !ball._timerId && !pets.care.ball && pets.care.has('box'));
    s.set_boolean('pet-box', false);
    await sleep(100);
    check('the box can be switched off', !pets.care.has('box') && pets.care.has('food'));
    s.set_boolean('show-pet', false);
    await sleep(200);
    check('switched off, all of it is gone', !pets.care && !pets._layer);
}
