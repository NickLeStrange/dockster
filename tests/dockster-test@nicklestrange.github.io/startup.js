// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "startup" (extension.js): the widget for what starts with the session. The apps are in folders of the test's
// own (shell.sh), the services are made up (testsystemd.py).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const KEY = 'show-startup', BLUR = 'blur-my-shell@aunetx', TEST = 'io.github.dockster.Test';
const all = actor => [actor, ...actor.get_children().flatMap(all)];

export async function startupChecks(test, dock, win, {sleep, waitFor}) {
    const {docks} = dock, s = dock.settings, m = dock.monitor;
    const check = (...args) => test._check(...args), mouse = hand(sleep), keys = typist(sleep), away = () => mouse.move(m.x + 1000, m.y + 60);
    const widget = () => dock.widgetFor(KEY), bubble = () => widget().bubble;
    const read = path => GLib.file_test(path, GLib.FileTest.EXISTS) ? new TextDecoder().decode(GLib.file_get_contents(path)[1]) : '';
    const file = id => read(`${GLib.get_user_config_dir()}/autostart/${id}.desktop`), log = () => read('/tmp/out/systemd.log');
    const row = key => bubble().rows.find(r => r.key === key || r.key === `${key}.desktop` || r.key === `${key}.service`);
    const tool = (key, what) => row(key)?.get_children().find(child => child.what === what && child.visible);
    const texts = () => all(bubble().box).filter(a => a.text && a.mapped && !a.get_children().length).map(a => a.text);
    const says = text => texts().some(t => t.includes(text)), names = () => bubble().rows.map(r => r.key.replace(/\.(desktop|service)$/, '')).join();
    const right = a => a.get_transformed_position()[0] + a.get_transformed_size()[0];
    const fits = () => {
        const [x, y] = bubble().actor.get_transformed_position(), [w, h] = bubble().actor.get_transformed_size();
        return x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height &&
            !all(bubble().box).some(a => a.mapped && right(a) > right(bubble().box) + 1);
    };
    /** Scrolled to first, as a user does. */
    const click = async (key, what) => {
        const made = what ? tool(key, what) : row(key), {vadjustment} = bubble()._list;
        vadjustment.value = Math.max(0, row(key).get_allocation_box().y1 - 60);
        await sleep(100);
        await mouse.click(made);
        await sleep(200);
    };
    const view = value => mouse.click(bubble().views.get_children().find(chip => chip.value === value));
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean(KEY, true);
    await sleep(900);
    await away();

    // ---- The apps ----
    check('switched on, it asks systemd for nothing yet', widget() && widget().labelText === 'Startup Apps' && !log(), log());
    await mouse.click(widget());
    await waitFor(() => bubble().rows.length === 4, 5000);
    await test._shot('startup-apps');
    check('all apps that start with the session, the parts of the system last', names() === `off,io.github.dockster.Quiet,${TEST},updates`, names());
    check('it fits on the screen, with nothing cut off', fits());
    check('which run now, and which are off', tool(TEST, 'run').accessible_name === 'Quit Test' && tool('io.github.dockster.Quiet', 'run').accessible_name === 'Quit Quiet' &&
        tool('off', 'run').accessible_name === 'Start Off now' && says('Off'), texts());
    check('one of the system’s can’t be removed', tool(TEST, 'bin') && !tool('updates', 'bin') && !tool('updates', 'run') && says('Parts of your system'));
    check('every button has a name', all(bubble().box).filter(a => a.can_focus && a.mapped && a.constructor.name.includes('Button')).every(a => a.accessible_name || a.label));

    await click(TEST, 'turn');
    await waitFor(() => file(TEST).includes('enabled=false'), 3000);
    check('switched off, its file says so, and it is still in the list', file(TEST).includes('X-GNOME-Autostart-enabled=false') && row(TEST) && !tool(TEST, 'turn').get_child().state, file(TEST));
    check('and systemd looks again', log().includes('Reload'), log());
    check('what runs goes on', tool(TEST, 'run').accessible_name === 'Quit Test' && !log().includes('StopUnit'), log());
    await click(TEST, 'turn');
    await waitFor(() => file(TEST).includes('enabled=true'), 3000);
    check('and on again', file(TEST).includes('X-GNOME-Autostart-enabled=true'));

    await click('updates', 'turn');
    check('a part of the system is switched off with a copy', file('updates').includes('enabled=false') && says('Parts of your system'), file('updates'));
    await click('updates', 'turn');
    await waitFor(() => !file('updates'), 3000);
    check('which goes when it is on again', !file('updates'));

    const was = file('off');
    await click('off', 'bin');
    await waitFor(() => !row('off') && bubble().sureButton, 3000);
    await test._shot('startup-removed');
    check('removed, with a way back', !file('off') && !row('off') && says('“Off” was removed'), texts());
    await mouse.click(bubble().sureButton);
    await waitFor(() => row('off'), 3000);
    check('and back as it was', file('off') === was && row('off') && !bubble().sureButton);

    // ---- Quitting ----
    await click('io.github.dockster.Quiet', 'run');
    await waitFor(() => tool('io.github.dockster.Quiet', 'run')?.accessible_name.startsWith('Start'), 3000);
    check('one without a window is stopped', log().includes('StopUnit app-io.github.dockster.Quiet@autostart.service') &&
        tool('io.github.dockster.Quiet', 'run').accessible_name === 'Start Quiet now', log());
    await click(TEST, 'run');
    await waitFor(() => log().includes(`StopUnit app-${TEST}`) && tool(TEST, 'run')?.accessible_name.startsWith('Start'), 9000);
    check('one with a window closes that itself, and what is left of it is stopped', !global.get_window_actors().some(a => a.meta_window === win) &&
        log().includes(`StopUnit app-${TEST}@autostart.service`) && tool(TEST, 'run').accessible_name === 'Start Test now', log());
    check('it is still in the list, and starts next time', file(TEST).includes('enabled=true') && tool(TEST, 'turn').get_child().state);
    await click(TEST, 'run');
    await waitFor(() => read('/tmp/out/started').includes('Test'), 4000);
    check('and can be started again', read('/tmp/out/started').includes('Test'), read('/tmp/out/started'));

    // ---- Adding one ----
    if (!bubble().isOpen)
        await mouse.click(widget());
    await mouse.click(bubble().addButton);
    await sleep(300);
    const shown = bubble().rows.length;
    await test._shot('startup-add');
    check('all other apps, to choose from', bubble().view === 'add' && shown > 0 && !row(TEST) && row('io.github.dockster.Other') && fits(), names());
    await keys.type('other');
    await sleep(300);
    check('typing looks for one', bubble().rows.length < shown || shown === 1 ? row('io.github.dockster.Other') : false, names());
    await click('io.github.dockster.Other');
    await waitFor(() => bubble().view === 'apps' && row('io.github.dockster.Other'), 3000);
    check('a click adds it', bubble().view === 'apps' && file('io.github.dockster.Other').includes('X-GNOME-Autostart-enabled=true') && tool('io.github.dockster.Other', 'turn').get_child().state, names());
    GLib.file_set_contents(`${GLib.get_user_config_dir()}/autostart/late.desktop`, '[Desktop Entry]\nType=Application\nName=Late\nExec=true\n');
    await waitFor(() => row('late'), 3000);
    check('what something else adds comes by itself', Boolean(row('late')));

    // ---- Services ----
    await view('services');
    await sleep(400);
    await test._shot('startup-services');
    check('the services, those that start with the session first', names() === 'music-server,stubborn,backup,pipewire,org.gnome.Shell@user,helper,dbus,old-sync', names());
    check('and they fit', fits());
    check('no apps, and none that never starts', !names().includes('app-') && !row('unused'));
    check('what the session needs has no buttons', !tool('dbus', 'run') && !tool('dbus', 'turn') && !tool('org.gnome.Shell@user', 'run') && says('Your session needs it'));
    await click('music-server', 'run');
    await waitFor(() => tool('music-server', 'run')?.accessible_name.startsWith('Start'), 3000);
    check('one is stopped', log().includes('StopUnit music-server.service') && tool('music-server', 'turn').get_child().state, log());
    await click('music-server', 'run');
    await waitFor(() => tool('music-server', 'run')?.accessible_name.startsWith('Stop'), 3000);
    check('and started', log().includes('StartUnit music-server.service'));
    await click('music-server', 'turn');
    await waitFor(() => !tool('music-server', 'turn').get_child().state, 3000);
    check('switched off, nothing can start it any more; it still runs, and can be stopped', log().includes('MaskUnitFiles music-server.service') && tool('music-server', 'run')?.accessible_name.startsWith('Stop'), log());
    await click('music-server', 'turn');
    await waitFor(() => tool('music-server', 'turn').get_child().state, 3000);
    check('and on again', log().includes('UnmaskUnitFiles music-server.service'));
    await click('backup', 'turn');
    await waitFor(() => !tool('backup', 'turn').get_child().state, 3000);
    check('one of the user’s own keeps its file', log().includes('DisableUnitFiles backup.service') && !tool('backup', 'run'), log());

    await click('pipewire', 'turn');
    await sleep(300);
    await test._shot('startup-sure');
    check('one the desktop uses asks first', !log().includes('MaskUnitFiles pipewire') && says('Switch off “PipeWire') && tool('pipewire', 'turn').get_child().state && fits());
    await mouse.click(bubble().sureButton.get_parent().get_first_child());
    check('and nothing happens after Cancel', !log().includes('MaskUnitFiles pipewire') && !bubble().sureButton);
    await click('pipewire', 'run');
    await mouse.click(bubble().sureButton);
    await waitFor(() => tool('pipewire', 'run')?.accessible_name.startsWith('Start'), 3000);
    const stopped = log().split('\n').filter(line => line.startsWith('StopUnit pipewire'));
    check('stopped, with what would start it again right away first', stopped.join() === 'StopUnit pipewire.socket,StopUnit pipewire.service', stopped);
    await click('stubborn', 'run');
    await sleep(500);
    check('it says so if something didn’t work', says('That didn’t work') && tool('stubborn', 'run'), texts());
    await mouse.click(bubble()._search);
    await keys.type('music');
    await sleep(300);
    check('they can be searched', names() === 'music-server', names());
    await keys.type('zz');
    await sleep(300);
    check('and it says when there are none', says('Nothing found'));

    // ---- By keyboard, closing, and other shapes ----
    await view('services');
    await sleep(200);
    tool('music-server', 'run').grab_key_focus();
    await keys.press(0xff0d);
    await waitFor(() => tool('music-server', 'run')?.accessible_name.startsWith('Start'), 3000);
    await sleep(500);
    check('the keyboard stays on the button that was pressed', global.stage.key_focus === tool('music-server', 'run'), `${global.stage.key_focus}`);
    await keys.press(0xff1b);
    await sleep(500);
    check('Escape closes it, and it listens no more', !bubble().isOpen && !bubble().startup._systemd && !bubble().startup._stopWatching && log().trim().endsWith('Unsubscribe'), log().slice(-60));
    if (Main.extensionManager.lookup(BLUR)) {
        Main.extensionManager.enableExtension(BLUR);
        s.set_int('panels-transparency', 40);
        await sleep(2000);
        await mouse.click(widget());
        const blurred = await waitFor(() => bubble().skin?.blurred, 4000);
        await sleep(600);
        await test._shot('startup-blurred');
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
    s.reset('position');
    await sleep(600);
    await mouse.click(widget());
    s.set_boolean(KEY, false);
    await sleep(700);
    check('switched off while open, it goes', !widget());
}
