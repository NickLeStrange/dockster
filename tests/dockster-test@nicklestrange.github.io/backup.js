// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "backup" (extension.js): what the dock does about backups by itself, and after one is put back.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export async function backupChecks(test, dock, {sleep, waitFor}) {
    const s = dock.settings, {docks} = dock, {backups} = docks;
    const B = await import(`file://${GLib.get_user_data_dir()}/gnome-shell/extensions/dockster@nicklestrange.github.io/shared/backup.js`);
    const place = Gio.File.new_for_path(GLib.dir_make_tmp('backups-XXXXXX'));
    backups.wait = 1;
    s.set_int('icon-size', 56);
    await waitFor(() => backups.notification, 4000);
    await sleep(600);
    await test._shot('backup-offer');
    test._check('the first change offers to set backups up', backups.notification?.title === 'Keep your dock safe?', backups.notification?.title);
    backups.notification.destroy();
    s.set_int('icon-size', 52);
    await sleep(1800);
    test._check('only once', !backups._source);

    await B.setPassword('made up backup');
    s.set_string('backup-folder', place.get_uri());
    docks.notes.items = [{id: 'n', title: 'From the backup', text: 'x', colour: 'blue'}];
    docks.notes.changed();
    await waitFor(() => backups._source, 4000);
    const {title} = backups.notification;
    backups.notification.activate();
    await sleep(200);
    test._check('later changes, also of notes, ask whether to make one', title === 'Your dock has changed' && !(await B.listBackups(s)).length, title);
    await sleep(300);
    backups._stopWaiting();
    s.reset('backup-due');
    const states = {'pet-state': ['a{sd}', {food: 0.5}], 'pet-places': ['a{sd}', {food: 0.2}], 'music-place': ['(sii)', ['x', 1, 2]]};
    Object.entries(states).forEach(([key, [type, value]]) => s.set_value(key, new GLib.Variant(type, value)));
    await sleep(200);
    test._check('what changes by itself is no reason for one', !s.get_boolean('backup-due') && !backups._id);
    docks.notes.changed();
    s.set_string('backup-when', 'auto');
    const made = await waitFor(() => !s.get_boolean('backup-due'), 8000);
    await sleep(1500);
    const copies = await B.listBackups(s);
    test._check('or it is made by itself, once', made && copies.length === 1 && !s.get_boolean('backup-due'), copies.length);

    s.set_string('backup-when', 'off');
    s.set_int('icon-size', 64);
    s.set_boolean('show-notes', true);
    docks.notes.items = [];
    docks.notes.changed();
    await sleep(900);
    const [file] = await B.listBackups(s);
    await B.restore(s, await B.readBackup(file, 'made up backup'));
    const back = await waitFor(() => docks.notes.items[0]?.title === 'From the backup', 3000);
    await sleep(900);
    const kept = new TextDecoder().decode(GLib.file_get_contents(`${GLib.get_user_data_dir()}/dockster/notes.json`)[1]);
    test._check('a backup put back shows at once', back && s.get_int('icon-size') === 52 && !dock.widgetFor('show-notes') && kept.includes('From the backup'),
        `${s.get_int('icon-size')} ${kept}`);
    s.set_string('backup-when', 'auto');
    s.set_string('backup-folder', `${place.get_uri()}/gone`);
    s.set_int('icon-size', 48);
    await sleep(2200);
    test._check('a folder that isn’t there breaks nothing', docks.backups === backups && s.get_boolean('backup-due'));
}
