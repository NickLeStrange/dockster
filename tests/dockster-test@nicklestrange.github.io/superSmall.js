// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "super-small" (extension.js): with small icons on an ordinary screen, what is written on the dock in each
// super theme is still large enough to read.

import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const LEAST = 10; // px high, the letters with the room they have above and below
const WIDGETS = ['start-menu', 'cpu', 'memory', 'gpu', 'network', 'music', 'notifications', 'digital-clock', 'calendar'];
const SONG = {title: 'A Song with a Rather Long Name', artist: 'The Test Players', cover: '', playing: true};

const STRIPS = ['azure-vista', 'skyline-seven']; // their Show desktop button is a strip in the corner
const ENTRIES = ['gravelight', 'sea-glass', 'afterglow', ...STRIPS]; // whose start menu is looked at

/** From the top of the bar to its bottom, in the corner of the screen, also what is drawn. */
function stripChecks(check, name, {showDesktop: button, skin, monitor, x, y, width, height}) {
    const said = box => [box.x1, box.y1, box.x2, box.y2].map(Math.round).join();
    const box = button.get_transformed_extents(), drawn = button.slot._looks[0];
    const [left, top] = drawn.get_transformed_position(), edge = monitor.x + monitor.width;
    const found = {x1: box.get_x(), y1: box.get_y(), x2: box.get_x() + box.get_width(), y2: box.get_y() + box.get_height()};
    check(`${name}: Show desktop is flush with the corner, all of the bar's height`, skin.isStrip(button) &&
        said(found) === said({x1: edge - button.width, y1: y, x2: edge, y2: y + height}) && x + width === edge,
    `${said(found)} ${edge} ${y} ${height}`);
    check(`${name}: what is drawn is there too`, Math.abs(left - found.x1) < 1 &&
        Math.abs(top - y - skin.theme.number(skin.theme.dock, 'slots-at', 10) * skin.unit) < 2, `${left} ${top}`);
    const other = dock => dock.placedItems.filter(item => item !== button && item.mapped);
    const last = Math.max(...other(button.dock).map(item => item.get_transformed_extents().get_x() + item.width));
    check(`${name}: and nothing else is under it`, last <= found.x1, `${last} ${found.x1}`);
    button.setZoom(1.5);
    check(`${name}: it doesn't zoom`, button.scale_x === 1);
}

/** The entries of the start menu, if the theme draws them: those that are chosen or pointed at, and no others. */
async function entryChecks(test, name, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), button = dock.widgets.find(({key}) => key === 'show-start-menu');
    const mouse = hand(sleep), {monitor: m} = dock;
    await mouse.move(m.x + 4, m.y + 300);
    button.emit('clicked', 1);
    const menu = button._ready;
    await waitFor(() => menu.isOpen, 3000);
    const drawn = () => menu.columns.flatMap(({rows}) => rows).filter(row => row._look);
    if (!dock.skin.theme.entry) {
        await sleep(400);
        check(`${name}: its start menu has plain entries`, !drawn().length);
        button.emit('clicked', 1);
        return;
    }
    const row = menu.columns.find(({apps}) => apps).rows[1], chosen = () => drawn().filter(one => one !== row);
    check(`${name}: the chosen entry is drawn by the theme`, await waitFor(() => chosen().length === 1 &&
        chosen()[0]._look._shown.has('chosen'), 8000), `${drawn().length}`);
    const [x, y] = row.get_transformed_position();
    await mouse.move(x + row.width - 30, y + row.height / 2);
    check(`${name}: so is the one the pointer is on`, await waitFor(() => row._look?._shown.has('hover'), 8000));
    await sleep(900);
    const [left, top] = row._look.get_transformed_position(), ground = row.get_theme_node().get_background_color();
    check(`${name}: right behind it, without the plain colour`, Math.abs(left - x) < 1 && Math.abs(top - y) < 1 &&
        ground.alpha === 0 && row.child.get_first_child() === row._look, `${left} ${x} ${top} ${y} ${ground.alpha}`);
    await test._shot(`entry-${name}`);
    await mouse.move(m.x + 4, m.y + 300);
    check(`${name}: and it goes when the pointer does`, await waitFor(() => !row._look._shown.has('hover'), 3000));
    button.emit('clicked', 1);
    check(`${name}: closed, the menu keeps none`, await waitFor(() => !drawn().length, 3000));
}

