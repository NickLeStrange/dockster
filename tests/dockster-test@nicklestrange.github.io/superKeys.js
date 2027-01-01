// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-keys" (extension.js): a super theme by keyboard, and high contrast.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const THEMES = ['gravelight', 'teahouse', 'lagoon', 'moongarden'];
const TEST = 'io.github.dockster.Test.desktop', OTHER = 'io.github.dockster.Other.desktop';

export async function superKeysChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), {docks, settings: s, monitor: m} = dock, mouse = hand(sleep);
    const {press} = typist(sleep), K = Clutter, {dockKeys} = docks.hotkeys;
    const theirs = new Gio.Settings({schema_id: 'org.gnome.desktop.a11y.interface'});
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    global.settings.set_strv('favorite-apps', [TEST, OTHER]);
    s.set_string('hide-mode', 'fixed');
    for (const key of ['show-start-menu', 'show-trash', 'show-digital-clock', 'show-cpu', 'show-memory'])
        s.set_boolean(key, true);
    await mouse.move(m.x + 800, m.y + 200);
    const group = Main.ctrlAltTabManager._items.find(item => item.root === dock);
    const at = () => global.stage.key_focus, ends = () => [...dock.skin._ends.values()].filter(end => end.widget && end.visible);
    const orbs = () => ends().map(end => end.widget), focus = () => Main.ctrlAltTabManager.focusGroup(group, global.get_current_time());
    const icon = id => dock.icons.find(one => one.app.get_id() === id);
    for (const name of THEMES) {
        s.set_string('super-theme', name);
        s.set_boolean('super-themes', true);
        const isRow = name === 'teahouse'; // its meters stand among the rest
        await waitFor(() => dock.skin.on && dock.skin.name === name && [...dock.skin._slots.values()].every(slot => slot._looks.length) &&
            (isRow || ends().length === 2) && !docks.superLoading.has(dock), 25000);
        // Without a graphics card a new theme holds up the screen for a moment, and this finger with it: a tap of a
        // hotkey would be held down
        for (let calm = 0; calm < 8;) {
            const before = Date.now();
            await sleep(100);
            calm = Date.now() - before < 200 ? calm + 1 : 0;
        }

        // ---- Numbers ----
        await press(K.KEY_Super_L, K.KEY_z);
        await sleep(400);
        if (!dockKeys.isOpen) { // the first time, without a graphics card, drawing them can take as long as a tap may
            await press(K.KEY_Super_L, K.KEY_z);
            await sleep(400);
        }
        const keys = [...dockKeys.items].map(([key, item]) => [key, dock.skin.endOf(item)?._keyLabel ?? item.frame._key]);
        check(`${name}: each thing has a number that shows, meters too`, keys.length === 7 && dock.usableItems.length === 7 && keys.every(([key, label]) => label.mapped && label.text === key),
            keys.map(([key, label]) => `${key}/${label.text}/${label.mapped}`));
        const own = dock.skin.stateOf(icon(TEST)).fields.key;
        await test._shot(`super-keys-${name}-numbers`);
        await press(K.KEY_Escape);
        await sleep(300);
        check(`${name}: only those, and then none`, own === '' && dock.skin.stateOf(icon(TEST)).fields.key === '1' && keys.every(([, label]) => !label.visible), own);

        // ---- From icon to icon ----
        focus();
        await sleep(400);
        const been = [], rings = [];
        for (let i = 0; i < 9; i++) {
            const now = at(), place = now?.slot ?? now;
            if (!been.includes(now)) {
                been.push(now);
                rings.push(Boolean(place?._ring?.mapped));
            }
            if (i === 1 || i === 5)
                await test._shot(`super-keys-${name}-focus-${i}`);
            await press(K.KEY_Right);
        }
        for (let i = 0; i < 9; i++)
            await press(K.KEY_Left);
        if (!been.includes(at()))
            been.unshift(at());
        await sleep(100);
        const there = isRow ? been.map(item => item.key).filter(key => ['show-cpu', 'show-memory'].includes(key)).length
            : ends().filter(end => been.includes(end)).length;
        check(`${name}: the arrow keys go to everything, meters too`, been.length === 7 && there === 2, `${been.length} ${there}`);
        check(`${name}: what they are on has a ring`, rings.every(Boolean), rings);
        await test._shot(`super-keys-${name}-focus-first`);
        if (!isRow) {
            check(`${name}: the dock stays in use at its ends`, dock._hasKeys && ends().includes(at()));
            const {widget} = at();
            let used = 0;
            widget.activate = () => used++; // (it would start an app, and there would be one more icon)
            await press(K.KEY_Return);
            delete widget.activate;
            check(`${name}: Enter uses the meter`, used === 1, used);
            await press(K.KEY_Menu);
            await sleep(500);
            check(`${name}: the Menu key opens its menu`, Boolean(dock.menuManager.activeMenu));
            await press(K.KEY_Escape);
            await sleep(400);
            if (!dock._hasKeys)
                focus();
        }
        await press(K.KEY_Escape);
        await sleep(300);
        const left = [...dock.skin._slots.values(), ...ends()].filter(one => one._ring);
        check(`${name}: Escape goes back to the window, and no ring is left`, !dock._hasKeys && !left.length, left.length);
    }

    // ---- Hiding a meter ----
    const [first] = orbs(), hidden = () => s.get_strv('hidden-icons');
    await press(K.KEY_Super_L, K.KEY_z);
    await sleep(300);
    const [key] = [...dockKeys.items].find(([, item]) => item === first), code = K[`KEY_${key}`];
    await press(K.KEY_h);
    await press(code);
    await sleep(700);
    check('a meter at an end hides by its number as well', !dock.placedItems.includes(first) && ends().length === 1, hidden());
    await press(K.KEY_Super_L, K.KEY_z);
    await sleep(700);
    const again = [...dockKeys.items].find(([, item]) => item.key === first.key), end = dock.skin.endOf(again?.[1]);
    check('and shows faintly with the numbers', end?.opacity === 110 && end._keyLabel.mapped, `${end?.opacity}`);
    await press(K.KEY_h);
    if (again)
        await press(K[`KEY_${again[0]}`]);
    await sleep(700);
    check('the same brings it back', ends().length === 2 && ends().every(one => one.opacity === 255), hidden());

    // ---- The radial dock ----
    await press(K.KEY_Super_L, K.KEY_r);
    await waitFor(() => docks.radial.ring?.settled, 6000);
    await press(K.KEY_Right);
    await press(K.KEY_Right);
    await sleep(500);
    await test._shot('super-keys-radial');
    check('on the radial dock it has a ring too', at()?.slot?._ring?.mapped && docks.radial.ring.items.includes(at()), String(at()));
    await press(K.KEY_Escape);
    await sleep(600);

    // ---- What opens ----
    await mouse.click(dock.widgetFor('show-start-menu'));
    await sleep(900);
    await press(K.KEY_Down);
    await press(K.KEY_Down);
    await sleep(300);
    await test._shot('super-keys-start');
    const edge = at()?.get_theme_node?.().get_box_shadow();
    check('in what opens it has an edge', edge?.inset && edge.spread === 2, String(at()));
    await press(K.KEY_Escape);
    await press(K.KEY_Escape);
    await mouse.move(m.x + 800, m.y + 200);
    await sleep(600);

    // ---- High contrast ----
    s.set_value('super-widgets', s.get_default_value('super-widgets'));
    theirs.set_boolean('high-contrast', true);
    await waitFor(() => docks.contrast.on && !dock.skin.on, 3000);
    await sleep(900);
    const {red, green, blue, alpha} = dock.look.backdrop.bgActor.get_theme_node().get_background_color();
    check('high contrast sets the theme aside', !dock.skin.on && [red, green, blue, alpha].join() === '0,0,0,255' && dock.widgets.every(widget => !widget.superLook),
        [red, green, blue, alpha]);
    check('and the choice is kept', s.get_boolean('super-themes') && s.get_string('super-theme') === 'moongarden');
    await test._shot('super-keys-contrast');
    theirs.set_boolean('high-contrast', false);
    check('it comes back afterwards', await waitFor(() => dock.skin.on && ends().length === 2, 9000));
    await sleep(500);
    check('nothing of it is left on', !St.Settings.get().high_contrast);
    await test._shot('super-keys-after');
}
