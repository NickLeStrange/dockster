// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "more-apps" (extension.js): with too many apps for the screen, some go under a button, so that icons keep
// their size.

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop', BLUR = 'blur-my-shell@aunetx';
const MANY = 60, SIZE = 40;

export async function moreAppsChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks, moreApps: more} = dock, mouse = hand(sleep);
    const m = dock.monitor, away = () => mouse.move(m.x + 700, m.y + 300);
    s.set_string('hide-mode', 'fixed');
    s.set_int('icon-size', SIZE);
    s.set_boolean('show-digital-clock', true);
    const folder = `${GLib.get_home_dir()}/.local/share/applications`, ids = Array.from({length: MANY}, (_v, i) => `org.test.Many${i}`);
    ids.forEach(id => GLib.file_set_contents(`${folder}/${id}.desktop`, `[Desktop Entry]\nType=Application\nName=${id}\nExec=true\nIcon=folder\n`));
    await waitFor(() => Shell.AppSystem.get_default().lookup_app(`${ids.at(-1)}.desktop`), 10000);
    const settle = async () => {
        await sleep(600);
        await waitFor(() => !docks.superLoading.has(dock), 20000);
    };
    const pin = async count => {
        global.settings.set_strv('favorite-apps', ids.slice(0, count).map(id => `${id}.desktop`));
        await waitFor(() => dock.icons.length === count + 2, 4000); // the two that run aren't pinned
        await settle();
    };
    const along = () => dock.vertical ? 1 : 0;
    const room = () => (dock.vertical ? m.height - dock.placement.topEdge + m.y : m.width) - dock.placement.naturalSize()[along()] -
        (dock.isTaskbar ? 0 : 2 * dock.placement.gap);
    const each = () => dock.icons.find(icon => icon.visible)[dock.vertical ? 'height' : 'width'] + dock.get_theme_node().get_length('spacing');
    const shown = () => dock.icons.filter(icon => icon.visible).map(({key}) => key), gone = () => more.apps.map(app => app.get_id());
    const isWhole = () => dock.icons.length === shown().length + gone().length && gone().every(id => !shown().includes(id));
    let changes = 0;
    more.connect('notify::visible', () => changes++);
    const isSteady = async () => {
        const before = [changes, gone().join()];
        await sleep(900);
        return before[0] === changes && before[1] === gone().join();
    };
    Main.activateWindow(win);
    await away();

    const WAYS = {
        'on a taskbar': () => s.set_boolean('taskbar', true),
        'with a super theme': async () => {
            s.set_string('super-theme', 'gravelight');
            s.set_boolean('super-themes', true);
            await waitFor(() => dock.skin.name === 'gravelight' && !docks.superLoading.has(dock) && dock.autohide.shown, 20000);
        },
        'on a dock': () => {
            s.set_boolean('super-themes', false);
            s.set_boolean('taskbar', false);
        },
        'at the side': () => s.set_string('position', 'left'),
    };
    for (const [way, begin] of Object.entries(WAYS)) {
        const say = what => `${way}: ${what}`;
        await pin(3);
        await begin();
        await settle();
        check(say('with room there is no button'), !more.visible && dock.iconSize === SIZE && isWhole(), `${gone()}; ${dock.iconSize}`);
        const most = 3 + Math.floor(room() / each());
        await pin(most);
        check(say('nor when it is just full'), !more.visible && room() >= 0, `${most}: ${gone()}; ${room()} of ${each()}`);
        await pin(most + 1);
        await away();
        await test._shot(`more-${way.replaceAll(' ', '-')}`);
        check(say('one too many, and what isn’t pinned goes under a button, but not what is in use'), more.visible && gone()[0] === OTHER && shown().includes(TEST) &&
            room() >= 0 && isWhole(), `${gone()}; ${room()}`);
        check(say('all icons keep their size'), dock.iconSize === SIZE, dock.iconSize);
        check(say('it goes on standing still'), await isSteady(), `${changes}`);
        check(say('the button has the marks of its apps, and is where their windows go'), dock.iconFor(OTHER) === more && more.marks.get_n_children() > 0 &&
            dock.iconFor(TEST) !== more, more.marks.get_n_children());

        await mouse.click(more);
        await sleep(500);
        await test._shot(`more-${way.replaceAll(' ', '-')}-open`);
        check(say('a click shows them'), more.stack?.isOpen && more.stack.items.map(({app}) => app.get_id()).join() === gone().join(), `${more.stack?.items.length}`);
        await mouse.click(more.stack.items.find(({app}) => app.get_id() === OTHER));
        await sleep(900);
        check(say('a click on one goes to it, and it is on the bar'), !more.stack.isOpen && shown().includes(OTHER) && gone().includes(TEST) &&
            global.display.focus_window?.get_title() === 'Other App', `${gone()}; ${global.display.focus_window?.get_title()}`);
        Main.activateWindow(win);
        await settle();

        await pin(most + 6);
        const last = `${ids[most + 5]}.desktop`;
        check(say('many too many: the last of the pinned go too, the first stay'), gone().includes(last) && gone().includes(OTHER) && shown().includes(`${ids[0]}.desktop`) &&
            dock.iconSize === SIZE && room() >= 0 && room() < 2.2 * each() && isWhole() && await isSteady(), `${gone()}; ${room()} of ${each()}; ${dock.iconSize}`);
        s.set_boolean('shrink-icons', true);
        await settle();
        await settle();
        check(say('the icons get smaller instead, if the user likes that better'), !more.visible && dock.iconSize < SIZE && isWhole(), `${gone()}; ${dock.iconSize}`);
        s.set_boolean('shrink-icons', false);
        await settle();
        await settle();
        check(say('and back'), more.visible && dock.iconSize === SIZE && room() >= 0, `${dock.iconSize}; ${room()}`);
        s.set_boolean('fit-icons', false);
        await settle();
        check(say('or nothing at all is done about it'), !more.visible && dock.iconSize === SIZE && isWhole());
        s.reset('fit-icons');
        await pin(3);
        check(say('with room again, all are back'), !more.visible && isWhole() && dock.iconSize === SIZE, gone());
    }

    // ---- Each window by itself, titles, and the blur ----
    s.reset('position');
    s.set_boolean('taskbar', true);
    s.set_boolean('taskbar-titles', true);
    await settle();
    await pin(45);
    check('titles are narrow before any app goes', more.visible && dock.titleWidth === 48 && dock.iconSize === SIZE && room() >= 0, `${dock.titleWidth}, ${dock.iconSize}, ${room()}`);
    if (Main.extensionManager.lookup(BLUR)) {
        Main.extensionManager.enableExtension(BLUR);
        s.set_int('panels-transparency', 40);
        await sleep(2000);
        await mouse.click(more);
        check('what opens has the look of Blur my Shell', await waitFor(() => more.stack.skin?.blurred, 4000), more.stack.skin?.style_class);
        await sleep(400);
        await test._shot('more-blurred');
        more.stack.close(false);
        Main.extensionManager.disableExtension(BLUR);
        s.reset('panels-transparency');
    }
    await pin(0);
    ['taskbar', 'taskbar-titles', 'super-theme', 'super-themes', 'icon-size', 'show-digital-clock', 'hide-mode', 'shrink-icons'].forEach(key => s.reset(key));
    await sleep(1500);
}
