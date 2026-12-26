// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "own-looks" (extension.js): looks the user made, on the dock and on the desktop.

import Cairo from 'cairo';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const FRAMES = 6, SIZE = 64;
const MEASURED_MS = 1500;

/** A ball that goes round, one frame beside another. */
function ball(file) {
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, SIZE * FRAMES, SIZE), cr = new Cairo.Context(surface);
    for (let i = 0; i < FRAMES; i++) {
        const turn = i / FRAMES * 2 * Math.PI;
        cr.setSourceRGB(1, 0.5, 0.1);
        cr.arc(SIZE * (i + 0.5) + Math.cos(turn) * 20, SIZE / 2 + Math.sin(turn) * 20, 10, 0, 7);
        cr.fill();
    }
    cr.$dispose();
    surface.writeToPNG(file.get_path());
}

const LOOKS = {
    clock: {name: 'Tile', widget: 'clock', width: 2, parts: [{box: true, width: 2, colour: '#1c71d8', round: 0.4}, {text: '{time}', width: 2, height: 0.6},
        {text: '{weekday}', width: 2, y: 0.62, height: 0.25}]},
    hands: {name: 'Hands', widget: 'clock', height: 3, parts: [{box: true, round: 1, colour: '#613583'}, {hand: 'hour', x: 0.25, y: 0.25, width: 0.5, height: 0.5},
        {hand: 'minute', x: 0.1, y: 0.1, width: 0.8, height: 0.8}]},
    bell: {name: 'Ball', widget: 'notifications', parts: [{picture: 'ball.png', frames: FRAMES, seconds: 0.6}]},
    start: {name: 'Start', widget: 'start', parts: [{box: true, round: 1, colour: '#26a269', move: 'breathe'}]},
    tray: {name: 'Tray', widget: 'tray', parts: [{box: true, colour: '#000000', opacity: 0.4}]},
    spaces: {name: 'Spaces', widget: 'workspaces', parts: [{box: true, when: 'current', colour: '#e5a50a'}, {text: '{number}'}]},
    apps: {name: 'Apps', widget: 'apps', parts: [{box: true, colour: '#a51d2d'}]},
    card: {name: 'Card', widget: 'card', parts: [{box: true, colour: '#3d3846'}, {text: '{name}', x: 1, width: 1.7, y: 0.3, height: 0.4, align: 'left'}]},
    meter: {name: 'Meter', widget: 'meter', parts: [{level: 'ring'}, {text: '{value}', x: 0.2, y: 0.3, width: 0.6, height: 0.4}]},
    weather: {name: 'Weather', widget: 'weather', parts: [{text: '{temperature}'}]},
    broken: {name: 'Broken', widget: 'trash', parts: [{picture: 'none.png'}]},
};
const CHOSEN = {
    'digital-clock-look': 'clock', 'desktop-analog-look': 'hands', 'notifications-look': 'bell', 'start-menu-look': 'start', 'tray-look': 'tray', 'workspaces-look': 'spaces',
    'background-apps-look': 'apps', 'desktop-card-look': 'card', 'meter-look': 'meter', 'weather-look': 'weather', 'trash-look': 'broken',
};
const SHOWN = ['start-menu', 'workspaces', 'cpu', 'background-apps', 'notifications', 'tray', 'weather', 'digital-clock', 'analog-clock', 'trash', 'notes'];

export async function ownLooksChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, m = dock.monitor, {docks} = dock, {desktop} = docks;
    Main.overview.hide();
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    SHOWN.forEach(name => s.set_boolean(`show-${name}`, true));
    const top = Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'dockster', 'looks']));
    for (const [id, look] of Object.entries(LOOKS)) {
        const folder = top.get_child(id);
        GLib.mkdir_with_parents(folder.get_path(), 0o700);
        GLib.file_set_contents(folder.get_child('look.json').get_path(), JSON.stringify(look));
    }
    ball(top.get_child('bell').get_child('ball.png'));
    ['analog-clock', 'notes'].forEach((name, i) => desktop.bring(`widget:show-${name}`, {x: m.x + 300 + i * 400, y: m.y + 300}));
    await sleep(1500);
    const widget = part => dock.widgets.find(({key}) => key === `show-${part}`), width = part => widget(part)?.width;
    const before = width('digital-clock');
    s.set_value('own-looks', new GLib.Variant('a{ss}', CHOSEN));
    await sleep(1500);
    await test._shot('own-looks');
    check('the user’s own looks are on the dock', width('digital-clock') !== before, [before, width('digital-clock')]);
    const {_loaded: loaded} = docks.ownLooks;
    check('all but the one with something missing', loaded.size === Object.keys(LOOKS).length - 1 && !loaded.has('broken') && widget('trash')?.width > 10, [...loaded]);

    const {lookClock} = docks, moving = () => lookClock._followers.size;
    check('those that move do, and only those', moving() >= 2, moving());
    let beats = 0;
    const followers = [...lookClock._followers.values()], were = followers.map(({beat}) => beat);
    followers.forEach((follower, i) => (follower.beat = () => {
        beats++;
        were[i]();
    }));
    await sleep(MEASURED_MS);
    check('at every beat', beats > 10, beats);

    s.set_value('own-looks', new GLib.Variant('a{ss}', {}));
    check('back to what they had', await waitFor(() => width('digital-clock') === before && !moving(), 4000), [width('digital-clock'), before, moving()]);
    await test._shot('own-looks-none');
    ['desktop-items', 'own-looks', 'hide-mode', ...SHOWN.map(name => `show-${name}`)].forEach(key => s.reset(key));
    await sleep(600);
}
