// SPDX-License-Identifier: GPL-2.0-or-later
//
// layout.js, the order and places of what is on the dock: gjs -m tests/layout-test.js
import Gio from 'gi://Gio';
import System from 'system';

const L = await import(
    `file://${Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_path()}/dockster@nicklestrange.github.io/shared/layout.js`);

let failed = 0;
const test = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    failed += !ok;
    print(ok ? 'PASS' : 'FAIL', name, ok ? '' : `-- ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
};
const usual = ['a', 'b', 'running', 'folder:x', 'widget:t', 'show-apps'];

test('the usual order', L.arrange(usual, []), usual);
test('the user’s order', L.arrange(usual, ['widget:t', 'a', 'folder:x', 'b', 'running', 'show-apps']), ['widget:t', 'a', 'folder:x', 'b', 'running', 'show-apps']);
test('pinned apps in GNOME’s order, in the places the user gave them', L.arrange(['b', 'a', ...usual.slice(2)], ['a', 'widget:t', 'b', 'running', 'folder:x', 'show-apps']),
    ['b', 'widget:t', 'a', 'running', 'folder:x', 'show-apps']);
test('something new goes after what it usually follows', L.arrange([...usual.slice(0, 5), 'widget:u', 'show-apps'], ['widget:t', ...usual.slice(0, 4), 'show-apps']),
    ['widget:t', 'widget:u', 'a', 'b', 'running', 'folder:x', 'show-apps']);
test('what is gone is left out', L.arrange(['a', 'running'], ['widget:t', 'running', 'a', 'show-apps']), ['running', 'a']);
test('moving', L.move(usual, 'widget:t', 'a'), ['widget:t', 'a', 'b', 'running', 'folder:x', 'show-apps']);
test('moving to the end', L.move(['a', 'b', 'c'], 'a', null), ['b', 'c', 'a']);
test('moving onto itself changes nothing', L.move(['a', 'b'], 'a', 'a'), ['a', 'b']);

const at = (connector, workspace) => ({connector, workspace, connected: ['DP-1', 'DP-2']});
test('no place: everywhere', L.shownHere(undefined, at('DP-1', 0)), true);
test('on one display only', ['DP-1', 'DP-2'].map(c => L.shownHere(['a', ['DP-2'], []], at(c, 0))), [false, true]);
test('on one workspace only', [0, 1].map(w => L.shownHere(['a', [], [1]], at('DP-1', w))), [false, true]);
test('on a display that isn’t connected: everywhere', L.shownHere(['a', ['HDMI-1'], []], at('DP-1', 0)), true);
const off = L.togglePlace([], 'a', 0, 'DP-1', ['DP-1', 'DP-2']);
test('switching a display off', off, [['a', ['DP-2'], []]]);
test('the last place can’t be switched off', L.togglePlace(off, 'a', 0, 'DP-2', ['DP-1', 'DP-2']), off);
test('all on again: no place is kept', L.togglePlace(off, 'a', 0, 'DP-1', ['DP-1', 'DP-2']), []);

// The taskbar.
const w = name => `widget:show-${name}`, places = {apps: 'left', start: 'left'};
const all = ['a', 'running', 'folder:x', w('start-menu'), w('digital-clock'), w('cpu'), w('tray'), w('workspaces'), w('notifications'), 'show-apps'];
const taskbar = ['show-apps', 'a', 'running', 'folder:x', w('cpu'), w('workspaces'), 'fly-out', w('notifications'), w('tray'), w('digital-clock')];
test('a taskbar’s usual order', L.taskbarKeys(all), [w('start-menu'), ...taskbar]);
test('the arrow isn’t an app', L.arrange(taskbar, ['fly-out', 'show-apps', 'a']).indexOf('fly-out'), 0);
test('usual areas', ['a', 'folder:x', 'show-apps', w('start-menu'), w('cpu'), 'fly-out'].map(key => L.areaOf(key, [], places)), ['left', 'left', 'left', 'left', 'right', 'right']);
test('apps in the middle, start menu at the left', ['a', 'running', w('start-menu')].map(key => L.areaOf(key, [], {apps: 'centre', start: 'left'})), ['centre', 'centre', 'left']);
const moved = L.setArea([], w('cpu'), 'left', places);
test('somewhere else', [moved, L.areaOf(w('cpu'), moved, places)], [[[w('cpu'), 'left']], 'left']);
test('back where it usually is: nothing is kept', L.setArea(moved, w('cpu'), 'right', places), []);
test('undone: exactly as it was', L.undone(['a', 'b', 'c'], ['a', 'c'], ['a', 'c']), ['a', 'b', 'c']);
test('undone: what came since stays', L.undone(['a', 'b', 'c'], ['a', 'c'], ['a', 'c', 'd']), ['a', 'b', 'c', 'd']);
test('undone: what was added goes', L.undone(['a'], ['a', 'b'], ['b', 'c', 'a']), ['c', 'a']);
test('undone: one with a name isn’t there twice', L.undone([['x', 'X', ['1', '2']]], [['x', 'X', ['1']]], [['x', 'X', ['1']], ['y', 'Y', []]]),
    [['x', 'X', ['1', '2']], ['y', 'Y', []]]);
test('undone: a folder keeps the name and apps it got since', L.undone([['x', 'Old', ['a', 'b', 'c']]], [['x', 'Old', ['a', 'b']]], [['x', 'New', ['a', 'b', 'd']]]),
    [['x', 'New', ['a', 'b', 'c', 'd']]]);
test('only widgets go in the fly-out, not the start menu', [w('cpu'), w('start-menu'), 'a', 'folder:x', 'show-apps'].map(key => L.areaOf(key, [[key, 'fly-out']], places)),
    ['fly-out', 'left', 'left', 'left', 'left']);
test('what is in the fly-out', [['dock-fly-out', 'show-cpu'], ['show-cpu']].map(on => {
    const settings = {get_boolean: key => on.includes(key), get_strv: () => [w('cpu'), w('memory')], get_value: () => ({deepUnpack: () => [[w('memory'), 'fly-out']]})};
    return [L.flownOut(settings, false), L.flownOut(settings, true)];
}), [[[w('cpu')], []], [[w('cpu')], []]]);
System.exit(failed ? 1 : 0);
