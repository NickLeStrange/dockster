// SPDX-License-Identifier: GPL-2.0-or-later
//
// The sound of the music, for the bars that move with it (shared/soundLooks.js), if the user wants those. PipeWire's
// own `pw-record` hands over a copy of what the music app plays, and of nothing else: never the microphone. Only how
// strong it is from the bass to the treble is worked out of it (shared/spectrum.js); nothing is kept.
//
// It listens only while something asks for the levels, which is what draws them, and that is only while it can be seen.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {silence, Spectrum} from '../shared/spectrum.js';

Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async');

const COMMAND = 'pw-record';
// `pw-record` hands over 4096 bytes at a time. At this rate that is every 23 ms: the bars get something new at each of
// their beats, and don't stand still in between. Half as many samples are enough to work with.
const RATE = 44100, SAMPLE = 4; // Hz; bytes
const STEP = 2 * SAMPLE;
const CHUNK = 4096;
const IDLE_MS = 1500; // without being asked, until it stops
const AGAIN_US = 1e6; // between two tries

/**
 * Should the app's sound end, PipeWire is not to put anything else in its place, which could be the microphone; and
 * if it did after all, it would be what the loudspeakers play.
 */
const PROPERTIES = {
    'node.name': 'Dockster',
    'media.name': 'Dockster’s sound bars',
    'node.dont-fallback': true,
    'node.dont-reconnect': true,
    'stream.capture.sink': true,
};

const commandFor = serial => [COMMAND, '--target', `${serial}`, '--raw', '--rate', `${RATE}`, '--channels', '1',
    '--format', 'f32', '--latency', '30ms', '-P', JSON.stringify(PROPERTIES), '-'];

export class Listening {
    constructor(docks) {
        this._settings = docks.settings;
        this._sounds = docks.sounds;
        this._isThere = Boolean(GLib.find_program_in_path(COMMAND));
        this._process = null;
        this._timeoutId = 0;
        this._tried = 0;
        this._settings.connectObject('changed::music-sound', () => this._stopListening(), this);
    }

    /** Whether the sound is to be shown at all. */
    get wanted() {
        return this._isThere && this._settings.get_boolean('music-sound');
    }

    get isListening() {
        return Boolean(this._process);
    }

    /** How strong the sound of this player is now, from the bass to the treble; null: it isn't to be shown. */
    levelsOf(player) {
        if (!this.wanted)
            return null;
        if (!player?.playing) {
            this._stopListening();
            return silence();
        }
        this._asked = true;
        this._keepAwake();
        this._listenTo(player);
        return this._spectrum?.levels ?? silence();
    }

    _keepAwake() {
        if (this._timeoutId)
            return;
        this._sounds.keep(this, true);
        this._timeoutId = GLib.timeout_add(GLib.PRIORITY_LOW, IDLE_MS, () => {
            if (this._asked) {
                this._asked = false;
                return GLib.SOURCE_CONTINUE;
            }
            this._timeoutId = 0;
            this._stopListening();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Of several sounds of an app, as a browser may have, the one with the title. */
    _listenTo(player) {
        const now = GLib.get_monotonic_time();
        if (now - this._tried < AGAIN_US)
            return;
        this._tried = now;
        const sounds = this._sounds.playedBy(player.app);
        const sound = sounds.find(({title}) => player.title && title.includes(player.title)) ?? sounds[0];
        const serial = sound?.stream.index;
        if (serial === undefined || this._process && this._serial === serial)
            return;
        this._end();
        this._serial = serial;
        this._start(serial);
    }

    _start(serial) {
        const process = this._process = Gio.Subprocess.new(commandFor(serial),
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
        this._cancellable = new Gio.Cancellable();
        this._spectrum = new Spectrum(RATE / 2);
        this._read(process.get_stdout_pipe(), this._spectrum, this._cancellable).catch(e => {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.error(e);
        }).finally(() => {
            if (this._process === process)
                this._end(); // the sound has ended
        });
    }

    async _read(output, spectrum, cancellable) {
        let odd = new Uint8Array(); // less than two samples
        for (;;) {
            const bytes = await output.read_bytes_async(CHUNK, GLib.PRIORITY_DEFAULT, cancellable);
            if (!bytes.get_size())
                return;
            const all = new Uint8Array(odd.length + bytes.get_size());
            all.set(odd);
            all.set(bytes.toArray(), odd.length);
            const whole = all.length - all.length % STEP;
            odd = all.slice(whole);
            const samples = new Float32Array(all.buffer, 0, whole / SAMPLE);
            spectrum.hear(Float32Array.from({length: samples.length / 2},
                (_v, i) => (samples[2 * i] + samples[2 * i + 1]) / 2));
            spectrum.update();
        }
    }

    _end() {
        this._cancellable?.cancel();
        this._process?.force_exit();
        this._process = this._cancellable = this._spectrum = null;
    }

    _stopListening() {
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
        this._end();
        this._sounds.keep(this, false);
    }

    stop() {
        this._stopListening();
        this._settings.disconnectObject(this);
    }
}
