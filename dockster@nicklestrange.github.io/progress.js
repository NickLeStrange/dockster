// SPDX-License-Identifier: GPL-2.0-or-later
//
// What apps are busy with, for the bars under their icons and on their previews (progressBar.js). A state is a number,
// 0 to 1: how far a task is; 'busy': at work, without saying how far; or null.
//
// Apps can tell in two ways, and those that use neither show nothing:
//   - com.canonical.Unity.LauncherEntry: a signal on the session bus with how far a task is (browsers' downloads, and
//     others). Several apps only send it when somebody owns the name com.canonical.Unity.
//   - "busy", which GTK apps can set (g_application_mark_busy); GNOME Shell keeps it for each app.
//
// GNOME's Files says nothing of what it was asked to copy or move by a drop on the dock (fileDrops.js), so that is
// measured: how much of it has arrived.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

for (const method of ['enumerate_children_async', 'query_info_async'])
    Gio._promisify(Gio.File.prototype, method);
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'close_async');

const NAME = 'com.canonical.Unity';
const UPDATE_MS = 100; // apps can send many a second
const FIRST_LOOK_MS = 600; // what is done by then needs no bar
const LOOK_MS = 400;
const GIVE_UP_MS = 20000; // nothing has arrived for so long: stopped, or never started
const ATTRIBUTES = 'standard::name,standard::type,standard::size';
const {NOFOLLOW_SYMLINKS} = Gio.FileQueryInfoFlags;

/** Several states as one: the average of those that say how far they are, else busy if any is. */
export function combine(states) {
    const known = states.filter(s => typeof s === 'number');
    if (known.length)
        return known.reduce((a, b) => a + b) / known.length;
    return states.includes('busy') ? 'busy' : null;
}

/** A LauncherEntry's state, from what it has said so far. */
export function launcherState(props) {
    if (!props['progress-visible'])
        return props.updating ? 'busy' : null;
    const {progress} = props;
    return Number.isFinite(progress) && progress >= 0 ? Math.min(progress, 1) : 'busy';
}

/** How many files there are in these, folders with all that is in them, and their size in bytes. Missing ones count as none. */
export async function measure(files, cancellable) {
    const sum = {files: 0, bytes: 0};
    const add = info => {
        if (info.get_file_type() !== Gio.FileType.DIRECTORY) {
            sum.files++;
            sum.bytes += info.get_size();
            return false;
        }
        return true;
    };
    const folders = [];
    const ignoreMissing = e => {
        if (cancellable.is_cancelled())
            throw e;
    };
    for (const file of files) {
        try {
            if (add(await file.query_info_async(ATTRIBUTES, NOFOLLOW_SYMLINKS, GLib.PRIORITY_LOW, cancellable)))
                folders.push(file);
        } catch (e) {
            ignoreMissing(e);
        }
    }
    while (folders.length) {
        const folder = folders.pop();
        try {
            const children = await folder.enumerate_children_async(ATTRIBUTES, NOFOLLOW_SYMLINKS, GLib.PRIORITY_LOW, cancellable);
            for (;;) {
                const infos = await children.next_files_async(200, GLib.PRIORITY_LOW, cancellable);
                if (!infos.length)
                    break;
                folders.push(...infos.filter(add).map(info => folder.get_child(info.get_name())));
            }
            await children.close_async(GLib.PRIORITY_LOW, null);
        } catch (e) {
            ignoreMissing(e);
        }
    }
    return sum;
}

/** Files on their way into a folder. */
class FileJob {
    constructor(files, folder, changed) {
        this._files = files;
        this._folder = folder;
        this._changed = changed;
        this._cancellable = new Gio.Cancellable();
        this.state = null;
    }

    /** Before they are sent. What there is a file for already can't be told from what arrives: Files asks about those. */
    async prepare() {
        const all = this._files.map(file => ({file, target: this._folder.get_child(file.get_basename())}));
        const there = await Promise.all(all.map(({target}) =>
            target.query_info_async('standard::name', NOFOLLOW_SYMLINKS, GLib.PRIORITY_DEFAULT, this._cancellable)
                .then(() => true, () => false)));
        this._coming = all.filter((_f, i) => !there[i]);
    }

    /** Until they are there. */
    async follow() {
        if (!this._coming.length)
            return;
        const targets = this._coming.map(c => c.target);
        const total = await measure(this._coming.map(c => c.file), this._cancellable);
        let last = {files: 0, bytes: 0}, lastChange = GLib.get_monotonic_time();
        await this._wait(FIRST_LOOK_MS);
        for (;;) {
            const start = GLib.get_monotonic_time();
            const now = await measure(targets, this._cancellable);
            const end = GLib.get_monotonic_time();
            const cancelled = last.files && !now.files;
            if (cancelled || now.files >= total.files && now.bytes >= total.bytes)
                return;
            if (now.files !== last.files || now.bytes !== last.bytes)
                lastChange = end;
            else if ((end - lastChange) / 1000 > GIVE_UP_MS)
                return;
            last = now;
            const state = total.bytes && now.bytes ? Math.min(now.bytes / total.bytes, 1) : 'busy';
            if (state !== this.state) {
                this.state = state;
                this._changed();
            }
            // Many files take a while to count: most of the time, don't.
            await this._wait(Math.max(LOOK_MS, (end - start) / 1000 * 4));
        }
    }

