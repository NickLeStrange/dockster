// SPDX-License-Identifier: GPL-2.0-or-later
//
// Backups: the dock's settings, GNOME's pinned apps, the notes and mind maps, the alarms, the clipboard's history, the
// passwords and the user's own looks, in one encrypted file. Any later Dockster can read it: settings it doesn't know are left out.
//
// A file is a line of JSON with the vault (vault.js) it was sealed with, itself of no use without the backup password,
// then what is sealed: the length of a list (4 bytes), the list (JSON), and the files in it, one after the other.
// The vault's description is in backup.json too, so that backups can be made without asking for the password.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {isBrowserAccess, restoreBrowserAccess} from './accessibility.js';
import {_} from './language.js';
import {decode, encode, join} from './openssl.js';
import {dataFile, filesIn, infoOf, makeFolder, moveFile, readFile, removeAll, removeFile,
    writeFile} from './storage.js';
import {UPDATE_KEYS} from './updateKeys.js';
import {Vault} from './vault.js';

export const COPIES = 5;
const FOLDER = 'Dockster Backups';
const NAME = /^Dockster \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d\.dockster$/;
const MOST_BYTES = 200 * 1024 * 1024; // of copied images: the newest
const FIRST_DATA = ['notes.json', 'mindmaps', 'alarms.json', 'clipboard', 'passwords', 'looks'];
const DATA = [...FIRST_DATA, 'super-themes']; // a backup says which of them it knew
/** Dockster's own notes to itself, and what belongs to this PC. */
export const NOT_BACKED_UP = [...UPDATE_KEYS, 'accessibility-was-off', 'start-known-apps', 'backup-folder', 'backup-offered',
    'backup-due', 'data-restored', 'super-apps-flatpak'];
/** What changes all the time, and by itself: in a backup, but no reason for one. */
export const NO_REASON = ['pet-state', 'pet-places', 'pet-in-bed', 'notes-window', 'music-place', 'pip-place'];

const vaultFile = () => dataFile('backup.json');
const shell = () => new Gio.Settings({schema_id: 'org.gnome.shell'});

/** Whether there is a password for backups. */
export const hasPassword = async () => Boolean(await infoOf(vaultFile()));

/** Copies made before keep the password they were made with. */
export async function setPassword(password) {
    await writeFile(vaultFile(), encode(JSON.stringify(await Vault.create(password))));
}

function backupFolder(settings) {
    const uri = settings.get_string('backup-folder');
    return uri ? Gio.File.new_for_uri(uri).get_child(FOLDER) : null;
}

/**
 * Everything in Dockster's folder that belongs in a backup: [{path, file, size}], images last and the newest first.
 * most: how many bytes of images; names: which of DATA
 */
async function dataFiles(most = MOST_BYTES, names = DATA) {
    const found = [];
    const look = async (file, path) => {
        const info = await infoOf(file, 'standard::type,standard::size');
        const type = info?.get_file_type();
        if (type === Gio.FileType.DIRECTORY) {
            for (const child of await filesIn(file))
                await look(child, `${path}/${child.get_basename()}`);
        } else if (type === Gio.FileType.REGULAR) {
            found.push({path, file, size: info.get_size()});
        }
    };
    for (const name of names)
        await look(dataFile(name), name);
    const isImage = ({path}) => path.endsWith('.image') || path.startsWith('super-themes/') && !path.endsWith('.xml');
    let bytes = 0;
    const images = found.filter(isImage).sort((a, b) => a.path < b.path ? 1 : -1)
        .filter(({size}) => (bytes += size) <= most);
    return [...found.filter(f => !isImage(f)), ...images];
}

/** Makes one there. */
export async function writeBackup(settings, target) {
    const vault = new Vault(JSON.parse(decode(await readFile(vaultFile()))));
    const chosen = {};
    for (const key of settings.settings_schema.list_keys()) {
        const value = settings.get_user_value(key);
        if (value && !NOT_BACKED_UP.includes(key))
            chosen[key] = value.print(true);
    }
    const files = [], contents = [];
    for (const {path, file} of await dataFiles()) {
        const bytes = await readFile(file);
        if (!bytes) // gone since
            continue;
        files.push({path, size: bytes.length});
        contents.push(bytes);
    }
    const list = encode(JSON.stringify({made: new Date().toISOString(), settings: chosen,
        pinned: shell().get_strv('favorite-apps'), data: DATA, files}));
    const length = new Uint8Array(4);
    new DataView(length.buffer).setUint32(0, list.length);
    const sealed = await vault.seal(join(length, list, ...contents));
    await writeFile(target, join(encode(`${JSON.stringify({dockster: 1, vault})}\n`), sealed));
}

/** Those in the user's folder, newest first. */
export async function listBackups(settings) {
    const folder = backupFolder(settings);
    const files = folder ? await filesIn(folder).catch(() => []) : []; // (its drive may be away)
    const names = files.map(file => file.get_basename()).filter(name => NAME.test(name));
    return names.sort().reverse().map(name => folder.get_child(name));
}

