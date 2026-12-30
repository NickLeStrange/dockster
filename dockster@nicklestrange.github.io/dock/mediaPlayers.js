// SPDX-License-Identifier: GPL-2.0-or-later
//
// Apps that play music or video and let others control it: MPRIS (org.mpris.MediaPlayer2 on the session bus), the same
// as media keys use. Browsers, and nearly all video players, have it.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {appById, appByName, appByProcess} from './matchApp.js';

const PREFIX = 'org.mpris.MediaPlayer2', PATH = '/org/mpris/MediaPlayer2';
const BUS = ['org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus'];
const MIRROR = `${PREFIX}.playerctld`; // shows what another one plays

const call = (args, params, cancellable) =>
    new Promise((resolve, reject) => Gio.DBus.session.call(...args, params, null,
        Gio.DBusCallFlags.NONE, -1, cancellable, (bus, res) => {
            try {
                resolve(bus.call_finish(res).recursiveUnpack());
            } catch (e) {
                reject(e);
            }
        }));

class Player {
    constructor(name, changed) {
        this.name = name;
        this.app = null;
        this._changed = changed;
        this._cancellable = new Gio.Cancellable();
    }

    async start() {
        const cancellable = this._cancellable;
        const proxy = await new Promise((resolve, reject) =>
            Gio.DBusProxy.new(Gio.DBus.session, Gio.DBusProxyFlags.DO_NOT_AUTO_START, null,
                this.name, PATH, `${PREFIX}.Player`, cancellable, (_source, res) => {
                    try {
                        resolve(Gio.DBusProxy.new_finish(res));
                    } catch (e) {
                        reject(e);
                    }
                }));
        this._proxy = proxy;
        proxy.connectObject('g-properties-changed', () => this._changed(), this);
        const [[about], [pid]] = await Promise.all([
            call([this.name, PATH, 'org.freedesktop.DBus.Properties', 'GetAll'], new GLib.Variant('(s)', [PREFIX]),
                cancellable),
            call([...BUS, 'GetConnectionUnixProcessID'], new GLib.Variant('(s)', [this.name]), cancellable)]);
        this.app = appById([about.DesktopEntry]) ?? await appByProcess(pid, cancellable) ??
            appByName([about.Identity, this.name.split('.')[3]]);
        this._changed();
    }

    _get(property) {
        return this._proxy?.get_cached_property(property)?.recursiveUnpack();
    }

    get playing() {
        return this._get('PlaybackStatus') === 'Playing';
    }

    get paused() {
        return this._get('PlaybackStatus') === 'Paused';
    }

    /** Of the video, or the page it is on. */
    get title() {
        return this._get('Metadata')?.['xesam:title'] ?? '';
    }

    get artist() {
        return this._get('Metadata')?.['xesam:artist']?.join?.(', ') ?? '';
    }

    get album() {
        return this._get('Metadata')?.['xesam:album'] ?? '';
    }

    /** The URI of a picture, or ''. */
    get cover() {
        return this._get('Metadata')?.['mpris:artUrl'] ?? '';
    }

    /** In millionths of a second, as the position is; 0 if it isn't known. */
    get length() {
        return Number(this._get('Metadata')?.['mpris:length'] ?? 0);
    }

    get canSeek() {
        return Boolean(this._get('CanSeek'));
    }

    get canGoNext() {
        return Boolean(this._get('CanGoNext'));
    }

    get canGoPrevious() {
        return Boolean(this._get('CanGoPrevious'));
    }

    next() {
        this._do('Next', null);
    }

    previous() {
        this._do('Previous', null);
    }

    /** How far it is. Players don't tell by themselves, so they are asked. */
    async position() {
        try {
            const args = new GLib.Variant('(ss)', [`${PREFIX}.Player`, 'Position']);
            return Number((await call([this.name, PATH, 'org.freedesktop.DBus.Properties', 'Get'], args,
                this._cancellable))[0]);
        } catch {
            return 0; // some don't know
        }
    }

