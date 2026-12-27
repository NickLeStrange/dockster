// SPDX-License-Identifier: GPL-2.0-or-later
//
// What was copied, newest first: texts, images, and which files went from where to where. Kept in one of two folders:
//   public:  as it is, readable for any program of the user's
//   secure:  in a vault (shared/vault.js) that the login password opens. While that is locked, what is copied is put
//            in piece by piece, unread, and joins the rest when it is opened next.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_} from '../shared/language.js';
import {canEncrypt, decode, encode} from '../shared/openssl.js';
import {dataFile, readFile, removeFile, writeFile} from '../shared/storage.js';
import {Vault} from '../shared/vault.js';
import {widgetInUse} from '../shared/layout.js';
import {CopyTargets} from './copyTargets.js';
import {CopyWatcher, fingerprint} from './copyWatcher.js';
import {childrenOf} from './files.js';
import {NOT_YOURS, openWithLogin, openWithOld} from './loginVault.js';
import {Store} from './store.js';
import {isSystemPassword} from './systemPassword.js';

const HOUR_S = 3600;
const KINDS = {text: 'clipboard-text', image: 'clipboard-images', files: 'clipboard-files'};
const now = () => Math.floor(Date.now() / 1000);

export class ClipboardHistory {
    constructor(settings) {
        this._settings = settings;
        this._listeners = new Set();
        this._store = null; // while it can be read
        this._waiting = []; // not saved yet: secure, but there is no vault yet
        this._hush = new Set(); // fingerprints of what isn't to be kept
        this.isSystemPassword = isSystemPassword; // the tests have their own
        settings.connectObject(
            'changed::show-clipboard', () => this._syncUse(),
            'changed::desktop-items', () => this._syncUse(),
            'changed::radial-widgets', () => this._syncUse(),
            'changed::clipboard-secure', () => this._sync(),
            'changed::clipboard-keep-hours', () => this._prune(),
            'changed::clipboard-max-items', () => this._prune(), this);
        this._sync();
    }

    // ---- For the widget ----

    get items() {
        return this._store?.items ?? this._waiting;
    }

    /** 'open'; 'locked'; 'new' (secure, with no password yet); 'missing' (no OpenSSL); 'loading' */
    get state() {
        return this._state;
    }

    listen(callback) {
        this._listeners.add(callback);
        return () => this._listeners.delete(callback);
    }

    _tell() {
        this._listeners.forEach(callback => callback());
    }

    /** The picture's bytes. */
    async image(item) {
        const bytes = await readFile(this._file(`${item.id}.image`));
        return bytes && this._secure ? this._vault.open(bytes) : bytes;
    }

    remove(items) {
        if (!this._store)
            return;
        this._store.items = this._store.items.filter(item => !items.includes(item));
        for (const item of items.filter(({kind}) => kind === 'image'))
            this._quietly(removeFile(this._file(`${item.id}.image`)));
        this._store.changed();
    }

    /** What our own password manager copies isn't kept. */
    keepOut(text) {
        this._hush.add(fingerprint(text));
    }

    /** Files that Dockster itself copied or moved. */
    record(files, action, folder) {
        if (this._watcher)
            this._add({kind: 'files', action, uris: files.map(f => f.get_uri()), to: [folder.get_uri()]});
    }

    // ---- The lock ----

    /**
     * Returns what is wrong, or null; 'changed' if this is the login password now, but wasn't when the vault was made.
     */
    async unlock(password) {
        const vault = this._vault;
        if (!vault) {
            if (await this.isSystemPassword(password) === false)
                return _(NOT_YOURS);
            await this._makeVault(password);
            return null;
        }
        const problem = await openWithLogin(vault, password, this.isSystemPassword);
        if (!problem)
            await this._load();
        return problem;
    }

    /** With the login password there was before; then the one there is now opens it. */
    async unlockWithOld(old, password) {
        const problem = await openWithOld(this._vault, old, password);
        if (problem)
            return problem;
        await this._saveVault();
        await this._load();
        return null;
    }

