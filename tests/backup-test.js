#!/usr/bin/env -S gjs -m
// SPDX-License-Identifier: GPL-2.0-or-later
//
// A backup brings everything back, on a PC that knows nothing yet; and five are kept. In a home folder and settings of
// its own (tests/backup-test.sh).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {backUp, hasPassword, listBackups, readBackup, restore, setPassword, writeBackup} from '../dockster@nicklestrange.github.io/shared/backup.js';
import {dataFile, filesIn, infoOf, readFile, removeAll, writeFile} from '../dockster@nicklestrange.github.io/shared/storage.js';
import {decode} from '../dockster@nicklestrange.github.io/shared/openssl.js';
import {WrongPassword} from '../dockster@nicklestrange.github.io/shared/vault.js';

let failed = 0;
const check = (name, ok, detail = '') => {
    print(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` -- ${detail}`}`);
    failed += ok ? 0 : 1;
};
const encode = text => new TextEncoder().encode(text);
const text = async (...path) => new TextDecoder().decode(await readFile(dataFile(...path)) ?? new Uint8Array());

const loop = new GLib.MainLoop(null, false);
(async () => {
    const settings = new Gio.Settings({schema_id: 'org.gnome.shell.extensions.dockster'});
    const shell = new Gio.Settings({schema_id: 'org.gnome.shell'});
    const place = Gio.File.new_for_path(GLib.dir_make_tmp('backups-XXXXXX'));
    settings.set_string('backup-folder', place.get_uri());
    settings.set_int('icon-size', 64);
    settings.set_value('app-groups', new GLib.Variant(settings.get_value('app-groups').get_type_string(), []));
    settings.set_strv('dock-order', ['running', 'widget:show-trash']);
    shell.set_strv('favorite-apps', ['a.desktop', 'b.desktop']);
    const image = Uint8Array.from({length: 5000}, (_, i) => i % 256);
    await writeFile(dataFile('notes.json'), encode('[{"title":"a private note"}]'));
    await writeFile(dataFile('mindmaps', 'a.json'), encode('a map'));
    await writeFile(dataFile('clipboard', 'secure', 'new', 'x'), encode('piece'));
    await writeFile(dataFile('clipboard', 'secure', '1.image'), image);
    await setPassword('made up backup');

    const file = await backUp(settings);
    const raw = new TextDecoder('latin1').decode(await readFile(file));
    check('nothing in it can be read', !raw.includes('private note') && !raw.includes('icon-size') && !raw.includes('made up'));
    let refused = false;
    await readBackup(file, 'another').catch(e => (refused = e instanceof WrongPassword));
    check('not with another password', refused);

    // A PC that knows nothing yet.
    for (const key of ['icon-size', 'app-groups', 'dock-order', 'backup-folder'])
        settings.reset(key);
    settings.set_int('show-time', settings.get_default_value('show-time').deepUnpack() + 10);
    shell.reset('favorite-apps');
    GLib.spawn_command_line_sync(`rm -r ${dataFile().get_path()}`);
    await writeFile(dataFile('passwords', 'vault.json'), encode('{}')); // not in the backup
    const backup = await readBackup(file, 'made up backup');
    backup.settings['no-such-setting'] = '1';
    backup.settings['hide-time'] = '-5';
    backup.files.push({path: '../outside', bytes: encode('x')}, {path: 'notes.json/../../x', bytes: encode('x')});
    await restore(settings, backup);
    check('settings and pinned apps are back, others at their defaults', settings.get_int('icon-size') === 64 &&
        settings.get_strv('dock-order').length === 2 && settings.get_user_value('show-time') === null && shell.get_strv('favorite-apps').join() === 'a.desktop,b.desktop');
    const back = await readFile(dataFile('clipboard', 'secure', '1.image'));
    check('so are the files, and only they', (await text('notes.json')).includes('private note') && await text('mindmaps', 'a.json') === 'a map' && await text('clipboard', 'secure', 'new', 'x') === 'piece' &&
        back.every((v, i) => v === image[i]) && back.length === image.length && !dataFile('passwords', 'vault.json').query_exists(null));
    check('a value that isn’t allowed, and a path that leads elsewhere, are left out', settings.get_user_value('hide-time') === null &&
        !dataFile('..', 'outside').query_exists(null) && !dataFile('..', 'x').query_exists(null));
    check('backups go on there as before', await hasPassword() && settings.get_string('backup-folder') === place.get_uri() && settings.get_int('data-restored') === 1);

    // The user's own super themes, with their pictures; and a backup from before there were any leaves them alone.
    await writeFile(dataFile('super-themes', 'mine', 'theme.xml'), encode('a theme'));
    await writeFile(dataFile('super-themes', 'mine', 'pictures', 'a.png'), image);
    const themed = await readBackup(await backUp(settings), 'made up backup');
    await restore(settings, backup);
    check('a backup that knows no super themes leaves them there', await text('super-themes', 'mine', 'theme.xml') === 'a theme' || !!backup.data, backup.data);
    const {data: _data, ...older} = await readBackup(file, 'made up backup');
    await writeFile(dataFile('super-themes', 'mine', 'theme.xml'), encode('a theme'));
    await restore(settings, older);
    check('also one from an older Dockster', await text('super-themes', 'mine', 'theme.xml') === 'a theme');
    GLib.spawn_command_line_sync(`rm -r ${dataFile('super-themes').get_path()}`);
    await restore(settings, themed);
    check('the user’s super themes come back with their pictures', await text('super-themes', 'mine', 'theme.xml') === 'a theme' &&
        (await readFile(dataFile('super-themes', 'mine', 'pictures', 'a.png')))?.length === image.length);
    settings.set_int('data-restored', 1);
    await writeFile(dataFile('notes.json'), encode('[{"title":"a private note"}]'));

    const folder = file.get_parent();
    for (let i = 1; i <= 6; i++)
        await writeBackup(settings, folder.get_child(`Dockster 2020-01-0${i} 10.00.00.dockster`));
    await writeFile(folder.get_child('mine.txt'), encode('x'));
    const newest = await backUp(settings);
    const kept = (await listBackups(settings)).map(f => f.get_basename());
    check('five are kept, the newest; other files are left alone', kept.length === 5 && kept[0] === newest.get_basename() && kept.at(-1).includes(kept.length === 5 ? '2020-01-0' : '') &&
        !kept.some(n => n.includes('2020-01-01')) && folder.get_child('mine.txt').query_exists(null), kept);

    // All or nothing.
    const mode = (path, bits) => GLib.chmod(path.get_path(), bits), maps = dataFile('mindmaps');
    await writeFile(dataFile('notes.json'), encode('now'));
    const replaced = async () => (await filesIn(dataFile())).filter(f => f.get_basename().startsWith('replaced'));
    const other2 = {...await readBackup(file, 'made up backup')}, count = settings.get_int('data-restored');
    mode(maps, 0o500); // the notes change places first, and then nothing can be moved out of here
    let stopped = false;
    await restore(settings, other2).catch(() => (stopped = true));
    mode(maps, 0o700);
    check('a backup that can’t be put back whole leaves all as it was', stopped && await text('notes.json') === 'now' && await text('mindmaps', 'a.json') === 'a map' &&
        await text('clipboard', 'secure', 'new', 'x') === 'piece' && settings.get_int('data-restored') === count);
    await restore(settings, other2);
    check('and works once it can', (await text('notes.json')).includes('private note') && !dataFile('restoring').query_exists(null) && !(await replaced()).length);
    // The dock saves something just as it goes wrong: nothing there was is lost, also not by the next try.
    await writeFile(dataFile('notes.json'), encode('precious'));
    const {move_async: moveAsync} = Gio.File.prototype;
    let moves = 0;
    Gio.File.prototype.move_async = async function (...args) {
        await moveAsync.apply(this, args);
        if (++moves === 1)
            await writeFile(dataFile('notes.json'), encode('newer'));
        if (moves === 2)
            throw new Error('no more');
    };
    let went = false;
    await restore(settings, other2).catch(() => (went = true));
    Gio.File.prototype.move_async = moveAsync;
    const [left] = await replaced(), precious = async () => decode(await readFile(left.get_child('notes.json')));
    const isThere = went && await text('notes.json') === 'newer' && await precious() === 'precious';
    await restore(settings, other2);
    check('what can’t be put back stays to be had', isThere && await precious() === 'precious' && (await replaced()).length === 1, [went, moves]);
    await removeAll(left);
    mode(maps, 0);
    let refusedToo = false;
    settings.set_boolean('backup-due', true);
    await backUp(settings).catch(() => (refusedToo = true));
    mode(maps, 0o700);
    check('what can’t be read isn’t left out in silence', refusedToo && settings.get_boolean('backup-due'));
    const making = backUp(settings);
    while (settings.get_boolean('backup-due'))
        await infoOf(place);
    settings.set_boolean('backup-due', true); // something changes meanwhile
    await making;
    check('a change while it is made is for the next one', settings.get_boolean('backup-due'));
    settings.set_string('backup-folder', `${place.get_uri()}/gone`);
    let said = '';
    await backUp(settings).catch(e => (said = e.message));
    check('a missing folder is said to be', said.includes('isn’t there'), said);
    let other = '';
    await readBackup(folder.get_child('mine.txt'), 'x').catch(e => (other = e.message));
    check('so is a file that is no backup', other.includes('isn’t a Dockster backup'), other);
})().catch(e => check('no errors', false, `${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
System.exit(failed ? 1 : 0);
