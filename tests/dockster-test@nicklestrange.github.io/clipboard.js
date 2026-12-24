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
    await waitFor(() => history.state === 'locked' && !history._vault.unlocked, 5000);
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
    await waitFor(() => !history._vault.unlocked, 5000);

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
    await waitFor(() => !history._vault.unlocked, 5000);
    const now = await history.unlock('a newer login');
    test._check('after the login password changed, the old one is asked for once', again && now === null && history.items.length >= 4, `${again} ${now}`);

    // Read again from the files, as after logging in.
    await history.lock();
    history.reload();
    await waitFor(() => history.state === 'locked', 3000);
    const wrong = await history.unlock(LOGIN);
    await history.unlock('a newer login');
    test._check('it is there again next time, only for the right password', Boolean(wrong) && history.items.some(i => i.text === 'while locked'), wrong);
    history.remove(history.items);
    await sleep(900);
    const images = GLib.spawn_command_line_sync(`find ${home} -name '*.image'`)[1].length;
    test._check('removed, the images are gone too', !history.items.length && !images, images);
    s.set_boolean('show-clipboard', false);
    await copy('off');
    test._check('off, nothing is kept', !history.items.length && !history._watcher);
}
