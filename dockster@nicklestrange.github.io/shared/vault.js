// SPDX-License-Identifier: GPL-2.0-or-later
//
// A vault keeps things that only a password opens. It has a pair of keys: things are encrypted with the open one, so
// that they can be put in while the vault is locked (what is copied, or a backup by itself), and take the secret one to
// read, which is itself encrypted with the password. The password isn't kept anywhere.
//
// What is sealed: "DOCKSTER1", the length of the sealed key (2 bytes), the sealed key, a signature (64), the content.

import GLib from 'gi://GLib';

import {_} from './language.js';
import {canEncrypt, decode, decrypt, decryptWith, encode, encrypt, encryptFor, join, lock, makeKeys, randomKey,
    signature, unlock} from './openssl.js';

const MAGIC = encode('DOCKSTER1');
const SIGNATURE = 64;
const SALTED = 'Salted__'; // how all that OpenSSL locks with a password begins

export class WrongPassword extends Error {}

export class DamagedVault extends Error {}

export class Vault {
    /** description: what toJSON gave, or make one with Vault.create */
    constructor(description) {
        this._open = description.open;
        this._locked = description.secret;
        this._secret = null; // while unlocked
        this._keys = new Map(); // sealed key (base64) -> key, of what was read
    }

    static async create(password) {
        const {open, secret} = await makeKeys();
        const vault = new Vault({open, secret: GLib.base64_encode(await lock(password, encode(secret)))});
        vault._secret = secret;
        return vault;
    }

    toJSON() {
        return {version: 1, open: this._open, secret: this._locked};
    }

    get unlocked() {
        return this._secret !== null;
    }

    /** Throws WrongPassword; DamagedVault, which no password opens; or something else. */
    async unlock(password) {
        if (!canEncrypt())
            throw new Error(_('This needs the program OpenSSL. Install the package “openssl” first.'));
        const locked = GLib.base64_decode(this._locked ?? '');
        if (decode(locked.subarray(0, SALTED.length)) !== SALTED || locked.length % 16)
            throw new DamagedVault(_('It is damaged'));
        let secret = null;
        try {
            secret = decode(await unlock(password, locked));
        } catch {
            // a wrong password makes nonsense, which OpenSSL mostly notices
        }
        if (!secret?.startsWith('-----BEGIN'))
            throw new WrongPassword(_('That password doesn’t open it'));
        this._secret = secret;
    }

    lock() {
        this._secret = this._sealing = null;
        this._keys.clear();
    }

    /** Only while unlocked. What is sealed already stays readable. */
    async changePassword(password) {
        this._locked = GLib.base64_encode(await lock(password, encode(this._secret)));
    }

    async _makeSealing() {
        const key = randomKey();
        return {key, sealed: await encryptFor(this._open, encode(key))};
    }

    async seal(bytes) {
        const sealing = this._sealing ?? this._makeSealing();
        if (this.unlocked) // one key for all until it is locked, so that reading is quick; none is kept after that
            this._sealing = sealing;
        const {key, sealed} = await sealing.catch(e => {
            this._sealing = null; // the next one tries again
            throw e;
        });
        const content = await encrypt(key, bytes);
        return join(MAGIC, Uint8Array.of(sealed.length >> 8, sealed.length & 0xff), sealed,
            encode(signature(key, content)), content);
    }

    async open(bytes) {
        if (!this.unlocked)
            throw new Error(_('It is locked'));
        const start = MAGIC.length + 2;
        if (decode(bytes.subarray(0, MAGIC.length)) !== decode(MAGIC))
            throw new Error(_('This isn’t something Dockster made'));
        const end = start + (bytes[MAGIC.length] << 8) + bytes[MAGIC.length + 1];
        const sealed = bytes.subarray(start, end), id = GLib.base64_encode(sealed);
        const secret = this._secret;
        const key = this._keys.get(id) ?? decode(await decryptWith(secret, sealed));
        if (this.unlocked)
            this._keys.set(id, key);
        const content = bytes.subarray(end + SIGNATURE);
        if (decode(bytes.subarray(end, end + SIGNATURE)) !== signature(key, content))
            throw new Error(_('It is damaged'));
        return decrypt(key, content);
    }
}
