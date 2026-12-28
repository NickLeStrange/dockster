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
import {dataFile, infoOf, readFile, removeFile, writeFile} from '../shared/storage.js';
import {Vault} from '../shared/vault.js';
import {widgetInUse} from '../shared/layout.js';
import {CopyTargets} from './copyTargets.js';
import {CopyWatcher, fingerprint} from './copyWatcher.js';
import {childrenOf} from './files.js';
import {NOT_YOURS, openWithLogin, openWithOld} from './loginVault.js';
import {forgetUnsaved, readLatest, Store} from './store.js';
import {isSystemPassword} from './systemPassword.js';
import {Turns} from './turns.js';

const HOUR_S = 3600;
const KINDS = {text: 'clipboard-text', image: 'clipboard-images', files: 'clipboard-files'};
const MOST_TEXT = 4 * 1024 * 1024; // letters; more than that isn't kept
// Until there is a password to protect them with, copies are only in memory:
const MOST_WAITING = 100;
const MOST_WAITING_BYTES = 64 * 1024 * 1024; // of images
const now = () => Math.floor(Date.now() / 1000);

const imageIn = (folder, {id}) => folder.get_child(`${id}.image`);
const isSame = (a, b) => a.id === b.id || (a.mark && a.mark === b.mark);

/** One of the two folders, for as long as it is in use: what belongs to the one never gets into the other. */
class Place {
    constructor(isSecure) {
        this.isSecure = isSecure;
        this.folder = dataFile('clipboard', isSecure ? 'secure' : 'public');
        this.vault = null; // if it is secure and has a password
        this.store = null; // while it can be read
        this.loading = null; // the store, until then
        this.waiting = []; // not saved: there is no password yet
        this.leftovers = new Set(); // paths of files that are in the list too, and go once that is saved
        this.isOthers = false; // the files are others now
    }
}

export class ClipboardHistory {
    constructor(settings) {
        this._settings = settings;
        this._listeners = new Set();
        this._place = null; // while it is in use
        this._turns = new Turns(); // whatever reads or writes the files; what is asked for meanwhile waits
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
        return this._place?.store?.items ?? this._place?.waiting ?? [];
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
        const {folder, vault} = this._place;
        const bytes = await readFile(imageIn(folder, item));
        return bytes && vault ? vault.open(bytes) : bytes;
    }

    remove(items) {
        const {store, folder} = this._place ?? {};
        if (!store)
            return;
        store.items = store.items.filter(item => !items.includes(item));
        for (const item of items.filter(({kind}) => kind === 'image'))
            this._quietly(removeFile(imageIn(folder, item)));
        store.changed();
    }

    /** What our own password manager copies isn't kept. */
    keepOut(text) {
        this._hush.add(fingerprint(text));
    }

    /** Files that Dockster itself copied or moved. */
    record(files, action, folder) {
        if (this._watcher && this._settings.get_boolean(KINDS.files))
            this._add({kind: 'files', action, uris: files.map(f => f.get_uri()), to: [folder.get_uri()]});
    }

    // ---- The lock ----

    /**
     * Returns what is wrong, or null; 'changed' if this is the login password now, but wasn't when the vault was made;
     * 'unsure' if a new vault is to have a password that can't be checked here: ask for it twice, and say that it's
     * sure.
     */
    unlock(password, {sure = false} = {}) {
        return this._opening(place => this._unlock(place, password, sure));
    }

    /** With the login password there was before; then the one there is now opens it. */
    unlockWithOld(old, password) {
        return this._opening(async place => {
            const problem = await openWithOld(place.vault, old, password);
            if (!problem && place === this._place)
                await this._saveVault(place, place.vault);
            return problem;
        });
    }

    /** unlock(place): returns what is wrong; else what was copied is read */
    _opening(unlock) {
        const place = this._place;
        return this._turns.next(async () => {
            if (!place?.isSecure || place !== this._place || place.store) // (it was asked for twice)
                return null;
            const problem = await unlock(place);
            if (!problem)
                await this._load(place);
            return problem;
        });
    }

    async _unlock(place, password, sure) {
        if (place.vault)
            return openWithLogin(place.vault, password, this.isSystemPassword);
        const right = sure || await this.isSystemPassword(password);
        if (!right)
            return right === null ? 'unsure' : _(NOT_YOURS);
        const made = await Vault.create(password);
        if (place !== this._place)
            return null;
        await this._saveVault(place, made);
        place.vault = made;
        return null;
    }

    lock() {
        const place = this._place, store = place?.store;
        if (!store || !place.vault)
            return this._turns.over();
        place.store = null;
        this._state = 'locked';
        this._tell();
        return this._turns.next(async () => {
            await store.stop();
            place.vault?.lock();
        });
    }

