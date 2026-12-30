// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "clipboard" (extension.js): the history of what was copied, unprotected and protected. The login password is
// a made-up one here.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {click, typist} from './notes.js';

const {CLIPBOARD} = St.ClipboardType;
const LOGIN = 'made up login';

/** Files, as far as it says what it shows. */
function fakeFiles(locations) {
    const files = {OpenLocations: locations};
    const object = Gio.DBusExportedObject.wrapJSObject(
        '<node><interface name="org.freedesktop.FileManager1"><property name="OpenLocations" type="as" access="read"/></interface></node>', files);
    object.export(Gio.DBus.session, '/org/freedesktop/FileManager1');
    Gio.DBus.session.own_name('org.freedesktop.FileManager1', Gio.BusNameOwnerFlags.REPLACE, null, null);
    return {
        go(uris) {
            files.OpenLocations = uris;
            object.emit_property_changed('OpenLocations', new GLib.Variant('as', uris));
            object.flush();
        },
    };
}

/** All that is in Dockster's files for it, as text. */
function onDisk(folder) {
    const [, out] = GLib.spawn_command_line_sync(`sh -c 'find "${folder}" -type f -exec cat {} + 2>/dev/null | tr -d "\\000"'`);
    return new TextDecoder('latin1').decode(out);
}

