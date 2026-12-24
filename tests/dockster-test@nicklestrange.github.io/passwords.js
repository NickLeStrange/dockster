// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "passwords" (extension.js): the password manager. All passwords here are made up.

import GLib from 'gi://GLib';
import St from 'gi://St';

import {click, typist} from './notes.js';

const MASTER = 'made up master';
const {CLIPBOARD} = St.ClipboardType;

export async function passwordChecks(test, dock, {sleep, waitFor}) {
    const s = dock.settings, {type, press} = typist(sleep), store = dock.docks.passwords;
    const board = St.Clipboard.get_default();
    const pasted = () => new Promise(resolve => board.get_text(CLIPBOARD, (_c, text) => resolve(text)));
    const onDisk = () => new TextDecoder('latin1').decode(GLib.spawn_command_line_sync(
        `sh -c 'cat ${GLib.get_user_data_dir()}/dockster/passwords/* | tr -d "\\000"'`)[1]);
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
    await type('short');
    await press(0xff0d);
    await press(0xff0d);
    await sleep(200);
    const tooShort = bubble.pane.error;
    bubble.pane.entry.grab_key_focus();
    bubble.pane.entry.text = '';
    await type(MASTER);
    await press(0xff0d);
    await type('something else');
    await press(0xff0d);
    await sleep(200);
    const differs = bubble.pane.error;
    bubble.pane.repeat.text = '';
    bubble.pane.repeat.grab_key_focus();
    await type(MASTER);
    await press(0xff0d);
    const made = await waitFor(() => bubble.list?.get_stage(), 10000);
    test._check('a password for them all: long enough, typed twice', made && tooShort.includes('at least 8') && differs.includes('aren’t the same'), `${tooShort} ${differs}`);

    bubble.edit(null);
    await sleep(200);
    const offered = bubble.fields.password.text;
    await type('Mail');
    bubble.fields.user.text = 'ann@example.org';
    bubble.fields.website.text = 'mail.example.org';
    await sleep(200);
    await test._shot('passwords-edit');
    await press(0xff0d);
    await sleep(300);
    bubble.edit(null);
    bubble.fields.title.text = 'Bank';
    bubble.fields.password.text = 'hunter-made-up';
    bubble.save(null);
    await sleep(1200);
    await test._shot('passwords-list');
    const rows = () => bubble.list.get_children().filter(r => r.item);
    const names = rows().map(r => r.item.title);
    test._check('passwords can be added; a strong one is made up', offered.length === 20 && names.join() === 'Bank,Mail', `${offered.length} ${names}`);
    test._check('none of it can be read on the disk', !/Mail|Bank|hunter|ann@|made up/.test(onDisk()));

    s.set_int('passwords-clear-seconds', 5);
    click(rows()[0].get_last_child());
    await sleep(600);
    const copied = await pasted();
    await test._shot('passwords-copied');
    const inHistory = dock.docks.clipboard.items.some(i => i.text === 'hunter-made-up');
    test._check('copying one closes and locks them', copied === 'hunter-made-up' && !bubble.isOpen && !store.items.length, `${bubble.isOpen} ${store.items.length}`);
    await sleep(3000);
    const early = await pasted();
    let left = early;
    for (let i = 0; i < 20 && left === 'hunter-made-up'; i++) {
        await sleep(300);
        left = await pasted();
    }
    test._check('it stays out of the clipboard’s history, and goes from the clipboard', !inHistory && early === 'hunter-made-up' &&
        left !== 'hunter-made-up', `${inHistory} ${early} ${left}`);

    // Asked again, always.
    widget().activate();
    await waitFor(asks, 3000);
    await sleep(300);
    await test._shot('passwords-locked');
    await type('not this one');
    await press(0xff0d);
    await waitFor(() => bubble.pane.error, 8000);
    const refused = bubble.pane.error;
    await type(MASTER);
    await press(0xff0d);
    const back = await waitFor(() => store.items.length === 2, 10000);
    test._check('opened again, it asks again', refused.includes('isn’t the right') && back, refused);

    await sleep(200);
    bubble.edit(store.items[0]);
    const hidden = !bubble.fields.password.password_visible;
    bubble.fields.password.text = 'changed-made-up';
    bubble.save(store.items[0]);
    await store.changePassword('made up number two');
    bubble.close(false);
    await sleep(200);
    test._check('closed, nothing of it stays', !bubble.box.get_n_children() && !store.items.length);
    await store.look();
    const old = await store.unlock(MASTER);
    const fresh = await store.unlock('made up number two');
    test._check('changes are kept, and only the new password opens it', hidden && Boolean(old) && fresh === null &&
        store.items[0]?.password === 'changed-made-up', `${hidden} ${old} ${fresh}`);
    await store.lock();
    widget().activate();
    await waitFor(asks, 3000);
    bubble._forgotten();
    await sleep(200);
    await test._shot('passwords-forgotten');
    click(bubble._frame.get_last_child());
    const anew = await waitFor(() => bubble.pane?.repeat, 5000);
    test._check('a forgotten password: start again with none', Boolean(anew) && await store.look() === 'new');
    s.set_boolean('show-passwords', false);
    await sleep(500);
    test._check('taken off the dock while open, it locks', !store.items.length);
}
