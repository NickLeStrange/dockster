// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-apps" (extension.js): apps start in the colours of a super theme, the user's own style sheets stay, and
// nothing is left behind.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const THEMES = ['gravelight', 'teahouse', 'lagoon', 'moongarden', 'azure-vista', 'sea-glass', 'skyline-seven',
    'afterglow'];
const OUT = GLib.getenv('DOCKSTER_TEST_OUT');
const sheetOf = version => GLib.build_filenamev([GLib.get_user_config_dir(), `gtk-${version}.0`, 'gtk.css']);
const leaveFile = GLib.build_filenamev([GLib.get_user_data_dir(), 'flatpak', 'overrides', 'global']);
const isThere = path => GLib.file_test(path, GLib.FileTest.EXISTS);
const read = path => new TextDecoder().decode(GLib.file_get_contents(path)[1]);

function write(path, text) {
    GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
    GLib.file_set_contents(path, text);
}

/** A stand-in for GNOME's session manager, which knows one app that is copying files. Returns what ends it. */
function pretendBusy(id) {
    const face = (name, methods) => `<node><interface name="org.gnome.SessionManager${name}">${methods.map(([method, type]) =>
        `<method name="${method}"><arg type="${type}" direction="out"/></method>`).join('')}</interface></node>`;
    const path = '/org/gnome/SessionManager';
    const objects = [
        [face('', [['GetInhibitors', 'ao']]), {GetInhibitors: () => [`${path}/Inhibitor1`]}, path],
        [face('.Inhibitor', [['GetFlags', 'u'], ['GetAppId', 's']]), {GetFlags: () => 4, GetAppId: () => id}, `${path}/Inhibitor1`],
    ].map(([xml, does, at]) => {
        const object = Gio.DBusExportedObject.wrapJSObject(xml, does);
        object.export(Gio.DBus.session, at);
        return object;
    });
    const name = Gio.bus_own_name_on_connection(Gio.DBus.session, 'org.gnome.SessionManager', 0, null, null);
    return () => {
        Gio.bus_unown_name(name);
        objects.forEach(object => object.unexport());
    };
}

