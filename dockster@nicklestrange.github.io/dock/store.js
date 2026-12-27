// SPDX-License-Identifier: GPL-2.0-or-later
//
// Keeping what the widgets hold (notes and the like) in files of Dockster's own, without holding up the desktop.

import GLib from 'gi://GLib';

import {readFile, writeFile} from '../shared/storage.js';

const SAVE_MS = 500; // after the last change

/** A list in a file: what is there is `items`; changed() after changing it. */
export class Store {
    /**
     * file: Gio.File; toBytes, fromBytes: how it is written there, if not as it is (vault.js); touched(): is told of
     * each change
     */
    constructor(file, {toBytes = bytes => bytes, fromBytes = bytes => bytes, touched = () => {}} = {}) {
        this._file = file;
        this._toBytes = toBytes;
        this._fromBytes = fromBytes;
        this._touched = touched;
        this._listeners = new Set();
        this.items = [];
        this.ready = false;
    }

    /** Reads it again. What can't be read is left alone: saving is off until it can. */
    async load() {
        this.ready = false;
        const bytes = await readFile(this._file);
        this.items = bytes ? JSON.parse(new TextDecoder().decode(await this._fromBytes(bytes))) : [];
        this.ready = true;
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
        if (this._saveId)
            GLib.Source.remove(this._saveId);
        this._touched();
        this._saveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SAVE_MS, () => {
            this._saveId = 0;
            this.save();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** One at a time, in order. */
    save() {
        if (!this.ready)
            return this._saving ?? Promise.resolve();
        const text = new TextEncoder().encode(JSON.stringify(this.items));
        this._saving = (this._saving ?? Promise.resolve())
            .then(async () => writeFile(this._file, await this._toBytes(text)))
            .catch(e => console.error(`dockster: can't save ${this._file.get_basename()}: ${e.message}`));
        return this._saving;
    }

    /** The dock is going: what was still to be touched is, now. */
    stop() {
        this._listeners.clear();
        if (this._saveId) {
            GLib.Source.remove(this._saveId);
            this._saveId = 0;
            this.save();
        }
    }
}
