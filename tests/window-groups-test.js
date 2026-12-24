// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which windows go with which app (shared/windowGroups.js), and what an AppImage's file says (shared/appImage.js).

import System from 'system';

import {imageOffset, linkedPath, nameFrom} from '../dockster@nicklestrange.github.io/shared/appImage.js';
import {classOf, whoIs, withRule} from '../dockster@nicklestrange.github.io/shared/windowGroups.js';

let failed = 0;
function check(name, got, wanted) {
    const [a, b] = [got, wanted].map(v => JSON.stringify(v));
    if (a !== b) {
        failed++;
        print(`FAIL ${name}: ${a}, not ${b}`);
    }
}

check('a window without an app goes by its class', [whoIs('window:3', 'Pop'), classOf('class:Pop'), classOf('a.desktop'), whoIs('a.desktop')],
    ['class:Pop', 'Pop', null, 'a.desktop']);
check('one goes with another', withRule({}, 'a', 'b'), {a: 'b'});
check('or with a third instead', withRule({a: 'b'}, 'a', 'c'), {a: 'c'});
check('with one that goes with another, it goes with that one', withRule({b: 'c'}, 'a', 'b'), {b: 'c', a: 'c'});
check('what went with it moves on', withRule({x: 'a'}, 'a', 'b'), {x: 'b', a: 'b'});
check('never round in a circle', withRule({a: 'b'}, 'b', 'a'), {b: 'a'});
check('nor with itself', withRule({x: 'y'}, 'a', 'a'), {x: 'y'});

for (const [file, name] of [['Krita-5.2.2-x86_64.AppImage', 'Krita'], ['some_app.appimage', 'Some app'], ['nvim-linux-x86_64.appimage', 'Nvim'],
    ['Audacity.AppImage', 'Audacity'], ['My Paint-v1.2.AppImage', 'My Paint'], ['-1.0.AppImage', '-1.0.AppImage'], ['balenaEtcher-1.18.11-x64.AppImage', 'BalenaEtcher']])
    check(`the name of ${file}`, nameFrom(file), name);
const elf = new Uint8Array(64), view = new DataView(elf.buffer);
elf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1]);
view.setBigUint64(40, 1000n, true);
view.setUint16(58, 64, true);
view.setUint16(60, 3, true);
check('where the image begins', imageOffset(elf), 1192);
elf[4] = 1;
view.setUint32(32, 500, true);
view.setUint16(46, 40, true);
view.setUint16(48, 2, true);
check('in one for 32 bits', imageOffset(elf), 580);
check('not in any other file', [imageOffset(new Uint8Array(64)), imageOffset(elf.slice(0, 20))], [null, null]);
check('links in it', [linkedPath('.DirIcon', 'a/b.png'), linkedPath('a/b/c', '../d'), linkedPath('x', '/usr/i.svg'), linkedPath('x', '../../etc/passwd'),
    linkedPath('a/x', '..')], ['a/b.png', 'a/d', 'usr/i.svg', null, null]);

if (failed)
    System.exit(1);
print('window groups and AppImages: all as they should be');
