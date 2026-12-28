// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "recording" (extension.js): real videos of the screen, by GNOME's own recorder, with drawings in them.

import Clutter from 'gi://Clutter';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

/** What a program says, or null if it fails. */
const run = argv => new Promise(resolve => {
    const process = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_MERGE);
    process.communicate_utf8_async(null, null, (_p, result) => {
        const [, text] = process.communicate_utf8_finish(result);
        resolve(process.get_successful() ? text : null);
    });
});

export async function recordingChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, shots = dock.docks.screenshots, m = dock.monitor;
    const {recorder} = shots, mouse = hand(sleep), {press} = typist(sleep);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('show-screenshot', true);
    win.move_resize_frame(false, m.x + 300, m.y + 200, 640, 420);
    await sleep(800);
    const drag = async (...points) => {
        await mouse.move(...points[0]);
        await mouse.button('PRESSED');
        for (const point of points.slice(1))
            await mouse.move(...point, 8);
        await mouse.button('RELEASED');
    };
    const clickAt = async (...at) => {
        await mouse.move(...at);
        await mouse.button('PRESSED');
        await mouse.button('RELEASED');
    };
    const tool = key => mouse.click(recorder.tools.buttons.get(key));
    /** The last picture of a video. */
    const lastFrame = async file => {
        const to = `${GLib.getenv('DOCKSTER_TEST_OUT')}/frame.png`;
        await run(['python3', '/tmp/src/tests/last-frame.py', file.get_path(), to]);
        return GLib.file_test(to, GLib.FileTest.EXISTS) ? GdkPixbuf.Pixbuf.new_from_file(to) : null;
    };
    const near = (p, [x, y], [r, g, b]) => {
        const at = y * p.rowstride + x * p.n_channels, data = p.get_pixels();
        return [r, g, b].every((v, i) => Math.abs(data[at + i] - v) < 45);
    };

    // ---- What to record ----
    shots.start();
    let picker = await waitFor(() => shots.picker, 4000);
    await sleep(300);
    await mouse.click(picker.buttons.get('freeform'));
    await mouse.click(picker.buttons.get('video'));
    await sleep(200);
    check('a video can be of a rectangle, a window or the screen', !picker.buttons.get('freeform').visible && picker.mode === 'rectangle');
    await test._shot('recording-picker');
    await drag([m.x + 250, m.y + 150], [m.x + 500, m.y + 300], [m.x + 1051, m.y + 651]);
    await waitFor(() => recorder.tools, 15000);
    check('it records', recorder.isActive && Boolean(recorder.tools));
    if (!recorder.tools)
        return;
    await sleep(1500);
    const {canvas, tools} = recorder, {layers} = canvas, x0 = canvas.x, y0 = canvas.y;
    check('the bar is beside it, not in the video', tools.y >= canvas.y + canvas.height || tools.y + tools.height <= canvas.y, `${tools.y} ${tools.height}`);
    check('of an even size', canvas.width === 800 && canvas.height === 500, `${canvas.width} ${canvas.height}`);
    check('the desktop is to be used at first', !canvas.isDrawing && global.stage.get_actor_at_pos(Clutter.PickMode.REACTIVE, x0 + 300, y0 + 200) !== canvas);

    // ---- Drawing ----
    await tool('rectangle');
    check('with a tool, the pointer draws', canvas.isDrawing && layers.kind === 'rectangle' && tools.buttons.get('rectangle').checked);
    await tool('fill full');
    await tool('#1c71d8');
    await drag([x0 + 500, y0 + 300], [x0 + 600, y0 + 400], [x0 + 700, y0 + 450]);
    check('a rectangle, without a frame around it', layers.items.length === 1 && layers.items[0].fill === 'full' && !layers.selected, layers.items);
    await tool('arrow');
    await tool('style curved');
    await tool('#e01b24');
    await mouse.click(tools.thickness);
    check('arrows have their kinds, colours and thickness', layers.look.style === 'curved' && Math.abs(layers.look.width - 20) < 3 && layers.look.colour[0] > 0.8, layers.look);
    await drag([x0 + 100, y0 + 100], [x0 + 200, y0 + 90], [x0 + 350, y0 + 150]);
    await tool('text');
    await clickAt(x0 + 100, y0 + 350);
    await sleep(200);
    for (const key of ['h', 'e', 'r'])
        await press(Clutter[`KEY_${key}`]);
    await press(Clutter.KEY_Return);
    await sleep(200);
    check('words are typed where they go', layers.items.at(-1).text === 'her' && !global.stage.get_key_focus()?.text, layers.items.at(-1));
    await tool('select');
    await clickAt(x0 + 108, y0 + 360);
    await clickAt(x0 + 108, y0 + 360);
    await sleep(200);
    await press(Clutter.KEY_End);
    await press(Clutter.KEY_e);
    await press(Clutter.KEY_Return);
    await sleep(200);
    check('a double click changes them', layers.items.length === 3 && layers.items.at(-1).text === 'here', layers.items.at(-1));
    const {y: before} = tools;
    await tool('emoji');
    await sleep(300);
    check('with the emoji open, the bar stays on its side', Math.abs(tools.y - before) < 60 && tools.y > canvas.y, `${before} ${tools.y}`);
    await test._shot('recording-emoji');
    await tool('🎉');
    await sleep(200);
    check('an emoji, in the middle', layers.items.at(-1).kind === 'emoji' && layers.selected && layers.kind === 'select');
    await drag([x0 + 400, y0 + 250], [x0 + 500, y0 + 200], [x0 + 650, y0 + 100]);
    check('that can be moved', Math.abs(layers.selected.points[0][0] - (650 - 48)) < 4, layers.selected?.points);
    await sleep(300);
    await test._shot('recording-drawn');
    await press(Clutter.KEY_Delete);
    check('and removed by keyboard', layers.items.length === 3);
    await press(Clutter.KEY_Control_L, Clutter.KEY_z);
    check('or not', layers.items.length === 4);
    await tool('eraser');
    await drag([x0 + 600, y0 + 100], [x0 + 650, y0 + 100], [x0 + 680, y0 + 110]);
    check('the eraser takes one away', layers.items.length === 3 && layers.items.every(({kind}) => kind !== 'emoji'), layers.items.map(i => i.kind));
    await press(Clutter.KEY_Escape);
    check('Escape: the desktop again, with the drawings still there', !canvas.isDrawing && layers.items.length === 3 && !(global.stage.get_key_focus() && canvas.contains(global.stage.get_key_focus())));
    await clickAt(x0 + 300, y0 + 200);
    await sleep(300);
    check('a click goes to the window below', global.display.focus_window === win);
    await tool('fold');
    await sleep(300);
    check('the bar folds up', tools.width < 160 && tools.height < 70, `${tools.width} ${tools.height}`);
    await test._shot('recording-folded');
    await tool('fold');
    await sleep(1000);
    await tool('stop');
    await waitFor(() => recorder.last, 15000);
    check('it stops, and all is as before', !recorder.isActive && !recorder.tools && !recorder.canvas);
    const file = recorder.last;
    check('the video is in Screencasts, under GNOME’s kind of name', /\/Screencasts\/Screencast From \d{4}-\d\d-\d\d \d\d-\d\d-\d\d\.\w+$/.test(file.get_path()) &&
        file.query_info('standard::size', 0, null).get_size() > 5000, file.get_path());
    const told = dock.docks.notices.list().find(n => n.title === 'Video saved');
    check('a message says so', told?.actions.length === 2);
    told?.destroy();
    const frame = await lastFrame(file);
    check('as large as what was chosen', frame?.width === 800 && frame.height === 500, `${frame?.width} ${frame?.height}`);
    check('with the drawings in it', frame && near(frame, [600, 380], [28, 113, 216]), frame && [...frame.get_pixels().slice(380 * frame.rowstride + 600 * frame.n_channels).slice(0, 3)]);

    // ---- All of the screen; and stopping by its other ways ----
    s.set_strv('key-record', ['<Super>F9']);
    await sleep(300);
    await press(Clutter.KEY_Super_L, Clutter.KEY_F9);
    picker = await waitFor(() => shots.picker, 4000);
    await sleep(300);
    check('its hotkey asks what to record', picker?.buttons.get('video').checked);
    await mouse.click(picker.buttons.get('screen'));
    await waitFor(() => recorder.tools, 15000);
    await sleep(500);
    check('all of the screen: the bar is on it', recorder.tools && recorder.canvas.width === m.width && recorder.tools.y < m.y + 100);
    await test._shot('recording-screen');
    shots.start();
    picker = await waitFor(() => shots.picker, 4000);
    check('a screenshot can be taken meanwhile, but no second video', picker && !picker.buttons.get('video').visible);
    picker?.close();
    await sleep(300);
    await press(Clutter.KEY_Super_L, Clutter.KEY_F9);
    await waitFor(() => !recorder.isActive, 15000);
    check('the hotkey stops it', !recorder.isActive && recorder.last !== file);
    recorder.start({x: m.x, y: m.y, width: 400, height: 300});
    await waitFor(() => recorder.tools, 15000);
    const widget = dock.widgetFor('show-screenshot');
    check('the camera on the dock says so', widget.labelText === 'Stop recording');
    await mouse.click(widget);
    await waitFor(() => !recorder.isActive, 15000);
    check('and a click on it stops it', !recorder.isActive && !shots.picker);

    // ---- When the recorder fails ----
    recorder.start({x: m.x, y: m.y, width: 400, height: 300});
    await waitFor(() => recorder.tools, 15000);
    await sleep(500);
    await run(['pkill', '-f', 'org.gnome.Shell.Screencast']);
    await waitFor(() => !recorder.isActive, 5000);
    await sleep(300);
    check('if GNOME’s recorder ends by itself, the bar goes and it is said', !recorder.tools && dock.docks.notices.list().some(n => n.title === 'Couldn’t record the screen'));
    const lockdown = new Gio.Settings({schema_id: 'org.gnome.desktop.lockdown'});
    lockdown.set_boolean('disable-save-to-disk', true);
    await sleep(500);
    await recorder.start({x: m.x, y: m.y, width: 400, height: 300});
    check('where saving is forbidden, it doesn’t begin', !recorder.isActive && !recorder.tools);
    lockdown.reset('disable-save-to-disk');
    Main.messageTray.getSources().forEach(source => source.destroy());
}
