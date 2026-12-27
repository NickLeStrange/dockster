// SPDX-License-Identifier: GPL-2.0-or-later
//
// The sounds that come with Dockster, for alarms and for the stopwatch (sounds/); or any music file of the user's.

import Gio from 'gi://Gio';

import {_} from './language.js';

export const ALARM_SOUNDS = [['sunrise', 'Sunrise'], ['bells', 'Bells'], ['marimba', 'Marimba'], ['digital', 'Digital'],
    ['classic', 'Classic']];
export const STOPWATCH_SOUNDS = [['ding', 'Ding'], ['chime', 'Chime'], ['whistle', 'Whistle'],
    ['fanfare', 'Fanfare'], ['beeps', 'Beeps']];

const NAMES = new Map([...ALARM_SOUNDS, ...STOPWATCH_SOUNDS]);
const isOwn = sound => sound.includes('://');

/** What it's called: one of the names above, or its file's. */
export function soundName(sound) {
    return isOwn(sound) ? Gio.File.new_for_uri(sound).get_basename() : _(NAMES.get(sound) ?? sound);
}

/** Its file; that of `usual` if it is gone. */
export function soundFile(sound, usual) {
    const file = isOwn(sound) ? Gio.File.new_for_uri(sound)
        : Gio.File.new_for_uri(import.meta.url)
            .resolve_relative_path(`../../sounds/${NAMES.has(sound) ? sound : usual}.ogg`);
    return file.query_exists(null) || sound === usual ? file : soundFile(usual, usual);
}
