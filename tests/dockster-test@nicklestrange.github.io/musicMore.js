// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "music-more" (extension.js): the music's looks, its sound, and its panel over the windows (testvideo.py plays a
// tone of 441 Hz).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';

const BAND = 10; // the one with the tone

const run = command => new Promise(resolve => {
    const process = Gio.Subprocess.new(['bash', '-c', command], Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_MERGE);
    process.communicate_utf8_async(null, null, (_p, res) => resolve(process.communicate_utf8_finish(res)[1]));
});

export async function musicMoreChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), {docks, settings: s, monitor: m} = dock, mouse = hand(sleep);
    const {players, listening, pinnedMusic: pinned} = docks, away = () => mouse.move(m.x + 700, m.y + 80);
    St.Settings.get().uninhibit_animations();
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    await away();
    await waitFor(() => players.current?.playing, 9000);
    s.set_boolean('show-music', true);
    const widget = await waitFor(() => dock.widgetFor('show-music'), 3000);

    // ---- Looks ----
    const looks = ['card', 'record', 'boombox', 'cat', 'piano', 'neoncity'];
    const shapes = [];
    for (const look of looks) {
        s.set_string('music-look', look);
        await sleep(500);
        const [cover] = widget.image.pictures[0].get_children().slice(1);
        shapes.push(`${look} ${(widget.image.width / widget.image.height).toFixed(1)} ${cover.hasPicture}`);
        await test._shot(`music-look-${look}`);
    }
    check('the music has looks, with its cover in each', shapes.every(shape => / 3\.6 true$/.test(shape)), shapes);
    s.set_string('music-look', 'record');
    s.set_strv('animated-looks', ['music-look']);
    await sleep(600);
    const label = () => widget.image.pictures[0].get_children()[1].child;
    const before = label()?.rotation_angle_z;
    await sleep(500);
    check('a record turns with its label', label() && label().rotation_angle_z !== before, `${before} ${label()?.rotation_angle_z}`);
    players.current.playPause();
    await waitFor(() => !players.current.playing, 3000);
    await sleep(400);
    check('and stands still while it is paused', !label());
    players.current.playPause();
    await waitFor(() => players.current.playing, 3000);
    s.set_strv('animated-looks', []);

    // ---- Its sound ----
    await run(`pw-cli create-node adapter '{ factory.name=support.null-audio-sink node.name=mic media.class=Audio/Source/Virtual object.linger=true audio.position=[MONO] }'`);
    check('the sound is off at first', !listening.wanted && !listening.isListening);
    s.set_string('music-look', 'card');
    s.set_boolean('music-sound', true);
    await waitFor(() => listening.isListening, 6000);
    await sleep(1500);
    let levels = listening.levelsOf(players.current);
    check('switched on, the bars show the tone that plays', listening.isListening && levels[BAND] > 0.8 && levels[2] < 0.3 && levels[20] < 0.3,
        levels.map(level => level.toFixed(2)));
    const [links, commands] = [await run('pw-link -l'), await run('pgrep -a pw-record')];
    check('it hears the music and not the microphone', /Dockster/.test(links) && !/mic:/.test(links) && /--target/.test(commands), links.slice(0, 900));
    for (const look of ['bars', 'mirror', 'blocks', 'dots', 'wave', 'hills', 'icicles', 'rainbow', 'glow']) {
        s.set_string('music-sound-look', look);
        await sleep(250);
        await test._shot(`music-sound-${look}`);
    }
    s.set_string('music-sound-look', 'bars');
    const from = GLib.get_monotonic_time();
    for (let i = 0; i < 100; i++)
        listening._spectrum.update();
    check('working that out takes next to no time', GLib.get_monotonic_time() - from < 100 * 1500, `${(GLib.get_monotonic_time() - from) / 100} µs`);
    dock.autohide.put(false);
    await waitFor(() => !listening.isListening, 6000);
    await sleep(400);
    check('with the dock out of sight it stops listening', !listening.isListening && !/pw-record/.test(await run('pgrep -a pw-record')));
    dock.autohide.put(true);
    await waitFor(() => listening.isListening, 6000);
    check('and goes on once it is back', listening.isListening);
    players.current.playPause();
    await waitFor(() => !players.current.playing, 3000);
    await sleep(2500);
    levels = listening.levelsOf(players.current);
    check('nor does it listen while the music is paused', !listening.isListening && levels.every(level => level === 0));
    players.current.playPause();
    await waitFor(() => listening.isListening, 6000);

    // ---- Over the windows ----
    await mouse.click(widget);
    await waitFor(() => widget.bubble?.isOpen, 3000);
    await sleep(500);
    await test._shot('music-more-open');
    await mouse.click(widget.bubble.panel.pin);
    await waitFor(() => pinned.actor, 3000);
    await sleep(700);
    const {actor, panel} = pinned;
    check('the pin keeps the panel, and its bubble goes', pinned.isOpen && actor.mapped && !widget.bubble.isOpen && panel.title.text === 'The Sea');
    win.maximize?.() ?? win.maximize(3);
    win.activate(global.get_current_time());
    await sleep(700);
    const picked = () => {
        const [x, y] = mouse.middle(panel.title);
        return actor.contains(global.stage.get_actor_at_pos(1, x, y));
    };
    await test._shot('music-pinned');
    check('it is over a window that fills the desktop', picked());
    const {workspace_manager: spaces} = global;
    spaces.append_new_workspace(true, global.get_current_time());
    await sleep(900);
    check('and there on another workspace', actor.mapped && picked());
    spaces.get_workspace_by_index(0).activate(global.get_current_time());
    await sleep(700);
    const [ax, ay] = [actor.x, actor.y];
    await mouse.move(...mouse.middle(panel.title));
    await mouse.button('PRESSED');
    await mouse.move(...mouse.middle(panel.title).map((v, i) => v + [-500, 220][i]));
    await mouse.button('RELEASED');
    await sleep(300);
    check('it can be moved, and its place is kept', Math.abs(actor.x - ax + 500) < 3 && Math.abs(actor.y - ay - 220) < 3 &&
        s.get_value('music-place').deepUnpack().slice(1).join() === [actor.x - m.x, actor.y - m.y].join(), `${ax},${ay} ${actor.x},${actor.y} ${s.get_value('music-place').print(false)}`);
    await mouse.click(panel.play);
    await waitFor(() => !players.current.playing, 3000);
    check('its buttons work there', !players.current.playing);
    await mouse.click(panel.play);
    win.make_fullscreen();
    await waitFor(() => m.inFullscreen, 3000);
    await sleep(500);
    check('it is out of the way of a full screen', !actor.mapped);
    s.set_boolean('music-over-fullscreen', true);
    await sleep(700);
    check('unless it is wanted there too', pinned.actor.mapped && Math.abs(pinned.actor.x - ax + 500) < 3, `${pinned.actor.visible} ${pinned.actor.x}`);
    await test._shot('music-over-fullscreen');
    win.unmake_fullscreen();
    s.set_boolean('music-over-fullscreen', false);
    await sleep(600);
    Main.overview.show();
    await sleep(900);
    check('nor is it over the overview', !pinned.panel.mapped);
    Main.overview.hide();
    await sleep(900);

    // ---- The music ends ----
    await run('pkill -f testvideo.py; pkill pw-play');
    await waitFor(() => !players.current, 5000);
    await sleep(2500);
    const left = await run('pw-link -l');
    check('once the music has ended, nothing is listened to, nor the microphone', !listening.isListening && !/mic:/.test(left), left.slice(0, 500));
    check('the panel keeps the last song', pinned.panel.title.visible && pinned.panel.title.text === 'The Sea' && !pinned.panel.play.reactive);
    await test._shot('music-pinned-ended');
    await mouse.click(pinned.panel.pin);
    await sleep(400);
    check('until its cross closes it', !pinned.isOpen && !pinned.actor);
}
