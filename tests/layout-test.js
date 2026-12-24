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
System.exit(failed ? 1 : 0);
