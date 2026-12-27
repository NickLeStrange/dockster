// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "panels" (extension.js): how the start menu, menus and all else that opens from the dock comes, goes and looks.

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const BLUR = 'blur-my-shell@aunetx';
const FULL = BoxPointer.PopupAnimation.FULL;

const colourAt = async (x, y) => {
    const [c] = await new Shell.Screenshot().pick_color(x, y);
    return [c.red, c.green, c.blue];
};
/** While the start menu is dragged larger and smaller: how far, in px, the blur behind it is off in each frame. */
async function blurWhileResizing(test, bubble, target, mouse) {
    const blurs = [];
    const look = actor => {
        if (actor.has_style_class_name?.('bms-popup-blurred-widget') && actor.mapped)
            blurs.push(actor);
        actor.get_children().forEach(look);
    };
    look(Main.uiGroup);
    const edges = actor => {
        const rect = actor.get_transformed_extents(), from = rect.get_top_left(), to = rect.get_bottom_right();
        return [from.x, from.y, to.x, to.y];
    };
    const off = [], tall = new Set();
    const drawn = global.stage.connect('after-paint', () => {
        const want = edges(target);
        tall.add(Math.round(want[3] - want[1]));
        off.push(Math.min(...blurs.map(blur => Math.max(...edges(blur).map((v, i) => Math.abs(v - want[i]))))));
    });
    const [x, y] = mouse.middle(bubble.grips.grips.get('top-right'));
    await mouse.move(x, y);
    await mouse.button('PRESSED');
    await mouse.move(x + 150, y - 120, 30);
    test._shot('panels-blur-resizing');
    await mouse.move(x - 40, y + 60, 40);
    await mouse.button('RELEASED');
    global.stage.disconnect(drawn);
    return {blurs: blurs.length, sizes: tall.size, frames: off.length, worst: Math.round(Math.max(...off)),
        late: off.filter(v => v > 3).length};
}
const poseOf = a => [a.translation_x, a.translation_y, a.scale_x, a.scale_y, a.rotation_angle_z, a.rotation_angle_x, a.rotation_angle_y].map(v => Math.round(v * 100)).join();
const REST = [0, 0, 100, 100, 0, 0, 0].join();