export async function clipboardChecks(test, dock, {sleep, waitFor}) {
    const s = dock.settings, history = dock.docks.clipboard, {type, press} = typist(sleep);
    history.isSystemPassword = async password => password === LOGIN;
    const home = `${GLib.get_user_data_dir()}/dockster/clipboard`;
    const board = St.Clipboard.get_default();
    const copy = async text => {
        board.set_text(CLIPBOARD, text);
        await sleep(400);
    };
    const pasted = () => new Promise(resolve => board.get_text(CLIPBOARD, (_c, text) => resolve(text)));
    const [from, to] = ['Documents', 'Letters'].map(name => Gio.File.new_for_path(`${GLib.get_home_dir()}/${name}`));
    [from, to].forEach(folder => GLib.mkdir_with_parents(folder.get_path(), 0o755));
    from.get_child('report.odt').replace_contents('x', null, false, 0, null);
    const files = fakeFiles([from.get_uri()]);

    // Unprotected.
    s.set_boolean('clipboard-secure', false);
    s.set_boolean('show-clipboard', true);
    await waitFor(() => history.state === 'open', 3000);
    await copy('Meet at the station at six?');
    await copy('second draft of the letter');
    await copy('Meet at the station at six?');
    const texts = history.items.map(i => i.text);
    test._check('copied texts are kept, newest first, each once', texts.join() === 'Meet at the station at six?,second draft of the letter', texts);

    const pixels = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, 320, 180);
    pixels.fill(0x3584e4ff);
    const [, png] = pixels.save_to_bufferv('png', [], []);
    board.set_content(CLIPBOARD, 'image/png', new GLib.Bytes(png));
    await sleep(500);
    const [image] = history.items;
    const kept = image.kind === 'image' ? await history.image(image) : null;
    test._check('an image too, as it was', kept?.length === png.length, `${image.kind} ${kept?.length} of ${png.length}`);

    board.set_content(CLIPBOARD, 'x-special/gnome-copied-files', new GLib.Bytes(new TextEncoder().encode(`copy\n${from.get_uri()}/report.odt`)));
    await sleep(500);
    files.go([to.get_uri()]);
    await sleep(400);
    from.get_child('report.odt').copy(to.get_child('report.odt'), 0, null, null);
    const came = await waitFor(() => history.items[0].to?.length, 3000);
    test._check('copied files, from where to where', came && history.items[0].to[0] === to.get_uri() && history.items[0].action === 'copy', JSON.stringify(history.items[0]));

    s.set_boolean('clipboard-text', false);
    await copy('not wanted');
    s.set_boolean('clipboard-text', true);
    board.set_content(CLIPBOARD, 'x-kde-passwordManagerHint', new GLib.Bytes(new TextEncoder().encode('secret')));
    await sleep(400);
    test._check('not what the user turned off, nor what is marked as secret', history.items.length === 4 && history.items[0].kind === 'files', history.items.length);

    const widget = () => dock.widgetFor('show-clipboard');
    widget().activate();
    await sleep(700);
    await test._shot('clipboard-list');
    const rows = () => widget().bubble._list.get_children().filter(r => r.item);
    const all = rows().length;
    const m = dock.monitor, frame = widget().bubble._frame, [x, y] = frame.get_transformed_position(), [w, h] = frame.get_transformed_size();
    test._check('the widget lists them, on its display', all === 4 && x > m.x && y > m.y && x + w < m.x + m.width && y + h < m.y + m.height, `${all} rows, ${w}x${h} at ${x},${y}`);
    await type('second');
    await sleep(200);
    const found = rows().map(r => r.item.text);
    click(rows()[0].main);
    await sleep(500);
    test._check('searching finds one, and a click copies it again', found.join() === 'second draft of the letter' && await pasted() === 'second draft of the letter' &&
        history.items[0].text === 'second draft of the letter' && history.items.length === 4 && !widget().bubble.isOpen, `${found}; ${await pasted()}`);

    // Too old, too many.
    history.items[3].time -= 40 * 86400;
    s.set_int('clipboard-keep-hours', 24);
    const young = history.items.length;
    s.set_int('clipboard-max-items', 2);
    test._check('kept as long, and as many, as the user wants', young === 3 && history.items.length === 2, `${young}, ${history.items.length}`);
    s.reset('clipboard-max-items');
    await sleep(800);
    test._check('unprotected, it is on the disk as it is', onDisk(`${home}/public`).includes('second draft of the letter'));

    // Protected: with the login password, first a wrong one.
    s.set_boolean('clipboard-secure', true);
    await waitFor(() => history.state === 'new', 3000);
    await copy('before the password');
    const [early] = [onDisk(home).includes('before the password')];
    widget().activate();
    await sleep(600);
    await test._shot('clipboard-protect');
    const pane = () => widget().bubble._pane;
    await type('wrong one');
    await press(0xff0d);
    await waitFor(() => pane()?.error, 5000);
    const {error} = pane();
    await type(LOGIN);
    await press(0xff0d);
    const open = await waitFor(() => history.state === 'open' && history.items.length >= 3, 8000);
    await sleep(900);
    test._check('to protect it takes the login password', !early && error.includes('isn’t your login password') && open, `${early} ${error} ${history.state}`);
    test._check('what there was moves in, and isn’t readable on the disk any more', history.items[0].text === 'before the password' &&
        history.items.some(i => i.text === 'second draft of the letter') && !onDisk(home).includes('second draft of the letter') && !onDisk(home).includes('before the password'), history.items.map(i => i.text));

    // Locked: still collecting, showing nothing.
    s.set_int('clipboard-ask-again', 0);
    widget().bubble.close(false);
    await waitFor(() => history.state === 'locked' && !history._place.vault?.unlocked, 5000);
    await copy('while locked');
    board.set_content(CLIPBOARD, 'image/png', new GLib.Bytes(png));
    await sleep(900);
    test._check('closed, it locks, and holds nothing readable', history.state === 'locked' && !history.items.length && !onDisk(home).includes('while locked') &&
        !onDisk(home).includes('PNG'), history.state);
    widget().activate();
    await sleep(500);
    await test._shot('clipboard-locked');
    await type(LOGIN);
    await press(0xff0d);
    await waitFor(() => history.state === 'open', 8000);
    await sleep(600);
    const shown = await history.image(history.items[0]);
    test._check('what was copied while it was locked is there', history.items[1]?.text === 'while locked' && shown?.length === png.length,
        history.items.map(i => i.text ?? i.kind));
    await test._shot('clipboard-open');
    widget().bubble.close(false);
    await waitFor(() => !history._place.vault?.unlocked, 5000);

    // A new login password.
    history.isSystemPassword = async password => password === 'a newer login';
    widget().activate();
    await sleep(400);
    await type('a newer login');
    await press(0xff0d);
    await waitFor(() => pane()?.entry.hint_text === 'Previous login password', 8000);
    await sleep(200);
    await test._shot('clipboard-changed');
    await type(LOGIN);
    await press(0xff0d);
    const again = await waitFor(() => history.state === 'open', 8000);
    widget().bubble.close(false);
    await waitFor(() => !history._place.vault?.unlocked, 5000);
    const now = await history.unlock('a newer login');
    test._check('after the login password changed, the old one is asked for once', again && now === null && history.items.length >= 4, `${again} ${now}`);

    // Read again from the files, as after logging in.
    await history.lock();
    history.reload();
    await waitFor(() => history.state === 'locked', 3000);
    const wrong = await history.unlock(LOGIN);
    await history.unlock('a newer login');
    test._check('it is there again next time, only for the right password', Boolean(wrong) && history.items.some(i => i.text === 'while locked'), wrong);

    // Closed before it is open; ended while it can't be saved.
    await history.lock();
    widget().activate();
    await sleep(300);
    pane().entry.text = 'a newer login';
    const states = [], unlisten = history.listen(() => states.push(history.state)), unlocking = pane().submit();
    widget().bubble.close(false);
    await unlocking;
    const shut = await waitFor(() => history.state === 'locked' && !history._place.vault.unlocked, 3000);
    unlisten();
    test._check('closed while it was unlocking, it locks', states.includes('open') && shut && !history._place.store, states);
    await history.unlock('a newer login');
    const nowhere = Gio.File.new_for_path('/proc/nowhere/index'), before = history.items.length;
    history._place.store._file = nowhere;
    await copy('on a full disk');
    await waitFor(() => history._place.store._isFailing, 4000);
    await history.lock();
    await history.unlock('a newer login');
    test._check('what couldn’t be saved is still there after it was locked', history.items.length === before + 1 && history.items[0].text === 'on a full disk', history.items.length);
    s.set_boolean('clipboard-files', false);
    history.record([from.get_child('report.odt')], 'copy', to);
    s.set_boolean('clipboard-files', true);
    test._check('files dropped on the dock aren’t kept if files aren’t wanted', history.items[0].kind === 'text', history.items[0].kind);

    // Limits, also while it is locked; what was left in the open; the same image again.
    await history.lock();
    s.set_int('clipboard-max-items', 3);
    for (let i = 0; i < 5; i++)
        await copy(`locked ${i}`);
    await sleep(600);
    const few = GLib.spawn_command_line_sync(`find ${home}/secure/new -type f`)[1];
    const pieceCount = new TextDecoder().decode(few).trim().split('\n').length;
    test._check('locked, no more are kept than the user wants', pieceCount === 3, pieceCount);
    s.set_int('clipboard-max-items', 50);
    GLib.mkdir_with_parents(`${home}/public`, 0o700);
    GLib.file_set_contents(`${home}/public/index`, JSON.stringify([{id: '1-left', time: 1e9 * 2, kind: 'text', text: 'left in the open', mark: 'm'}]));
    for (let i = 0; i < 2; i++) {
        board.set_content(CLIPBOARD, 'image/png', new GLib.Bytes(png));
        await sleep(500);
        await copy(`between ${i}`);
    }
    await history.unlock('a newer login');
    await waitFor(() => !onDisk(`${home}/public`).includes('left in the open'), 5000);
    await sleep(700);
    test._check('what was still in the open moves in as well', history.items.some(i => i.text === 'left in the open') && !onDisk(home).includes('left in the open'));
    const pictures = new TextDecoder().decode(GLib.spawn_command_line_sync(`find ${home} -name '*.image'`)[1]).trim().split('\n').length;
    test._check('an image copied twice is there once', history.items.filter(i => i.kind === 'image').length === 1 && pictures === 1, `${pictures}`);
    s.reset('clipboard-max-items');

    // Quickly from one to the other, and back.
    s.set_boolean('clipboard-secure', false);
    s.set_boolean('clipboard-secure', true);
    s.set_boolean('clipboard-secure', false);
    s.set_boolean('clipboard-secure', true);
    await sleep(1200);
    test._check('switched to and fro, it is locked in the end', history.state === 'locked' && !history._place.store && !history.items.length, history.state);

    // What was copied before there was a password never gets into the open; two tries at once make one vault.
    history.isSystemPassword = async password => password === LOGIN;
    await history.startOver();
    await copy('only for the protected one');
    const hadIt = history.items.some(i => i.text === 'only for the protected one');
    s.set_boolean('clipboard-secure', false);
    await waitFor(() => history.state === 'open', 3000);
    await sleep(900);
    test._check('what was to be protected doesn’t get into the open', hadIt && !onDisk(home).includes('only for the protected one'), hadIt);
    s.set_boolean('clipboard-secure', true);
    await waitFor(() => history.state === 'new', 3000);
    await copy('for two at once');
    await Promise.all([history.unlock(LOGIN), history.unlock(LOGIN)]);
    await sleep(900);
    history.reload();
    await waitFor(() => history.state === 'locked', 3000);
    await history.unlock(LOGIN);
    test._check('protected twice at once, it can still be read', history.items.some(i => i.text === 'for two at once'), history.items.map(i => i.text));

    // It can't be saved when what was copied joins the rest; the user removes that; it stays away.
    await history.lock();
    await copy('to be removed');
    const {vault} = history._place, seal = vault.seal;
    vault.seal = async () => {
        throw new Error('can\'t save index: Error creating directory /proc/nowhere');
    };
    await history.unlock(LOGIN);
    await waitFor(() => history._place.store._isFailing, 3000);
    const joined = history.items[0].text;
    history.remove([history.items[0]]);
    vault.seal = seal;
    await sleep(900);
    await history.lock();
    await history.unlock(LOGIN);
    test._check('removed, it doesn’t come back', joined === 'to be removed' && !history.items.some(i => i.text === joined), joined);

    // Read anew while an image is being saved: the last dock doesn't write over what the next one has.
    const store = history._place.store;
    board.set_content(CLIPBOARD, 'image/png', new GLib.Bytes(png));
    await sleep(130);
    history.reload();
    await waitFor(() => history.state === 'locked', 3000);
    await history.unlock(LOGIN);
    await copy('the newest');
    await sleep(900);
    test._check('a store that was left writes nothing any more', !store.ready && !store._saveId && history.items[0].text === 'the newest');

    // A restored list isn't written over by one that couldn't be saved, and is only being read.
    const index = Gio.File.new_for_path(`${home}/secure/index`), good = index.load_contents(null)[1];
    history._place.store._file = Gio.File.new_for_path('/proc/nowhere/index');
    await copy('from before the backup');
    await waitFor(() => history._place.store._isFailing, 4000);
    await history.lock();
    const read = history._readPieces;
    history._readPieces = async place => {
        await sleep(900); // longer than it waits before saving
        return read.call(history, place);
    };
    const reading = history.unlock(LOGIN);
    await waitFor(() => history._place.loading?.ready, 4000);
    index.replace_contents(good, null, false, 0, null);
    history.reload();
    await reading;
    history._readPieces = read;
    await sleep(700);
    const same = index.load_contents(null)[1];
    test._check('what was put back isn’t written over', same.length === good.length && same.every((byte, i) => byte === good[i]) && history.state === 'locked', history.state);

    // Copied while it is protected, and pasted, or read, when it isn't any more.
    await history.unlock(LOGIN);
    from.get_child('secret.odt').replace_contents('x', null, false, 0, null);
    board.set_content(CLIPBOARD, 'x-special/gnome-copied-files', new GLib.Bytes(new TextEncoder().encode(`copy\n${from.get_uri()}/secret.odt`)));
    await sleep(500);
    board.set_text(CLIPBOARD, 'just before');
    s.set_boolean('clipboard-secure', false);
    from.get_child('secret.odt').copy(to.get_child('secret.odt'), 0, null, null);
    await sleep(1200);
    test._check('nor does it get into the open later', !onDisk(home).includes('secret.odt') && !onDisk(home).includes('just before'));
    s.set_boolean('clipboard-secure', true);
    await waitFor(() => history.state === 'locked', 3000);

    // The vault is damaged: no password opens it, so it offers to start again.
    history._place.vault._locked = 'AAAA';
    widget().activate();
    await sleep(300);
    pane().entry.text = LOGIN;
    await pane().submit();
    const page = widget().bubble._pane;
    await test._shot('clipboard-damaged');
    page.get_last_child().emit('clicked', 0);
    test._check('damaged, it says so and offers to start again', !page.entry &&
        await waitFor(() => history.state === 'new', 3000), history.state);
    widget().bubble.close(false);

    // Where the login password can't be checked.
    history.isSystemPassword = async () => null;
    await history.startOver();
    widget().activate();
    await sleep(300);
    pane().entry.text = LOGIN;
    await pane().submit();
    const twice = pane()?.repeat, isMade = history.state !== 'new';
    await test._shot('clipboard-twice');
    pane().entry.text = pane().repeat.text = LOGIN;
    await pane().submit();
    test._check('if the login password can’t be checked, it’s asked for twice', twice && !isMade && history.state === 'open', history.state);
    widget().bubble.close(false);
    await history.unlock(LOGIN);

    history.remove(history.items);
    await sleep(900);
    const images = GLib.spawn_command_line_sync(`find ${home} -name '*.image'`)[1].length;
    test._check('removed, the images are gone too', !history.items.length && !images, images);
    s.set_boolean('show-clipboard', false);
    await copy('off');
    test._check('off, nothing is kept', !history.items.length && !history._watcher && !history._place);
}
