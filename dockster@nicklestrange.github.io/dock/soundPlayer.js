// SPDX-License-Identifier: GPL-2.0-or-later
//
// Plays an alarm's sound until it is stopped, with a small program of its own (tools/play.js). If that can't play the
// file, it is one of Dockster's own sounds, by whatever means there are.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {soundFile} from '../shared/alarmSounds.js';
import {_} from '../shared/language.js';

Gio._promisify(Gio.Subprocess.prototype, 'wait_async');

const PLAYER = Gio.File.new_for_uri(import.meta.url).resolve_relative_path('../../tools/play.js').get_path();
const AGAIN_S = 5;

export class SoundPlayer {
    get playing() {
        return Boolean(this._process || this._againId);
    }

    /** sound, usual: as in alarmSounds.js, the second for when the first is no good */
    play(sound, usual, gradual) {
        this.stop();
        this._start(soundFile(sound, usual), usual,
            gradual).catch(e => console.warn(`dockster: can't play ${sound}: ${e.message}`));
    }

    async _start(file, usual, gradual) {
        const own = soundFile(usual, usual);
        try {
            const launcher = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDIN_PIPE});
            launcher.setenv('PULSE_PROP', 'media.role=alarm application.name=Dockster', true);
            const process = launcher.spawnv(['gjs', '-m', PLAYER, file.get_uri(), gradual ? 'gradual' : 'full']);
            this._process = process;
            await process.wait_async(null);
            if (this._process !== process)
                return; // it was stopped
            this._process = null;
        } catch (e) {
            console.warn(`dockster: ${e.message}`);
            this._process = null;
        }
        if (!file.equal(own))
            await this._start(own, usual, gradual);
        else
            this._playPlainly(own);
    }

    /** With what GNOME plays its own sounds with. */
    _playPlainly(file) {
        const once = () => global.display.get_sound_player().play_from_file(file, _('Alarm'), this._cancellable);
        this._cancellable = new Gio.Cancellable();
        once();
        this._againId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, AGAIN_S, () => {
            once();
            return GLib.SOURCE_CONTINUE;
        });
    }

    stop() {
        const process = this._process;
        this._process = null;
        process?.force_exit();
        this._cancellable?.cancel();
        this._cancellable = null;
        if (this._againId)
            GLib.Source.remove(this._againId);
        this._againId = 0;
    }
}
