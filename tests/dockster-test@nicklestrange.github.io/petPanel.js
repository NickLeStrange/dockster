// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "pet-panel" (extension.js): what a click on the cat's button opens.

import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const KEY = 'show-pet', BLUR = 'blur-my-shell@aunetx';
const all = actor => [actor, ...actor.get_children().flatMap(all)];

export async function petPanelChecks(test, dock, {sleep, waitFor}) {
    const {pets} = dock.docks, {mind} = pets, s = dock.settings, m = dock.monitor;
    const check = (...args) => test._check(...args), mouse = hand(sleep), keys = typist(sleep);
    const widget = () => dock.widgetFor(KEY), bubble = () => widget().bubble, need = i => bubble().needs[i];
    const right = a => a.get_transformed_position()[0] + a.get_transformed_size()[0];
    const fits = () => {
        const [x, y] = bubble().actor.get_transformed_position(), [w, h] = bubble().actor.get_transformed_size();
        return x >= m.x && y >= m.y && x + w <= m.x + m.width + 1 && y + h <= m.y + m.height + 1 &&
            !all(bubble().box).some(a => a.mapped && right(a) > right(bubble().box) + 1);
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    St.Settings.get().uninhibit_animations(); // (GNOME has none without a graphics card)
    Main.overview.hide();
    s.set_string('pet-name', 'Miso');
    s.set_string('pet-coat', 'calico');
    s.set_boolean(KEY, true);
    await sleep(900);
    const well = {energy: 0.9, fun: 0.9, love: 0.8, food: 0.8, water: 0.4, relief: 0.9, _passing: null};
    Object.assign(mind, well, {supplies: {food: 1, water: 3, litter: 1}});
    pets.care.sync();

    await mouse.click(widget());
    await sleep(700);
    check('a click opens it, with the name and the mood', bubble()?.isOpen && bubble().title.text === 'Miso' && bubble().mood.text === 'Content', bubble()?.mood.text);
    await test._shot('pet-panel');
    check('it fits on the screen, with nothing cut off', fits());
    const words = () => bubble().needs.map(({word}) => word.text).join();
    check('it says how each need is', words() === 'Very happy,Wide awake,Not hungry,A little thirsty,Used', words());
    const wide = i => need(i).bar.level;
    check('with a bar as long as that', Math.abs(wide(1) - mind.energy) < 0.03 && Math.abs(wide(3) - mind.water) < 0.03, [wide(1), wide(3)]);
    check('only what needs it can be filled or cleaned', need(2).tend.reactive && !need(3).tend.reactive && need(4).tend.reactive);
    check('every button has a name', all(bubble().box).filter(a => a.can_focus && a.mapped && a instanceof St.Button).every(a => a.accessible_name));
    const shown = new Set();
    for (let i = 0; i < 12; i++) {
        shown.add(bubble()._picture.content);
        await sleep(150);
    }
    check('its picture moves', shown.size > 1, shown.size);
    await mouse.click(need(2).tend);
    await mouse.click(need(4).tend);
    await sleep(200);
    check('a click fills the bowl, and cleans the box', mind.supplies.food === 3 && mind.supplies.litter === 0 && !need(2).tend.reactive && !need(4).tend.reactive && need(4).word.text === 'Clean', mind.supplies);
    Object.assign(mind, {food: 0.1, love: 0.05, fun: 0.1});
    await waitFor(() => need(2).word.text === 'Very hungry', 3000);
    check('it keeps up with the cat', need(2).word.text === 'Very hungry' && need(0).word.text === 'Sad' && bubble().mood.text === 'Hangry!', [words(), bubble().mood.text]);
    await test._shot('pet-panel-hangry');
    Object.assign(mind, well);
    const turn = key => bubble().switches.get(key);
    await mouse.click(turn('pet-box'));
    await sleep(200);
    check('a switch takes the box away', !s.get_boolean('pet-box') && !pets.care.has('box') && !turn('pet-box').child.state);
    s.set_boolean('pet-box', true);
    check('and follows the settings', turn('pet-box').child.state && pets.care.has('box'));
    await mouse.click(turn('pet-needs'));
    await sleep(300);
    check('one that needs nothing shows nothing of that', !need(2).row.visible && !need(4).row.visible && need(0).row.visible && fits());
    s.set_boolean('pet-needs', true);
    await sleep(200);
    await mouse.click(bubble().bedButton);
    await sleep(300);
    check('it can be sent to bed', pets.isInBed && !pets.pet && bubble().isOpen && bubble().mood.text === 'In bed' && !bubble().bedButton.visible && bubble().callButton.accessible_name === 'Get Up', bubble().mood.text);
    await test._shot('pet-panel-bed');
    await mouse.click(bubble().callButton);
    await sleep(500);
    check('and got up again, and the fly-out closes', !pets.isInBed && pets.pet && !bubble().isOpen && !bubble()._timerId);
    await waitFor(() => pets.pet.on, 4000);
    await mouse.click(widget());
    await sleep(400);
    await mouse.click(bubble().callButton);
    check('it comes when it is called', pets.pet.doing === 'come', pets.pet.doing);
    await sleep(400);
    await mouse.click(widget());
    await sleep(400);
    await keys.press(0xff1b);
    await sleep(500);
    check('Escape closes it, and nothing runs on', !bubble().isOpen && !bubble()._timerId && pets._listeners.size === 1, pets._listeners.size);
    if (Main.extensionManager.lookup(BLUR)) {
        Main.extensionManager.enableExtension(BLUR);
        s.set_int('panels-transparency', 40);
        await sleep(2000);
        await mouse.click(widget());
        const blurred = await waitFor(() => bubble().skin?.blurred, 4000);
        await test._shot('pet-panel-blurred');
        check('it takes on the look of Blur my Shell', blurred, bubble().skin?.style_class);
        bubble().close(false);
        Main.extensionManager.disableExtension(BLUR);
        s.reset('panels-transparency');
        await sleep(500);
    }
    for (const side of ['left', 'top']) {
        s.set_string('position', side);
        await sleep(900);
        await mouse.click(widget());
        await sleep(600);
        check(`it fits with the dock at the ${side}`, bubble().isOpen && fits());
        await keys.press(0xff1b);
        await sleep(300);
    }
    s.set_string('position', 'bottom');
    await sleep(600);
    await mouse.click(widget());
    await sleep(300);
    const gone = bubble();
    s.set_boolean(KEY, false);
    await sleep(400);
    check('it goes with its button', !gone._timerId && !gone._unlisten && !dock.widgetFor(KEY));
}
