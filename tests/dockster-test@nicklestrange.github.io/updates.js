// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "updates" (extension.js): a newer version is found, told of once, fetched, checked and put in place
// (testreleases.py stands in for GitHub).

import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const UUID = 'dockster@nicklestrange.github.io';

export async function updatesChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), {settings: s} = dock, says = text => GLib.file_set_contents('/tmp/release', text);
    St.Settings.get().uninhibit_animations();
    const main = Main.extensionManager.lookup(UUID).stateObj;
    const watch = await waitFor(() => main._updates, 5000), {updates} = watch, state = () => updates.state;
    const {newsFrom, isNewer} = await import(`file://${main.path}/shared/updates.js`);
    const notes = () => Main.messageTray.getSources().filter(({title}) => title === 'Dockster').flatMap(source => source.notifications);
    const press = label => watch.dialog.buttonLayout.get_children().find(b => b.label === label).emit('clicked', 0);
    const labels = () => watch.dialog.buttonLayout.get_children().map(b => b.label).join();
    const inPlace = () => JSON.parse(new TextDecoder().decode(GLib.file_get_contents(`${main.path}/metadata.json`)[1]))['version-name'];
    const file = GLib.build_filenamev([GLib.get_user_cache_dir(), 'dockster', 'update.zip']), isThere = () => GLib.file_test(file, GLib.FileTest.EXISTS);
    const look = () => updates.look().then(() => 'ok', e => e.kind ?? 'network'); // (as the settings take it)
    const running = updates.version;

    check('versions are compared as numbers', isNewer('1.10.0', '1.9.9') && isNewer('2.0', '1.9.9') && !isNewer('1.7', '1.7.0') && !isNewer('1.7.1', '1.7.2'));
    check('it can update itself here', updates.isPossible);

    // ---- Nothing newer, or nobody there ----
    says(`${running} gone`);
    check('without a release it stays quiet', await look() === 'missing' && state() === '' && !notes().length);
    const {releases} = updates._metadata;
    updates._metadata.releases = 'http://127.0.0.1:1/latest'; // (nobody is there)
    check('and so it does without an answer, which is something else', await look() === 'network' && state() === '' && !notes().length);
    updates._metadata.releases = releases;
    says(running);
    check('the same version is no news', await look() === 'ok' && state() === '' && !updates.found);
    says('9.9.9 elsewhere');
    check('a package from another address is not taken', await look() === 'missing' && state() === '');

    // ---- Told once ----
    says('9.9.9 slow');
    s.set_int64('update-checked', 0);
    await look();
    Main.messageTray.getSources().forEach(source => source.destroy());
    Main.messageTray.bannerBlocked = false;
    watch._tellOnce();
    await waitFor(() => notes().length, 3000);
    const [note] = notes();
    check('a newer one is told of', state() === 'found' && notes().length === 1 && note.title === 'Dockster 9.9.9 is here' && note.actions.length === 2,
        `${state()}, ${note?.title}`);
    await sleep(1500);
    await test._shot('updates-notification');
    Main.messageTray.bannerBlocked = true;
    note.destroy();
    watch._tellOnce();
    await sleep(200);
    check('but only once', !notes().length && s.get_string('update-told') === '9.9.9');
    check('with what is new, without how to install it', JSON.stringify(updates.found.news.map(([what]) => what)) ===
        JSON.stringify(['Widgets from the dock\'s own menu', 'Updates', 'Resource manager']) && updates.found.news[1][1].includes('a newer version,') &&
        newsFrom('nothing').length === 0, JSON.stringify(updates.found.news));

    // ---- The dialog ----
    watch._notify('Click', 'Update…');
    await sleep(300);
    notes()[0].activate();
    await waitFor(() => watch.dialog?.state === 0, 3000);
    await sleep(700);
    await test._shot('updates-found');
    check('a click on it asks', labels() === 'Not Now,Update Now', labels());
    press('Update Now');
    await waitFor(() => updates.progress > 45, 9000);
    await test._shot('updates-downloading');
    check('it shows how much has come', state() === 'downloading' && /^\d+% of /.test(watch.dialog._text.text) && labels() === 'Cancel,Hide', `${watch.dialog._text.text}, ${labels()}`);
    press('Cancel');
    await waitFor(() => !updates._cancellable, 3000);
    check('it can be called off', state() === 'found' && !isThere());
    press('Update Now');
    await waitFor(() => updates.progress > 20, 9000);
    s.set_string('update-state', 'found'); // as the settings window does
    await waitFor(() => !updates._cancellable, 3000);
    check('also from the settings window', state() === 'found' && !isThere());
    press('Update Now');
    await waitFor(() => updates.progress > 20, 9000);
    press('Hide');
    await waitFor(() => state() === 'ready' && notes().length, 12000);
    await sleep(600);
    check('put away, it says when it is ready', state() === 'ready' && notes()[0]?.title === 'Dockster 9.9.9 is ready' && isThere() && !watch.dialog);
    check('nothing is installed without a yes', inPlace() === running);
    watch.updates.settle();
    check('it is still ready after logging in again', state() === 'ready');
    notes()[0].activate();
    await waitFor(() => watch.dialog?.state === 0, 3000);
    await sleep(900);
    await test._shot('updates-ready');
    check('and asks whether to install it', labels() === 'Not Now,Install Now', labels());

    // ---- What isn't right is not installed ----
    const good = GLib.file_get_contents(file)[1];
    GLib.file_set_contents(file, new Uint8Array([...good.slice(0, -9), 1, 2, 3, 4, 5, 6, 7, 8, 9]));
    press('Install Now');
    await waitFor(() => state() === 'failed', 5000);
    await sleep(700);
    await test._shot('updates-failed');
    check('a file that was changed is not installed', updates.problem === 'broken' && inPlace() === running && labels() === 'Not Now,Try Again', `${updates.problem}, ${labels()}`);
    says('9.9.9 damaged');
    press('Try Again');
    await sleep(200);
    await waitFor(() => state() === 'failed', 5000);
    check('nor one that came damaged', updates.problem === 'broken' && !isThere(), updates.problem);
    says('9.9.10 gnome');
    await look();
    await updates.download();
    check('nor one for another GNOME', updates.problem === 'gnome' && state() === 'failed' && !isThere(), `${updates.problem}, ${state()}`);

    // ---- In place ----
    says('9.9.9');
    await look();
    check('what GitHub has now takes its place', state() === 'found' && updates.found.version === '9.9.9');
    press('Update Now');
    await waitFor(() => state() === 'ready', 9000);
    press('Install Now');
    await waitFor(() => state() === 'installing', 1000);
    await waitFor(() => state() === 'installed', 15000);
    await sleep(700);
    await test._shot('updates-installed');
    check('it is put in place', state() === 'installed' && inPlace() === '9.9.9' && !isThere(), `${state()}, ${updates.problem}, ${inPlace()}`);
    check('with its settings ready for use', GLib.file_test(`${main.path}/schemas/gschemas.compiled`, GLib.FileTest.EXISTS));
    check('and it says to log out', labels() === 'Not Now,Log Out…' && /^Log out and back in/.test(watch.dialog._text.text), labels());
    watch.dialog.close();
    await waitFor(() => !watch.dialog, 3000);
    s.set_string('update-state', 'downloading'); // in the settings window, while the screen was locked
    updates.settle(false);
    const goesOn = state() === 'downloading';
    updates.settle(true);
    check('a download elsewhere goes on after unlocking, but not after logging in', goesOn && state() !== 'downloading', state());
    updates.settle();
    check('until that is done it goes on saying so', state() === 'installed');
    updates._metadata = {...updates._metadata, 'version-name': '9.9.9'};
    updates.settle();
    check('and after that all is forgotten', state() === '' && !updates.found);
    ['update-told', 'update-checked'].forEach(key => s.reset(key));
}