    async seekTo(position) {
        const track = this._get('Metadata')?.['mpris:trackid'];
        if (typeof track === 'string' && GLib.Variant.is_object_path(track))
            this._do('SetPosition', new GLib.Variant('(ox)', [track, Math.round(position)]));
        else // some name it otherwise
            this.skip((position - await this.position()) / 1000);
    }

    playPause() {
        this._do('PlayPause', null);
    }

    /** ms: ahead, or back if it is less than 0 */
    skip(ms) {
        this._do('Seek', new GLib.Variant('(x)', [Math.round(ms * 1000)]));
    }

    _do(method, params) {
        call([this.name, PATH, `${PREFIX}.Player`, method], params, this._cancellable)
            .catch(e => console.warn(`dockster: ${this.name} doesn't do ${method}: ${e.message}`));
    }

    stop() {
        this._cancellable.cancel();
        this._proxy?.disconnectObject(this);
        this._proxy = null;
    }
}

export class MediaPlayers {
    /** changed(): one came, went, or does something else now */
    constructor(changed) {
        this._changed = changed;
        this._players = new Map(); // bus name -> Player
        this._cancellable = new Gio.Cancellable();
        this._watchId = Gio.DBus.session.signal_subscribe(BUS[0], BUS[2], 'NameOwnerChanged', BUS[1], PREFIX,
            Gio.DBusSignalFlags.MATCH_ARG0_NAMESPACE, (_bus, _sender, _path, _iface, _signal, params) => {
                const [name, , owner] = params.deepUnpack();
                this._remove(name);
                if (owner)
                    this._add(name);
                this._changed();
            });
        call([...BUS, 'ListNames'], null, this._cancellable)
            .then(([names]) => names.filter(name => name.startsWith(`${PREFIX}.`)).forEach(name => this._add(name)))
            .catch(e => console.warn(`dockster: can't see what is playing: ${e.message}`));
    }

    _add(name) {
        if (this._players.has(name) || name.startsWith(MIRROR))
            return;
        const player = new Player(name, () => this._changed());
        this._players.set(name, player);
        player.start().catch(e => {
            if (this._players.get(name) === player) // it wasn't stopped
                console.warn(`dockster: can't control ${name}: ${e.message}`);
        });
    }

    _remove(name) {
        this._players.get(name)?.stop();
        this._players.delete(name);
    }

    /** Those of an app, what plays first. */
    of(app) {
        return this.all.filter(player => player.app?.get_id() === app?.get_id());
    }

    get all() {
        return [...this._players.values()].filter(player => player.app).sort((a, b) => b.playing - a.playing);
    }

    /** The one that plays, or else one that is paused; null: there is none. */
    get current() {
        return this.all.find(player => player.playing || player.paused) ?? null;
    }

    /** The one for this window of an app: what it plays is in the window's title, or else what plays at all. */
    for(app, window) {
        const players = this.of(app), title = window.get_title() ?? '';
        return players.find(player => player.title && title.includes(player.title)) ?? players[0] ?? null;
    }

    /** 'playing', 'paused', or null: these apps have nothing to play. */
    stateOf(apps) {
        const players = apps.flatMap(app => this.of(app));
        return players.some(player => player.playing)
            ? 'playing'
            : players.some(player => player.paused) ? 'paused' : null;
    }

    /** Pauses all that these apps play; if nothing does, one goes on. */
    toggle(apps) {
        const players = apps.flatMap(app => this.of(app));
        const playing = players.filter(player => player.playing);
        (playing.length
            ? playing
            : players.filter(player => player.paused).slice(0, 1)).forEach(player => player.playPause());
    }

    /**
     * What the button on this window's preview is for, or null: it has nothing to play, or another window of the app
     * has it.
     */
    inWindow(app, window) {
        const players = this.of(app).filter(player => player.playing || player.paused);
        const has = (player, w) => Boolean(player.title && w.get_title()?.includes(player.title));
        return players.find(player => has(player, window)) ??
            players.find(player => !app.get_windows().some(w => has(player, w))) ?? null;
    }

    stop() {
        this._cancellable.cancel();
        Gio.DBus.session.signal_unsubscribe(this._watchId);
        [...this._players.keys()].forEach(name => this._remove(name));
    }
}
