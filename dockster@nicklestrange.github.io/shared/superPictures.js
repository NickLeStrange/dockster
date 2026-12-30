// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pictures of super themes: made by a program of their own (tools/superForge.js), so that nothing on the screen
// waits for them, and kept in the user's cache for the next time.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.Subprocess.prototype, 'wait_async');

/** The next line of a stream as text, or null. (GNOME has read_line_async itself give bytes.) */
const nextLine = (stream, cancellable) => new Promise((resolve, reject) => {
    stream.read_line_async(GLib.PRIORITY_DEFAULT, cancellable, (_stream, result) => {
        try {
            const [bytes] = stream.read_line_finish(result);
            resolve(bytes && new TextDecoder().decode(bytes));
        } catch (e) {
            reject(e);
        }
    });
});

const FORGE = Gio.File.new_for_uri(import.meta.url).resolve_relative_path('../../tools/superForge.js').get_path();
const QUIET_S = 60; // with nothing done, a program that draws is ended
const VERSION = 6; // of how they are drawn: with another, all are made anew
const MOST_AT_ONCE = Math.min(3, Math.ceil(GLib.get_num_processors() / 2)); // programs that draw

export class SuperPictures {
    /** theme: a SuperTheme; path: its file; made(): there are new ones; failed(message) */
    constructor(path, {key}, {made = () => {}, failed}) {
        this._path = path;
        this._made = made;
        this._failed = failed;
        const name = GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, `${VERSION} ${key}`, -1);
        this._folder = GLib.build_filenamev([GLib.get_user_cache_dir(), 'dockster', 'super-themes', name]);
        this._looks = new Map(); // folder -> what look.json there says
        this._wanted = new Map();
        this._making = new Set(); // folders the program is at now
        this._broken = new Set(); // those it can't make
        this._waiting = new Set();
        this._processes = [];
        this.asked = this.made = 0; // how many pictures
        this._cancellable = new Gio.Cancellable();
        this._touch();
    }

    /** It is used: those that weren't for the longest go (superForge.js). */
    _touch() {
        const info = new Gio.FileInfo();
        info.set_modification_date_time(GLib.DateTime.new_now_utc());
        Gio.File.new_for_path(this._folder).set_attributes_async(info, Gio.FileQueryInfoFlags.NONE,
            GLib.PRIORITY_LOW, null, (file, result) => {
                try {
                    file.set_attributes_finish(result);
                } catch {} // there are none yet
            });
    }

    /** Whether they are there, and whole. */
    _read(folder) {
        try {
            const [, bytes] = GLib.file_get_contents(`${folder}/look.json`);
            this._looks.set(folder, {folder, ...JSON.parse(new TextDecoder().decode(bytes))});
            return true;
        } catch {
            this._looks.delete(folder);
            return false;
        }
    }

    /** job: as superForge.js takes it. Gives {folder, bleed, layers}, or null: they are being made. */
    get(job) {
        const {element, w, h, l = 0, r = 0, m, scale, layout} = job;
        const folder = `${this._folder}/${[typeof element === 'string' ? element.replace('/', '.') : element.toFixed(1),
            ...[w, h, l, r, ...m ? [m] : []].map(v => v.toFixed(1))].join('-')}-${scale.toFixed(4)}-${layout}`;
        const isKnown = this._looks.has(folder) && GLib.file_test(folder, GLib.FileTest.EXISTS); // (or cleared away)
        if (!isKnown && !this._read(folder)) {
            if (this._making.has(folder) || this._broken.has(folder))
                return null;
            this.asked += this._wanted.has(folder) ? 0 : 1;
            this._wanted.set(folder, {...job, folder});
            this._makeSoon();
        }
        return this._looks.get(folder) ?? null;
    }

    /** Some that were asked for aren't there yet. */
    get isBusy() {
        return this._wanted.size > 0 || this._processes.length > 0;
    }

    /** Calls look() whenever there are new ones. Returns what ends that. */
    follow(look) {
        this._waiting.add(look);
        return () => this._waiting.delete(look);
    }

    _makeSoon() {
        this._idleId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._idleId = 0;
            this._make().catch(e => {
                if (!this._cancellable.is_cancelled())
                    this._failed(e.message);
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    async _make() {
        if (this._processes.length || !this._wanted.size)
            return;
        const jobs = [...this._wanted.values()], count = Math.min(MOST_AT_ONCE, jobs.length);
        this._making = new Set(this._wanted.keys());
        this._wanted.clear();
        // Neighbours in the list are alike, so each takes one of them.
        const lists = Array.from({length: count}, (_v, i) => jobs.filter((_job, at) => at % count === i));
        const processes = lists.map((list, i) => Gio.Subprocess.new(['nice', 'gjs', '-m', FORGE,
            this._path, JSON.stringify(list), ...i ? [] : ['tidy']],
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE));
        this._processes = processes;
        let wrong;
        try {
            wrong = await Promise.all(this._processes.map(process => this._follow(process)));
        } finally {
            this._processes = [];
            this._making.clear();
        }
        const missing = lists.flatMap((list, i) => {
            const absent = list.filter(({folder}) => !this._read(folder));
            if (processes[i].get_if_exited())
                return absent;
            // It was ended at the first of these. The others have yet to be tried.
            absent.slice(1).forEach(job => this._wanted.set(job.folder, job));
            return absent.slice(0, 1);
        });
        missing.forEach(({folder}) => this._broken.add(folder)); // not tried again
        const error = missing.length ? wrong.find(Boolean) || 'its pictures can’t be made' : '';
        if (missing.length < jobs.length)
            this._made();
        [...this._waiting].forEach(look => look());
        this._makeSoon(); // more may have been asked for meanwhile
        if (error)
            throw new Error(error);
    }

    /** Counts what it has made. Gives what went wrong, or ''. */
    async _follow(process) {
        const read = async (pipe, said) => {
            const lines = new Gio.DataInputStream({base_stream: pipe});
            for (;;) {
                const line = await nextLine(lines, this._cancellable);
                if (line === null)
                    return;
                said(line);
            }
        };
        let last = '', quietId = 0;
        const watch = () => {
            if (quietId)
                GLib.Source.remove(quietId);
            quietId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, QUIET_S, () => {
                quietId = 0;
                last = 'one of its pictures takes too long to make';
                process.force_exit();
                return GLib.SOURCE_REMOVE;
            });
        };
        watch();
        try {
            await Promise.all([read(process.get_stdout_pipe(), () => {
                this.made++;
                watch();
            }), read(process.get_stderr_pipe(), line => (last = line.trim() || last))]);
            await process.wait_async(this._cancellable);
        } finally {
            if (quietId)
                GLib.Source.remove(quietId);
        }
        return process.get_successful() ? '' : last || 'its pictures can’t be made';
    }

    stop() {
        this._waiting.clear();
        this._cancellable.cancel();
        this._processes.forEach(process => process.force_exit());
        this._processes = [];
        if (this._idleId)
            GLib.Source.remove(this._idleId);
        this._idleId = 0;
    }
}
