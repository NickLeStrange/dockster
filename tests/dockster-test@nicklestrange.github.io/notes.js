// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "notes" (extension.js): sticky notes.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

export function typist(sleep) {
    const keyboard = global.stage.get_context().get_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
    const press = async key => {
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.PRESSED);
        keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.RELEASED);
        await sleep(40);
    };
    const chord = async (...keys) => {
        keys.forEach(key => keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.PRESSED));
        keys.toReversed().forEach(key => keyboard.notify_keyval(GLib.get_monotonic_time(), key, Clutter.KeyState.RELEASED));
        await sleep(60);
    };
    return {
        press, chord,
        async type(text) {
            for (const letter of text)
                await press(letter === '\n' ? Clutter.KEY_Return : Clutter.unicode_to_keysym(letter.codePointAt(0)));
        },
    };
}

export const click = actor => actor.emit('clicked', Clutter.BUTTON_PRIMARY);

export async function noteChecks(test, dock, win, {sleep, waitFor}) {
    const s = dock.settings, {docks} = dock, {stickyNotes: stickies, notes} = docks, {press, chord, type} = typist(sleep);
    const {move, button, middle, click: tap} = hand(sleep), check = (...args) => test._check(...args);
    const file = `${GLib.get_user_data_dir()}/dockster/notes.json`, {KEY_Control_L: CTRL, KEY_Shift_L: SHIFT} = Clutter;
    const saved = () => JSON.parse(new TextDecoder().decode(GLib.file_get_contents(file)[1]));
    const boxOf = actor => [...actor.get_transformed_position(), ...actor.get_transformed_size()].map(Math.round);
    const meets = ([x, y, w, h], [x2, y2, w2, h2]) => x < x2 + w2 && x2 < x + w && y < y2 + h2 && y2 < y + h;
    const drag = async (from, to) => {
        await move(...from);
        await button('PRESSED');
        await move(...to);
        await button('RELEASED');
        await sleep(300);
    };
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_boolean('show-notes', true);
    s.set_string('hide-mode', 'fixed');
    await sleep(600);
    const widget = () => dock.widgetFor('show-notes');

    // ---- The board ----
    let board = widget().activate();
    await sleep(500);
    await test._shot('notes-empty');
    check('without notes it says how to begin', board._empty.visible && !board._scroll.visible);
    const dockBox = [dock.x, dock.y, dock.width, dock.height];
    check('the board leaves the dock free, and nothing waits for it', !meets(boxOf(board), dockBox) && Main.modalCount === 0, `${boxOf(board)} ${dockBox}`);

    await tap(board._add);
    await sleep(300);
    const [blank] = board.cards, colourOf = actor => actor.get_theme_node().get_foreground_color().to_string();
    await test._shot('notes-hints');
    check('the hints of a new note are in its ink, and where the writing begins', colourOf(blank.title.hint_actor) === colourOf(blank.title) &&
        Math.abs(boxOf(blank._hint)[0] - boxOf(blank.editor)[0]) < 3, `${colourOf(blank.title.hint_actor)} ${boxOf(blank._hint)} ${boxOf(blank.editor)}`);
    await type('Shopping');
    await press(Clutter.KEY_Return);
    await type('oat milk\nbread');
    const [first] = notes.items, text = note => note.lines.map(line => line.text).join('|');
    await sleep(900);
    check('a new note: its title, then its text, on more lines, saved by itself', first?.title === 'Shopping' && text(first) === 'oat milk|bread' &&
        text(saved()[0]) === 'oat milk|bread', JSON.stringify([first, saved()]));
    const mode = Gio.File.new_for_path(file).query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode') & 0o777;
    check('only the user can read the file', mode === 0o600, mode.toString(8));

    // ---- Formatting ----
    const card = () => board.cardOf(first), {tools} = card(), {editor} = card(), tool = key => tools.buttons[key];
    const kinds = () => first.lines.map(line => line.kind).join();
    await test._shot('notes-tools');
    check('the buttons are there while writing', tools.visible && tool('b').mapped);
    await chord(CTRL, Clutter.KEY_a);
    await tap(tool('b'));
    check('all of it selected, over the lines, and bold with a click', first.lines.every(({marks}) => marks.length === 1 && marks[0][2].b), JSON.stringify(first.lines));
    await tap(tool('b'));
    check('and not bold again', first.lines.every(({marks}) => !marks.length), JSON.stringify(first.lines));
    await press(Clutter.KEY_End);
    for (let i = 0; i < 5; i++)
        await chord(SHIFT, Clutter.KEY_Left);
    for (const key of ['i', 'u', 's'])
        await tap(tool(key));
    await tap(tool('colour'));
    await test._shot('notes-colours');
    await tap(tools.choices[1]);
    await tap(tool('size'));
    await tap(tools.choices[2]);
    const [[from, to, style] = []] = first.lines[1].marks;
    check('italic, underlined, struck through, red and large, for what is selected', from === 0 && to === 5 &&
        style.i && style.u && style.s && style.c === '#c01c28' && style.z === 1.35, JSON.stringify(first.lines[1]));
    await tap(tool('font'));
    await sleep(400);
    await test._shot('notes-fonts');
    const fonts = tools._fonts, installed = fonts._rows.length;
    await type('sans');
    await sleep(200);
    const found = fonts._rows.filter(({name, row}) => name && row.visible), {name} = found[0] ?? {};
    if (found[0])
        await tap(found[0].row);
    await sleep(300);
    check('any font on this PC, found by its name', installed > 2 && name && first.lines[1].marks[0][2].f === name && !Main.modalCount && tools.visible,
        `${installed} ${name} ${JSON.stringify(first.lines[1])} ${Main.modalCount}`);

    await press(Clutter.KEY_End);
    await type(' x');
    check('what is typed on looks the same', first.lines[1].text === 'bread x' && first.lines[1].marks[0][1] === 7, JSON.stringify(first.lines[1]));
    await press(Clutter.KEY_BackSpace);
    await press(Clutter.KEY_BackSpace);
    await tap(tool('undo'));
    check('undo', first.lines[1].text === 'bread', first.lines[1].text);

    await chord(CTRL, Clutter.KEY_a);
    await tap(tool('check'));
    await tap(tools.choices[1]);
    check('checkboxes, with a heart', kinds() === 'check,check' && first.lines.every(line => line.look === 'heart'), JSON.stringify(first.lines));
    const [one] = editor.get_children();
    await tap(one._sign);
    await sleep(600);
    await test._shot('notes-checkboxes');
    check('a click ticks one', first.lines[0].done && !first.lines[1].done);
    await press(Clutter.KEY_End);
    await type('\neggs');
    check('Enter goes on with the list', kinds() === 'check,check,check' && first.lines[2].text === 'eggs' && !first.lines[2].done, JSON.stringify(first.lines));
    await press(Clutter.KEY_Return);
    await press(Clutter.KEY_Return);
    check('twice ends it', kinds() === 'check,check,check,plain', kinds());
    await tap(tool('number'));
    await type('one\ntwo');
    check('a list with numbers', kinds().endsWith('check,number,number') && editor.get_last_child()._sign.text === '2.', kinds());
    await tap(tool('bullet'));
    check('and with dots', kinds().endsWith('number,bullet'), kinds());
    await press(Clutter.KEY_Home);
    await press(Clutter.KEY_BackSpace);
    await press(Clutter.KEY_BackSpace);
    check('Backspace makes it a line, then joins it to the one before', text(first).endsWith('onetwo'), text(first));

    const before = kinds();
    await tap(tool('table'));
    await type('Mon');
    await press(Clutter.KEY_Tab);
    await type('Tue');
    await sleep(200);
    await test._shot('notes-table');
    const table = () => first.lines.find(line => line.kind === 'table');
    check('a table, from cell to cell with Tab', table()?.rows.length === 3 && table().rows[0].map(cell => cell.text).join() === 'Mon,Tue', JSON.stringify(table()));
    const option = i => tools.choices[i], size = () => table() && `${table().rows.length}x${table().rows[0].length}`;
    const sizes = [];
    for (const i of [0, 1, 3, 4]) {
        await tap(option(i));
        sizes.push(size());
    }
    check('rows and columns added and taken out', sizes.join() === '4x2,4x3,3x3,3x2', sizes);
    await tap(option(2));
    check('or all of the table', kinds() === `${before},plain`, kinds());
    await tap(tool('undo'));
    check('which undo brings back', kinds() === `${before},table,plain`, kinds());
    await type('a line that is long enough to need more than one row in the note, and more\n'.repeat(4));
    await sleep(300);
    const bar = card()._scroll.get_children().find(child => child instanceof St.ScrollBar && child.height > child.width);
    await test._shot('notes-long');
    check('the bar of a long note is beside the text', bar && boxOf(editor)[0] + boxOf(editor)[2] <= boxOf(bar)[0], `${boxOf(editor)} ${bar && boxOf(bar)}`);
    for (let i = 0; i < 10 && kinds() !== `${before},table,plain`; i++)
        await tap(tool('undo'));

    // Over several lines with the pointer.
    editor._goTo(editor.fields[0], 0);
    await sleep(300);
    const [a, , c] = editor.fields, at = field => boxOf(field);
    await drag([at(a)[0] + 1, at(a)[1] + 8], [at(c)[0] + at(c)[2] - 4, at(c)[1] + 8]);
    const parts = editor._parts.length;
    await chord(CTRL, Clutter.KEY_c);
    const copy = await new Promise(resolve => St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD, (_c, got) => resolve(got)));
    check('lines selected with the pointer, and copied', parts === 3 && copy === '☑ oat milk\n☐ bread\n☐ eggs', `${parts} ${JSON.stringify(copy)}`);
    await chord(CTRL, Clutter.KEY_x);
    check('cut', !text(first).includes('oat milk'), text(first));
    await chord(CTRL, Clutter.KEY_v);
    await sleep(200);
    check('and pasted, formatting and all', text(first).startsWith('oat milk|bread|eggs') && first.lines[0].done && first.lines[1].marks[0]?.[2].i,
        JSON.stringify(first.lines));

    await tap(tool('paper'));
    await tap(tools.choices[4]);
    check('a note can have another colour', first.colour === 'blue');
    await test._shot('notes-formatted');
    await tap(editor.fields[0], Clutter.BUTTON_SECONDARY);
    await sleep(300);
    await test._shot('notes-menu');
    const menuOpen = card()._menu.isOpen;
    card()._menu.close(false);
    await sleep(300);
    check('a right-click on the text has copy and paste, and then it is typed in again', menuOpen && editor.contains(global.stage.key_focus));

    // ---- More of them ----
    for (const [title, line] of [['Plumber', 'Ring the plumber'], ['Garden', 'Herbs by the door'], ['To read', 'The Left Hand of Darkness'],
        ['Birthday', 'On the 14th'], ['Guests', 'It’s on the fridge'], ['Dentist', 'Tuesday 09:30'], ['Plants', 'All of them']]) {
        const made = board.cardOf(stickies.add());
        await sleep(60);
        made.title.text = title;
        made.editor.insert([{kind: 'plain', text: line, marks: []}]);
    }
    await sleep(500);
    await test._shot('notes-board');
    const colours = notes.items.slice(0, 7).map(note => note.colour);
    check('each gets a colour, never the same as the one before', colours.every((colour, i) => colour !== colours[i - 1]), colours);
    const boxes = board.cards.map(boxOf);
    check('the notes lie side by side', !boxes.some((box, i) => boxes.some((other, j) => i !== j && meets(box, other))) &&
        new Set(boxes.map(b => b[1])).size < boxes.length, boxes.map(b => b.slice(0, 2)).join(' '));

    // ---- As a window: moved, made larger, behind the others when they are used ----
    const start = boxOf(board), [tx, ty] = middle(board._title);
    await drag([tx, ty], [tx - 80, ty - 30]);
    const moved = boxOf(board);
    check('the board can be moved', moved[0] === start[0] - 80 && moved[1] === start[1] - 30, `${start} ${moved}`);
    const [bx, by, bw, bh] = moved;
    await drag([bx + bw - 3, by + bh - 3], [bx + bw + 60, by + bh - 40]);
    const larger = boxOf(board);
    check('and made larger or smaller', Math.abs(larger[2] - bw - 63) < 5 && Math.abs(larger[3] - bh + 37) < 5 && larger[0] === bx, `${moved} ${larger}`);
    win.unminimize();
    win.activate(global.get_current_time());
    await sleep(700);
    const group = global.window_group, order = actor => group.get_children().indexOf(actor), actor = win.get_compositor_private();
    check('a window that is used comes in front of it', order(board) < order(actor) && global.display.focus_window === win && stickies.board, `${order(board)} ${order(actor)} ${global.display.focus_window?.get_title()} ${stickies._inFront} ${global.stage.key_focus} ${Main.modalCount}`);
    await tap(widget());
    await sleep(500);
    check('a click on the button has it in front again', stickies.board === board && order(board) > order(actor), `${order(board)} ${order(actor)}`);
    await tap(widget());
    await sleep(500);
    check('another closes it', !stickies.board);
    board = widget().activate();
    await sleep(500);
    check('it opens where it was', boxOf(board).join() === larger.join(), `${boxOf(board)} ${larger}`);
    win.minimize();
    await sleep(600);

    // ---- On the desktop ----
    const carried = notes.items[0], [hx, hy] = boxOf(board.cardOf(carried).header);
    await drag([hx + 8, hy + 12], [larger[0] + larger[2] + 60, 300]);
    await sleep(400);
    const onDesk = () => stickies.onDesktop(carried);
    await test._shot('notes-desktop');
    check('dragged off the board, a note is on the desktop', onDesk() && !board.cardOf(carried) && carried.desktop, JSON.stringify(carried.desktop));
    const m = dock.monitor, was = boxOf(onDesk());
    await drag([was[0] + 14, was[1] + 20], [m.x + m.width - 300, 140]);
    const there = boxOf(onDesk());
    check('there it can be moved', there[0] !== was[0] && !meets(there, dockBox), `${was} ${there}`);
    await drag([there[0] + 3, there[1] + there[3] - 3], [there[0] - 57, there[1] + there[3] + 57]);
    const grown = boxOf(onDesk());
    check('and made larger', Math.abs(grown[2] - there[2] - 60) < 5 && Math.abs(grown[3] - there[3] - 60) < 5, `${there} ${grown}`);
    board.close();
    await sleep(400);
    const line = onDesk().card.editor.fields[0];
    await tap(line);
    await press(Clutter.KEY_End);
    await type('!');
    await tap(onDesk().card.tools.buttons.paper);
    await tap(onDesk().card.tools.choices[2]);
    await sleep(200);
    await test._shot('notes-desktop-writing');
    check('written in, and in another colour', text(carried).endsWith('!') && carried.colour === 'pink' && Main.modalCount === 0, JSON.stringify(carried));
    await move(500, 500);
    await button('PRESSED');
    await button('RELEASED');
    await sleep(200);
    check('a click elsewhere ends that', !onDesk().card.tools.visible);
    win.unminimize();
    win.activate(global.get_current_time());
    await sleep(700);
    check('it is behind the windows', order(stickies._layer) < order(actor));
    win.minimize();
    await sleep(500);
    await tap(onDesk().card.bin);
    await sleep(200);
    const gone = !notes.items.includes(carried) && stickies.undoBar;
    await test._shot('notes-desktop-undo');
    if (stickies.undoBar)
        await tap(stickies.undoBar.get_last_child());
    check('deleted there, and put back', gone && onDesk() && boxOf(onDesk()).join() === grown.join());
    s.set_boolean('locked', true);
    await drag([grown[0] + 14, grown[1] + 20], [500, 400]);
    check('a dock that is locked keeps it in place', boxOf(onDesk()).join() === grown.join());
    s.set_boolean('locked', false);
    await sleep(700);
    await notes.load();
    await sleep(300);
    const again = notes.items[0];
    check('it is there again next time', stickies.onDesktop(again) && boxOf(stickies.onDesktop(again)).join() === grown.join());
    board = widget().activate();
    await sleep(400);
    await tap(board._back);
    await sleep(300);
    check('all of them back on the board', !again.desktop && board.cards.length === 8);
    await tap(board.cardOf(again).stick);
    await sleep(300);
    check('or on the desktop with a click', stickies.onDesktop(again) && !meets(boxOf(stickies.onDesktop(again)), boxOf(board)));
    stickies.bringBack([again]);

    board.close();
    for (const [label, count] of [['New Note on the Desktop', 1], ['New Note', 0]]) {
        await tap(widget(), Clutter.BUTTON_SECONDARY);
        await sleep(300);
        const menu = dock.menuManager.activeMenu, row = menu._getMenuItems().find(item => item.label?.text === label);
        await tap(row);
        await sleep(500);
        await type('New');
        const [note] = notes.items, where = `${note.title} ${Boolean(note.desktop)} ${global.stage.key_focus}`;
        check(`“${label}” can be typed in at once`, note.title === 'New' && Number(Boolean(note.desktop)) === count, where);
        stickies.remove([note]);
        await sleep(200);
    }
    ({board} = stickies);

    // ---- Deleting ----
    await tap(board._select);
    await sleep(200);
    board.cards.slice(0, 3).forEach(card3 => (card3.selected = true));
    await sleep(200);
    await test._shot('notes-select');
    const label = board._delete.accessible_name;
    await tap(board._delete);
    await sleep(300);
    const after = notes.items.length;
    await test._shot('notes-undo');
    if (stickies.undoBar)
        await tap(stickies.undoBar.get_last_child());
    await sleep(300);
    check('several can be deleted at once, and put back', label === 'Delete 3 Notes' && after === 5 && notes.items.length === 8 &&
        board.cards.map(({note}) => note.id).join() === notes.items.map(n => n.id).join(), `${label}: ${after}, then ${notes.items.length}`);
    click(board.cards[0].bin);
    await sleep(100);
    await press(Clutter.KEY_Escape);
    await sleep(900);
    check('Escape closes it', !stickies.board && saved().length === 7, `${saved().length} ${stickies.board}`);
    await test._shot('notes-dock');

    // Notes from before there was formatting.
    GLib.file_set_contents(file, JSON.stringify([{id: 'old', title: 'Old', text: 'one\ntwo', colour: 'green'}]));
    await notes.load();
    board = widget().activate();
    await sleep(300);
    check('notes of an older Dockster are still read', board.cards[0].editor.lines.map(l => l.text).join() === 'one,two');
    s.set_boolean('show-notes', false);
    await sleep(400);
    check('taken off the dock while open, it closes; the notes stay', !stickies.board && await waitFor(() => saved().length === 1, 1000));
}
