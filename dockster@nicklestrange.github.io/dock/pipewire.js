// SPDX-License-Identifier: GPL-2.0-or-later
//
// What GNOME's volume control doesn't tell of the sounds that apps play: whether one is heard or paused, and which
// process it comes from. PipeWire's own `pw-dump` prints all there is as a list in JSON, then what changes, as it
// changes. It only runs while some app has a sound open (sounds.js).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async');

const COMMAND = 'pw-dump';
const CHUNK = 65536;

/** Where the last whole list ends: each does with a bracket on a line of its own, without a space before it. */
function lastEnd(bytes) {
    for (let i = bytes.length - 1; i > 1; i--) {
        if (bytes[i] === 10 && bytes[i - 1] === 93 && bytes[i - 2] === 10)
            return i + 1;
    }
    return 0;
}

export class PipeWire {
    /** changed(): some sound may be another, or in another state */
    constructor(changed) {
        this._changed = changed;
        this._nodes = new Map(); // id -> {state, props}, of the sounds
        this._clients = new Map(); // id -> props
    }

    /** Whether it can tell: a computer may not have it. */
    get works() {
        return Boolean(this._process);
    }

    start() {
        if (this._process || !GLib.find_program_in_path(COMMAND))
            return;
        const process = this._process = Gio.Subprocess.new([COMMAND, '--monitor', '--no-colors'],
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
        this._cancellable = new Gio.Cancellable();
        this._follow(process, this._cancellable).catch(e => {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.error(e);
        }).finally(() => {
            if (this._process !== process)
                return;
            this.stop(); // it ended by itself: PipeWire was restarted, say
            this._changed();
        });
    }

    async _follow(process, cancellable) {
        const decoder = new TextDecoder(), output = process.get_stdout_pipe();
        let rest = new Uint8Array(); // of a list that isn't whole yet
        for (;;) {
            const bytes = await output.read_bytes_async(CHUNK, GLib.PRIORITY_DEFAULT, cancellable);
            if (!bytes.get_size())
                return;
            const all = new Uint8Array(rest.length + bytes.get_size());
            all.set(rest);
            all.set(bytes.toArray(), rest.length);
            const end = lastEnd(all);
            rest = all.slice(end);
            if (!end)
                continue;
            for (const list of decoder.decode(all.slice(0, end)).split('\n]\n').slice(0, -1))
                this._read(JSON.parse(`${list}\n]`));
            this._changed();
        }
    }

    _read(objects) {
        for (const {id, type, info} of objects) {
            if (!info) { // gone
                this._nodes.delete(id);
                this._clients.delete(id);
            } else if (type === 'PipeWire:Interface:Client') {
                this._clients.set(id, info.props ?? {});
            } else if (info.props?.['media.class'] === 'Stream/Output/Audio') {
                this._nodes.set(id, {state: info.state, props: info.props});
            }
        }
    }

    /** The sound GNOME knows by this number: {playing, ids, pid, names}, or null. */
    sound(index) {
        const node = [...this._nodes.values()].find(({props}) => props['object.serial'] === index);
        if (!node)
            return null;
        const {props} = node, client = this._clients.get(props['client.id']) ?? {};
        const boxed = client['pipewire.access.portal.app_id'];
        return {
            playing: node.state === 'running',
            ids: [boxed, props['application.id'], client['application.id']],
            // (in a sandbox processes have other numbers)
            pid: boxed
                ? 0
                : Number(props['application.process.id'] ?? client['application.process.id'] ??
                    client['pipewire.sec.pid'] ?? 0),
            names: [props['application.name'], props['application.process.binary'], props['application.icon-name'],
                client['application.name']],
        };
    }

    stop() {
        const process = this._process;
        this._process = null;
        this._cancellable?.cancel();
        process?.force_exit();
        this._nodes.clear();
        this._clients.clear();
    }
}
