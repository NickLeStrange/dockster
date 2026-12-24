// SPDX-License-Identifier: GPL-2.0-or-later
//
// pinned.js, the lists behind app folders: gjs -m tests/pinned-test.js
import Gio from 'gi://Gio';
import System from 'system';

const P = await import(
    `file://${Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_path()}/dockster@nicklestrange.github.io/dock/pinned.js`);

let failed = 0;
const test = (name, got, want) => {
    const ok = JSON.stringify(got) === JSON.stringify(want);
    failed += !ok;
    print(ok ? 'PASS' : 'FAIL', name, ok ? '' : `-- ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
};
// "a [b c] d": apps, and folders in brackets
const show = entries => entries.map(e => e.group ? `[${e.group.apps.join(' ')}]` : e.app).join(' ');
const work = {id: '1', name: 'Work', apps: ['b', 'c']};
const start = P.toEntries(['a', 'b', 'c', 'd'], [work]);

test('a folder is where its first app is', show(P.toEntries(['a', 'c', 'd', 'b'], [work])), 'a [b c] d');
test('apps no longer pinned are not in it', show(P.toEntries(['a', 'b', 'd'], [work])), 'a b d');
test('an app is in one folder only', show(P.toEntries(['a', 'b', 'c', 'd'], [work, {id: '2', name: 'X', apps: ['c', 'a', 'd']}])), '[a d] [b c]');
test('there and back', P.fromEntries(start), {favourites: ['a', 'b', 'c', 'd'], groups: [work]});
test('moving an app past a folder', show(P.placeApp(start, 'a', 'd')), '[b c] a d');
test('moving an app to the end', show(P.placeApp(start, 'a', null)), '[b c] d a');
test('pinning a new app', show(P.placeApp(start, 'z', 'group:1')), 'a z [b c] d');
test('moving a folder', show(P.placeGroup(start, 'group:1', 'a')), '[b c] a d');
test('a new folder', show(P.combine(start, 'd', 'a', {id: '2', name: 'New'})), '[a d] [b c]');
test('a new folder from two apps that are not pinned', show(P.combine(start, 'y', 'z', {id: '2', name: 'New'})), 'a [b c] d [z y]');
test('into a folder', show(P.combine(start, 'd', 'group:1', {})), 'a [b c d]');
test('into the folder it is in', show(P.combine(start, 'b', 'group:1', {})), 'a [b c] d');
test('from one folder into an app', show(P.combine(P.combine(start, 'd', 'group:1', {}), 'c', 'a', {id: '2', name: 'New'})), '[a c] [b d]');
test('out of a folder of two: no folder any more', show(P.placeApp(start, 'c', 'a')), 'c a b d');
test('separating', show(P.separate(start, 'group:1')), 'a b c d');
test('renaming', P.rename(start, 'group:1', 'Play')[1].group.name, 'Play');
test('taking an app off, and a folder with its apps', [show(P.remove(start, 'b')), show(P.remove(start, 'group:1'))], ['a c d', 'a d']);
test('a folder put back, its apps nowhere else', show(P.addGroup(P.toEntries(['a', 'b', 'd'], []), work)), 'a d [b c]');
test('names for new folders', [P.nameFor('GTK;Game;', 'Game;Logic;'), P.nameFor('Office;', 'Game;'), P.nameFor(null, 'Game;')], ['Games', 'Folder', 'Folder']);
System.exit(failed ? 1 : 0);
