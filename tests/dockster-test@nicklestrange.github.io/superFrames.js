// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-frames" (extension.js): the frames of fly-outs and menus move in each super theme, on panels of any size,
// and stand still when nothing should move.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {hand} from './desktop.js';

/** Three frames that go round the whole panel, and something in the middle of its lower edge */
const OWN = `<supertheme format="1" name="Moving frame">
  <material name="iron" dark="#101010" base="#606060" light="#ffffff"/>
  <dock height="84"><plate w="w" h="h" material="iron"/></dock>
  <slot for="*"><icon/></slot>
  <panel frame="40" bleed="20">
    <image file="frames.svg" fit="stretch" frames="3" seconds="0.6"/>
    <group animate="float" amount="4" seconds="2"><plate cx="w/2" cy="h" r="12" material="iron" bevel="6"/></group>
  </panel>
</supertheme>`;
const STRIP = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="320">${['red', 'lime', 'blue'].map((colour, i) =>
    `<rect x="${i * 320 + 4}" y="4" width="312" height="312" fill="none" stroke="${colour}" stroke-width="8"/>`).join('')}</svg>`;

const all = actor => [actor, ...actor.get_children().flatMap(all)];
const kind = actor => actor?.constructor.name;
const isFilm = actor => kind(actor) !== 'SuperLook' && actor.get_children().length > 1 &&
    actor.get_children().every(page => kind(page) === 'Drawing');
const isPicture = actor => ['Drawing', 'Sparks'].includes(kind(actor)) || isFilm(actor);
const placeOf = actor => [...actor.get_transformed_position(), ...actor.get_transformed_size()];

export async function superFramesChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {skin, docks} = dock, mouse = hand(sleep);
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    ['calendar', 'trash', 'start-menu'].forEach(key => s.set_boolean(`show-${key}`, true));
    const find = key => dock.widgets.find(widget => widget.key === `show-${key}`);
    const frameOf = panel => panel?.skin?._frame;
    const parts = frame => all(frame).slice(1);
    const seen = frame => parts(frame).map(on => [on.opacity, on.rotation_angle_z.toFixed(2), on.translation_x.toFixed(2),
        on.translation_y.toFixed(2)].join()).join(' ');
    const effects = frame => parts(frame).filter(on => on.get_effects().length);
    const sparks = frame => frame.get_children().filter(on => on.constructor.name === 'SuperLook' && !on._byField.length &&
        kind(on.get_children()[0]) === 'Sparks' && on._lengths.length);
    const near = (a, b, by = 3) => Math.abs(a - b) <= by;
    const open = async key => {
        const widget = find(key);
        widget.activate();
        await waitFor(() => frameOf(widget.bubble ?? widget._bubble ?? widget.menu)?._look, 8000);
        await sleep(800);
        return widget.bubble ?? widget._bubble ?? widget.menu;
    };

    for (const theme of ['gravelight', 'teahouse', 'lagoon', 'moongarden']) {
        s.set_string('super-theme', theme);
        s.set_boolean('super-themes', true);
        await waitFor(() => skin.on && skin.name === theme && !skin.pictures.isBusy && dock.opacity === 255, 40000);
        await sleep(500);
        let calendar = await open('calendar');
        const frame = frameOf(calendar), [x, y, w, h] = placeOf(calendar.skin), before = seen(frame);
        await sleep(500);
        check(`${theme}: the frame of a fly-out moves`, before && seen(frame) !== before, before.slice(0, 200));
        await test._shot(`super-frame-${theme}`);
        if (theme === 'gravelight' || theme === 'lagoon') {
            const [bed] = sparks(frame), [sx, sy, sw, sh] = bed ? placeOf(bed.get_children()[0]) : [];
            check(`${theme}: sparks rise along its whole lower edge`, bed && near(sx + sw / 2, x + w / 2) && sw > w * 0.85 &&
                near(sy + sh, y + h, 50), [sx, sy, sw, sh, '|', x, y, w, h].join());
        }
        if (theme === 'lagoon' || theme === 'moongarden') {
            const [shader] = effects(frame), [ex, ey, ew, eh] = shader ? placeOf(shader) : [], edge = theme === 'lagoon' ? 6 : 8;
            check(`${theme}: its shader is as large as the panel`, shader && near(ex, x + edge) && near(ey, y + edge) &&
                near(ew, w - 2 * edge) && near(eh, h - 2 * edge), [ex, ey, ew, eh, '|', x, y, w, h].join());
        }
        if (theme === 'teahouse') {
            const twigs = parts(frame).filter(on => on.rotation_angle_z).map(on => on.get_parent());
            const middles = twigs.map(on => on.get_transformed_position()[0]);
            check('teahouse: a twig sways in each upper corner', twigs.length === 2 && near(middles[0], x) &&
                near(middles[1], x + w - 320), `${middles.join()} | ${x} ${w}`);
        }
        if (theme === 'moongarden') {
            const fly = parts(frame).filter(on => isFilm(on) && on.translation_y);
            const at = fly.map(on => placeOf(on));
            check('moongarden: a firefly is by the lower left corner', at.length === 1 && at[0][0] - x < 90 && y + h - at[0][1] < 50,
                `${at.join(' ')} | ${x} ${y} ${w} ${h}`);
        }
        calendar.close();
        await sleep(500);

        // A small one: nothing hangs over what is in it.
        find('trash').openMenu();
        await waitFor(() => frameOf(dock.menuManager.activeMenu)?._look, 8000);
        await sleep(700);
        const menu = dock.menuManager.activeMenu, small = frameOf(menu), [mx, , mw] = placeOf(menu.skin);
        const pictures = small.get_children().filter(on => kind(on) === 'SuperLook' && on.opacity)
            .flatMap(on => on.get_children().filter(isPicture));
        const hasSome = pictures.length || !['gravelight', 'lagoon'].includes(theme); // (the others hide theirs there)
        const over = pictures.map(placeOf).filter(([ox, , ow]) => ox < mx - 60 || ox + ow > mx + mw + 60);
        check(`${theme}: on a small menu nothing sticks out`, hasSome && !over.length, `${pictures.map(kind)} ${over.join(' ')} | ${mx} ${mw}`);
        await test._shot(`super-frame-menu-${theme}`);
        menu.close();
        await sleep(400);

        // Animations off
        desktop.set_boolean('enable-animations', false);
        await sleep(300);
        calendar = await open('calendar');
        const still = seen(frameOf(calendar));
        await sleep(500);
        check(`${theme}: with animations off it stands still`, seen(frameOf(calendar)) === still && !docks.lookClock?.running);
        calendar.close();
        desktop.reset('enable-animations');
        await sleep(400);
    }
    // One of somebody's own
    const folder = GLib.build_filenamev([GLib.get_user_data_dir(), 'dockster', 'super-themes', 'movingframe']);
    GLib.mkdir_with_parents(folder, 0o755);
    GLib.file_set_contents(`${folder}/theme.xml`, OWN);
    GLib.file_set_contents(`${folder}/frames.svg`, STRIP);
    s.set_string('super-theme', 'movingframe');
    await waitFor(() => skin.on && skin.theme?.name === 'Moving frame' && !skin.pictures.isBusy && dock.opacity === 255, 40000);
    const mine = await open('calendar'), own = frameOf(mine), nine = own?.get_children().find(on => on.constructor.name === 'Nine');
    const turned = new Set();
    for (let i = 0; i < 12; i++) {
        turned.add(nine?._at);
        await sleep(100);
    }
    const [px, py, pw, ph] = placeOf(mine.skin), [nx, ny, nw, nh] = nine ? placeOf(nine) : [];
    check('a frame in several pictures goes through them, all round the panel', turned.size === 3 && nx < px && ny < py &&
        nw > pw && nh > ph, [...turned].join());
    const knob = own?.get_children().find(on => on.constructor.name === 'SuperLook'), [kx, ky] = knob ? placeOf(knob) : [];
    check('what is in the middle of a side stays there', near(kx, px + (pw - 320) / 2) && near(ky, py + ph - 320),
        [kx, ky, '|', px, py, pw, ph].join());
    await test._shot('super-frame-own');
    mine.close();
    await sleep(500);

    // On sharper screens: the frame is as wide as on others, and what is in the panel isn't under it.
    for (const wanted of [1.25, 2]) {
        const scale = await test._setScale(wanted), percent = `${Math.round(scale * 100)}%`;
        for (const theme of ['movingframe', 'gravelight']) {
            s.set_string('super-theme', theme);
            await sleep(500);
            await waitFor(() => skin.on && !skin.pictures.isBusy && dock.opacity === 255, 40000);
            const panel = await open('calendar'), [x, y, w, h] = placeOf(panel.skin), name = `super-frame-${theme}-${percent}`;
            await test._shot(name);
            if (theme === 'movingframe') {
                const shot = GdkPixbuf.Pixbuf.new_from_file(`${GLib.getenv('DOCKSTER_TEST_OUT')}/${name}.png`), px = shot.get_pixels();
                const isBright = (across, down) => {
                    const at = Math.round(down * scale) * shot.rowstride + Math.round(across * scale) * shot.n_channels;
                    return Math.max(...px.slice(at, at + 3)) > 200;
                };
                // (the line is 8 px wide, all round)
                const line = by => [isBright(x + by, y + h / 2), isBright(x + w - by, y + h / 2), isBright(x + w / 2, y + by)];
                check(`${percent}: the frame is where it should be, and as wide`, line(4).every(Boolean) && !line(12).some(Boolean) &&
                    !line(24).some(Boolean), `${line(4)} | ${line(12)} | ${line(24)} at ${x},${y} ${w}x${h}`);
            }
            panel.close();
            await sleep(500);
        }
    }
    await test._setScale(1);

    await mouse.move(dock.monitor.x + 900, dock.monitor.y + 200);
    await waitFor(() => !docks.lookClock?.running || dock.isSeen, 2000);
    check('closed ones leave nothing that asks for frames', ![...skin.clock._followers.keys()].some(actor =>
        actor.constructor.name === 'PanelFrame' && actor.mapped)); // (they are kept, hidden, for the next time)
    ['super-themes', 'super-theme', 'hide-mode', 'show-calendar', 'show-trash', 'show-start-menu'].forEach(key => s.reset(key));
    await sleep(500);
}