    /** All of it gone, with the vault. */
    startOver() {
        const place = this._place;
        return this._turns.next(async () => {
            await place.store?.stop();
            place.vault = place.store = null;
            await this._empty(place.folder);
            forgetUnsaved(place.folder.get_child('index'));
            place.leftovers.clear();
            if (place !== this._place)
                return;
            this._state = 'new';
            this._tell();
        });
    }

    _saveVault({folder}, vault) {
        return writeFile(folder.get_child('vault.json'), encode(JSON.stringify(vault)));
    }

    // ---- Files ----

    _quietly(promise) {
        return promise.catch(e => console.error(`dockster: the clipboard's history: ${e.message}`));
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
        this._stopWatching(); // what was copied until now is for the place there was
        if (on) {
            this._targets = new CopyTargets();
            this._watcher = new CopyWatcher(what => this._copied(what));
            this._pruneId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, HOUR_S, () => {
                this._prune();
                return GLib.SOURCE_CONTINUE;
            });
        }
        this._quietly(this._leave());
        this._state = 'loading';
        if (on) {
            const place = this._place = new Place(this._settings.get_boolean('clipboard-secure'));
            this._quietly(this._turns.next(() => this._begin(place)));
        }
        this._tell();
    }

    /** What is in use now is saved and locked, in its turn. */
    _leave() {
        const place = this._place;
        this._place = null;
        return this._turns.next(async () => {
            const store = place?.store;
            if (place?.isOthers)
                store?.forget();
            await store?.stop();
            place?.vault?.lock();
        });
    }

    /** Again from the files, as after a backup was put back. */
    reload() {
        if (this._place) {
            this._place.isOthers = true;
            (this._place.store ?? this._place.loading)?.forget(); // it isn't to be written over them
        }
        for (const name of ['public', 'secure'])
            forgetUnsaved(dataFile('clipboard', name, 'index'));
        this._sync();
    }

    async _begin(place) {
        if (place !== this._place)
            return;
        if (!place.isSecure) {
            await this._load(place);
            return;
        }
        const description = canEncrypt() ? await readFile(place.folder.get_child('vault.json')) : null;
        place.vault = description ? new Vault(JSON.parse(decode(description))) : null;
        if (place !== this._place)
            return;
        this._state = !canEncrypt() ? 'missing' : place.vault ? 'locked' : 'new';
        this._prune();
        this._tell();
    }

    /** What is there, if its vault is unlocked. It is locked again if that doesn't work. */
    async _load(place) {
        const {folder, vault} = place;
        const store = new Store(folder.get_child('index'),
            vault ? {toBytes: b => vault.seal(b), fromBytes: b => vault.open(b)} : {});
        let pieces = [];
        place.loading = store;
        try {
            await store.load();
            if (vault)
                pieces = await this._readPieces(place);
        } catch (e) {
            await store.stop();
            vault?.lock();
            throw e;
        } finally {
            place.loading = null;
        }
        if (place !== this._place) { // it was set up anew meanwhile
            if (place.isOthers)
                store.forget();
            await store.stop();
            vault?.lock();
            return;
        }
        place.store = store;
        this._state = 'open';
        for (const {file, item} of pieces) {
            place.leftovers.add(file.get_path());
            const isKnown = this._insert(item, store);
            if (isKnown && !store.items.some(({id}) => id === item.id)) // its picture is there already
                place.leftovers.add(imageIn(folder, item).get_path());
        }
        store.listen(() => this._tell());
        if (place.leftovers.size) {
            store.changed();
            this._clearAfterSaving(place);
        }
        for (const item of place.waiting.splice(0).reverse())
            this._quietly(this._keep(item));
        if (vault)
            this._quietly(this._turns.next(() => this._takeIn(place)));
        this._prune();
        this._tell();
    }

    /** The leftovers go once the list is saved, and stay until then. */
    _clearAfterSaving(place) {
        const paths = [...place.leftovers];
        place.store.afterSaving(() => this._quietly(this._turns.next(async () => {
            for (const path of paths) {
                await removeFile(Gio.File.new_for_path(path));
                place.leftovers.delete(path);
            }
        })));
    }

    /** What was copied while it was locked: [{file, item}], the oldest first. What can't be read stays there. */
    async _readPieces({folder, vault, leftovers}) {
        const pieces = [], files = await this._list(folder.get_child('new'));
        for (const file of files.filter(f => !leftovers.has(f.get_path()))) {
            try {
                const bytes = await readFile(file);
                if (bytes) // (else it was too old, just now)
                    pieces.push({file, item: JSON.parse(decode(await vault.open(bytes)))});
            } catch (e) {
                console.error(`dockster: something copied can't be read: ${e.message}`);
            }
        }
        return pieces;
    }

    /** What was kept unprotected until now moves in. */
    async _takeIn(place) {
        const {store, folder, vault} = place, open = dataFile('clipboard', 'public');
        if (!store || place.hasTakenIn || place !== this._place)
            return;
        const index = await readLatest(open.get_child('index'));
        if (!index)
            return;
        const old = JSON.parse(decode(index));
        for (const item of old.filter(({kind}) => kind === 'image')) {
            const bytes = await readFile(imageIn(open, item));
            if (bytes && !await infoOf(imageIn(folder, item)))
                await writeFile(imageIn(folder, item), await vault.seal(bytes));
        }
        const isNew = item => !store.items.some(other => isSame(item, other));
        const [more, known] = [old.filter(isNew), old.filter(item => !isNew(item))];
        store.items = [...store.items, ...more].sort((a, b) => b.time - a.time);
        for (const item of known.filter(({id, kind}) => kind === 'image' && !store.items.some(other => other.id === id)))
            await removeFile(imageIn(folder, item)); // the same picture is there already
        place.hasTakenIn = true;
        store.afterSaving(() => this._quietly(this._turns.next(async () => {
            if (place !== this._place) // the open one may be in use again
                return;
            forgetUnsaved(open.get_child('index'));
            await this._empty(open);
        })));
        store.changed();
        this._prune();
    }

    // ---- What is copied ----

    _copied(what) {
        if (!this._settings.get_boolean(KINDS[what.kind]) || what.text?.length > MOST_TEXT)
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
        const known = this.items.find(other => isSame(item, other));
        if (known) {
            known.to = item.to;
            this._place.store?.changed();
        } else {
            this._quietly(this._keep(item));
        }
    }

    async _storeImage(item, {folder, vault}) {
        const {bytes} = item;
        if (!bytes)
            return;
        item.size = bytes.length;
        delete item.bytes;
        await writeFile(imageIn(folder, item), vault ? await vault.seal(bytes) : bytes);
    }

    /** Where it was copied to, also if the user has chosen the other place since. */
    _keep(item) {
        const place = this._place;
        return this._turns.next(async () => {
            const {store, vault, folder} = place;
            if (place.isOthers)
                return;
            if (store) {
                if (!store.items.some(other => isSame(item, other)))
                    await this._storeImage(item, place);
                this._insert(item, store);
                store.changed();
            } else if (vault) {
                await this._storeImage(item, place);
                await writeFile(folder.resolve_relative_path(`new/${item.id}`),
                    await vault.seal(encode(JSON.stringify(item))));
            } else if (place === this._place && this._state !== 'missing' &&
                !place.waiting.some(({id}) => id === item.id)) {
                place.waiting.unshift(item);
            }
            this._prune();
        });
    }

    /** First; what is there already moves up instead. Says whether it was. */
    _insert(item, {items}) {
        const at = items.findIndex(other => isSame(item, other));
        const [old] = at < 0 ? [] : items.splice(at, 1);
        items.unshift(old ? {...old, time: item.time, to: item.to ?? old.to} : item);
        return Boolean(old);
    }

    /** Older than the user wants, or too many. at: its place, the newest is 0 */
    _isTooMuch(time, at) {
        const hours = this._settings.get_int('clipboard-keep-hours');
        const most = this._settings.get_int('clipboard-max-items');
        return (hours && time < now() - hours * HOUR_S) || (most && at >= most);
    }

    _prune() {
        const place = this._place;
        if (!place)
            return;
        if (place.store) {
            const gone = place.store.items.filter((item, i) => this._isTooMuch(item.time, i));
            if (gone.length)
                this.remove(gone);
            return;
        }
        let bytes = 0;
        place.waiting = place.waiting.filter((item, i) => !this._isTooMuch(item.time, i) && i < MOST_WAITING &&
            (bytes += item.bytes?.length ?? 0) <= MOST_WAITING_BYTES);
        if (place.vault)
            this._quietly(this._turns.next(() => this._prunePieces(place)));
    }

    /** The same for what was copied while it is locked. That can't be read, but its name begins with its time. */
    async _prunePieces(place) {
        const {folder} = place, files = (await this._list(folder.get_child('new'))).reverse();
        for (const [i, file] of files.entries()) {
            if (place !== this._place || place.store)
                return; // it is unlocked: then they are in the list
            const id = file.get_basename();
            if (this._isTooMuch(Number.parseInt(id) / 1000, i)) {
                await removeFile(file);
                await removeFile(imageIn(folder, {id}));
            }
        }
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
        this._quietly(this._leave());
        return this._turns.over();
    }
}
