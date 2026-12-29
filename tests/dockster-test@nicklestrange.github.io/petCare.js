// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "pet-care" (extension.js): the cat's bowls and its litter box.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

export async function petCareChecks(test, dock, win, {sleep, waitFor}) {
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

    // ---- Its bowls and its litter box ----
    const {care} = pets, thing = kind => care._things[kind], middle = kind => {
        const {x, y, width, height} = thing(kind).actor;
        return [x + width / 2, y + height * 0.7];
    };
    const rested = {energy: 0.9, fun: 0.9, love: 0.9, food: 0.9, water: 0.9, relief: 0.9};
    const quick = async (done, seconds) => { // time goes faster
        for (let i = 0; i < seconds * 20 && !done(); i++) {
            cat()._live(0.05);
            if (i % 4 === 0)
                await sleep(5);
        }
        return done();
    };
    win.move_resize_frame(false, m.x + 500, m.y + 150, 600, 420);
    await sleep(500);
    pets._seen.clear();
    care.place();
    check('two bowls and a box stand on the ground', ['food', 'water', 'litter'].every(kind => thing(kind).actor.mapped &&
        care.spot(kind).y > m.y + m.height - 120), ['food', 'water', 'litter'].map(kind => care.spot(kind)));
    const layers = Main.layoutManager.uiGroup.get_children();
    check('in front of the windows, behind the cat', layers.indexOf(global.window_group) < layers.indexOf(care._back) && layers.indexOf(care._back) < layers.indexOf(pets._layer));
    const bowlAt = care.spot('food').x;
    await mouse.move(...middle('food'));
    await mouse.button('PRESSED');
    await mouse.move(m.x + 330, middle('food')[1]);
    await mouse.button('RELEASED');
    await sleep(200);
    check('one can be dragged along the ground', near(care.spot('food').x, m.x + 330, 12) && care.spot('food').x !== bowlAt &&
        s.get_value('pet-places').recursiveUnpack().food > 0, [bowlAt, care.spot('food')]);
    await away();
    cat()._random = mind._random = () => 0.99;
    Object.assign(mind, rested, {food: 0.2, _passing: null});
    mind.supplies.food = 2;
    care.sync();
    check('hungry, and its button says so', mind.mood === 'hungry' && (pets.tell(), widget().labelText.endsWith('Hungry')), widget().labelText);
    cat().follow('eat');
    await quick(() => cat()._shown.move === 'eat', 60);
    const eatsAt = [...where(), care.spot('food').x];
    check('it goes and eats from its bowl, which is in front of it', cat()._shown.move === 'eat' && near(Math.abs(cat().x - care.spot('food').x), 44, 4) &&
        thing('food').actor.get_parent() === pets._layer, eatsAt);
    await sleep(500);
    await test._shot('pet-eats');
    await quick(() => mind.supplies.food < 2, 20);
    check('then there is less in it', mind.supplies.food === 1 && mind.food > 0.7, mind.state);
    cat().follow('sit');
    check('and the bowl is behind the cat again', thing('food').actor.get_parent() === care._back);
    Object.assign(mind, rested, {relief: 0.1, _passing: null});
    cat().follow('toilet');
    await quick(() => cat()._shown.move === 'stepin', 60);
    await quick(() => cat()._step.passed > 0.6, 5);
    check('it steps in, over the rim', cat()._shown.move === 'stepin' && thing('litter').front.visible, where());
    await sleep(150);
    await test._shot('pet-steps-in');
    await quick(() => cat()._shown.move === 'dig', 60);
    check('it gets into its litter box, and digs', cat()._shown.move === 'dig' && Math.abs(cat().x - care.spot('litter').x) < 50 && cat().y < care.spot('litter').y,
        [where(), care.spot('litter')]);
    await sleep(500);
    await test._shot('pet-digs');
    check('a clean box has no fumes', !thing('litter').fumes.visible && !care._fumeId);
    let isThere = true;
    const {front} = thing('litter'), order = () => pets._layer.get_children();
    const isBetween = () => front.visible && order().indexOf(thing('litter').actor) < order().indexOf(cat().actor) &&
        order().indexOf(cat().actor) < order().indexOf(front);
    check('it is in there: the box behind it, and its front before it', isBetween() && near(front.x, thing('litter').actor.x, 1) &&
        near(front.y, thing('litter').actor.y, 1), order().map(String));
    check('a toy before the box stays before it', order().indexOf(pets.toys.all[0].actor) > order().indexOf(front));
    await quick(() => cat()._shown.move === 'squat', 30);
    await sleep(900);
    await test._shot('pet-squats');
    await quick(() => mind.supplies.litter > 0, 30);
    check('it went', mind.supplies.litter === 1 && mind.relief > 0.99, mind.state);
    const [poop] = thing('litter').poops;
    check('there it is', poop.covered === 0 && thing('litter').fumes.visible, poop);
    check('and out again', await quick(() => cat()._shown.move === 'stepout', 30), where());
    await quick(() => cat()._shown.move === 'cover', 30);
    const boxX = care.spot('litter').x;
    check('it gets out, turns round and covers that with a paw', cat()._shown.move === 'cover' && near(Math.abs(cat().x - boxX), 70) &&
        cat().faces === Math.sign(boxX - cat().x) && near(cat().y, care.spot('litter').y) && isBetween(), [where(), boxX, cat().faces]);
    await sleep(600);
    await test._shot('pet-covers');
    await quick(() => poop.covered === 1, 30);
    check('until nothing of it can be seen', poop.covered === 1);
    await quick(() => cat().doing !== 'toilet', 30);
    await settled();
    cat().follow('sit');
    await away();
    const {fumes} = thing('litter'), frames = new Set();
    for (let i = 0; i < 12; i++) {
        frames.add(fumes.content);
        await sleep(100);
    }
    check('then the front of the box goes with the box', !front.visible && order().indexOf(pets.toys.all[0].actor) < order().indexOf(cat().actor) && thing('litter').actor.get_parent() === care._back);
    check('and now it has fumes, that move', fumes.visible && fumes.mapped && frames.size > 3, frames.size);
    mind.supplies.litter = 3;
    care.sync();
    await test._shot('pet-fumes');
    Object.assign(mind, rested, {relief: 0.1, _passing: null});
    check('it doesn’t want a dirty box', mind.mood === 'desperate' && mind.missing === 'litter');
    cat().follow('ask');
    await quick(() => cat()._shown.move === 'ask', 60);
    check('it asks for a clean one', cat()._shown.move === 'ask', where());
    cat().follow('sit');
    await mouse.move(...middle('litter'));
    await mouse.button('PRESSED');
    await mouse.button('RELEASED');
    await sleep(300);
    check('a click cleans it, the fumes go, and the cat goes in', mind.supplies.litter === 0 && !fumes.visible && !care._fumeId && cat().doing === 'toilet',
        [mind.supplies, where()]);
    cat().follow('drop');
    await settled();
    // ---- Where there is little room ----
    const useBox = async () => {
        Object.assign(mind, rested, {relief: 0.1, _passing: null});
        mind.supplies.litter = 0;
        pets._seen.clear();
        care.sync();
        cat().follow('drop');
        await settled();
        cat().follow('toilet');
        await quick(() => mind.supplies.litter > 0, 90);
        return mind.supplies.litter === 1;
    };
    const {x: dockLeft} = dock.placement.shownRect(), places = value => s.set_value('pet-places', new GLib.Variant('a{sd}', value));
    places({litter: (dockLeft - 30 - m.x) / m.width});
    pets._seen.clear();
    care.place();
    check('the box is beside the dock, not half behind it', care.spot('litter').y > m.y + m.height - 20 &&
        thing('litter').actor.x + thing('litter').actor.width <= dockLeft + 2, [dockLeft, thing('litter').actor.x, thing('litter').actor.width]);
    check('and the cat gets in there', await useBox(), where());
    places({litter: 0.5});
    check('and when it stands on the dock', await useBox() && care.spot('litter').y < m.y + m.height - 40, [where(), care.spot('litter')]);
    s.set_int('pet-size', 3);
    places({});
    check('and as large as can be', await useBox(), [where(), care.spot('litter')]);
    s.set_int('pet-size', 2);
    s.set_boolean('taskbar', true);
    await sleep(700);
    check('and with a dock from side to side', await useBox(), [where(), care.spot('litter')]);
    s.set_boolean('taskbar', false);
    await sleep(700);
    cat().follow('drop');
    await settled();
    mind.supplies.water = 0;
    care.sync();
    care.tend('water');
    check('a bowl can be filled', mind.supplies.water === 3);
    await away();
    thing('litter').front.connect('destroy', () => (isThere = false));
    s.set_boolean('pet-needs', false);
    await sleep(100);
    check('without needs there are none', !isThere && !pets.care.has('food') && !mind.hasNeeds && mind.mood !== 'desperate' && cat().on);
    s.set_boolean('pet-needs', true);
    await sleep(100);
    check('and they come back', pets.care?._back.mapped);
    Object.assign(mind, rested);
}