    async lock() {
        if (!this._secure || !this._vault || !this._store)
            return;
        const store = this._store;
        this._store = null;
        this._state = 'locked';
        this._tell();
        store.stop();
        await store.save();
        if (!this._store)
            this._vault.lock();
    }

    /** All of it gone, with the vault. */
    async startOver() {
        await this._empty(this._folder);
        this._vault = this._store = null;
        this._state = 'new';
        this._tell();
    }

    async _makeVault(password) {
        this._vault = await Vault.create(password);
        await this._saveVault();
        await this._load();
        // What was kept unprotected until now moves in; so does what was copied meanwhile.
        const open = dataFile('clipboard', 'public');
        const index = await readFile(open.get_child('index'));
        const old = index ? JSON.parse(decode(index)) : [];
        for (const item of old.filter(({kind}) => kind === 'image')) {
            const bytes = await readFile(open.get_child(`${item.id}.image`));
            if (bytes)
                await writeFile(this._file(`${item.id}.image`), await this._vault.seal(bytes));
        }
        const waiting = this._waiting;
        this._waiting = [];
        for (const item of waiting)
            await this._storeImage(item);
        this._store.items = [...waiting, ...old, ...this._store.items];
        this._store.changed();
        await this._store.save();
        await this._empty(open);
    }

    _saveVault() {
        return writeFile(this._file('vault.json'), encode(JSON.stringify(this._vault)));
    }

    // ---- Files ----

    get _secure() {
        return Boolean(this._settings?.get_boolean('clipboard-secure'));
    }

    get _folder() {
        return dataFile('clipboard', this._secure ? 'secure' : 'public');
    }

    _file(name) {
        return this._folder.get_child(name);
    }

    _quietly(promise) {
        promise.catch(e => console.error(`dockster: the clipboard's history: ${e.message}`));
    }

    async _list(folder) {
        const files = [];
        try {
            for await (const infos of childrenOf(folder, 'standard::name,standard::type', null))
                files.push(...infos.map(info => folder.get_child(info.get_name())));
        } catch (e) {
            if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                throw e;
        }
        return files.sort((a, b) => a.get_basename() < b.get_basename() ? -1 : 1);
    }

    async _empty(folder) {
        for (const file of [...await this._list(folder.get_child('new')), ...await this._list(folder)]) {
            if (file.get_basename() !== 'new')
                await removeFile(file);
        }
    }

    /** From the dock to the desktop or back, it goes on as it was. */
    _syncUse() {
        if (widgetInUse(this._settings, 'show-clipboard') !== this._inUse)
            this._sync();
    }