    _wait(ms) {
        return new Promise(resolve => {
            this._waitId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
                this._waitId = 0;
                resolve();
                return GLib.SOURCE_REMOVE;
            });
        });
    }

    stop() {
        this._cancellable.cancel();
        if (this._waitId)
            GLib.source_remove(this._waitId);
        this._waitId = 0;
    }
}

export class ProgressWatcher {
    /** changed(): some state may be another now */
    constructor(changed) {
        this._changed = changed;
        this._entries = new Map(); // "sender app-uri" -> {sender, appId, props}
        this._senders = new Map(); // sender -> the watch for it going away
        this._jobs = new Map(); // FileJob -> its folder's URI
        const bus = this._bus = Gio.DBus.session;
        this._subscription = bus.signal_subscribe(null, `${NAME}.LauncherEntry`, 'Update', null, null,
            Gio.DBusSignalFlags.NONE, (_bus, sender, _path, _interface, _signal, params) => this._onUpdate(sender, params));
        this._nameId = bus.own_name(NAME, Gio.BusNameOwnerFlags.ALLOW_REPLACEMENT, null, null);
    }

    forApp(app) {
        const id = app.get_id();
        const states = [...this._entries.values()].filter(e => e.appId === id).map(e => launcherState(e.props));
        return combine(states) ?? (app.get_busy() ? 'busy' : null);
    }

    /** What is on its way into the folder by a drop on the dock. */
    forFolder(uri) {
        return combine([...this._jobs].filter(([, folder]) => folder === uri).map(([job]) => job.state));
    }

    /** send() starts moving or copying the files into the folder; this follows it. */
    async followFiles(files, folder, send) {
        const job = new FileJob(files, folder, () => this.queueChanged());
        this._jobs.set(job, folder.get_uri());
        try {
            await job.prepare();
            if (this._stopped)
                return;
            send();
            await job.follow();
        } catch (e) {
            if (!this._stopped)
                console.error(e);
        } finally {
            this._jobs.delete(job);
            this.queueChanged();
        }
    }

    _onUpdate(sender, params) {
        if (params.get_type_string() !== '(sa{sv})')
            return;
        const [uri, props] = params.recursiveUnpack();
        const key = `${sender} ${uri}`;
        const entry = this._entries.get(key);
        if (entry) {
            Object.assign(entry.props, props); // each has only what is new
            this.queueChanged();
            return;
        }
        const id = uri.replace(/^application:\/\//, '');
        this._entries.set(key, {sender, appId: id, props});
        if (!this._senders.has(sender)) {
            this._senders.set(sender, Gio.bus_watch_name_on_connection(this._bus, sender, Gio.BusNameWatcherFlags.NONE, null,
                () => this._forget(sender)));
        }
        if (!Shell.AppSystem.get_default().lookup_app(id))
            this._findApp(sender, key);
        this.queueChanged();
    }

    /** Some give another name than their desktop file's: go by whose process it is. */
    _findApp(sender, key) {
        this._bus.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'GetConnectionUnixProcessID',
            new GLib.Variant('(s)', [sender]), null, Gio.DBusCallFlags.NONE, -1, null, (bus, res) => {
                let pid;
                try {
                    [pid] = bus.call_finish(res).deepUnpack();
                } catch {
                    return; // it has gone
                }
                const app = Shell.WindowTracker.get_default().get_app_from_pid(pid);
                const entry = this._entries.get(key);
                if (app && entry) {
                    entry.appId = app.get_id();
                    this.queueChanged();
                }
            });
    }

    _forget(sender) {
        const watch = this._senders.get(sender);
        if (watch)
            Gio.bus_unwatch_name(watch);
        this._senders.delete(sender);
        for (const [key, entry] of this._entries) {
            if (entry.sender === sender)
                this._entries.delete(key);
        }
        this.queueChanged();
    }

    /** Some state may have changed: says so, a little later. */
    queueChanged() {
        if (this._changedId || this._stopped)
            return;
        this._changedId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, UPDATE_MS, () => {
            this._changedId = 0;
            this._changed();
            return GLib.SOURCE_REMOVE;
        });
    }

    stop() {
        this._stopped = true;
        this._bus.signal_unsubscribe(this._subscription);
        this._bus.unown_name(this._nameId);
        for (const watch of this._senders.values())
            Gio.bus_unwatch_name(watch);
        this._senders.clear();
        this._entries.clear();
        for (const job of this._jobs.keys())
            job.stop();
        this._jobs.clear();
        if (this._changedId)
            GLib.source_remove(this._changedId);
        this._changedId = 0;
    }
}
