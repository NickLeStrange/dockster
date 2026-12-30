// SPDX-License-Identifier: GPL-2.0-or-later
//
// The parts "looks", "themes" and "themes-two" (extension.js): every look of every widget, on the dock, at a side, on a taskbar and on the
// desktop. The first has the widgets' own, the others half of the themes each.

const WIDGETS = ['start-menu', 'workspaces', 'cpu', 'memory', 'notes', 'clipboard', 'passwords', 'screenshot', 'background-apps', 'notifications', 'tray',
    'weather', 'digital-clock', 'analog-clock', 'calendar', 'trash', 'music', 'magnifier', 'mindmaps', 'startup', 'pet'];
const ON_DESKTOP = WIDGETS.filter(name => !['workspaces', 'memory', 'background-apps'].includes(name));

/** For each part, which looks of the dock and which of the desktop it has, from one up to another. */
const PARTS = {looks: [[0, 20], [0, 11]], themes: [[20, 40], [11, 31]], 'themes-two': [[40, 64], [31, 51]]};

export async function lookChecks(test, dock, part, {sleep, waitFor}) {
    const [[first, end], [firstLarge, endLarge]] = PARTS[part];
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock, {desktop} = docks;
    const choices = key => s.settings_schema.get_key(key).get_range().recursiveUnpack()[1];
    const keys = s.settings_schema.list_keys().filter(key => key.endsWith('-look') && !['stack-look', 'taskbar-tile-look', 'fly-out-look', 'music-sound-look'].includes(key));
    const own = keys.filter(key => !key.startsWith('desktop-')), larger = keys.filter(key => key.startsWith('desktop-'));
    check('sixty looks each, and more on the desktop', own.length === 20 && larger.length === 7 && own.every(key => choices(key).length === (key === 'music-look' ? 64 : 60)) &&
        larger.every(key => choices(key).length === (key === 'desktop-meter-look' ? 41 : 51)), keys.map(key => `${key} ${choices(key).length}`));
    const boxOf = actor => [...actor.get_transformed_position(), ...actor.get_transformed_size()];
    /** What isn't there, or is over the edges of the screen; a dock at a side is longer than that, and scrolls. */
    const wrongOf = (name, actors, isUpright = false) => {
        const boxes = actors.map(boxOf), wrong = [];
        boxes.forEach(([x, y, w, h], i) => {
            if (!(w > 10 && h > 10) || x < m.x - 1 || y < m.y - 1 || x + w > m.x + (isUpright ? 100 : m.width + 1) ||
                !isUpright && y + h > m.y + m.height + 1)
                wrong.push(`${name}: ${actors[i].accessible_name} ${[x, y, w, h].map(Math.round)}`);
        });
        return wrong;
    };
    s.set_string('hide-mode', 'fixed');
    WIDGETS.forEach(name => s.set_boolean(`show-${name}`, true));
    await sleep(1500);
    const on = async (name, how, settle) => {
        const wrong = [];
        for (let i = first; i < end; i++) {
            own.forEach(key => s.set_string(key, choices(key)[i % choices(key).length]));
            await sleep(settle);
            wrong.push(...wrongOf(`${name} ${i}`, dock.widgets.filter(widget => widget.mapped && widget.width), dock.vertical));
            if (how(i))
                await test._shot(`looks-${name}-${`${i}`.padStart(2, '0')}`);
        }
        return wrong;
    };
    const below = await on('dock', () => true, 500);
    check('all on the dock', !below.length, below);
    s.set_string('position', 'left');
    await sleep(700);
    const beside = await on('side', i => i % 5 === 0, 350);
    check('and at a side', !beside.length, beside);
    s.reset('position');
    s.set_boolean('taskbar', true);
    await sleep(1200);
    const along = await on('taskbar', i => i % 5 === 0, 450);
    check('and on a taskbar', !along.length, along);
    s.set_boolean('taskbar', false);
    await sleep(900);

    ON_DESKTOP.forEach((name, i) => desktop.bring(`widget:show-${name}`, {x: m.x + 190 + i % 5 * 330, y: m.y + 90 + Math.floor(i / 5) * 175}));
    await waitFor(() => ON_DESKTOP.every(name => desktop.itemFor(`widget:show-${name}`)), 3000);
    const there = [];
    for (let i = firstLarge; i < endLarge; i++) {
        larger.forEach(key => s.set_string(key, choices(key)[i % choices(key).length]));
        await sleep(700);
        there.push(...wrongOf(`desktop ${i}`, ON_DESKTOP.map(name => desktop.itemFor(`widget:show-${name}`).icon)));
        await test._shot(`looks-desktop-${`${i}`.padStart(2, '0')}`);
    }
    check('and on the desktop', !there.length, there);
    [...keys, 'desktop-items', 'hide-mode', 'taskbar', ...WIDGETS.map(name => `show-${name}`)].forEach(key => s.reset(key));
    await sleep(800);
}
