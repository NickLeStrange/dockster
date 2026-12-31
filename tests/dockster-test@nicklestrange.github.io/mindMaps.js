// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "mindmaps" (extension.js): the widget's fly-out with all maps, maps on the desktop, their window, and the
// sticky notes in them.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {items} from './displays.js';
import {typist} from './keys.js';

const CLASS = 'io.github.nicklestrange.dockster.MindMaps', BLUR = 'blur-my-shell@aunetx', KEY = 'show-mindmaps';
const all = actor => [actor, ...actor.get_children().flatMap(all)];

export async function mindMapChecks(test, dock, win, {sleep, waitFor}) {
    const {docks} = dock, {mindMaps: maps, mindDesktop: desktop, stickyNotes: stickies} = docks, s = dock.settings, m = dock.monitor;
    const check = (...args) => test._check(...args), mouse = hand(sleep), keys = typist(sleep), away = () => mouse.move(m.x + 1000, m.y + 60);
    const widget = () => dock.widgetFor(KEY), bubble = () => widget().bubble;
    const pins = () => s.get_value('mindmaps-pinned').deepUnpack();
    const folder = `${GLib.get_user_data_dir()}/dockster/mindmaps`, path = id => `${folder}/${id}.json`;
    const kept = id => JSON.parse(new TextDecoder().decode(GLib.file_get_contents(path(id))[1]));
    const put = map => GLib.file_set_contents(path(map.id), JSON.stringify(map));
    const topic = (id, text, more = {}) => ({id, text, children: [], ...more});
    const trip = {id: 'trip', layout: 'both', changed: 2000, links: [['train', 'tent']], root: topic('r', 'Summer trip', {children: [
        topic('go', 'Getting there', {colour: '#3584e4', children: [topic('train', 'Book the train', {done: false}), topic('taxi', 'Taxi home')]}),
        topic('pack', 'Things to pack', {colour: '#2ec27e', children: [topic('tent', 'Tent'), topic('boots', 'Boots', {done: true})]}),
        topic('do', 'Things to do', {colour: '#9141ac', sign: '💡', children: [topic('boat', 'Boat to the island'), topic('walk', 'Mountain walk')]}),
        topic('call', '', {colour: '#e66100', note: 'hotel'})]})};
    const garden = {id: 'garden', layout: 'down', changed: 1000, links: [], root: topic('g', 'Garden', {children: [topic('b', 'Beds', {colour: '#2ec27e', children: [topic('h', 'Herbs')]}), topic('p', 'Pond', {colour: '#3584e4'})]})};
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('show-notes', true);
    docks.notes.items = [{id: 'hotel', title: 'Call the hotel', lines: [{kind: 'plain', text: 'Late arrival?', marks: []}], colour: 'yellow'}];
    docks.notes.changed();
    s.set_boolean(KEY, true);
    await sleep(900);
    await away();

    // ---- The fly-out ----
    check('switched on, it reads the maps there are: none yet', widget() && !maps.items.length && widget().labelText === 'Mind Maps', widget()?.labelText);
    await mouse.click(widget());
    check('with none, a click offers to make one', bubble().isOpen && bubble().newButton.mapped && !bubble().cards.length);
    await test._shot('mindmaps-none');
    put(trip);
    put(garden);
    GLib.file_set_contents(`${folder}/broken.json`, '{"root": 5}');
    await waitFor(() => bubble().cards.length === 2, 5000);
    check('maps their window made come at once, the last changed first, and a broken file is left alone',
        maps.items.map(({id}) => id).join() === 'trip,garden' && GLib.file_test(`${folder}/broken.json`, GLib.FileTest.EXISTS), maps.items.map(({id}) => id));
    check('the icon says how many', widget().labelText === 'Mind Maps (2)', widget().labelText);
    await sleep(500);
    await test._shot('mindmaps-flyout');
    const {actor} = bubble(), [x, y] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
    check('it fits on the screen', x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height, [x, y, w, h]);
    const right = a => a.get_transformed_position()[0] + a.get_transformed_size()[0];
    check('nothing cut off at the side', bubble().cards.every(card => all(card).every(a => right(a) <= right(bubble().box) + 1)));
    check('each is a button with the map’s name', bubble().cards.map(c => c.picture.accessible_name).join() === 'Summer trip,Garden');
    await mouse.click(bubble().cards[1].remove);
    check('deleted, with a way back', maps.items.length === 1 && bubble().undoButton.mapped);
    await waitFor(() => !GLib.file_test(path('garden'), GLib.FileTest.EXISTS), 3000);
    check('its file goes', !GLib.file_test(path('garden'), GLib.FileTest.EXISTS));
    await mouse.click(bubble().undoButton);
    await waitFor(() => GLib.file_test(path('garden'), GLib.FileTest.EXISTS), 3000);
    await sleep(500);
    check('and comes back', maps.items.length === 2 && kept('garden').root.text === 'Garden');

    // ---- On the desktop ----
    const card = () => bubble().cards.find(c => c.picture.accessible_name === 'Summer trip');
    await mouse.click(card().pin);
    check('pinned from there', pins().length === 1 && pins()[0][0] === 'trip' && desktop.of('trip')?.mapped && card().pin.checked, pins());
    bubble().close(false);
    win.minimize();
    await away();
    await sleep(700);
    await test._shot('mindmaps-desktop');
    const pinned = () => desktop.of('trip'), face = () => pinned().card;
    const spot = part => { // where that part of that topic is on the stage
        const {places, scale, x: fromX, y: fromY} = face()._drawn, place = places.find(p => p.topic.id === part[0]);
        const at = part[1] ? face()._painter.partsOf(face().map, place)[part[1]] : place, [left, top] = face().area.get_transformed_position();
        return [left + fromX + at.x * scale, top + fromY + at.y * scale];
    };
    const tap = async at => {
        await mouse.move(...at);
        await mouse.button('PRESSED');
        await mouse.button('RELEASED');
        await sleep(400);
    };
    const windows = () => global.display.list_all_windows().filter(window => window.get_wm_class() === CLASS);
    await tap(spot(['train', 'tick']));
    await sleep(300);
    check('a checkbox can be ticked right there', kept('trip').root.children[0].children[0].done === true && !windows().length);
    const stale = JSON.parse(JSON.stringify(maps.items.find(({id}) => id === 'trip'))), newer = kept('trip');
    newer.root.children[1].children[0].text = 'Tent and pegs';
    newer.changed = 5000;
    put(newer); // its window saves, and at once something is ticked that the dock had before
    maps.change(stale, map => (map.root.children[1].children[1].done = false));
    await waitFor(() => kept('trip').root.children[1].children[1].done === false, 3000);
    check('a tick doesn’t undo what its window has saved meanwhile', kept('trip').root.children[1].children[0].text === 'Tent and pegs');
    newer.root.children[1].children[0].text = 'Tent';
    newer.root.children[1].children[1].done = true;
    newer.changed = 6000;
    put(newer);
    await sleep(700);
    await tap(spot(['call']));
    const note = () => stickies.board?.cardOf(docks.notes.items[0]);
    check('a click on a sticky note shows it', note()?.mapped && !windows().length);
    await test._shot('mindmaps-note');
    stickies.board.close();
    await sleep(400);
    const drag = async (from, to) => {
        await mouse.move(...from);
        await mouse.button('PRESSED');
        await mouse.move(...to);
        await mouse.button('RELEASED');
        await sleep(300);
    };
    const was = pinned().box, [hx, hy] = mouse.middle(face().header);
    await drag([hx, hy], [hx + 200, hy + 90]);
    check('its top moves it', Math.abs(pinned().x - was.x - 200) < 3 && Math.abs(pinned().y - was.y - 90) < 3 && pins()[0][2] > 0, [was, pinned().box]);
    const [cx, cy] = [pinned().x + 60, pinned().y + pinned().height - 30];
    await drag([cx, cy], [cx + 50, cy - 40]);
    check('and so does the map', Math.abs(pinned().x - was.x - 250) < 3 && !windows().length, [was, pinned().box]);
    const [edgeX, edgeY] = [pinned().x + pinned().width - 1, pinned().y + pinned().height - 1], before = pinned().box;
    await drag([edgeX, edgeY], [edgeX + 120, edgeY + 80]);
    check('its corner makes it larger, and that is kept', pinned().width > before.width + 100 && pins()[0][4] === Math.round(pinned().width), pins());
    s.set_boolean('locked', true);
    const fixed = pinned().box, [lx, ly] = mouse.middle(face().header);
    await drag([lx, ly], [lx - 150, ly]);
    check('a locked dock holds it too', pinned().x === fixed.x);
    s.set_boolean('locked', false);
    s.set_boolean(KEY, false);
    await sleep(400);
    const gone = !pinned();
    s.set_boolean(KEY, true);
    await waitFor(() => pinned()?.mapped, 3000);
    check('off with the widget, and back with it where it was', gone && Math.abs(pinned().x - fixed.x) < 2 && Math.abs(pinned().width - fixed.width) < 2, pinned()?.box);

    // ---- Its window ----
    await mouse.click(face().openButton);
    await waitFor(() => windows()[0]?.get_title() === 'Summer trip', 15000);
    check('its button opens the map in the window', windows().length === 1 && windows()[0].get_title() === 'Summer trip', windows().map(o => o.get_title()));
    await sleep(1200);
    await test._shot('mindmaps-window');
    const pictures = actor => [actor, ...actor.get_children().flatMap(pictures)];
    check('the window has its own icon on the dock', pictures(dock).some(({gicon}) => gicon?.to_string().endsWith('/icons/mindmaps.svg')));
    const wasOpen = windows()[0];
    maps.open(maps.items.find(({id}) => id === 'garden'));
    await waitFor(() => wasOpen.get_title() === 'Garden', 8000);
    check('another map comes in the same window', windows().length === 1 && wasOpen.get_title() === 'Garden', wasOpen.get_title());
    maps.open('new');
    await waitFor(() => wasOpen.get_title() === 'New mind map', 8000);
    await sleep(500);
    await keys.type('party');
    await keys.press(Clutter.KEY_Tab);
    await keys.type('cake');
    await keys.press(Clutter.KEY_Return);
    await keys.press(Clutter.KEY_Return);
    await keys.type('guests');
    await keys.press(Clutter.KEY_Return);
    const party = () => maps.items.find(({root}) => root.text === 'party'), says = () => party()?.root.children.map(c => c.text).join();
    await waitFor(() => says() === 'cake,guests', 5000);
    check('a new one is made by typing: Tab goes under, Enter beside', says() === 'cake,guests', says());
    const frame = wasOpen.get_frame_rect(), middle = [frame.x + 240 + (frame.width - 240) / 2, frame.y + 46 + (frame.height - 118) / 2];
    await test._shot('mindmaps-typed');
    const size = [middle[0] - 40, middle[1]]; // (the middle one is a little left of the middle)
    await mouse.move(...size);
    for (let i = 0; i < 2; i++) {
        await mouse.button('PRESSED');
        await mouse.button('RELEASED');
    }
    await sleep(300);
    await keys.type('birthday');
    await keys.press(Clutter.KEY_Return);
    await waitFor(() => maps.items[0].root.text === 'birthday', 4000);
    check('two clicks on a topic write in it', maps.items[0].root.text === 'birthday', maps.items[0].root.text);
    await keys.press(Clutter.KEY_Control_L, Clutter.KEY_z);
    await waitFor(() => maps.items[0].root.text === 'party', 4000);
    check('Ctrl+Z undoes it', maps.items[0].root.text === 'party', maps.items[0].root.text);
    const asks = (method, text) => Gio.DBus.session.call('org.gnome.Shell', '/io/github/nicklestrange/dockster',
        `${CLASS.replace('MindMaps', 'Notes')}`, method, new GLib.Variant('(s)', [text]), null, 0, 5000, null);
    const isRefused = (...what) => asks(...what).then(() => false, e => e.message.includes('NotAllowed'));
    const had = docks.notes.items.length;
    check('another program can’t have notes made or shown', await isRefused('New', 'Spam') && await isRefused('Open', 'hotel') &&
        docks.notes.items.length === had && !stickies.board?.mapped);
    wasOpen.delete(global.get_current_time());
    await waitFor(() => !windows().length, 5000);
    check('the window closes', !windows().length);

    // ---- What that window asks for: here, the test has its name ----
    check('nor while the window isn’t there', await isRefused('New', 'Spam') && docks.notes.items.length === had);
    const nameId = await new Promise(resolve => {
        const own = Gio.DBus.session.own_name(CLASS, Gio.BusNameOwnerFlags.NONE, () => resolve(own), null);
    });
    const [id] = (await asks('New', 'From a map')).deepUnpack();
    await sleep(500);
    check('the window can have a new note made', docks.notes.items[0].id === id && docks.notes.items[0].title === 'From a map' && stickies.board?.mapped);
    stickies.stick(docks.notes.items[0]);
    stickies.board.close();
    await sleep(300);
    win.activate(global.get_current_time());
    await sleep(500);
    await asks('Open', id);
    await sleep(500);
    check('and one on the desktop come in front', global.window_group.get_last_child() === stickies.layer);
    win.activate(global.get_current_time());
    global.stage.set_key_focus(null);
    await sleep(600);
    check('until a window is used again', global.window_group.get_last_child() !== stickies.layer);
    const refused = await asks('Open', 'nothing').then(() => false, () => true);
    check('a note that isn’t there is said so', refused);
    const answers = [];
    for (let i = 0; i < 30; i++)
        answers.push(await isRefused('Open', 'nothing'));
    check('and it can’t ask without end', answers.filter(Boolean).length === 13 && await isRefused('New', 'Spam'), answers.filter(Boolean).length);
    Gio.DBus.session.unown_name(nameId);

    // ---- The menu, the look and the blur ----
    await mouse.click(widget(), Clutter.BUTTON_SECONDARY);
    const texts = items(widget().menu).map(i => i.label?.text);
    check('its menu makes a new one and opens the others', texts.includes('New Mind Map') && texts.includes('Open “Garden”'), texts);
    widget().menu.close(false);
    if (Main.extensionManager.lookup(BLUR)) {
        Main.extensionManager.enableExtension(BLUR);
        s.set_int('panels-transparency', 40);
        await sleep(2000);
        await mouse.click(widget());
        const blurred = await waitFor(() => bubble().skin?.blurred && face()._dress.skin?.blurred, 4000);
        await sleep(600);
        await test._shot('mindmaps-blurred');
        check('the fly-out and the desktop take on the look of Blur my Shell', blurred, `${bubble().skin?.style_class} ${face()._dress.skin?.style_class}`);
        bubble().close(false);
        Main.extensionManager.disableExtension(BLUR);
        s.reset('panels-transparency');
        await sleep(500);
    }
    s.set_string('contrast', 'always');
    await away();
    await sleep(500);
    await test._shot('mindmaps-contrast');
    check('and that of high contrast', face()._dress.skin?.get_style().includes('2px solid'), face()._dress.skin?.get_style());
    s.reset('contrast');
    await mouse.click(face().unpinButton);
    check('taken off the desktop', !pins().length && !pinned());
    [KEY, 'show-notes', 'hide-mode'].forEach(key => s.reset(key));
    await sleep(400);
    check('switched off, nothing is left', !maps.items.length && !maps._watch);
}
