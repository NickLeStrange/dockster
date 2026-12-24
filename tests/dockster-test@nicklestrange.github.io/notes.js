// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "notes" (extension.js): sticky notes.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export function typist(sleep) {
    const keyboard = global.stage.get_context().get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const press = async key => {
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.PRESSED);
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.RELEASED);
        await sleep(40);
    };
    return {
        press,
        async type(text) {
            for (const letter of text)
                await press(letter === '\n' ? Clutter.KEY_Return : Clutter.unicode_to_keysym(letter.codePointAt(0)));
        },
    };
}

export const click = actor => actor.emit('clicked', Clutter.BUTTON_PRIMARY);

export async function noteChecks(test, dock, {sleep, waitFor}) {
    const s = dock.settings, {docks} = dock, {press, type} = typist(sleep);
    const file = `${GLib.get_user_data_dir()}/dockster/notes.json`;
    const saved = () => JSON.parse(new TextDecoder().decode(GLib.file_get_contents(file)[1]));
    s.set_boolean('show-notes', true);
    await sleep(600);
    const widget = () => dock.widgetFor('show-notes');
    let board = widget().activate();
    await sleep(500);
    await test._shot('notes-empty');
    test._check('without notes it says how to begin', board._empty.visible && !board._scroll.visible);

    click(board._add);
    await sleep(300);
    await type('Shopping');
    await press(Clutter.KEY_Return);
    await type('oat milk\nbread');
    await press(Clutter.KEY_Down);
    await waitFor(() => docks.notes.items[0]?.text === 'oat milk\nbread', 3000);
    await sleep(900);
    const [first] = docks.notes.items;
    test._check('a new note: its title, then its text, on more lines, saved by itself', first.title === 'Shopping' && first.text === 'oat milk\nbread' &&
        saved()[0].text === 'oat milk\nbread', JSON.stringify([docks.notes.items, saved()]));
    const mode = Gio.File.new_for_path(file).query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode') & 0o777;
    test._check('only the user can read the file', mode === 0o600, mode.toString(8));

    const texts = ['Ring the plumber about the kitchen tap before Friday.', 'Ideas for the garden:\n· herbs by the door\n· a bench under the tree',
        'Book: The Left Hand of Darkness', 'Mum’s birthday on the 14th', 'Wi-Fi for guests is on the fridge', 'Dentist, Tuesday 09:30', 'Water the plants'];
    const colours = [first.colour];
    texts.forEach((text, i) => {
        const card = board.add();
        card.title.text = ['Plumber', 'Garden', 'To read', 'Birthday', 'Guests', 'Dentist', 'Plants'][i];
        card.text.text = text;
        colours.push(card.note.colour);
    });
    await sleep(500);
    await test._shot('notes-board');
    test._check('each gets a colour, never the same as the one before', colours.every((c, i) => c !== colours[i - 1]), colours);
    const m = dock.monitor, [w, h] = board.panel.get_transformed_size();
    test._check('the board uses most of the display', board.x === m.x && w > m.width * 0.85 && h > m.height * 0.85, `${w}x${h}`);
    const boxes = board.cards.map(c => [...c.get_transformed_position(), ...c.get_transformed_size()]);
    const overlap = boxes.some(([x, y, bw, bh], i) => boxes.some(([x2, y2], j) => i !== j && Math.abs(x - x2) < bw - 1 && Math.abs(y - y2) < bh - 1));
    test._check('the notes lie side by side', !overlap && new Set(boxes.map(b => b[1])).size < boxes.length, boxes.map(b => b.slice(0, 2)).join(' '));

    const [card] = board.cards;
    const mouse = global.stage.get_context().get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
    const [tx, ty] = card.text.get_transformed_position();
    for (const x of [tx + 10, tx + 20]) {
        mouse.notify_absolute_motion(GLib.get_monotonic_time(), x, ty + 8);
        await sleep(100);
    }
    const where = `${global.get_pointer()} for ${tx + 20},${ty + 8}`;
    for (const state of [Clutter.ButtonState.PRESSED, Clutter.ButtonState.RELEASED])
        mouse.notify_button(GLib.get_monotonic_time(), Clutter.BUTTON_SECONDARY, state);
    await sleep(400);
    await test._shot('notes-menu');
    const menuOpen = card._menu.isOpen;
    card._menu.close(false);
    test._check('a right-click on the text has copy and paste', menuOpen && Main.modalCount === 1, `${menuOpen} ${Main.modalCount} ${where}`);
    click(card._colours.get_children()[4]);
    test._check('a note can have another colour', card.note.colour === 'blue');

    click(board._select);
    await sleep(200);
    board.cards.slice(0, 3).forEach(c => (c.selected = true));
    await sleep(200);
    await test._shot('notes-select');
    const label = board._delete.accessible_name;
    click(board._delete);
    await sleep(300);
    const after = docks.notes.items.length;
    await test._shot('notes-undo');
    click(board._undo.get_last_child());
    await sleep(300);
    test._check('several can be deleted at once, and put back', label === 'Delete 3 Notes' && after === 5 && docks.notes.items.length === 8 &&
        board.cards.map(c => c.note.id).join() === docks.notes.items.map(n => n.id).join(), `${label}: ${after}, then ${docks.notes.items.length}`);
    click(board.cards[0]._remove);
    await press(Clutter.KEY_Escape);
    await sleep(900);
    const open = `${Boolean(widget().board)} ${Main.modalCount}`;
    test._check('Escape closes it, and what was deleted is gone for good', !widget().board && saved().length === 7 && Main.modalCount === 0, `${saved().length} ${open}`);
    await test._shot('notes-dock');

    // Read again from the file, as after logging in.
    await docks.notes.load();
    test._check('they are there again next time', docks.notes.items.length === 7 && docks.notes.items.at(-1).title === 'Shopping');
    board = widget().activate();
    await sleep(300);
    s.set_boolean('show-notes', false);
    await sleep(400);
    test._check('taken off the dock while open, it closes; the notes stay', Main.modalCount === 0 && await waitFor(() => saved().length === 7, 1000));
}
