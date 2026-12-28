// SPDX-License-Identifier: GPL-2.0-or-later
//
// The user's passwords, for good, in a vault (shared/vault.js) that the login password opens. They are only in memory
// while the vault is open, which is while the widget is.

import GLib from 'gi://GLib';

import {_} from '../shared/language.js';
import {canEncrypt, decode, encode, randomBytes} from '../shared/openssl.js';
import {dataFile, readFile, removeFile, writeFile} from '../shared/storage.js';
import {Vault} from '../shared/vault.js';
import {copyText, readText} from './copyWatcher.js';
import {NOT_YOURS, openWithLogin, openWithOld} from './loginVault.js';
import {forgetUnsaved, Store} from './store.js';
import {isSystemPassword} from './systemPassword.js';
import {Turns} from './turns.js';

const file = name => dataFile('passwords', name);
const LETTERS = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!#$%&*+-=?@_'];

function pick(letters) {
    for (;;) {
        const [byte] = randomBytes(1);
        if (byte < 256 - 256 % letters.length) // else the first letters would come up more often
            return letters[byte % letters.length];
    }
}

/** One that can't be guessed, with every kind of letter in it; without those that look alike (l, 1, O, 0). */
export function makePassword(length = 20) {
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
        this._turns = new Turns(); // opening, saving and locking never cross
        this._locks = 0; // how often it was locked
        this._leaving = new Set();
        this.isSystemPassword = isSystemPassword; // the tests have their own
    }

    get items() {
        return this._store?.items ?? [];
    }

    get isOpen() {
        return this._store !== null;
    }

    /** 'open'; 'locked'; 'new': there is no vault yet; 'missing': there is no OpenSSL. */
    look() {
        return this._turns.next(() => this._look());
    }

    async _look() {
        if (!canEncrypt())
            return 'missing';
        if (this._store)
            return 'open';
        const description = await readFile(file('vault.json'));
        this._vault = description ? new Vault(JSON.parse(decode(description))) : null;
        return this._vault ? 'locked' : 'new';
    }

    /**
     * With the login password; the first time, that makes the vault. Returns what is wrong, or null; 'changed' if this
     * is the login password now, but wasn't before (unlockWithOld); 'unsure' if a new vault is to have a password that
     * can't be checked here: ask for it twice, and say that it's sure.
     */
    unlock(password, {sure = false} = {}) {
        const locks = this._locks;
        return this._turns.next(() => this._unlock(password, sure, locks));
    }

    async _unlock(password, sure, locks) {
        if (await this._look() === 'open') // it was asked for twice
            return null;
        let vault = this._vault;
        if (vault) {
            const problem = await openWithLogin(vault, password, this.isSystemPassword);
            if (problem)
                return problem;
        } else {
            const right = sure || await this.isSystemPassword(password);
            if (!right)
                return right === null ? 'unsure' : _(NOT_YOURS);
            vault = await Vault.create(password);
            if (locks !== this._locks) // closed meanwhile
                return null;
            await this._saveVault(vault);
        }
        await this._load(vault, locks);
        return null;
    }

    unlockWithOld(old, password) {
        const locks = this._locks;
        return this._turns.next(() => this._unlockWithOld(old, password, locks));
    }

    async _unlockWithOld(old, password, locks) {
        if (await this._look() !== 'locked')
            return null;
        const vault = this._vault, problem = await openWithOld(vault, old, password);
        if (problem)
            return problem;
        if (locks !== this._locks) {
            vault.lock();
            return null;
        }
        await this._saveVault(vault);
        await this._load(vault, locks);
        return null;
    }

    /** The password they are locked with is forgotten: an empty one. */
    startOver() {
        this.lock();
        return this._turns.next(async () => {
            forgetUnsaved(file('index'));
            await removeFile(file('index'));
            await removeFile(file('vault.json'));
            this._vault = null;
        });
    }

    _saveVault(vault) {
        return writeFile(file('vault.json'), encode(JSON.stringify(vault)));
    }

    /** locks: as many as there were when it was asked for; locked since, it stays so */
    async _load(vault, locks) {
        const store = new Store(file('index'), {
            toBytes: b => vault.seal(b),
            fromBytes: b => vault.open(b),
            touched: this._touched,
            problem: () => _('Couldn’t save your passwords'),
        });
        this._loading = store;
        try {
            await store.load();
        } catch (e) {
            vault.lock();
            throw e;
        } finally {
            this._loading = null;
        }
        this._vault = vault;
        if (locks === this._locks) {
            this._store = store;
        } else {
            await store.stop();
            vault.lock();
        }
    }

    changed() {
        this._store.items.sort((a, b) =>
            a.title.localeCompare(b.title, undefined, {sensitivity: 'base', numeric: true}));
        this._store.changed();
    }

    /** Now, not in a moment. Says (async) whether it worked; if not, the user is told. */
    save() {
        return this._store?.save() ?? Promise.resolve(false);
    }

    /** Calls it when the dock goes, while they can still be changed; returns what stops that. */
    onLeaving(callback) {
        this._leaving.add(callback);
        return () => this._leaving.delete(callback);
    }

    lock() {
        const store = this._store, vault = this._vault;
        this._store = null;
        this._locks++;
        return this._turns.next(async () => {
            await store?.stop();
            vault?.lock();
        });
    }

    /** The files are others now, and aren't to be written over. */
    forget() {
        (this._store ?? this._loading)?.forget();
        forgetUnsaved(file('index'));
        this.lock();
    }

    /** Not into the clipboard's history, and off the clipboard after a while if the user wants that. */
    copy(text) {
        this._clipboard.keepOut(text);
        copyText(text);
        this._stopClearing();
        const seconds = this._settings.get_int('passwords-clear-seconds');
        if (!seconds)
            return;
        this._clear = () => {
            this._stopClearing();
            readText().then(now => {
                if (now === text) // else the user has copied something else since
                    copyText('');
            });
        };
        this._clearId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            this._clearId = 0;
            this._clear();
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopClearing() {
        if (this._clearId)
            GLib.Source.remove(this._clearId);
        this._clearId = 0;
        this._clear = null;
    }

    stop() {
        this._leaving.forEach(callback => callback());
        this._leaving.clear();
        this._clear?.(); // the dock goes, as when the screen locks: at once then
        return this.lock();
    }
}