export async function panelsChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks} = dock;
    Main.overview.hide();
    await waitFor(() => !Main.overview.visible, 4000);
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    ['start-menu', 'clipboard', 'digital-clock', 'weather', 'notifications', 'notes'].forEach(name => s.set_boolean(`show-${name}`, true));
    await sleep(1500);
    const start = () => dock.widgetFor('show-start-menu');
    start().activate();
    const {bubble} = start(), box = bubble._boxPointer;
    await waitFor(() => poseOf(box) === REST && box.opacity === 255, 3000);
    await sleep(200);
    check('at first it is as the theme has it', !bubble.skin && box.mapped && poseOf(box) === REST);
    await test._shot('panels-theme');
    bubble.close(FULL);
    await waitFor(() => !box.visible, 2000);

    // ---- Coming and going ----
    const bad = [], flickers = [];
    s.set_int('panels-speed', 50);
    for (const name of s.settings_schema.get_key('start-menu-animation').get_range().recursiveUnpack()[1].slice(2)) {
        s.set_string('start-menu-animation', name);
        const shades = [], drawn = global.stage.connect('after-paint', () => shades.push(box.visible ? box.opacity : 0));
        bubble.open(FULL);
        await sleep(90);
        const coming = [poseOf(box), box.opacity];
        await test._shot(`panels-${name}`);
        const there = await waitFor(() => poseOf(box) === REST && box.opacity === 255, 2500);
        const shown = shades.splice(0);
        if (shown.some((shade, i) => shade < shown[i - 1]))
            flickers.push(`${name}: ${shown}`);
        bubble.close(FULL);
        await sleep(120);
        const going = [poseOf(box), box.opacity], seen = box.visible;
        const gone = await waitFor(() => !box.visible, 2500);
        global.stage.disconnect(drawn);
        if (shades.some((shade, i) => shade > shades[i - 1]))
            flickers.push(`${name}, going: ${shades}`);
        if ((coming[0] === REST && coming[1] === 255) || !there || !seen || (going[0] === REST && going[1] === 255) || !gone || poseOf(box) !== REST)
            bad.push(`${name}: ${coming} ${there} ${seen} ${going} ${gone} ${poseOf(box)}`);
    }
    check('it comes and goes in each way', !bad.length, bad.join('; '));
    check('without a flicker', !flickers.length, flickers.join('; '));
    bubble.open(FULL);
    await sleep(80);
    bubble.close(FULL);
    await sleep(80);
    bubble.open(FULL);
    await sleep(1500);
    check('opened again while it goes, it stays', bubble.isOpen && box.visible && poseOf(box) === REST && box.opacity === 255, `${poseOf(box)} ${box.opacity}`);
    bubble.close(FULL);
    await sleep(1200);
    s.set_string('start-menu-animation', 'none');
    bubble.open(FULL);
    check('or at once', box.visible && poseOf(box) === REST && box.opacity === 255);
    bubble.close(FULL);
    check('both ways', !box.visible);
    await sleep(100);
    ['start-menu-animation', 'panels-speed'].forEach(key => s.reset(key));

    // ---- From its start, whatever it is and however slowly it is drawn ----
    s.set_string('panels-animation', 'spin');
    const follow = async (actorOf, open, hitchAt = -1) => {
        const sizes = [];
        const drawn = global.stage.connect('after-paint', () => {
            const actor = actorOf();
            if (!actor?.visible)
                return;
            sizes.push(actor.scale_x);
            if (sizes.length === hitchAt)
                GLib.usleep(300000);
        });
        open();
        await waitFor(() => sizes.at(-1) === 1, 3000);
        await sleep(100);
        global.stage.disconnect(drawn);
        return {sizes, leap: Math.max(...sizes.map((size, i) => size - (sizes[i - 1] ?? 0.2)))};
    };
    const wholly = ({sizes, leap}) => sizes[0] < 0.4 && leap < 0.4 && sizes.at(-1) === 1;
    const icon = dock.appIcons[0], place = dock.placement.shownRect(), short = ({sizes, leap}) => `${leap}: ${sizes.slice(0, 12).map(v => v.toFixed(2))}`;
    const byIcon = await follow(() => icon.menu?._boxPointer, () => icon.openMenu());
    check('an icon’s menu comes as the panels do', wholly(byIcon), short(byIcon));
    icon.menu.close(FULL);
    await waitFor(() => !icon.menu._boxPointer.visible, 2000);
    const {dockMenu} = dock, openDockMenu = () => dockMenu.openAt(dock.monitor.x + 300, place.y - 40);
    const byDock = await follow(() => dockMenu._boxPointer, openDockMenu, 3);
    check('the dock’s menu too, and a slow frame doesn’t make it leap', wholly(byDock), short(byDock));
    dockMenu.close(BoxPointer.PopupAnimation.NONE);

    // ---- Its corners ----
    s.set_string('panels-style', 'own');
    s.set_string('panels-colour', '#ff0000');
    await sleep(200);
    openDockMenu();
    await waitFor(() => poseOf(dockMenu._boxPointer) === REST && dockMenu._boxPointer.opacity === 255, 3000);
    await sleep(300);
    const actor = dockMenu.skin, [x, y] = actor.get_transformed_position(), {width} = actor;
    const [corner, inside] = [await colourAt(x + 1, y + 1), await colourAt(x + width / 2, y + 4)];
    check('a menu’s background is as round as its edge', inside[0] > 200 && inside[1] < 60 && !(corner[0] > 200 && corner[1] < 60), `${corner}; ${inside}`);
    await test._shot('panels-corners');
    dockMenu.close(BoxPointer.PopupAnimation.NONE);
    ['panels-style', 'panels-colour'].forEach(key => s.reset(key));

    // ---- Menus and fly-outs each their own way ----
    const clipboard = dock.widgetFor('show-clipboard');
    clipboard.activate();
    await sleep(800);
    const {bubble: flyOut} = clipboard;
    flyOut.close(BoxPointer.PopupAnimation.NONE);
    const turnOf = async (pointer, open) => {
        open();
        await sleep(60);
        const turn = Math.abs(pointer().rotation_angle_z);
        await waitFor(() => poseOf(pointer()) === REST && pointer().opacity === 255, 6000);
        return turn;
    };
    const menuTurns = () => turnOf(() => dockMenu._boxPointer, openDockMenu), flyOutTurns = () => turnOf(() => flyOut._boxPointer, () => flyOut.open(FULL));
    s.set_string('menus-animation', 'slide');
    const own = [await menuTurns(), dockMenu.close(BoxPointer.PopupAnimation.NONE), await flyOutTurns()];
    flyOut.close(BoxPointer.PopupAnimation.NONE);
    check('menus can have an animation of their own', own[0] === 0 && own[2] > 1, own);
    s.set_string('panels-animation', 'fade');
    s.set_string('menus-animation', 'spin');
    s.set_int('menus-speed', 25);
    const others = [await flyOutTurns(), flyOut.close(BoxPointer.PopupAnimation.NONE), await menuTurns()];
    dockMenu.close(BoxPointer.PopupAnimation.NONE);
    check('and the other way round', others[0] === 0 && others[2] > 1, others);
    const time = async () => {
        const start = GLib.get_monotonic_time();
        await menuTurns();
        dockMenu.close(BoxPointer.PopupAnimation.NONE);
        return (GLib.get_monotonic_time() - start) / 1000;
    };
    const slow = await time();
    s.set_string('panels-animation', 'spin');
    s.set_string('menus-animation', 'same');
    const usual = await time();
    check('and a speed, unless they go as the fly-outs do', slow > 1300 && usual < 900, `${slow}, ${usual} ms`);
    ['panels-animation', 'menus-animation', 'menus-speed'].forEach(key => s.reset(key));

    // ---- Colours ----
    const show = async name => {
        bubble.open(BoxPointer.PopupAnimation.NONE);
        await sleep(500);
        await test._shot(`panels-${name}`);
        const said = [bubble.colour.join(), bubble.actor.has_style_class_name('dockster-panel-light'), Boolean(bubble.skin?.mapped)];
        bubble.close(BoxPointer.PopupAnimation.NONE);
        await sleep(100);
        return said.join(' ');
    };
    s.set_string('panels-style', 'own');
    s.set_string('panels-colour', '#ffe0b0');
    const light = await show('light');
    check('in a colour of their own, dark on light', light === '255,224,176 true true', light);
    s.set_string('panels-fill', 'linear');
    const gradient = await show('gradient');
    check('or a gradient', gradient.endsWith('false true'), gradient);
    s.set_int('panels-transparency', 40);
    await show('see-through');
    s.set_string('panels-style', 'dock');
    const same = await show('dock');
    check('or the dock’s', same.startsWith(docks.all[0].look.background.colour.join()), same);
    s.set_string('panels-style', 'own');
    for (const icon of dock.placedItems.filter(item => item.placeKey?.startsWith?.('widget:') && item !== start())) {
        const panel = icon.bubble ?? icon._bubble;
        if (!panel)
            continue;
        icon.activate();
        await sleep(500);
        if (panel.isOpen)
            await test._shot(`panels-${icon.placeKey.split(':')[1]}`);
        panel.close(BoxPointer.PopupAnimation.NONE);
        await sleep(100);
    }
    const board = dock.widgetFor('show-notes')._stickies.openBoard(dock.monitorIndex);
    await sleep(600);
    await test._shot('panels-board');
    check('the board of notes too', Boolean(board._skin?.mapped) && board.opacity === 255);
    board.close();
    await sleep(500);
    const opened = dock.icons.find(icon => icon.windows.includes(win));
    s.set_boolean('preview-focused-app', true);
    dock.previews.open(opened);
    await sleep(700);
    check('and the previews of windows', dock.previews._popup?.get_first_child().name === 'docksterPanel' && dock.previews._popup.opacity === 255);
    await test._shot('panels-previews');
    dock.previews.close();
    const app = dock.appIcons[0];
    app.openMenu();
    await sleep(500);
    const menu = dock.menuManager.activeMenu;
    check('menus too', Boolean(menu?.skin?.mapped), String(menu));
    await test._shot('panels-menu');
    menu?.close(BoxPointer.PopupAnimation.NONE);

    // ---- Blur my Shell ----
    if (Main.extensionManager.lookup(BLUR)) {
        s.reset('panels-fill');
        s.set_string('panels-style', 'theme');
        Main.extensionManager.enableExtension(BLUR);
        await sleep(2000);
        s.set_int('panels-transparency', 0);
        await sleep(300);
        bubble.open(BoxPointer.PopupAnimation.NONE); // as GNOME has it at first: Blur my Shell blurs that by itself
        await sleep(800);
        const plain = await blurWhileResizing(test, bubble, bubble.box, hand(sleep));
        check('Blur my Shell keeps up while the start menu is resized, in the theme\'s colours', plain.blurs && plain.sizes > 20 && !plain.late, JSON.stringify(plain));
        bubble.close(BoxPointer.PopupAnimation.NONE);
        s.set_int('panels-transparency', 40);
        await sleep(300);
        bubble.open(BoxPointer.PopupAnimation.NONE);
        const blurred = await waitFor(() => bubble.skin.blurred, 4000);
        await sleep(500);
        check('Blur my Shell blurs behind it, once', blurred && !bubble.box.has_style_class_name('bms-popup-blurred'), bubble.box.style_class);
        await test._shot('panels-blurred');
        const glass = await blurWhileResizing(test, bubble, bubble.skin, hand(sleep));
        check('and see-through', glass.blurs && glass.sizes > 20 && !glass.late, JSON.stringify(glass));
        bubble.close(BoxPointer.PopupAnimation.NONE);
        s.set_boolean('panels-blur', false);
        await sleep(500);
        bubble.open(BoxPointer.PopupAnimation.NONE);
        await sleep(800);
        check('the switch for it works', !bubble.skin.blurred);
        bubble.close(BoxPointer.PopupAnimation.NONE);
        Main.extensionManager.disableExtension(BLUR);
        await sleep(500);
    }
    ['preview-focused-app', 'panels-style', 'panels-colour', 'panels-fill', 'panels-transparency', 'panels-blur', 'hide-mode', 'show-start-menu', 'show-clipboard', 'show-digital-clock',
        'show-weather', 'show-notifications', 'show-notes', 'start-menu-size'].forEach(key => s.reset(key));
    await sleep(500);
}
