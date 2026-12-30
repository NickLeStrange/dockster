// SPDX-License-Identifier: GPL-2.0-or-later
//
// The sounds apps play, for the loudspeakers on their icons (badges.js) and the volume sliders over them
// (volumePanel.js). An app can play several at once, each with a volume of its own. GNOME's volume control has them;
// pipewire.js knows which of them are heard, and whose they are.

import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Gvc from 'gi://Gvc';
import Shell from 'gi://Shell';

import * as Volume from 'resource:///org/gnome/shell/ui/status/volume.js';

import {_} from '../shared/language.js';
import {appById, appByName, appByProcess} from './matchApp.js';
import {PipeWire} from './pipewire.js';
import {wheelTurnsVolume} from './wheel.js';

const START_MS = 250; // shorter ones are only a ping
const LINGER_MS = 1500; // between two songs, say
const CHANGE_MS = 40;
const TURN_MS = 1000; // apart, turns of the wheel are two
const BEFORE = 0.5; // the volume a sound gets back, if it isn't known

export const LOUDEST = 1.5; // times full volume

/** [[sound, its volume]], 0 for a muted one */
export const volumesOf = sounds => sounds.map(sound => [sound, sound.silent ? 0 : sound.volume]);

/** from: volumesOf(), before it began. The loudest gets that volume, and the others keep theirs beside it. */
export function setTogether(from, value) {
    const most = Math.max(...from.map(([, volume]) => volume));
    for (const [sound, volume] of from) {
        if (volume || !most) // one that is muted stays so
            sound.volume = most ? volume / most * value : value;
    }
}

/** One sound of an app. */
class Sound {
    constructor(sounds, stream) {
        this._sounds = sounds;
        this.stream = stream;
        this.app = null;
        this.remember();
    }

    get id() {
        return this.stream.id;
    }

    /** What it is, as its app says: a song, a page's title… */
    get title() {
        return this.stream.description || this.stream.name || _('Sound');
    }

    /** 0 to 1, or more if it is boosted. */
    get volume() {
        return this.stream.volume / this._sounds.full;
    }

    set volume(value) {
        this.stream.volume = Math.round(value * this._sounds.full);
        this.stream.push_volume();
        if (this.stream.is_muted !== (value === 0))
            this.stream.change_is_muted(value === 0);
    }

    get silent() {
        return this.stream.is_muted || this.stream.volume === 0;
    }

    set silent(value) {
        if (!value && this.stream.volume === 0)
            this.volume = this._before;
        else
            this.stream.change_is_muted(value);
    }

    /** The volume of now is the one to go back to after none. */
    remember() {
        this._before = this.volume || this._before || BEFORE;
    }
}

export class Sounds {
    /** changed(): what an app plays, or how loud, may be another now */
    constructor(settings, changed) {
        this._settings = settings;
        this._changed = changed;
        this._sounds = new Map(); // stream's id -> Sound
        this._apps = new Map(); // app's id -> {shown, timer, silent}
        this._keepers = new Set();
        this._cancellable = new Gio.Cancellable();
        this._pipewire = new PipeWire(() => this._queue());
        this._control = Volume.getMixerControl();
        this._control.connectObject(
            'stream-added', (_c, id) => this._add(id),
            'stream-removed', (_c, id) => this._remove(id), this);
        // Whose a sound is may only be known once the app's window is there.
        Shell.AppSystem.get_default().connectObject('app-state-changed',
            () => this._sounds.size && this._queue(), this);
        settings.connectObject('changed::show-sound', () => this._sync(), 'changed::show-volume', () => this._sync(),
            'changed::wheel-on-app', () => this._sync(), this);
        this._sync();
    }

    /** What GNOME counts as full volume. */
    get full() {
        return this._control.get_vol_max_norm();
    }

    get _wanted() {
        return this._settings.get_boolean('show-sound') || this._settings.get_boolean('show-volume') ||
            wheelTurnsVolume(this._settings) || this._keepers.size > 0;
    }

    /** Something needs them whatever the settings say: a picture in picture (pip.js), or the bars (listening.js). */
    keep(who, on) {
        if (this._keepers.has(who) === on)
            return;
        if (on)
            this._keepers.add(who);
        else
            this._keepers.delete(who);
        this._sync();
    }

    _sync() {
        if (this._wanted)
            this._control.get_sink_inputs().forEach(stream => this._add(stream.id));
        else
            [...this._sounds.keys()].forEach(id => this._remove(id));
        this._queue();
    }

    _add(id) {
        const stream = this._control.lookup_stream_id(id);
        if (!this._wanted || this._sounds.has(id) || !(stream instanceof Gvc.MixerSinkInput) || stream.is_event_stream)
            return;
        const sound = new Sound(this, stream);
        this._sounds.set(id, sound);
        stream.connectObject('notify::volume', () => this._queue(), 'notify::is-muted', () => this._queue(),
            'notify::description', () => this._queue(), this);
        this._pipewire.start();
        this._queue();
    }

