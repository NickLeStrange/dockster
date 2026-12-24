// SPDX-License-Identifier: GPL-2.0-or-later
//
// The user's passwords, in a vault (shared/vault.js) that a password of their own opens. They are only in memory while
// the vault is open, which is while the widget is.

import GLib from 'gi://GLib';

import {canEncrypt, decode, encode} from '../shared/openssl.js';
import {dataFile, readFile, removeFile, writeFile} from '../shared/storage.js';
import {Vault, WrongPassword} from '../shared/vault.js';
import {copyText, readText} from './copyWatcher.js';
import {Store} from './store.js';

const file = name => dataFile('passwords', name);
const LETTERS = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!#$%&*+-=?@_'];

/** One that can't be guessed, with every kind of letter in it; without those that look alike (l, 1, O, 0). */
export function makePassword(length = 20) {
    const pick = letters => letters[GLib.random_int_range(0, letters.length)];
    for (;;) {
        const made = Array.from({length}, () => pick(LETTERS.join(''))).join('');
        if (LETTERS.every(kind => [...made].some(letter => kind.includes(letter))))
            return made;
    }
}

export class PasswordStore {
    /** clipboard: the history that isn't to keep passwords; touched(): is told of each change */
    constructor(settings, clipboard, touched) {
        this._touched = touched;
        this._settings = settings;
        this._clipboard = clipboard;
        this._vault = this._store = null;
    }

    get items() {
        return this._store?.items ?? [];
    }

    /** 'open'; 'locked'; 'new': there is no vault yet; 'missing': there is no OpenSSL. */
    async look() {
        if (!canEncrypt())
            return 'missing';
        if (this._store)
            return 'open';
        await this._locking; // it may still be saving
        const description = await readFile(file('vault.json'));
        this._vault = description ? new Vault(JSON.parse(decode(description))) : null;
        return this._vault ? 'locked' : 'new';
    }

    async create(password) {
        this._vault = await Vault.create(password);
        await this._saveVault();
        await this._load();
    }

    /** Returns what is wrong, or null. */
    async unlock(password) {
        try {
            await this._vault.unlock(password);
        } catch (e) {
            if (e instanceof WrongPassword)
                return 'That isn’t the right password.';
            throw e;
        }
        await this._load();
        return null;
    }

    /** The password is forgotten: an empty one. */
    async startOver() {
        await this.lock();
        await removeFile(file('index'));
        await removeFile(file('vault.json'));
    }

    async changePassword(password) {
        await this._vault.changePassword(password);
        await this._saveVault();
    }

    _saveVault() {
        return writeFile(file('vault.json'), encode(JSON.stringify(this._vault)));
    }

    async _load() {
        const vault = this._vault;
        const store = new Store(file('index'), {toBytes: b => vault.seal(b), fromBytes: b => vault.open(b), touched: this._touched});
        await store.load();
        this._store = store;
    }

    changed() {
        this._store.items.sort((a, b) => a.title.localeCompare(b.title, undefined, {sensitivity: 'base', numeric: true}));
        this._store.changed();
    }

    lock() {
        const store = this._store, vault = this._vault;
        this._store = this._vault = null;
        store?.stop();
        this._locking = (async () => {
            await store?.save();
            vault?.lock();
        })();
        return this._locking;
    }

    /** The files are others now, and aren't to be written over. */
    forget() {
        if (this._store)
            this._store.ready = false;
        this.lock();
    }

    /** On the clipboard for a moment, and not in its history. */
    copy(text) {
        this._clipboard.keepOut(text);
        copyText(text);
        this._stopClearing();
        this._clearId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, this._settings.get_int('passwords-clear-seconds'), () => {
            this._clearId = 0;
            readText().then(now => {
                if (now === text)
                    copyText('');
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopClearing() {
        if (this._clearId)
            GLib.Source.remove(this._clearId);
        this._clearId = 0;
    }

    stop() {
        if (this._clearId) { // the dock goes, as when the screen locks: at once then
            this._stopClearing();
            copyText('');
        }
        this.lock().catch(e => console.error(`dockster: the passwords: ${e.message}`));
    }
}
