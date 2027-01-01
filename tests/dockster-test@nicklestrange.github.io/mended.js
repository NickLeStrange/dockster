// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "mended" (extension.js): things that once went wrong in odd moments, and are not to again.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {PopupAnimation} from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {hand} from './desktop.js';

const all = actor => [actor, ...actor.get_children().flatMap(all)];
const textsIn = actor => all(actor).filter(on => on instanceof St.Label).map(on => on.text);

export async function mendedChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock, mouse = hand(sleep);
    const {path} = Main.extensionManager.lookup('dockster@nicklestrange.github.io');
    const module = name => import(`file://${path}/${name}`);
    const throws = run => {
        try {
            run();
            return null;
        } catch (e) {
            return e;
        }
    };
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    s.set_string('hide-mode', 'fixed');
    await mouse.move(m.x + 800, m.y + 300);

    // ---- What browsers tell ----
    const {Assistive} = await module('dock/assistive.js'), bus = new Assistive(), connect = bus._connect.bind(bus);
    let tries = 0;
    bus._connect = () => ++tries === 1 ? Promise.reject(new Error('too slow')) : connect();
    const ask = () => bus._send(['org.freedesktop.DBus', '/org/freedesktop/DBus'], 'org.freedesktop.DBus', 'GetId', null)
        .then(() => true, () => false);
    const first = await ask();
    check('assistive tools that can’t be reached are asked again', !first && await ask() && tries === 2, tries);
    (await bus._bus).close_sync(null);
    await sleep(100);
    check('also after their connection went', await ask() && tries === 3, tries);
    bus.stop();

    // ---- An icon over a dock with nothing on it ----
    const {preview} = dock.iconDrops, arrange = preview._arrange;
    preview._source = {getDragActor: () => new St.Icon({icon_name: 'folder', icon_size: 40})};
    preview._index = 0;
    preview._arrange = () => ({boxes: [], shifts: [], gap: 0, grown: 0, step: 60, spacing: 4});
    const why = throws(() => preview._show());
    check('a dock with nothing on it shows the gap too', !why && preview._frame?.height > 20, why ?? preview._frame?.height);
    preview._arrange = arrange;
    preview.end({animate: false});

    // ---- Sizes at 200 % ----
    const theme = St.ThemeContext.get_for_stage(global.stage), before = dock.previews._previewSize(1);
    theme.scale_factor = 2;
    const twice = dock.previews._previewSize(1);
    theme.scale_factor = 1;
    check('previews are twice as large at 200 %', twice.every((v, i) => Math.abs(v - before[i] * 2) <= 2), `${before} ${twice}`);

    // ---- A cover that comes late ----
    const {Cover} = await module('dock/cover.js'), file = `${GLib.get_tmp_dir()}/late-cover.png`;
    const song = {cover: `file://${file}`, title: 'Late'}, early = new Cover(song, 40);
    await sleep(400);
    const bytes = GLib.base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
    GLib.file_set_contents(file, bytes);
    const late = new Cover(song, 40);
    check('a cover that comes late shows', !early.hasPicture && await waitFor(() => late.hasPicture, 3000));
    [early, late].forEach(cover => cover.destroy());

    // ---- By touch ----
    const {onDrag} = await module('dock/pointerDrag.js');
    const box = new St.Widget({reactive: true, x: m.x + 300, y: m.y + 200, width: 100, height: 100, style: 'background-color: red;'});
    Main.layoutManager.addTopChrome(box);
    const said = [];
    onDrag(box, {begun: () => said.push('begun'), moved: (dx, dy) => said.push(`${Math.round(dx)},${Math.round(dy)}`),
        ended: () => said.push('ended')});
    await sleep(200);
    const finger = global.stage.get_context().get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.TOUCHSCREEN_DEVICE);
    const now = () => GLib.get_monotonic_time();
    finger.notify_touch_down(now(), 0, m.x + 350, m.y + 250);
    await sleep(60);
    for (const by of [20, 40, 60]) {
        finger.notify_touch_motion(now(), 0, m.x + 350 + by, m.y + 250);
        await sleep(40);
    }
    finger.notify_touch_up(now(), 0);
    await sleep(100);
    check('a finger drags things too', said[0] === 'begun' && said.includes('60,0') && said.at(-1) === 'ended', said);
    said.length = 0;
    await mouse.move(m.x + 350, m.y + 250);
    await mouse.button('PRESSED');
    await mouse.move(m.x + 390, m.y + 250, 6);
    await mouse.button('RELEASED');
    check('and so does the pointer, as before', said[0] === 'begun' && said.includes('40,0') && said.at(-1) === 'ended', said);
    box.destroy();

    // ---- Music ----
    const {setTogether, volumesOf} = await module('dock/sounds.js');
    const sounds = [{volume: 0.8}, {volume: 0.4}, {volume: 0.6, silent: true}];
    setTogether(volumesOf(sounds), 0.4);
    check('several sounds keep their loudness beside each other', Math.abs(sounds[0].volume - 0.4) < 0.001 &&
        Math.abs(sounds[1].volume - 0.2) < 0.001 && sounds[2].volume === 0.6, sounds.map(({volume}) => volume));
    const {MediaPlayers} = await module('dock/mediaPlayers.js');
    const players = new MediaPlayers(() => {});
    const name = 'org.mpris.MediaPlayer2.docksterodd', done = [];
    players._add?.(name);
    const player = players._players?.get?.(name);
    if (player) {
        Object.assign(player, {_get: key => key === 'Metadata' ? {'mpris:trackid': 'spotify:track:abc'} : null,
            _do: (method, args) => done.push(`${method} ${args.deepUnpack()}`), position: () => Promise.resolve(5e6)});
        await player.seekTo(65e6);
        check('a player with names of its own for songs is taken elsewhere too', done.join() === 'Seek 60000000', done);
    }
    players._remove(name);
    await sleep(200);
    players.stop();

    // ---- The time as the user has it ----
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}), format = desktop.get_string('clock-format');
    const {NoticeList} = await module('dock/noticeList.js');
    const source = new MessageTray.Source({title: 'A test', iconName: 'folder-symbolic'});
    Main.messageTray.add(source);
    source.addNotification(new MessageTray.Notification({source, title: 'Earlier', body: 'x',
        datetime: GLib.DateTime.new_now_local().add_hours(-3)}));
    const times = ['12h', '24h'].map(value => {
        desktop.set_string('clock-format', value);
        const list = new NoticeList(docks.notices, null, {most: 3, opened() {}, time: docks.time});
        const said = textsIn(list).find(text => text.startsWith('A test'));
        list.destroy();
        return said;
    });
    desktop.set_string('clock-format', format);
    check('notifications have the time in 12 or 24 hours, as GNOME’s clock', / (AM|PM)$/.test(times[0]) && /\d\d:\d\d$/.test(times[1]), times);

    // ---- A very long text for a note ----
    const {NoteEditor} = await module('dock/noteEditor.js'), {plainLines} = await module('shared/noteText.js');
    const editor = new NoteEditor(plainLines(''));
    let full = 0;
    editor.connect('full', () => full++);
    Main.layoutManager.addTopChrome(editor);
    const began = GLib.get_monotonic_time();
    editor.insert(plainLines('a line\n'.repeat(30000)));
    const took = Math.round((GLib.get_monotonic_time() - began) / 1000);
    check('a very long text ends where there is no more room', full === 1 && editor.lines.length === 500 && took < 4000, `${full} ${editor.lines.length} ${took} ms`);
    editor.insert(plainLines('more\nand more'));
    check('and no more goes in', full === 2 && editor.lines.length === 500, editor.lines.length);
    global.stage.set_key_focus(null);
    await sleep(100);
    editor.destroy();

    // ---- No display ----
    const {chosenDisplays} = await module('dock/displays.js');
    check('without a display there is no dock', chosenDisplays(s, [], -1).length === 0 && chosenDisplays(s, [], 0).join() === '0');
    Object.defineProperty(dock, 'monitor', {value: undefined, configurable: true});
    const wrong = throws(() => [dock.placement.topEdge, dock.autohide._hide()]);
    delete dock.monitor;
    dock.autohide._show();
    check('and one that is on its way out doesn’t trip', !wrong && dock.monitor === m, wrong);

    // ---- GNOME's system menu goes where it opened ----
    {
        s.set_boolean('show-tray', true);
        const {quickSettings} = Main.panel.statusArea, {menu} = quickSettings, box = menu._boxPointer;
        const tray = () => dock.widgetFor('show-tray'), now = () => [menu.sourceActor, menu._arrowAlignment, box._userArrowSide];
        const own = now(), isBack = () => now().every((one, i) => one === own[i]);
        await waitFor(() => tray()?.width, 4000);
        await sleep(600);
        await mouse.click(tray());
        await sleep(700);
        const at = () => box.get_transformed_position().map(Math.round), seen = [];
        const painted = global.stage.connect('after-paint', () => box.visible && box.opacity && seen.push(at()));
        const [openX, openY] = at(), isNear = ([x, y]) => Math.abs(x - openX) <= 20 && Math.abs(y - openY) <= 40; // (it shrinks a little)
        await mouse.click(tray());
        await waitFor(() => !box.visible, 3000);
        check('the system menu fades away where it opened', seen.length > 3 && seen.every(isNear),
            `${openX},${openY}: ${[...new Set(seen.map(String))].join(' ')}`);
        check('and the top bar has it back', isBack() && !tray().isOpen && !dock.menuOpen);
        seen.length = 0;
        await mouse.click(tray());
        await sleep(500);
        menu.close(PopupAnimation.FULL);
        await sleep(40);
        menu.open(PopupAnimation.FULL); // by the top bar, before it is gone
        await sleep(500);
        check('opened again meanwhile, it is the top bar’s', menu.isOpen && isBack() && at()[1] < 80 && !tray().isOpen,
            `${menu.isOpen} ${isBack()} ${at()} ${tray().isOpen}`);
        menu.close(false);
        await mouse.click(tray());
        await sleep(500);
        menu.close(PopupAnimation.FULL);
        await sleep(40);
        tray().activate();
        await sleep(600);
        check('and opened by the dock again, it is the dock’s', menu.isOpen && isNear(at()) && tray().isOpen, at());
        menu.close(PopupAnimation.FULL);
        await sleep(40);
        s.set_boolean('show-tray', false);
        await sleep(500);
        check('the widget may go while it fades', isBack() && !menu.isOpen && !box.visible);
        global.stage.disconnect(painted);
    }

    // ---- The pet's things go while it is on its way to them ----
    s.set_boolean('pet-needs', true);
    s.set_boolean('show-pet', true);
    const {pets} = docks;
    await waitFor(() => pets?.pet && pets.care, 5000);
    await sleep(500);
    pets.pet.follow('eat');
    await sleep(300);
    const gone = throws(() => s.set_boolean('pet-needs', false));
    await sleep(500);
    check('the pet does something else once its bowls are gone', !gone && pets.pet && !['eat', 'drink', 'toilet'].includes(pets.pet.doing), pets.pet?.doing);
    s.set_boolean('show-pet', false);

    // ---- Super themes ----
    const {isWorn} = await module('shared/superWidgets.js');
    s.set_boolean('super-themes', true);
    s.set_boolean('dock-free', true);
    s.set_boolean('taskbar', true);
    check('a taskbar wears its theme, also if the dock was free once', isWorn(s));
    s.set_boolean('taskbar', false);
    check('a free dock wears none', !isWorn(s));
    s.set_boolean('dock-free', false);
    s.set_boolean('super-themes', false);
    s.set_value('super-widgets', new GLib.Variant('a{ss}', {'*': 'gravelight'}));
    ['show-notes', 'show-trash'].forEach(key => s.set_boolean(key, true));
    s.set_strv('dock-fly-out', ['widget:show-notes', 'widget:show-trash']);
    const {flyOut} = dock, signs = () => flyOut.widgets.flatMap(all).filter(actor => actor.constructor.name === 'SuperSign');
    await waitFor(() => dock.contains(flyOut) && flyOut.widgets.length === 2, 4000);
    await sleep(500);
    await mouse.click(flyOut);
    check('widgets in the fly-out have their super looks', await waitFor(() => signs().filter(sign => sign._look).length === 2, 20000), signs().length);
    await test._shot('mended-flyout');
    const {RadialHost} = await module('dock/radialHost.js'), host = flyOut.widgets[0].dock;
    const ASKED = ['docks', 'settings', 'menuManager', 'autohide', 'placement', 'previews', 'iconDrops', 'vertical', 'iconSize', 'monitor',
        'monitorIndex', 'side', 'get_resource_scale'];
    const wheel = new RadialHost(new St.Widget(), dock, 48, {menuChanged() {}, used() {}, hovered() {}});
    const lacks = ASKED.filter(key => !(key in host) || !(key in wheel));
    check('both stand-ins for the dock have what widgets ask of it', !lacks.length, lacks);
    await mouse.click(flyOut);
    await sleep(500);
}
