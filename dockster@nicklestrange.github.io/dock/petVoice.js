// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pet's voice (sounds/, made by tests/make-sounds.py). It is as loud as the sounds of the system are, and it doesn't
// speak up by itself while notifications are off.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_} from '../shared/language.js';

const fileOf = sound => Gio.File.new_for_uri(import.meta.url).resolve_relative_path(`../../sounds/${sound}.ogg`);
const PURR_S = 4.6; // how long the sound is; petting goes on longer
const PAUSE_S = 5; // after a sound, before the next that nobody asked for
/** So many seconds at least until it says that again by itself. */
const AGAIN_S = {meow: 30, plead: 150, trill: 60};

export class PetVoice {
    /** settings: Dockster's */
    constructor(settings) {
        this._settings = settings;
        this._desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this._last = new Map(); // sound -> when, s
        this._purr = null; // what stops it
    }

    get _now() {
        return GLib.get_monotonic_time() / 1e6;
    }

    _since(sound) {
        return this._now - (this._last.get(sound) ?? -Infinity);
    }

    _play(sound, cancellable = null) {
        if (!this._settings.get_boolean('pet-sounds'))
            return;
        this._last.set(sound, this._now);
        global.display.get_sound_player().play_from_file(fileOf(sound), _('Desktop pet'), cancellable);
    }

    /** isAnswer: to something the user did */
    say(sound, isAnswer = false) {
        const isTooSoon = this._since(sound) < AGAIN_S[sound] ||
            [...this._last.keys()].some(other => this._since(other) < PAUSE_S);
        if (isAnswer ? this._since(sound) > 1 : !isTooSoon && this._desktop.get_boolean('show-banners'))
            this._play(sound);
    }

    /** Once; ask again while it is petted. */
    purr() {
        if (this._since('purr') < PURR_S)
            return;
        this._purr = new Gio.Cancellable();
        this._play('purr', this._purr);
    }

    /** It no longer likes that, or it is gone. */
    hush() {
        this._purr?.cancel();
        this._purr = null;
        this._last.delete('purr');
    }
}
