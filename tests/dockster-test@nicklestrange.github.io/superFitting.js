// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-fitting" (extension.js): a taskbar that gets full, with a super theme and without. The title of a song makes room
// before the icons get smaller, and they get no smaller than they have to.

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

const WIDGETS = ['start-menu', 'cpu', 'memory', 'network', 'notifications', 'digital-clock', 'music'];
const SONG = {title: 'A Song with a Rather Long Name', artist: 'The Test Players', cover: '', playing: true};
const NONE = 'no theme', MANY = 60, SIZE = 32;

export async function superFittingChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks} = dock;
    const music = () => dock.widgetFor('show-music');
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('taskbar', true);
    s.set_boolean('shrink-icons', true);
    s.set_int('icon-size', SIZE);
    s.set_string('music-shows', 'cover-title');
    WIDGETS.forEach(key => s.set_boolean(`show-${key}`, true));
    await waitFor(music, 5000);
    let song = null;
    Object.defineProperty(music(), 'player', {get: () => song});
    const folder = `${GLib.get_home_dir()}/.local/share/applications`, ids = Array.from({length: MANY}, (_v, i) => `org.test.Many${i}`);
    ids.forEach(id => GLib.file_set_contents(`${folder}/${id}.desktop`, `[Desktop Entry]\nType=Application\nName=${id}\nExec=true\nIcon=folder\n`));
    await waitFor(() => Shell.AppSystem.get_default().lookup_app(`${ids.at(-1)}.desktop`), 10000);

    const sizes = []; // each that the icons had
    const {resizeIcons} = dock;
    dock.resizeIcons = () => {
        sizes.push(dock.iconSize);
        resizeIcons.call(dock);
    };
    const settle = async (ms = 600) => {
        await sleep(ms);
        await waitFor(() => !docks.superLoading.has(dock), 20000);
    };
    const pin = async count => {
        global.settings.set_strv('favorite-apps', ids.slice(0, count).map(id => `${id}.desktop`));
        await waitFor(() => dock.icons.length === count, 4000);
        await settle();
    };
    const play = async on => {
        song = on ? SONG : null;
        music().sync();
        await settle(on ? 1700 : 600); // (the title waits a little)
    };
    const {monitor: m} = dock, room = () => m.width - dock.placement.naturalSize()[0];
    const step = () => dock.placement.naturalSize()[0] / dock.iconSize; // px that one more px of the icons takes, or so
    const isSteady = async () => {
        const count = sizes.length;
        await sleep(700);
        return sizes.length === count;
    };

    for (const name of [NONE, 'gravelight', 'moongarden']) {
        if (name !== NONE)
            s.set_string('super-theme', name);
        s.set_boolean('super-themes', name !== NONE);
        sizes.length = 0; // (full, but for the first)
        await waitFor(() => (name === NONE ? !dock.skin?.on : dock.skin.name === name) && !docks.superLoading.has(dock) && dock.autohide.shown, 20000);
        check(`${name}: the icons soon have a size, and keep it`, sizes.length < 12 && await isSteady(), `${sizes.length}: ${sizes.slice(-8)}`);
        await play(false);
        await pin(4);
        const cover = music().width;
        await play(true);
        const whole = music().width;
        check(`${name}: with room, a song has its title`, whole > cover * 1.5 && dock.iconSize === SIZE, `${cover}, ${whole}`);
        await play(false);
        const each = dock.icons[0].width + dock.get_theme_node().get_length('spacing');
        const most = 4 + Math.floor(room() / each);
        await pin(most);
        check(`${name}: full, but not too full`, dock.iconSize === SIZE && room() >= 0 && room() < each * 1.5, `${most}: ${dock.iconSize}, ${room()}`);

        // As when a video starts: one more icon would be too many, but here only the title is
        sizes.length = 0;
        await play(true);
        await test._shot(`fit-${name}-song`);
        check(`${name}: a song then shows no title, and no icon gets smaller`, dock.iconSize === SIZE && !sizes.length && music().width === cover && room() >= 0,
            `${sizes}; ${cover}, ${music().width}; ${room()}`);
        await pin(most - 5);
        await sleep(1200);
        check(`${name}: with room again, the title is back`, music().width === whole && dock.iconSize === SIZE, `${music().width} of ${whole}; ${room()}`);
        await play(false);

        // As when an app plays before its icon is there: at first there is room for the title
        await pin(most - 1);
        await pin(most - 1 - Math.max(0, Math.ceil((whole - cover - room()) / each)));
        const fits = room() >= whole - cover, widths = new Set(), before = dock.icons.length;
        const seen = music().connect('notify::width', () => widths.add(music().width));
        song = SONG;
        music().sync();
        await sleep(300);
        global.settings.set_strv('favorite-apps', ids.slice(0, most).map(id => `${id}.desktop`));
        await settle(2000);
        music().disconnect(seen);
        check(`${name}: nor does the title come and go`, fits && ![...widths].some(width => width > cover) && music().width === cover && !(dock.iconSize < SIZE),
            `${before} of ${most}; ${fits}; ${[...widths]}; ${cover}`);
        await play(false);

        // Too much for it
        const wrong = [];
        for (const more of [1, 3, 8]) {
            await pin(most + more);
            const [size, spare] = [dock.iconSize, room()];
            if (size >= SIZE || spare < 0 || spare > step() * 1.35 || !await isSteady())
                wrong.push(`${more} more: ${size}, ${spare} px left of ${step().toFixed()} a step; ${sizes.slice(-6)}`);
        }
        await test._shot(`fit-${name}-full`);
        check(`${name}: with too many, icons get only as small as they must`, !wrong.length, wrong.join(' | '));
        await pin(most + 3);
        const down = dock.iconSize;
        await pin(most + 8);
        await pin(most + 3);
        check(`${name}: and as large as they were with fewer`, dock.iconSize === down, `${down}, ${dock.iconSize}`);
        await pin(most);
        check(`${name}: with room again, all is as large as it was`, dock.iconSize === SIZE && await isSteady(), dock.iconSize);
    }
    delete dock.resizeIcons;
    ['super-themes', 'super-theme', 'icon-size', 'taskbar', 'hide-mode', 'music-shows', 'shrink-icons', ...WIDGETS.map(key => `show-${key}`)].forEach(key => s.reset(key));
    await sleep(1500);
}