/** One more in the user's folder; the oldest goes when there are more than five. */
export async function backUp(settings) {
    const folder = backupFolder(settings);
    if (!await infoOf(folder.get_parent()).catch(() => null))
        throw new Error(_('The folder for backups isn’t there. If it’s on another drive, connect that first.'));
    const file = folder.get_child(`Dockster ${GLib.DateTime.new_now_local().format('%Y-%m-%d %H.%M.%S')}.dockster`);
    const isDue = settings.get_boolean('backup-due');
    settings.reset('backup-due'); // first: what changes from now on is for the next one
    try {
        await writeBackup(settings, file);
    } catch (e) {
        if (isDue)
            settings.set_boolean('backup-due', true);
        throw e;
    }
    for (const old of (await listBackups(settings)).slice(COPIES))
        await removeFile(old);
    return file;
}

/** What is in a backup; throws WrongPassword. Nothing is changed yet. */
export async function readBackup(file, password) {
    const bytes = await readFile(file);
    const end = bytes?.indexOf(10) ?? -1;
    let head = null;
    try {
        head = JSON.parse(decode(bytes.subarray(0, end)));
    } catch {
        // some other file
    }
    if (!head?.dockster)
        throw new Error(_('This isn’t a Dockster backup.'));
    if (head.dockster > 1)
        throw new Error(_('This backup is from a newer Dockster. Update Dockster first.'));
    const vault = new Vault(head.vault);
    await vault.unlock(password);
    const content = await vault.open(bytes.subarray(end + 1));
    vault.lock();
    const length = new DataView(content.buffer, content.byteOffset, 4).getUint32(0);
    const {files, ...rest} = JSON.parse(decode(content.subarray(4, 4 + length)));
    let at = 4 + length;
    const data = files.map(({path, size}) => ({path, bytes: content.subarray(at, at += size)}));
    return {...rest, files: data, vault: head.vault, file};
}

const isOurs = path => DATA.includes(path.split('/')[0]) &&
    !path.split('/').some(part => ['', '.', '..'].includes(part));

function restoreSetting(settings, key, text) {
    const schemaKey = settings.settings_schema.get_key(key);
    const value = GLib.Variant.parse(schemaKey.get_value_type(), text, null, null);
    if (schemaKey.range_check(value))
        settings.set_value(key, value);
}

/**
 * All of the files, or none: they are written to a folder of their own first, and then change places. Returns the
 * folder with those there were, which can go then. If one of them can't be put back after a failure, it stays there.
 * names: which of DATA the backup knew; the others stay as they are
 */
async function restoreFiles(files, names) {
    const coming = dataFile('restoring'), going = dataFile(`replaced-${Date.now()}`);
    await removeAll(coming);
    const moved = [];
    const move = async (from, to, how) => {
        await makeFolder(to.get_parent(), {isPrivate: true});
        await moveFile(from, to, how);
        moved.push([from, to]);
    };
    try {
        for (const {path, bytes} of files)
            await writeFile(coming.resolve_relative_path(path), bytes);
        for (const {path, file} of await dataFiles(Infinity, names))
            await move(file, going.resolve_relative_path(path));
        for (const {path} of files) // (the dock may just have saved one there)
            await move(coming.resolve_relative_path(path), dataFile(path), {over: true});
    } catch (e) {
        let left = 0;
        for (const [from, to] of moved.reverse()) {
            await moveFile(to, from).catch(problem => {
                left++;
                console.error(`dockster: ${to.get_path()} can't be put back: ${problem.message}`);
            });
        }
        await removeQuietly(coming);
        if (!left)
            await removeQuietly(going);
        throw e;
    }
    await removeQuietly(coming);
    return going;
}

const removeQuietly = folder =>
    removeAll(folder).catch(e => console.warn(`dockster: something is left of a backup: ${e.message}`));

/** Puts everything back as it was in it, in place of what there is. */
export async function restore(settings, backup) {
    const isNewHere = !await hasPassword(); // a new PC: backups go on as before
    if (isNewHere)
        await writeFile(vaultFile(), encode(JSON.stringify(backup.vault)));
    let old;
    try {
        const knew = Array.isArray(backup.data) ? DATA.filter(name => backup.data.includes(name)) : FIRST_DATA;
        old = await restoreFiles(backup.files.filter(({path}) => isOurs(path)), knew);
    } catch (e) {
        if (isNewHere)
            await removeQuietly(vaultFile());
        throw e;
    }
    settings.set_int('data-restored', settings.get_int('data-restored') % 1000000 + 1); // the dock reads them again
    await removeQuietly(old);
    const folder = backup.file.get_parent();
    if (isNewHere && folder?.get_basename() === FOLDER)
        settings.set_string('backup-folder', folder.get_parent().get_uri());
    const kept = backup.settings;
    restoreBrowserAccess(settings, kept);
    for (const key of settings.settings_schema.list_keys()) {
        if (NOT_BACKED_UP.includes(key) || isBrowserAccess(key))
            continue;
        try {
            if (key in kept)
                restoreSetting(settings, key, kept[key]);
            else
                settings.reset(key);
        } catch (e) {
            console.warn(`dockster: the setting ${key} can't be put back: ${e.message}`);
        }
    }
    if (Array.isArray(backup.pinned))
        shell().set_strv('favorite-apps', backup.pinned.filter(id => typeof id === 'string'));
}
