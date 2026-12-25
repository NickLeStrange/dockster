// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "alarms" (extension.js): the alarms and the stopwatch, with their sounds played for real (tests/sound.sh).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {hand} from './desktop.js';
import {typist} from './keys.js';

const DOCK = 'dockster@nicklestrange.github.io';

export async function alarmChecks(test, dock, _win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), s = dock.settings, {time} = dock.docks, {alarms, stopwatch} = time;
    const extension = Main.extensionManager.lookup(DOCK).stateObj, mouse = hand(sleep), {press} = typist(sleep);
    const {nextTime, repeatText} = await import(`${extension.dir.get_uri()}/shared/alarmTimes.js`);
    const {ALARM_SOUNDS, STOPWATCH_SOUNDS} = await import(`${extension.dir.get_uri()}/shared/alarmSounds.js`);
    new Gio.Settings({schema_id: 'org.gnome.desktop.interface'}).set_boolean('enable-hot-corners', false);
    s.set_string('hide-mode', 'fixed');
    const streams = () => {
        const [, out] = GLib.spawn_command_line_sync('sh -c "pw-cli ls Node | grep -c Stream/Output/Audio; true"');
        return Number(new TextDecoder().decode(out));
    };

    // ---- When they ring ----
    const at = (y, m, d, h, min) => new Date(y, m - 1, d, h, min).getTime(), wed = new Date(2026, 11, 23, 12, 0);
    const alarm = {hour: 7, minute: 30, repeat: 'once', days: [1, 3], date: ''};
    const times = [nextTime(alarm, wed), nextTime({...alarm, hour: 13}, wed), nextTime({...alarm, repeat: 'days'}, wed), nextTime({...alarm, repeat: 'days', days: [3]}, wed),
        nextTime({...alarm, repeat: 'keep', date: '2027-01-02'}, wed), nextTime({...alarm, date: '2026-12-01'}, wed)];
    const want = [at(2026, 12, 24, 7, 30), at(2026, 12, 23, 13, 30), at(2026, 12, 28, 7, 30), at(2026, 12, 30, 7, 30), at(2027, 1, 2, 7, 30), 0];
    check('an alarm rings the next time it is that late, on its days or its date', times.join() === want.join(), `${times} ${want}`);
    const texts = [[1, 2, 3, 4, 5], [0, 6], [0, 1, 2, 3, 4, 5, 6], [0, 3, 1]].map(days => repeatText({repeat: 'days', days})).join('; ');
    check('its days are told in words', texts === 'Weekdays; Weekends; Every day; Mon, Wed, Sun', texts);

    // ---- Making one, with the mouse and the keyboard ----
    s.set_boolean('show-digital-clock', true);
    const clock = await waitFor(() => dock.widgetFor('show-digital-clock'), 3000);
    await sleep(500);
    await mouse.click(clock);
    await sleep(400);
    await test._shot('alarms-none');
    const {bubble} = clock;
    check('a click on a clock opens the alarms', bubble?.isOpen && bubble.rows.length === 0);
    await mouse.click(bubble.newButton);
    await sleep(300);
    await test._shot('alarms-new');
    const inside = () => {
        const [x, y] = bubble._boxPointer.get_transformed_position(), [w, h] = bubble._boxPointer.get_transformed_size(), m = dock.monitor;
        return x >= m.x && y >= m.y && x + w <= m.x + m.width && y + h <= m.y + m.height;
    };
    check('the editor fits the screen', inside(), `${bubble._boxPointer.get_transformed_position()} ${bubble._boxPointer.get_transformed_size()}`);
    await mouse.click(bubble.hour.entry);
    await press(Clutter.KEY_0);
    await press(Clutter.KEY_7);
    await press(Clutter.KEY_Tab);
    await mouse.click(bubble.minute.entry);
    await press(Clutter.KEY_4);
    await press(Clutter.KEY_5);
    await press(Clutter.KEY_Up);
    const chip = (box, value) => box.get_children().find(c => c.value === value);
    if (time.halves)
        await mouse.click(chip(bubble.half, false)); // AM
    await mouse.click(bubble.name);
    for (const key of 'work')
        await press(Clutter[`KEY_${key}`]);
    await mouse.click(chip(bubble.repeats, 'days'));
    await sleep(200);
    await mouse.click(chip(bubble.sound.chips, 'marimba'));
    await mouse.click(bubble.sound._listen);
    const heard = await waitFor(() => streams() > 0, 6000);
    await test._shot('alarms-editor');
    await mouse.click(bubble.sound._listen);
    check('a sound can be listened to first', heard && await waitFor(() => streams() === 0, 4000), `${heard}`);
    const editor = bubble.box, wide = editor.get_transformed_position()[0] + editor.get_transformed_size()[0];
    check('nothing sticks out of the editor', bubble.repeats.get_parent().get_children().every(c => !c.visible || c.get_transformed_position()[0] + c.get_transformed_size()[0] <= wide + 1) &&
        bubble.sound.chips.get_children().every(c => c.get_transformed_position()[0] + c.get_transformed_size()[0] <= wide + 1));
    await mouse.click(bubble.save);
    await sleep(400);
    await test._shot('alarms-list');
    const [made] = alarms.items;
    check('it is made as chosen', made && made.hour === 7 && made.minute === 46 && made.name === 'work' && made.repeat === 'days' && made.days.length === 7 &&
        made.sound === 'marimba' && made.on && made.at === nextTime(made, new Date()), JSON.stringify(alarms.items));
    check('and listed; the clock tells of it', bubble.rows.length === 1 && clock.labelText.includes('Alarm') && clock.labelText.includes('work'), clock.labelText);
    const file = Gio.File.new_for_path(`${GLib.get_user_data_dir()}/dockster/alarms.json`);
    const kept = await waitFor(() => file.query_exists(null) && new TextDecoder().decode(file.load_contents(null)[1]).includes('marimba'), 6000);
    check('it is kept in a file', kept);
    await mouse.click(bubble.rows[0].toggle);
    const off = !alarms.items[0].on && alarms.items[0].at === 0;
    await mouse.click(bubble.rows[0].toggle);
    check('it can be switched off and on', off && alarms.items[0].on && alarms.items[0].at > Date.now());
    await mouse.click(bubble.rows[0].open);
    await sleep(300);
    check('a click on it changes it', bubble.draft?.name === 'work');
    await press(Clutter.KEY_Escape);
    await sleep(300);
    alarms.remove(alarms.items[0]);

    // ---- Ringing ----
    const base = {name: 'Tea', hour: 7, minute: 0, days: [0, 1, 2, 3, 4, 5, 6], date: '', sound: 'bells', gradual: false};
    const due = (id, more) => {
        alarms.put({...base, id, ...more});
        alarms.items.find(a => a.id === id).at = Date.now() - 1000;
    };
    dock.docks.notices.list().forEach(n => n.destroy());
    Main.messageTray.bannerBlocked = false;
    due('once', {repeat: 'once'});
    alarms.check();
    const loud = await waitFor(() => streams() > 0, 6000);
    await sleep(700);
    await test._shot('alarms-ringing');
    check('it rings: a message, and the sound', loud && alarms.ringing.length === 1 && Main.messageTray._banner, `${loud} ${alarms.ringing.length}`);
    check('one for once is removed', alarms.items.length === 0);
    await sleep(8000);
    check('it goes on, past the end of the sound', streams() > 0 && alarms.ringing[0]?.isPlaying);
    alarms.ringing[0].notification.actions.find(a => a.label.startsWith('Snooze')).activate();
    await sleep(500);
    const [snoozed] = alarms.items, minutes = (snoozed?.at - Date.now()) / 60000;
    check('snoozed it is quiet, and rings again later', !alarms.ringing.length && snoozed.snoozed && minutes > 8.9 && minutes <= 10 && // (at a whole minute)
        await waitFor(() => streams() === 0, 4000), `${minutes}`);
    snoozed.at = Date.now() - 1000;
    alarms.check();
    const again = alarms.ringing.length;
    alarms.ringing[0]?.stop();
    check('and is gone after that', again === 1 && alarms.items.length === 0 && !alarms.ringing.length);
    due('keep', {repeat: 'keep'});
    due('daily', {repeat: 'days', gradual: true, sound: 'file:///nowhere/gone.mp3'});
    alarms.check();
    const both = alarms.ringing.length, [keep, daily] = alarms.items;
    check('one to keep is switched off, a daily one waits for tomorrow', both === 2 && !keep.on && daily.on && daily.at > Date.now(), JSON.stringify(alarms.items));
    check('with its music gone, it rings with a sound of Dockster’s', await waitFor(() => streams() === 2, 6000), `${streams()}`);
    alarms.ringing.forEach(r => r.stop());
    await waitFor(() => streams() === 0, 4000);
    daily.at = Date.now() - 3600000;
    alarms.check();
    await sleep(500);
    const told = dock.docks.notices.list().map(n => n.title);
    check('one missed while the PC slept doesn’t ring late: it is told', !alarms.ringing.length && told.includes('Missed alarm') && daily.at > Date.now(), told);
    dock.docks.notices.list().forEach(n => n.destroy());

    // ---- Each kind of music file, and each sound ----
    const {SoundPlayer} = await import(`${extension.dir.get_uri()}/dock/soundPlayer.js`);
    const works = async uri => {
        const player = new SoundPlayer();
        player.play(uri, 'bells', false);
        await waitFor(() => streams() > 0, 5000);
        const words = player._process && new TextDecoder().decode(GLib.file_get_contents(`/proc/${player._process.get_identifier()}/cmdline`)[1]);
        player.stop();
        await waitFor(() => streams() === 0, 4000);
        return Boolean(words?.includes(uri.split('/').at(-1)));
    };
    const played = [];
    for (const [name] of [...ALARM_SOUNDS, ...STOPWATCH_SOUNDS])
        played.push(await works(name));
    check('all ten sounds can be played', played.length === 10 && played.every(Boolean), played.join());
    if (GLib.find_program_in_path('ffmpeg')) {
        const kinds = {};
        for (const kind of ['mp3', 'wav', 'ogg', 'flac']) {
            GLib.spawn_command_line_sync(`ffmpeg -v error -y -f lavfi -i sine=frequency=440:duration=20 ${kind === 'ogg' ? '-c:a libvorbis' : ''} /tmp/tune.${kind}`);
            kinds[kind] = GLib.file_test(`/tmp/tune.${kind}`, GLib.FileTest.EXISTS) ? await works(`file:///tmp/tune.${kind}`) : 'not made';
        }
        check('MP3, WAV, Ogg and FLAC too', Object.values(kinds).every(v => v === true), JSON.stringify(kinds));
    }

    // ---- The stopwatch ----
    await mouse.click(clock);
    await sleep(300);
    bubble.show('stopwatch');
    await sleep(300);
    await mouse.click(bubble.goal[2].entry);
    await press(Clutter.KEY_0);
    await press(Clutter.KEY_4);
    await sleep(100);
    check('its goal is set', s.get_int('stopwatch-goal') === 4, `${s.get_int('stopwatch-goal')}`);
    await mouse.click(bubble.start);
    await sleep(1000);
    await test._shot('alarms-stopwatch');
    const ran = stopwatch.elapsed, shown = bubble._elapsed.text;
    await mouse.click(bubble.start);
    const paused = stopwatch.elapsed;
    await sleep(500);
    check('it runs, and can be paused', ran > 900 && shown.startsWith('0:01') && stopwatch.elapsed === paused && !stopwatch.running, `${ran} ${shown}`);
    await mouse.click(bubble.start);
    bubble.close();
    const rang = await waitFor(() => stopwatch.ringing?.isPlaying, 6000), when = stopwatch.elapsed;
    await sleep(600);
    await test._shot('alarms-goal');
    check('at its goal it rings, and stops there', rang && when === 4000 && stopwatch.elapsed === 4000 && !stopwatch.running && stopwatch.done,
        `${rang} ${when} ${stopwatch.elapsed} running ${stopwatch.running}`);
    stopwatch.ringing?.stop();
    await sleep(600);
    check('and still stands there once it is quiet', stopwatch.elapsed === 4000 && !stopwatch.running && !stopwatch.ringing, `${stopwatch.elapsed}`);
    stopwatch.toggle();
    await sleep(500);
    check('started again it begins at nothing', stopwatch.running && stopwatch.elapsed > 300 && stopwatch.elapsed < 1500, `${stopwatch.elapsed}`);
    stopwatch.reset();
    check('reset it is at nothing, and quiet', stopwatch.elapsed === 0 && !stopwatch.ringing);

    // ---- While the screen is locked ----
    due('locked', {repeat: 'once', name: 'Wake up'});
    Main.sessionMode.pushMode('unlock-dialog'); // (there is no GDM here, so nothing to lock with)
    const locked = await waitFor(() => Main.sessionMode.isLocked, 5000);
    await sleep(1000);
    const alone = !extension._docks && extension.time === time;
    check('locked, only the alarms are left of Dockster', locked && alone, `${locked} ${Main.sessionMode.currentMode}`);
    alarms.check();
    await sleep(1500);
    await test._shot('alarms-locked');
    check('and one rings', alarms.ringing.length === 1 && await waitFor(() => streams() > 0, 6000));
    alarms.ringing[0]?.stop();
    Main.sessionMode.popMode('unlock-dialog');
    const back = await waitFor(() => extension._docks?.main, 6000);
    await sleep(700);
    check('unlocked, the dock is back', back && !Main.sessionMode.isLocked && extension._docks.main.widgetFor('show-digital-clock'));
}
