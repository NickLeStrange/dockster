// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "screenshot" (extension.js): taking each kind, and drawing on one in the window for that.

import Clutter from 'gi://Clutter';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const SETTINGS = ['key-screenshot'];

export async function screenshotChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, shots = dock.docks.screenshots, m = dock.monitor;
    const mouse = hand(sleep), {press} = typist(sleep);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('screenshot-edit', false);
    s.set_boolean('show-screenshot', true);
    win.move_resize_frame(false, m.x + 200, m.y + 200, 640, 420);
    await sleep(800);
    const picker = () => waitFor(() => shots.picker, 4000);
    const taken = async before => {
        await waitFor(() => shots.last && shots.last !== before && shots.last.query_exists(null), 8000);
        return shots.last === before ? null : GdkPixbuf.Pixbuf.new_from_file(shots.last.get_path());
    };
    const size = p => p && [p.width, p.height].join();
    const pixel = (p, x, y) => [...p.get_pixels().slice(y * p.rowstride + x * p.n_channels, y * p.rowstride + x * p.n_channels + p.n_channels)];
    const drag = async (...points) => {
        await mouse.move(...points[0]);
        await mouse.button('PRESSED');
        for (const point of points.slice(1))
            await mouse.move(...point, 8);
        await mouse.button('RELEASED');
    };
    const copied = () => new Promise(resolve => St.Clipboard.get_default().get_content(St.ClipboardType.CLIPBOARD, 'image/png', (_c, bytes) => resolve(bytes?.get_size() ?? 0)));

    // ---- A rectangle ----
    await mouse.click(dock.widgetFor('show-screenshot'));
    let open = await picker();
    await sleep(400);
    await test._shot('screenshot-picker');
    check('a click on the camera stops the screen, and asks what of', open?.mode === 'rectangle' && open.buttons.size === 6);
    await drag([m.x + 150, m.y + 150], [m.x + 300, m.y + 250], [m.x + 550, m.y + 450]);
    let picture = await taken(null);
    check('a rectangle is as large as drawn', size(picture) === '400,300', size(picture));
    check('with the window in it, as bright as it is, and white beside it', pixel(picture, 10, 10)[0] > 250 && pixel(picture, 200, 200)[0] < 90,
        `${pixel(picture, 10, 10)} ${pixel(picture, 200, 200)}`);
    const path = shots.last.get_path();
    check('it is in Pictures, Screenshots, under GNOME’s kind of name', /\/Screenshots\/Screenshot From \d{4}-\d\d-\d\d \d\d-\d\d-\d\d(-\d+)?\.png$/.test(path), path);
    check('and copied', await copied() > 500, `${await copied()}`);
    const told = dock.docks.notices.list().find(n => n.title === 'Screenshot taken');
    check('a message says so', told?.actions.length === 2);
    told?.destroy();
    check('the screen goes on', !shots.picker);

    // ---- The others ----
    let before = shots.last;
    await press(Clutter.KEY_Shift_L, Clutter.KEY_Super_L, Clutter.KEY_s);
    open = await picker();
    check('its hotkey does the same', Boolean(open), SETTINGS.map(k => s.get_strv(k)).join());
    await sleep(300);
    await mouse.click(open.buttons.get('window'));
    await mouse.move(m.x + 500, m.y + 400);
    await sleep(200);
    await test._shot('screenshot-window');
    await mouse.button('PRESSED');
    await mouse.button('RELEASED');
    picture = await taken(before);
    const frame = win.get_frame_rect();
    check('a window is taken whole, without what is around it', size(picture) === `${frame.width},${frame.height}` && pixel(picture, 320, 20)[0] < 90,
        `${size(picture)} of ${frame.width},${frame.height}`);
    before = shots.last;
    shots.start();
    open = await picker();
    await sleep(300);
    check('it remembers the kind', open.mode === 'window');
    await mouse.click(open.buttons.get('freeform'));
    await mouse.move(m.x + 800, m.y + 150);
    await mouse.button('PRESSED');
    await mouse.move(m.x + 1000, m.y + 400);
    await sleep(100); // (events in one frame are one)
    await mouse.move(m.x + 600, m.y + 400);
    await test._shot('screenshot-freeform');
    await mouse.button('RELEASED');
    picture = await taken(before);
    check('freeform: only what is within the line, see-through outside it', picture && Math.abs(picture.width - 400) < 3 && Math.abs(picture.height - 250) < 3 && picture.has_alpha &&
        pixel(picture, 5, 5)[3] === 0 && pixel(picture, 390, 20)[3] === 0 && pixel(picture, 200, 200)[3] === 255, `${size(picture)} ${picture && pixel(picture, 5, 5)}`);
    before = shots.last;
    shots.start();
    open = await picker();
    await sleep(300);
    await mouse.click(open.buttons.get('screen'));
    picture = await taken(before);
    check('the full screen, without the bar for choosing', size(picture) === `${m.width},${m.height}`, size(picture));
    before = shots.last;
    shots.start();
    await picker();
    await sleep(200);
    await press(Clutter.KEY_Escape);
    await sleep(300);
    check('Escape: none', !shots.picker && shots.last === before);

    // ---- Drawing on one ----
    s.set_boolean('screenshot-edit', true);
    s.set_string('screenshot-mode', 'rectangle');
    s.set_string('screenshot-around', 'transparent');
    shots.start();
    await picker();
    await sleep(300);
    await drag([m.x + 150, m.y + 150], [m.x + 750, m.y + 550]);
    picture = await taken(before);
    const editor = await waitFor(() => global.get_window_actors().map(a => a.meta_window).find(w => w.get_title() === 'Screenshot'), 10000);
    await sleep(1200);
    await test._shot('screenshot-editor');
    check('it opens to be drawn on, in front', editor && global.display.focus_window === editor);
    const icon = dock.icons.find(i => i.app.get_windows().includes(editor));
    check('with an icon on the dock', icon && icon.labelText.length > 0, icon?.labelText);
    const f = editor.get_frame_rect(), middle = [f.x + f.width / 2, f.y + f.height / 2 + 40];
    await drag([middle[0] - 150, middle[1] - 60], [middle[0], middle[1] + 40], [middle[0] + 150, middle[1] - 60]);
    await sleep(500);
    await test._shot('screenshot-drawn');
    const plain = await copied();
    await press(Clutter.KEY_Control_L, Clutter.KEY_c);
    await sleep(1200);
    const drawn = await copied();
    check('copied, the drawing is with it', drawn > 0 && drawn !== plain, `${plain} ${drawn}`);
    await press(Clutter.KEY_Control_L, Clutter.KEY_s);
    const other = Gio.File.new_for_path(shots.last.get_path().replace('.png', ' (drawn on).png'));
    await waitFor(() => other.query_exists(null), 4000);
    await sleep(400);
    const red = p => {
        const data = p.get_pixels();
        let count = 0;
        for (let y = 0; y < p.height; y += 2) {
            for (let x = 0; x < p.width; x += 2) {
                const at = y * p.rowstride + x * p.n_channels;
                count += data[at] > 200 && data[at + 1] < 60 && data[at + 2] < 80;
            }
        }
        return count;
    };
    const saved = other.query_exists(null) && GdkPixbuf.Pixbuf.new_from_file(other.get_path());
    check('saved, it is a picture of its own beside the first, which stays as it was', saved && red(saved) > 100 && red(GdkPixbuf.Pixbuf.new_from_file(shots.last.get_path())) === 0 &&
        size(saved) === size(picture), `${saved && red(saved)} ${size(saved)}`);
    // Beside the picture: what is kept grows by what is drawn there.
    const outer = f.x + 20;
    await drag([middle[0] - 100, middle[1] + 60], [outer, middle[1] + 60]);
    await sleep(500);
    await test._shot('screenshot-beside');
    await press(Clutter.KEY_Control_L, Clutter.KEY_s);
    await sleep(1500);
    const beside = GdkPixbuf.Pixbuf.new_from_file(other.get_path());
    const more = beside.width - picture.width, column = [...Array(beside.height).keys()].map(y => pixel(beside, 3, y)[3]);
    check('drawn beside the picture, it gets wider by just that, see-through but for the drawing', more > 10 && more < 200 && beside.height === picture.height &&
        column.some(a => a > 200) && column.filter(a => a === 0).length > beside.height * 0.8 && pixel(beside, more + 5, 5)[3] === 255, `${size(beside)} from ${size(picture)}`);
    await press(Clutter.KEY_Control_L, Clutter.KEY_z);
    await press(Clutter.KEY_Control_L, Clutter.KEY_s);
    await sleep(1500);
    check('undone, it is as it was', size(GdkPixbuf.Pixbuf.new_from_file(other.get_path())) === size(picture));
    await drag([middle[0] - 100, middle[1] + 60], [middle[0] + 100, middle[1] + 60]);
    editor.delete(global.get_current_time());
    await sleep(1000);
    await test._shot('screenshot-ask');
    check('with drawings that aren’t saved, closing asks first', global.get_window_actors().some(a => a.meta_window === editor));
    editor.get_compositor_private() && GLib.spawn_command_line_sync('pkill -f tools/editor.js');
    await sleep(500);
    check('and the clipboard has the picture still', await copied() === drawn, `${await copied()}`);
}
