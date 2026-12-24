// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "passwords" (extension.js): the password manager. All passwords here are made up.

import GLib from 'gi://GLib';
import St from 'gi://St';

import {click, typist} from './notes.js';

const LOGIN = 'made up login';
const {CLIPBOARD} = St.ClipboardType;

export async function passwordChecks(test, dock, {sleep, waitFor}) {
    const s = dock.settings, {type, press} = typist(sleep), store = dock.docks.passwords;
    const board = St.Clipboard.get_default();
    const pasted = () => new Promise(resolve => board.get_text(CLIPBOARD, (_c, text) => resolve(text)));
    const onDisk = () => new TextDecoder('latin1').decode(GLib.spawn_command_line_sync(
        `sh -c 'cat ${GLib.get_user_data_dir()}/dockster/passwords/* | tr -d "\\000"'`)[1]);
    store.isSystemPassword = async password => password === LOGIN;
    s.set_boolean('clipboard-secure', false);
    s.set_boolean('show-clipboard', true);
    s.set_boolean('show-passwords', true);
    await sleep(600);
    const widget = () => dock.widgetFor('show-passwords');
    widget().activate();
    const {bubble} = widget();
    const asks = () => bubble.pane?.entry;
    await waitFor(asks, 3000);
    await sleep(400);
    await test._shot('passwords-new');
    await type('not this one');
    await press(0xff0d);
    await waitFor(() => bubble.pane.error, 5000);
    const wrong = bubble.pane.error;
    await type(LOGIN);
    await press(0xff0d);
    const made = await waitFor(() => bubble.list?.get_stage(), 10000);
    test._check('the login password makes the safe, and no other', made && wrong.includes('isn’t your login'), wrong);

    // Made up, again and again; it's saved once that stops, and it has a name.
    const titles = () => store.items.map(i => i.title).join();
    const seen = new Set();
    bubble.edit(null);
    await sleep(200);
    for (let i = 0; i < 4; i++) {
        click(bubble.generate);
        await sleep(300);
        seen.add(bubble.fields.password.text);
    }
    const strong = [...seen].every(p => p.length === 20 && [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].every(kind => kind.test(p)));
    test._check('it makes up strong passwords, another with each click', seen.size === 4 && strong);
    await sleep(1800);
    const nameless = store.items.length, told = bubble.status.text;
    bubble.fields.title.grab_key_focus();
    await type('Mail');
    bubble.fields.notes.text = 'My own address';
    bubble.fields.user.text = 'ann@example.org';
    click(bubble.generate);
    await sleep(700);
    click(bubble.generate);
    await sleep(900);
    const clicking = store.items.length;
    await sleep(1000);
    const last = bubble.fields.password.text;
    await test._shot('passwords-edit');
    test._check('it saves by itself, once the clicks stop and it has a name', !nameless && told.includes('what it’s for') && !clicking &&
        titles() === 'Mail' && store.items[0].password === last && store.items[0].notes === 'My own address' && bubble.status.text === 'Saved',
        `${nameless} “${told}” ${clicking} ${titles()} “${bubble.status.text}”`);

    // One of the user's own: with Save, or by going elsewhere.
    bubble.edit(null);
    bubble.fields.title.text = 'Bank';
    bubble.fields.notes.text = 'For the shared account';
    bubble.fields.password.text = 'hunter-made-up';
    await sleep(1800);
    const early = titles();
    bubble.save();
    bubble.edit(null);
    bubble.fields.title.text = 'Router';
    bubble.save();
    const incomplete = bubble.status.text;
    bubble.showList();
    await sleep(1200);
    await test._shot('passwords-list');
    const rows = () => bubble.list.get_children().filter(r => r.item);
    const names = rows().map(r => r.item.title);
    test._check('one of your own is saved with Save', early === 'Mail' && names.join() === 'Bank,Mail' && incomplete.includes('password first'), `${early}; ${names}; ${incomplete}`);
    test._check('none of it can be read on the disk', !/Mail|Bank|hunter|ann@|made up|shared account/.test(onDisk()));

    s.set_int('passwords-clear-seconds', 5);
    click(rows()[0].get_last_child());
    await sleep(600);
    const copied = await pasted();
    await test._shot('passwords-copied');
    const inHistory = dock.docks.clipboard.items.some(i => i.text === 'hunter-made-up');
    test._check('copying one closes and locks them', copied === 'hunter-made-up' && !bubble.isOpen && !store.items.length, `${bubble.isOpen} ${store.items.length}`);
    await sleep(3000);
    const soon = await pasted();
    let left = soon;
    for (let i = 0; i < 20 && left === 'hunter-made-up'; i++) {
        await sleep(300);
        left = await pasted();
    }
    test._check('it stays out of the clipboard’s history, and goes from the clipboard', !inHistory && soon === 'hunter-made-up' &&
        left !== 'hunter-made-up', `${inHistory} ${soon} ${left}`);

    // Asked again, always.
    widget().activate();
    await waitFor(asks, 3000);
    await sleep(300);
    await test._shot('passwords-locked');
    await type('not this one');
    await press(0xff0d);
    await waitFor(() => bubble.pane.error, 8000);
    const refused = bubble.pane.error;
    await type(LOGIN);
    await press(0xff0d);
    const back = await waitFor(() => store.items.length === 2, 10000);
    test._check('opened again, it asks again', refused.includes('isn’t your login') && back, refused);

    // Changed, and closed without Save: kept, with the one before.
    await waitFor(() => bubble.list?.get_stage(), 3000);
    bubble.edit(store.items[0]);
    const hidden = !bubble.fields.password.password_visible;
    bubble.fields.password.text = 'changed-made-up';
    bubble.close(false);
    await sleep(200);
    test._check('closed, nothing of it stays on the screen', !bubble.box.get_n_children() && !store.items.length);
    s.set_int('passwords-clear-seconds', 0);
    store.copy('for good');
    test._check('the clipboard is left alone, if so chosen', !store._clearId);

    // A new login password.
    store.isSystemPassword = async password => password === 'a newer login';
    widget().activate();
    await waitFor(asks, 3000);
    await sleep(200);
    await type('a newer login');
    await press(0xff0d);
    const old = await waitFor(() => bubble.pane?.entry.hint_text === 'Previous login password', 8000);
    await sleep(200);
    await test._shot('passwords-changed');
    await type(LOGIN);
    await press(0xff0d);
    await waitFor(() => store.items.length === 2, 10000);
    const bank = store.items[0];
    test._check('nothing typed is lost, and the one before it can be had', hidden && bank?.password === 'changed-made-up' && bank.previous === 'hunter-made-up', hidden);
    await store.lock();
    await store.look();
    const now = await store.unlock('a newer login');
    await store.lock();
    await store.look();
    const before = await store.unlock(LOGIN);
    test._check('after the login password changed, only the new one opens it', old && now === null && Boolean(before), `${old} ${now} ${before}`);
    bubble.close(false);

    widget().activate();
    await waitFor(asks, 3000);
    bubble._forgotten();
    await sleep(200);
    await test._shot('passwords-forgotten');
    click(bubble._frame.get_last_child());
    const anew = await waitFor(() => asks(), 5000);
    test._check('the old one forgotten: start again with none', Boolean(anew) && await store.look() === 'new');
    // Where the login password can't be checked.
    store.isSystemPassword = async () => null;
    await sleep(200);
    await type(LOGIN);
    await press(0xff0d);
    const twice = await waitFor(() => bubble.pane?.repeat, 5000);
    bubble.pane.entry.text = bubble.pane.repeat.text = LOGIN;
    await bubble.pane.submit();
    test._check('if it can’t be checked, it’s asked for twice', twice && store.isOpen);
    s.set_boolean('show-passwords', false);
    await sleep(500);
    test._check('taken off the dock while open, it locks', !store.isOpen);
}
