// SPDX-License-Identifier: GPL-2.0-or-later
//
// Keeping what the widgets hold (notes and the like) in files of Dockster's own, without holding up the desktop.

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {readFile, writeFile} from '../shared/storage.js';

const SAVE_MS = 500; // after the last change
const AGAIN_MS = 30000; // after it couldn't be saved, such as on a full disk

// What couldn't be written, as it would be in the file (path -> bytes): the next store there goes on with it.
const unsaved = new Map();

/** What is in these files, or not in them, is how it should be. */
export function forgetUnsaved(...files) {
    files.forEach(file => unsaved.delete(file.get_path()));
}

export const forgetAllUnsaved = () => unsaved.clear();

/** What is in the file, or is to be; null if there is nothing. */
export const readLatest = async file => unsaved.get(file.get_path()) ?? await readFile(file);

/** A list in a file: what is there is `items`; changed() after changing it. */
export class Store {
    /**
     * file: Gio.File; toBytes, fromBytes: how it is written there, if not as it is (vault.js); touched(): is told of
     * each change, and again when it is in the file; problem(): what the user is told if it can't be saved
     */
    constructor(file, {toBytes = bytes => bytes, fromBytes = bytes => bytes, touched = () => {},
        problem = () => _('Couldn’t save what you changed')} = {}) {
        this._file = file;
        this._path = file.get_path();
        this._toBytes = toBytes;
        this._fromBytes = fromBytes;
        this._touched = touched;
        this._problem = problem;
        this._listeners = new Set();
        this.items = [];
        this.ready = false;
        this._after = []; // what to call once it is saved
    }

    /** Reads it again. What can't be read is left alone: saving is off until it can. */
    async load() {
        this.ready = false;
        const turn = this._turn = {};
        await this._saving; // it may still be writing
        const left = unsaved.has(this._path), bytes = await readLatest(this._file);
        const items = bytes ? JSON.parse(new TextDecoder().decode(await this._fromBytes(bytes))) : [];
        if (this._stopped || turn !== this._turn)
            return;
        this.items = items;
        this.ready = true;
        if (left)
            this._saveIn(SAVE_MS);
        this._tell();
    }

    /** Calls it whenever the items change; returns what stops that. */
    listen(callback) {
        this._listeners.add(callback);
        return () => this._listeners.delete(callback);
    }

    _tell() {
        this._listeners.forEach(callback => callback());
    }

    /** quietly: whoever changed it shows it already */
    changed({quietly = false} = {}) {
        if (!quietly)
            this._tell();
        this._touched();
        if (!this._stopped)
            this._saveIn(SAVE_MS);
    }

    _saveIn(ms) {
        this._stopWaiting();
        this._saveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._saveId = 0;
            this.save();
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopWaiting() {
        if (this._saveId)
            GLib.Source.remove(this._saveId);
        this._saveId = 0;
    }

    /** Calls it once what is there now is in the file, however often that takes. */
    afterSaving(callback) {
        this._after.push(callback);
    }

    /** One at a time, in order. Says (async) whether it is in the file now; it doesn't throw. */
    async save() {
        if (!this.ready)
            return false;
        this._stopWaiting();
        const text = new TextEncoder().encode(JSON.stringify(this.items)), after = this._after.splice(0);
        this._saving = (this._saving ?? Promise.resolve()).then(() => this._write(text, after));
        return this._saving;
    }

    async _write(text, after) {
        if (!this.ready) // the file has become another's meanwhile
            return false;
        let bytes = null;
        try {
            bytes = await this._toBytes(text);
            await writeFile(this._file, bytes);
            unsaved.delete(this._path);
            this._isFailing = false;
            this._touched();
            after.forEach(callback => callback());
            return true;
        } catch (e) {
            console.error(`dockster: can't save ${this._file.get_basename()}: ${e.message}`);
            if (bytes && this.ready)
                unsaved.set(this._path, bytes);
            this._after.unshift(...after);
            if (!this._isFailing) // (once, not with each try)
                Main.notifyError(this._problem(), e.message);
            this._isFailing = true;
            if (!this._stopped && !this._saveId)
                this._saveIn(AGAIN_MS);
            return false;
        }
    }

    /** What is in the file is another's now, as after a backup was put back: it isn't written over. */
    forget() {
        this.ready = false;
        this._turn = null; // nor is what is being read of any use
        this._stopWaiting();
        unsaved.delete(this._path);
    }

    /** The dock is going: what was still to be saved is, now. Says (async) whether all of it is. */
    async stop() {
        this._stopped = true;
        this._listeners.clear();
        return this._saveId ? this.save() : await this._saving ?? true;
    }
}
