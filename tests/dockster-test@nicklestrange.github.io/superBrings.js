// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-brings" (extension.js): a super theme shows the widgets it was made with, and takes them along again.
// And a taskbar's things take the room that its lowered ends leave.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const METERS = ['cpu', 'memory', 'disk', 'gpu', 'network'].map(name => `show-${name}`);
const OWN = `<supertheme name="Brings">
  <material name="m" base="#336699"/>
  <dock widgets="NAMES"><plate x="0" y="0" w="w" h="120" material="m"/></dock>
  <slot for="*"><plate x="0" y="0" w="100" h="100" material="m"/><icon/></slot>
</supertheme>`;

export async function superBringsChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), mouse = hand(sleep), s = dock.settings, m = dock.monitor, {skin, docks} = dock;
    St.Settings.get().uninhibit_animations();
    Main.messageTray.bannerBlocked = true;
    Main.overview.hide();
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    await mouse.move(m.x + 700, m.y + 300);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('super-brings', true);
    const shown = () => METERS.filter(key => s.get_boolean(key)).map(key => key.slice(5)).join();
    const isDone = () => skin.on && !docks.superLoading.has(dock) && !skin.pictures.isBusy && !docks.superBrings._syncId;
    const wear = async name => {
        s.set_string('super-theme', name);
        s.set_boolean('super-themes', true);
        await waitFor(() => skin.name === name && isDone(), 30000);
        await sleep(300);
    };
    const off = async () => {
        s.set_boolean('super-themes', false);
        await waitFor(() => !skin.on, 4000);
        await sleep(300);
    };

    // ---- Widgets ----
    check('at first there are no meters', shown() === '', shown());
    await wear('gravelight');
    check('a theme brings the meters in its orbs', shown() === 'cpu,memory', shown());
    check('and there they are', ['left', 'right'].every(side => skin._ends.get(side).widget));
    await test._shot('brings-dock');
    await off();
    check('they go with it', shown() === '', shown());
    s.set_boolean('show-cpu', true);
    s.set_boolean('show-disk', true);
    await wear('gravelight');
    check('those that were there stay', shown() === 'cpu,memory,disk', shown());
    await off();
    check('also once it is gone', shown() === 'cpu,disk', shown());
    s.set_boolean('show-cpu', false);
    s.set_boolean('show-disk', false);

    await wear('gravelight');
    s.set_boolean('show-memory', false);
    skin.load();
    await sleep(500);
    check('one that is taken away stays away', shown() === 'cpu', shown());
    s.set_boolean('show-memory', true);
    await wear('teahouse');
    check('a theme without them takes along only what the last one brought', shown() === 'memory', shown());
    s.set_boolean('show-memory', false);
    await wear('lagoon');
    check('and the next brings its own', shown() === 'cpu,memory', shown());
    s.set_boolean('super-brings', false);
    await sleep(400);
    check('switched off, they go', shown() === '', shown());
    s.set_boolean('super-brings', true);
    await sleep(400);
    check('and come back', shown() === 'cpu,memory', shown());

    // As the switch in the settings does it (shared/modes.js)
    const {path} = Main.extensionManager.lookup('dockster@nicklestrange.github.io');
    const {setTaskbar} = await import(`file://${path}/shared/modes.js`);
    s.set_boolean('show-memory', false);
    setTaskbar(s, true);
    await waitFor(() => shown() === 'cpu,memory', 4000);
    await waitFor(isDone, 30000);
    check('the taskbar gets them too', shown() === 'cpu,memory', shown());
    setTaskbar(s, false);
    await sleep(600);
    check('and the dock is as it was left', shown() === 'cpu', shown());
    s.set_boolean('super-themes', false);
    await sleep(400);
    setTaskbar(s, true);
    await sleep(600);
    check('without the theme they go from both', shown() === '', shown());

    // ---- A theme that names some ----
    const folder = `${GLib.get_user_data_dir()}/dockster/super-themes`, file = `${folder}/brings.xml`;
    GLib.mkdir_with_parents(folder, 0o755);
    const save = names => GLib.file_set_contents(file, OWN.replace('NAMES', names));
    save('calendar gpu');
    await wear('brings');
    check('a theme can name others', s.get_boolean('show-calendar') && shown() === 'gpu', `${s.get_boolean('show-calendar')} ${shown()}`);
    save('trash');
    await waitFor(() => s.get_boolean('show-trash'), 6000);
    check('and change its mind while it is made', s.get_boolean('show-trash') && !s.get_boolean('show-calendar') && shown() === '', shown());
    save('trash clipboard');
    await sleep(1500);
    check('but not those that keep or send something', !s.get_boolean('show-clipboard'));
    await off();
    check('its trash goes too', !s.get_boolean('show-trash'));
    Gio.File.new_for_path(file).delete(null);

    // ---- The room beside lowered ends ----
    s.set_string('hide-mode', 'fixed'); // (the taskbar has its own)
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 5000);
    ['show-start-menu', 'show-digital-clock'].forEach(key => s.set_boolean(key, true));
    s.set_boolean('icon-zoom', false); // (superZoom.js has that)
    await wear('gravelight');
    // The button at the end: it has a slot and a sign, and nothing moves when the pointer comes to it.
    const button = dock.showDesktop, signOf = () => button.image.pictures[0];
    const [bx, by] = button.get_transformed_position(), right = skin._ends.get('right').get_transformed_position()[0];
    check('the show desktop button has a slot of the theme’s', button.slot?._looks.length > 0 && button.width === dock.icons[0]?.width,
        `${button.width} ${dock.icons[0]?.width}`);
    check('with a sign in it', signOf()?._look && signOf().constructor.name === 'SuperSign', signOf());
    check('beside the end, not under it', bx + button.width <= right + skin._reach.right.over * skin.unit + 1, `${bx} ${button.width} ${right}`);
    const places = () => dock.zoomItems.map(item => `${item.get_transformed_position()[0]}:${item.width}`).join(), still = places(), moved = [];
    const looks = global.stage.connect('after-paint', () => places() === still || moved.push(places()));
    let entered = 0;
    const enter = button.connect('notify::hover', () => entered++);
    for (let x = -3; x <= 3; x++) {
        await mouse.move(bx + x, by + button.height / 2, 1);
        await sleep(120);
    }
    global.stage.disconnect(looks);
    button.disconnect(enter);
    check('at its border nothing moves', !moved.length && entered === 1, `${moved.length} ${entered}`);
    await test._shot('brings-button');
    await mouse.move(bx + button.width / 2, by + button.height / 2);
    await mouse.click(button);
    check('a click on it works', await waitFor(() => Main.overview.visible, 3000));
    await sleep(600);
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 3000);
    for (const name of ['lagoon', 'moongarden', 'teahouse', 'gravelight']) {
        await wear(name);
        await sleep(700);
        check(`${name}: it has its sign`, await waitFor(() => signOf()?._look, 4000));
        await test._shot(`brings-button-${name}`);
    }
    await mouse.move(m.x + 700, m.y + 300);
    const rect = {x: m.x + 500, y: m.y + 60, width: 500, height: 400};
    const isStill = () => !skin._lowering.get_transition('value') && !dock.placement._updateId;
    const areas = () => dock.placement.areas.map(all => all.filter(item => item.visible && item.width));
    const x1 = item => item.get_transformed_position()[0], x2 = item => x1(item) + item.width;
    const gaps = () => {
        const [left, , right] = areas();
        return [x1(left[0]) - m.x, m.x + m.width - x2(right.at(-1))].map(Math.round);
    };
    const put = async () => {
        win.unmaximize();
        await sleep(300);
        win.move_resize_frame(true, rect.x, rect.y, rect.width, rect.height);
        await waitFor(() => !skin.isLow, 4000);
        await sleep(200);
        await waitFor(isStill, 3000);
        await sleep(200);
    };
    Main.activateWindow(win);
    await put();
    const wide = gaps(), seen = [];
    await test._shot('brings-high');
    let layouts = 0;
    const laidOut = dock.icons[0].connect('notify::allocation', () => layouts++);
    const count = global.stage.connect('after-paint', () => seen.push(gaps()[0]));
    win.maximize();
    await waitFor(() => skin.isLow, 4000);
    await waitFor(isStill, 3000);
    await sleep(300);
    global.stage.disconnect(count);
    dock.icons[0].disconnect(laidOut);
    const narrow = gaps(), {unit} = skin;
    await test._shot('brings-low');
    check('for a maximised window its things move out into the room', narrow.every((gap, i) => gap < wide[i] * 0.8), `${wide} -> ${narrow}`);
    check('but not over what is still there', ['left', 'right'].every((side, i) => narrow[i] >= skin._lowReach(side) * unit),
        `${narrow}; ${['left', 'right'].map(side => Math.round(skin._lowReach(side) * unit))}`);
    const steps = seen.filter((gap, i) => i && gap !== seen[i - 1]);
    check('bit by bit, and only ever outwards', steps.length > 3 && seen.every((gap, i) => !i || gap <= seen[i - 1]), seen.join());
    check('and all is laid out only once for it', layouts === 1, layouts);
    await put();
    check('and back', gaps().join() === wide.join(), `${gaps()} ${wide}`);

    // Full: apps that have to go for the ends go before those are there.
    const ids = Array.from({length: 40}, (_v, i) => `org.test.Many${i}`), home = `${GLib.get_home_dir()}/.local/share/applications`;
    ids.forEach(id => GLib.file_set_contents(`${home}/${id}.desktop`, `[Desktop Entry]\nType=Application\nName=${id}\nExec=true\nIcon=folder\n`));
    await sleep(1500);
    global.settings.set_strv('favorite-apps', ids.map(id => `${id}.desktop`));
    await waitFor(() => dock.moreApps.gone.length > 0, 8000);
    await waitFor(isDone, 20000);
    await sleep(800);
    const over = [], fits = () => dock.placement.naturalSize()[0] <= m.width;
    const watch = global.stage.connect('after-paint', () => fits() || over.push(dock.placement.naturalSize()[0] - m.width));
    const few = dock.moreApps.gone.length;
    win.maximize();
    await waitFor(() => skin.isLow, 4000);
    await waitFor(isStill, 3000);
    await sleep(500);
    const fewer = dock.moreApps.gone.length;
    await test._shot('brings-full-low');
    check('more apps have room then', fewer < few, `${few} ${fewer}`);
    await put();
    await sleep(500);
    check('and as many as before after it', dock.moreApps.gone.length === few, `${dock.moreApps.gone.length} ${few}`);
    check('there is never more than fits', !over.length, over.join());
    global.stage.disconnect(watch);
    await test._shot('brings-full-high');
}
