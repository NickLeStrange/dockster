// SPDX-License-Identifier: GPL-2.0-or-later
//
// The part "music-sound" (extension.js): the music's looks that are about its sound, ordinary and of super themes.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {hand} from './desktop.js';

const LOOKS = ['equaliser', 'soundwave', 'soundring', 'ledmatrix'];

export async function musicSoundChecks(test, dock, {sleep, waitFor}) {
    const check = (...args) => test._check(...args), {docks, settings: s, monitor: m} = dock, mouse = hand(sleep);
    const {players, listening} = docks;
    const choose = look => s.set_value('super-widgets', new GLib.Variant('a{ss}', look ? {'music-look': look} : {}));
    const all = actor => [actor, ...actor.get_children().flatMap(all)];
    St.Settings.get().uninhibit_animations();
    s.set_string('hide-mode', 'fixed');
    s.set_int('icon-size', 32);
    await mouse.move(m.x + 700, m.y + 80);
    await waitFor(() => players.current?.playing, 9000);
    s.set_boolean('show-music', true);
    const widget = await waitFor(() => dock.widgetFor('show-music'), 3000);

    /** How often the sound is asked for in a second, and how many different ones there were. */
    const watch = async () => {
        const {levelsOf} = listening, seen = new Set();
        let asked = 0;
        listening.levelsOf = player => {
            const levels = levelsOf.call(listening, player);
            asked++;
            seen.add(levels?.join());
            return levels;
        };
        await sleep(1000);
        delete listening.levelsOf;
        return {asked, seen: seen.size};
    };
    const moves = ({asked, seen}) => asked > 20 && seen > 12;

    // ---- Without leave to listen ----
    s.set_string('music-look', 'equaliser');
    await sleep(800);
    check('without leave, it listens to nothing', !listening.isListening && !(await watch()).asked);
    await test._shot('sound-off');

    // ---- Ordinary looks ----
    s.set_boolean('music-sound', true);
    for (const look of LOOKS) {
        s.set_string('music-look', look);
        await waitFor(() => listening.isListening, 5000);
        await sleep(500);
        const now = await watch();
        check(`${look} moves with the music`, moves(now), JSON.stringify(now));
        await test._shot(`sound-${look}`);
    }

    // ---- Those of a super theme ----
    s.set_boolean('super-themes', true);
    for (const name of ['gravelight', 'teahouse', 'lagoon', 'moongarden']) {
        s.set_string('super-theme', name);
        for (const look of LOOKS) {
            choose(`/${look}`);
            const sign = () => widget.image.pictures[0];
            const isThere = () => dock.skin.on && widget.superLook?.element.id === `music-wide/${look}` && sign()?._look &&
                widget.superLook.theme === dock.skin.theme && !docks.superLoading.has(dock); // (the dock is away until then)
            const shown = await waitFor(isThere, 25000);
            await sleep(500);
            const now = await watch(), texts = shown ? all(sign()).filter(actor => actor.constructor.name === 'Drawing').length : 0;
            check(`${name}: ${look} moves with the music, beside the words`, shown && moves(now) && texts >= 4,
                `${JSON.stringify(now)} ${texts}`);
            await test._shot(`sound-${name}-${look}`);
        }
    }
    s.set_string('music-shows', 'cover');
    check('without words it is a square', await waitFor(() => widget.superLook?.element.id === 'music/ledmatrix' &&
        widget.image.pictures[0]?._look, 9000));
    await sleep(700);
    await test._shot('sound-square');
    players.current.playPause();
    check('paused, nothing is listened to', await waitFor(() => !players.current?.playing && !listening.isListening, 6000));
    players.current.playPause();
    await waitFor(() => players.current?.playing && listening.isListening, 6000);
    await sleep(800);
    const again = await watch();
    check('and it moves again as it goes on', moves(again), JSON.stringify(again));
    ['music-shows', 'super-themes', 'super-theme', 'music-look', 'music-sound', 'show-music', 'icon-size', 'hide-mode'].forEach(key => s.reset(key));
    choose(null);
    Gio.Subprocess.new(['pkill', '-f', 'testvideo.py|pw-play'], Gio.SubprocessFlags.NONE);
    await waitFor(() => !players.current && !listening.isListening, 6000);
    await sleep(1000);
    check('once the music has ended, nothing is listened to', !listening.isListening);
}
