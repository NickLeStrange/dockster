// SPDX-License-Identifier: GPL-2.0-or-later
//
// The bars move evenly with the music, also while much else moves on the dock, and after many songs.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {hand} from './desktop.js';

const FOR_MS = 5000;

export async function musicBarsChecks(test, dock, win, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), {docks, settings: s, monitor: m} = dock, mouse = hand(sleep);
    const {players, listening, lookClock} = docks;
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    s.set_boolean('icon-zoom', false);
    await mouse.move(m.x + 700, m.y + 80);
    await waitFor(() => players.current?.playing, 9000);
    s.set_boolean('show-music', true);
    s.set_boolean('music-sound', true);
    s.set_string('music-sound-look', 'rainbow');
    const widget = await waitFor(() => dock.widgetFor('show-music'), 3000);
    await waitFor(() => listening.isListening, 6000);
    await sleep(1000);

    /** How the bars moved: times drawn and changed each second, and the longest they stood still, ms. */
    const watch = async () => {
        const levelsOf = listening.levelsOf, drawn = [], held = [];
        let last = '', at = 0;
        listening.levelsOf = player => {
            const levels = levelsOf.call(listening, player), now = GLib.get_monotonic_time() / 1000;
            const text = levels.join();
            drawn.push(now);
            if (text !== last) {
                if (at)
                    held.push(now - at);
                [last, at] = [text, now];
            }
            return levels;
        };
        await sleep(FOR_MS);
        delete listening.levelsOf;
        held.sort((a, b) => a - b);
        const each = list => Math.round(list.length / FOR_MS * 1000);
        return {drawn: each(drawn), changed: each(held), usual: Math.round(held[held.length >> 1]),
            most: Math.round(held[Math.floor(held.length * 0.95)])};
    };
    const even = ({changed, most}) => changed >= 20 && most <= 75;

    let seen = await watch();
    check('the bars move evenly', even(seen), JSON.stringify(seen));
    s.set_string('music-look', 'record');
    s.set_string('icon-motion', 'breathe');
    s.set_string('indicator-motion', 'bob');
    s.set_strv('animated-looks', ['music-look', 'tray-look', 'workspaces-look', 'analog-clock-look', 'meter-look']);
    ['show-analog-clock', 'show-workspaces'].forEach(key => s.set_boolean(key, true));
    await sleep(1500);
    seen = await watch();
    check('also with much else that moves', even(seen), JSON.stringify(seen));
    await mouse.click(widget);
    await waitFor(() => widget.bubble?.isOpen, 3000);
    await sleep(800);
    seen = await watch();
    check('and with the fly-out open', even(seen), JSON.stringify(seen));
    widget.bubble.close();
    await mouse.move(m.x + 700, m.y + 80);
    await sleep(800);

    const followers = lookClock._followers.size;
    for (let i = 0; i < 60; i++) {
        widget.refresh();
        await sleep(20);
    }
    await sleep(500);
    check('nothing is left over of earlier songs', lookClock._followers.size === followers, `${followers} ${lookClock._followers.size}`);
    seen = await watch();
    check('and the bars move as before', even(seen), JSON.stringify(seen));
    ['music-look', 'icon-motion', 'indicator-motion', 'animated-looks', 'show-analog-clock', 'show-workspaces',
        'show-music', 'music-sound', 'music-sound-look', 'icon-zoom', 'hide-mode'].forEach(key => s.reset(key));
    Gio.Subprocess.new(['pkill', '-f', 'testvideo.py|pw-play'], Gio.SubprocessFlags.NONE);
    await waitFor(() => !players.current && !listening.isListening, 6000);
    await sleep(1000);
    check('once the music has ended, nothing is listened to', !listening.isListening);
}