export async function superAppsChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {skin} = dock;
    const sheets = () => ['4', '3'].map(sheetOf).filter(isThere).length;
    const wear = async theme => {
        s.set_string('super-theme', theme);
        s.set_boolean('super-themes', true);
        await waitFor(() => skin.on && skin.name === theme && dock.opacity === 255, 60000);
        await sleep(500);
    };
    /** The colour most of a part of the picture has: [x, y, w, h] in the window */
    const mostOf = (name, {x, y}, [dx, dy, w, h]) => {
        const all = GdkPixbuf.Pixbuf.new_from_file(`${OUT}/${name}.png`), bytes = all.get_pixels(), count = new Map();
        for (let i = 0; i < w * h; i++) {
            const at = (y + dy + Math.floor(i / w)) * all.rowstride + (x + dx + i % w) * all.n_channels;
            const colour = `${bytes[at]},${bytes[at + 1]},${bytes[at + 2]}`;
            count.set(colour, (count.get(colour) ?? 0) + 1);
        }
        return [...count].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
    };
    const isLike = (a, b) => a.every((c, i) => Math.abs(c - b[i]) <= 4);
    const windowOf = version => global.get_window_actors().map(({meta_window: one}) => one)
        .find(one => one.title === (version === 4 ? 'An App' : 'An Older App'));
    const openBoth = async name => {
        const both = ['4', '3'].map(version => Gio.Subprocess.new(['python3', '/tmp/src/tests/testwindow.py', version], 0));
        await waitFor(() => windowOf(4) && windowOf(3), 20000);
        await sleep(800); // GNOME finds a place for them first
        windowOf(4).move_resize_frame(true, 40, 60, 740, 640);
        windowOf(3).move_resize_frame(true, 810, 60, 740, 640);
        await sleep(600);
        windowOf(4).activate(global.get_current_time());
        await sleep(700);
        await test._shot(name);
        const places = [4, 3].map(version => windowOf(version).get_frame_rect());
        return {places, close: async () => {
            both.forEach(one => one.force_exit());
            await waitFor(() => !windowOf(4) && !windowOf(3), 5000);
        }};
    };
    global.get_window_actors().forEach(({meta_window: one}) => one.minimize());
    await wear('gravelight');
    const messages = () => Main.messageTray.getSources().filter(({title}) => title === 'Dockster').length;
    check('apps are left alone unless the user wants it', !sheets() && !isThere(leaveFile));
    const usual = await openBoth('apps-as-ever');
    await usual.close();
    s.set_boolean('super-apps', true);
    for (const theme of THEMES) {
        await wear(theme);
        const style = skin.theme.windowStyle(), name = `apps-${theme}`;
        check(`${theme}: both style sheets are there`, sheets() === 2);
        const {places: [four, three], close} = await openBoth(name);
        for (const [what, place, part, wanted] of [
            ['a GTK 4 window', four, [300, 560, 400, 50], style.colour], ['its title bar', four, [330, 6, 60, 30], style.titlebar],
            ['its sidebar', four, [20, 400, 100, 100], style.sidebar], ['a GTK 3 window', three, [300, 600, 300, 30], style.colour],
            ['its sidebar', three, [20, 400, 80, 100], style.sidebar]]) {
            const seen = mostOf(name, place, part);
            check(`${theme}: ${what} has its colour`, isLike(seen, wanted), `${seen} ${wanted}`);
        }
        await close();
    }

    // What draws the desktop's icons and menu is no app, and is started again by its extension
    const {extensionManager} = Main, {lookup} = extensionManager, signals = [];
    const subprocess = {send_signal: signal => signals.push(signal)};
    extensionManager.lookup = uuid => uuid === 'ding@rastersoft.com' ? {stateObj: {data: {currentProcess: {subprocess}}}}
        : lookup.call(extensionManager, uuid);
    s.set_string('super-theme', 'lagoon'); // (not waited for: they follow each other closely)
    await sleep(200);
    await wear('teahouse');
    await sleep(2500);
    check('the desktop’s own menu gets the colours too, once for changes that follow each other', `${signals}` === '15', `${signals}`);
    dock.docks.superApps.queue();
    await sleep(2200);
    check('and is left alone while nothing changes', signals.length === 1);
    delete extensionManager.lookup;

    // Dockster's settings are open while themes are chosen there: they change at once
    const settings = () => global.get_window_actors().map(({meta_window: one}) => one)
        .find(one => one.get_wm_class() === 'io.github.nicklestrange.dockster.Settings');
    dock.openSettings('colours');
    await waitFor(settings, 20000);
    await sleep(2500);
    settings().move_resize_frame(true, 40, 50, 1100, 800);
    const inSettings = async name => {
        await sleep(1500);
        await test._shot(name);
        return mostOf(name, settings().get_frame_rect(), [266, 250, 16, 500]);
    };
    for (const theme of ['lagoon', 'moongarden', 'teahouse', 'gravelight']) {
        await wear(theme);
        const seen = await inSettings(`apps-settings-${theme}`), wanted = skin.theme.windowStyle().colour;
        check(`${theme}: Dockster’s open settings follow it`, isLike(seen, wanted), `${seen} ${wanted}`);
    }
    s.set_boolean('super-apps', false);
    const plain = await inSettings('apps-settings-plain');
    check('and have their own colours again after it', isLike(plain, [245, 242, 251]) || isLike(plain, [23, 19, 43]), `${plain}`);
    settings().delete(global.get_current_time());
    s.set_boolean('super-apps', true);
    await sleep(500);

    // An app that goes on without a window, as some do, still has the old colours when it is opened again.
    const id = 'io.github.dockster.Window4', reopening = () => dock.docks.superApps.reopening;
    const colourOf = async name => {
        await waitFor(() => windowOf(4), 20000);
        await sleep(1000);
        windowOf(4).move_resize_frame(true, 40, 60, 740, 640);
        windowOf(4).activate(global.get_current_time());
        await sleep(1200);
        await test._shot(name);
        return mostOf(name, windowOf(4).get_frame_rect(), [300, 560, 400, 50]);
    };
    write(GLib.build_filenamev([GLib.get_user_data_dir(), 'applications', `${id}.desktop`]), '[Desktop Entry]\nType=Application\n' +
        'Name=An App\nIcon=folder\nExec=python3 /tmp/src/tests/testwindow.py 4 stays\n');
    const app = () => Shell.AppSystem.get_default().lookup_app(`${id}.desktop`);
    await waitFor(app, 15000);
    reopening().notification?.destroy();
    app().activate();
    const first = await colourOf('apps-open');
    await wear('lagoon');
    await waitFor(() => reopening().notification, 10000);
    const {notification} = reopening(), was = skin.theme.windowStyle().colour;
    check('a message offers to start open apps again, and names them', notification?.body.includes('An App') &&
        notification.actions.length === 1, notification?.body);
    await test._shot('apps-offer');
    windowOf(4).delete(global.get_current_time());
    await waitFor(() => !windowOf(4), 5000);
    app().activate();
    const second = await colourOf('apps-stale');
    check('(such an app only changes once it is really started again)', isLike(second, first) && !isLike(second, was), `${second}`);
    const endBusy = pretendBusy(id);
    await sleep(300);
    await reopening().reopen();
    check('an app that is busy is left alone', Boolean(windowOf(4)));
    endBusy();
    notification?.actions[0]?.activate();
    const parts = [], sign = () => reopening()._sign;
    await waitFor(sign, 5000);
    const words = () => [sign()?._title.text, sign()?._detail.text].join(' ');
    check('a sign says what is still to come', words().includes('An App'), words());
    await test._shot('apps-progress');
    for (let i = 0; i < 200 && sign(); i++) {
        parts.push(sign()._fill.translation_x);
        await sleep(50);
    }
    check('its bar only grows', parts.length > 2 && parts.every((part, i) => !i || part >= parts[i - 1]), `${parts}`);
    check('it ends once the app is there again', Boolean(windowOf(4)) && reopening()._last?._title.text === 'Your apps are ready');
    await sleep(600);
    await test._shot('apps-ready');
    await sleep(2500);
    check('and goes by itself', reopening()._last?._actor === null);
    const third = await colourOf('apps-reopened');
    check('that does it: it has the new colours', isLike(third, was), `${third} ${was}`);
    s.set_boolean('super-apps', false);
    await waitFor(() => reopening().notification, 10000);
    check('and it is offered when the colours go', Boolean(reopening().notification));
    check('one message takes the place of the last', messages() === 1, `${messages()}`);
    await reopening().reopen();
    const last = await colourOf('apps-plain-again');
    check('then it looks as GNOME has it', !isLike(last, was) && !isLike(last, first), `${last}`);
    windowOf(4).delete(global.get_current_time());
    await sleep(500);
    await reopening().reopen();
    await sleep(1000);
    check('without a window it is only ended', !windowOf(4) && app().get_state() === Shell.AppState.STOPPED);
    s.set_string('super-theme', 'gravelight');
    await sleep(2500);
    s.set_boolean('super-apps', true);
    await sleep(2500);
    check('with nothing open there is no message', !reopening().notification);

    // Flatpak apps: only what was added goes again
    check('Flatpak apps get no leave unasked', !isThere(leaveFile));
    s.set_boolean('super-apps-flatpak', true);
    await sleep(500);
    check('they may read the two sheets, and no more', read(leaveFile).trim() ===
        '[Context]\nfilesystems=xdg-config/gtk-4.0/gtk.css:ro;xdg-config/gtk-3.0/gtk.css:ro;', read(leaveFile));
    s.set_boolean('super-apps-flatpak', false);
    await sleep(500);
    check('and may not once that is off', !isThere(leaveFile));
    const own = '[Context]\n# mine\nfilesystems=~/Games;!xdg-config/gtk-3.0/gtk.css;\n\n[Environment]\nA=b\n';
    write(leaveFile, own);
    s.set_boolean('super-apps-flatpak', true);
    await sleep(500);
    check('what the user has said stays, a no as well', /~\/Games;!xdg-config\/gtk-3.0\/gtk.css;xdg-config\/gtk-4.0\/gtk.css:ro;/
        .test(read(leaveFile)) && !/gtk-3.0\/gtk.css:ro/.test(read(leaveFile)), read(leaveFile));
    s.set_boolean('super-themes', false);
    await sleep(800);
    check('without a theme, all is as it was', !sheets() && read(leaveFile).trim() === own.trim(), read(leaveFile));

    // A style sheet of the user's own
    write(sheetOf('4'), 'window { color: red; }');
    await wear('lagoon');
    check('one of the user’s own stays, and the other is made', read(sheetOf('4')) === 'window { color: red; }' && sheets() === 2);
    s.set_boolean('super-desktop', false);
    await sleep(600);
    check('also when ours goes', read(sheetOf('4')) === 'window { color: red; }' && sheets() === 1);
    Gio.File.new_for_path(sheetOf('4')).delete(null);
    Gio.File.new_for_path(sheetOf('4')).make_symbolic_link('/tmp/home/elsewhere.css', null);
    s.set_boolean('super-desktop', true);
    await sleep(600);
    check('a link isn’t written through', !isThere('/tmp/home/elsewhere.css') && isThere(sheetOf('3')));
    Gio.File.new_for_path(sheetOf('4')).delete(null);

    // Dockster off, and on
    s.set_boolean('super-apps', false);
    await sleep(400);
    s.set_boolean('super-apps', true);
    await waitFor(() => sheets() === 2, 10000);
    const ours = sheets();
    Main.extensionManager.disableExtension('dockster@nicklestrange.github.io');
    await waitFor(() => !sheets(), 3000); // (GNOME 51 turns it off a little later)
    check('Dockster off: apps are as GNOME has them', ours === 2 && !sheets() && read(leaveFile).trim() === own.trim(),
        `${ours} ${sheets()} ${read(leaveFile)}`);
    await sleep(500);
    Main.extensionManager.enableExtension('dockster@nicklestrange.github.io');
    await waitFor(() => sheets() === 2, 60000);
    check('and on again: in the theme’s colours', sheets() === 2);
    await sleep(1000);
}