/** As the overview goes, the room the dock keeps has the wallpaper before all is as it was. */
async function edgeChecks(check, {monitor: m}, {sleep, waitFor}) {
    const {overview, layoutManager: {overviewGroup}} = Main, {height} = Main.layoutManager.getWorkAreaForMonitor(m.index);
    const strips = () => overviewGroup.get_children().filter(({name}) => name === 'docksterOverviewEdge');
    const windows = global.get_window_actors().map(actor => actor.meta_window);
    windows.forEach(window => window.minimize());
    St.Settings.get().uninhibit_animations();
    await sleep(600);
    overview.show();
    await waitFor(() => !overview.animationInProgress, 4000);
    await sleep(300);
    const [strip] = strips(), seen = [];
    check('in the overview the strip by the dock doesn’t show', strips().length === 1 && strip.opacity === 0);
    check('it reaches from the room for windows to the edge', strip?.y + strip?.height === m.y + m.height &&
        strip.width === m.width && strip.height < m.height - height + 1, `${strip?.y} ${strip?.height}`);
    overview.hide();
    const [leaving] = strips(); // (made anew: a window may be where it goes now)
    leaving?.connect('notify::opacity', () => seen.push(leaving.opacity));
    await waitFor(() => !overview.visible, 4000);
    check('it is all there as the overview goes, and gone after it', seen.at(-1) > 240 && !strips().length, seen.join());
    St.Settings.get().inhibit_animations();
    windows.forEach(window => window.unminimize());
}

/** All that is written in it, whatever state it is for. */
const texts = layers => layers.flatMap(layer => layer.kind === 'text' ? [layer] : texts(layer.layers ?? []));

export async function superSmallChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {docks} = dock;
    const find = key => dock.widgets.find(widget => widget.key === `show-${key}`);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('taskbar', true);
    s.set_int('icon-size', 32);
    s.set_string('music-shows', 'cover-title');
    s.set_boolean('taskbar-show-desktop', true);
    WIDGETS.forEach(key => s.set_boolean(`show-${key}`, true));
    await waitFor(() => WIDGETS.every(find), 5000);
    Object.defineProperty(find('music'), 'player', {get: () => SONG});
    s.set_boolean('super-themes', true);
    for (const name of ['gravelight', 'teahouse', 'lagoon', 'moongarden', 'azure-vista', 'sea-glass',
        'skyline-seven', 'afterglow']) {
        s.set_string('super-theme', name);
        const {skin} = dock;
        await waitFor(() => skin.name === name && !docks.superLoading.has(dock) && dock.autohide.shown, 20000);
        find('music').refresh();
        await sleep(900);
        const ends = [...skin._ends.values()].flatMap(end => end._holder.get_children());
        ends.forEach(look => look.setState('numbers', true));
        const jobs = [...skin._slots.values()].map(slot => slot._key).filter(Boolean).map(key => JSON.parse(key)[0]);
        const written = jobs.flatMap(job => texts(skin.pictures.get(job).layers))
            .filter(({field}) => field !== 'count'); // (badges are drawn otherwise)
        const small = written.filter(({size, h}) => Math.max(size, Math.min(11, h)) < LEAST);
        check(`${name}: all that is written is large enough`, written.length > 2 && !small.length,
            small.map(({field, size, h}) => `${field} ${size.toFixed(1)} in ${h.toFixed(1)}`).join());
        await sleep(300);
        await test._shot(`small-${name}`);
        if (STRIPS.includes(name))
            stripChecks(check, name, dock);
        else
            check(`${name}: Show desktop is a widget as others are`, !skin.isStrip(dock.showDesktop));
        ends.forEach(look => look.setState('numbers', false));
        if (ENTRIES.includes(name))
            await entryChecks(test, name, dock, {sleep, waitFor});
    }
    await edgeChecks(check, dock, {sleep, waitFor});
}