    _remove(id) {
        const sound = this._sounds.get(id);
        if (!sound)
            return;
        sound.stream.disconnectObject(this);
        this._sounds.delete(id);
        if (!this._sounds.size)
            this._pipewire.stop();
        this._queue();
    }

    /** Several things change at once. */
    _queue() {
        this._queueId ??= GLib.timeout_add(GLib.PRIORITY_DEFAULT, CHANGE_MS, () => {
            this._queueId = null;
            this._update();
            return GLib.SOURCE_REMOVE;
        });
    }

    _update() {
        const playing = new Set();
        for (const sound of this._sounds.values()) {
            const info = this._pipewire.sound(sound.stream.index);
            // Without PipeWire's word, what is open counts as playing.
            sound.playing = this._pipewire.works ? Boolean(info?.playing) : true;
            if (!sound.app && (info || !this._pipewire.works))
                this._findApp(sound, info).catch(e => console.error(e));
            if (sound.app && sound.playing)
                playing.add(sound.app.get_id());
        }
        for (const id of new Set([...playing, ...this._apps.keys()]))
            this._follow(id, playing.has(id));
        this._changed();
    }

    /** Shows an app as playing, or no more, once it has been so for a moment. */
    _follow(id, playing) {
        if (!this._apps.has(id))
            this._apps.set(id, {shown: false, timer: 0, silent: false});
        const app = this._apps.get(id);
        if (playing)
            app.silent = this._of(id).every(sound => sound.silent);
        if (playing === app.shown) {
            if (app.timer)
                GLib.Source.remove(app.timer);
            app.timer = 0;
            if (!app.shown)
                this._apps.delete(id);
            return;
        }
        app.timer ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, playing ? START_MS : LINGER_MS, () => {
            app.timer = 0;
            app.shown = !app.shown;
            if (!app.shown)
                this._apps.delete(id);
            this._changed();
            return GLib.SOURCE_REMOVE;
        });
    }

    async _findApp(sound, info) {
        const {stream} = sound;
        if (sound.looking)
            return;
        sound.looking = true;
        const {ids = [], pid = 0, names = []} = info ?? {};
        const app = appById([...ids, stream.application_id]) ?? await appByProcess(pid, this._cancellable) ??
            appByName([...names, stream.name]);
        sound.looking = false;
        if (!app || this._sounds.get(sound.id) !== sound)
            return; // no app's, or not yet; or it has ended meanwhile
        sound.app = app;
        this._queue();
    }

    _of(id) {
        return [...this._sounds.values()].filter(sound => sound.app?.get_id() === id);
    }

    /** What the app has open to play with, also while it pauses. */
    allOf(app) {
        return this._of(app.get_id());
    }

    /** What the app plays at the moment, silent or not. */
    playedBy(app) {
        return this._apps.get(app.get_id())?.shown ? this._of(app.get_id()).filter(sound => sound.playing) : [];
    }

    /** Of these apps together: 'on', 'silent', or null: they play nothing. */
    stateOf(apps) {
        const shown = apps.map(app => this._apps.get(app.get_id())).filter(app => app?.shown);
        if (!shown.length)
            return null;
        return shown.every(app => app.silent) ? 'silent' : 'on';
    }

    /** Mutes all that these apps play; if all of it is, it is heard again. */
    toggle(apps) {
        const sounds = apps.flatMap(app => this._of(app.get_id()));
        const silent = sounds.some(sound => !sound.silent);
        for (const sound of sounds) {
            if (sound.silent !== silent)
                sound.silent = silent;
        }
    }

    /** All that these apps play louder or softer by this much, keeping their loudness beside each other. */
    turn(apps, by) {
        const sounds = apps.flatMap(app => this.playedBy(app));
        const from = sounds.map(sound => sound.silent ? 0 : sound.volume), most = Math.max(...from);
        const limit = this._settings.get_boolean('volume-boost') ? LOUDEST : 1;
        const now = GLib.get_monotonic_time();
        if (now - (this._turned ?? 0) > TURN_MS * 1000)
            sounds.forEach(sound => sound.remember()); // what to go back to, if it ends at none
        this._turned = now;
        let to = Math.round(Math.max(0, Math.min(limit, most + by)) * 100) / 100;
        if (most < 1 && to > 1)
            to = 1; // full volume is easy to stop at
        sounds.forEach((sound, i) => {
            if (from[i] || !most) // one that is muted stays so
                sound.volume = most ? from[i] / most * to : to;
        });
    }

    stop() {
        this._control.disconnectObject(this);
        this._settings.disconnectObject(this);
        Shell.AppSystem.get_default().disconnectObject(this);
        this._cancellable.cancel();
        for (const {stream} of this._sounds.values())
            stream.disconnectObject(this);
        this._sounds.clear();
        this._pipewire.stop();
        for (const {timer} of this._apps.values()) {
            if (timer)
                GLib.Source.remove(timer);
        }
        this._apps.clear();
        if (this._queueId)
            GLib.Source.remove(this._queueId);
        this._queueId = null;
    }
}