    /** On or off, secure or public. */
    _sync() {
        const on = this._inUse = widgetInUse(this._settings, 'show-clipboard');
        if (on && !this._watcher) {
            this._targets = new CopyTargets();
            this._watcher = new CopyWatcher(what => this._copied(what));
            this._pruneId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, HOUR_S, () => {
                this._prune();
                return GLib.SOURCE_CONTINUE;
            });
        } else if (!on) {
            this._stopWatching();
        }
        this._store?.stop();
        this._store = this._vault = null;
        this._state = 'loading';
        this._tell();
        if (on)
            this._quietly(this._begin());
    }

    /** Again from the files, as after a backup was put back. */
    reload() {
        if (this._store)
            this._store.ready = false; // it isn't to be written over them
        this._sync();
    }

    async _begin() {
        const secure = this._secure;
        if (!secure) {
            await this._load();
            return;
        }
        const description = canEncrypt() ? await readFile(this._file('vault.json')) : null;
        if (!this._settings || this._secure !== secure || this._state !== 'loading')
            return;
        this._vault = description ? new Vault(JSON.parse(decode(description))) : null;
        this._state = !canEncrypt() ? 'missing' : this._vault ? 'locked' : 'new';
        this._tell();
    }

    async _load() {
        const vault = this._secure ? this._vault : null;
        const store = new Store(this._file('index'),
            vault ? {toBytes: b => vault.seal(b), fromBytes: b => vault.open(b)} : {});
        await store.load();
        if (!this._settings || vault !== this._vault)
            return;
        const pieces = [];
        const files = vault ? await this._list(this._file('new')) : [];
        for (const file of files) {
            try {
                pieces.unshift(JSON.parse(decode(await vault.open(await readFile(file)))));
            } catch (e) {
                console.error(`dockster: something copied can't be read: ${e.message}`);
            }
        }
        this._store = store;
        this._state = 'open';
        for (const item of pieces.reverse())
            this._insert(item);
        store.listen(() => this._tell());
        if (files.length) {
            store.changed();
            await store.save(); // before they go
            for (const file of files)
                await removeFile(file);
        }
        this._prune();
        this._tell();
    }

    // ---- What is copied ----

    _copied(what) {
        if (!this._settings.get_boolean(KINDS[what.kind]))
            return;
        const content = what.text ?? what.bytes ?? `${what.action} ${what.uris.join(' ')}`;
        const mark = fingerprint(content);
        if (this._hush.delete(mark))
            return;
        this._add({...what, mark});
    }

    _add(what) {
        const item = {id: `${Date.now()}-${GLib.uuid_string_random().slice(0, 8)}`, time: now(), ...what};
        if (item.kind === 'files' && !item.to)
            this._targets.follow(item.uris, folder => this._arrived(item, folder));
        else
            this._targets.unfollow();
        this._quietly(this._keep(item));
    }

    _arrived(item, folder) {
        if (item.to?.includes(folder))
            return;
        item.to = [...item.to ?? [], folder];
        const known = this.items.find(({id, mark}) => id === item.id || (mark && mark === item.mark));
        if (known) {
            known.to = item.to;
            this._store?.changed();
        } else {
            this._quietly(this._keep(item));
        }
    }

    async _storeImage(item) {
        const {bytes} = item;
        if (!bytes)
            return;
        item.size = bytes.length;
        delete item.bytes;
        await writeFile(this._file(`${item.id}.image`), this._secure ? await this._vault.seal(bytes) : bytes);
    }

    async _keep(item) {
        const folder = this._folder; // (the user may choose another meanwhile)
        if (this._store) {
            const same = this._insert(item);
            if (same)
                delete item.bytes; // the picture is there
            else
                await this._storeImage(item);
            this._prune();
            this._store?.changed();
        } else if (this._vault) {
            const vault = this._vault;
            await this._storeImage(item);
            await writeFile(folder.resolve_relative_path(`new/${item.id}`),
                await vault.seal(encode(JSON.stringify(item))));
        } else if (this._state === 'new' && !this._waiting.some(({id}) => id === item.id)) {
            this._waiting.unshift(item); // until there is a password to protect it with
            this._waiting.splice(100);
        }
    }

    /** First; what is there already moves up instead. Says whether it was. */
    _insert(item) {
        const {items} = this._store;
        const at = items.findIndex(({id, mark}) => id === item.id || (item.mark && mark === item.mark));
        const [old] = at < 0 ? [] : items.splice(at, 1);
        items.unshift(old ? {...old, time: item.time, to: item.to ?? old.to} : item);
        return Boolean(old);
    }

    /** Older than the user wants, or too many. */
    _prune() {
        if (!this._store)
            return;
        const hours = this._settings.get_int('clipboard-keep-hours');
        const most = this._settings.get_int('clipboard-max-items');
        const oldest = hours ? now() - hours * HOUR_S : 0;
        const gone = this._store.items.filter((item, i) => item.time < oldest || (most && i >= most));
        if (gone.length)
            this.remove(gone);
    }

    _stopWatching() {
        this._watcher?.stop();
        this._targets?.stop();
        this._watcher = this._targets = null;
        if (this._pruneId)
            GLib.Source.remove(this._pruneId);
        this._pruneId = 0;
    }

    stop() {
        this._stopWatching();
        this._listeners.clear();
        this._settings.disconnectObject(this);
        this._settings = null;
        this._store?.stop();
        this._store = null;
    }
}
