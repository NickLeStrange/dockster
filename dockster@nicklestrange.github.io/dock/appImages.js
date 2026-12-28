// SPDX-License-Identifier: GPL-2.0-or-later
//
// AppImages: apps that are a single file, with no place in the system. Dropped on the dock (fileDrops.js), one gets a
// launcher in ~/.local/share/applications, so that it is an app like any other, and is pinned.
//
// Its name and picture come from inside the file: a program, and then a squashfs image, which unsquashfs reads if the
// PC has it. The file itself isn't run for that. Without them, it goes by its file's name, and looks like an unknown
// file.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {hasMark, HEADER, imageOffset, launchers, linkedPath, nameFrom, PREFIX} from '../shared/appImage.js';
import {dataFile, filesIn, infoOf, makeFolder, readFile, removeAll, setMode,
    writeFile} from '../shared/storage.js';

const ENTRY = 'Desktop Entry', MARK = 'X-Dockster-AppImage';
const MOST_BYTES = 8 * 1024 * 1024; // of a picture
const MOST_LINKS = 4;
const SLOW_S = 20;
const UNKNOWN = ['unknown', 'application-octet-stream', 'application-x-generic', 'text-x-generic',
    'application-x-executable'];
const {REGULAR, SYMBOLIC_LINK} = Gio.FileType;

Gio._promisify(Gio.File.prototype, 'read_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async');
Gio._promisify(Gio.Subprocess.prototype, 'wait_async');

export const isAppImage = file => /\.appimage$/i.test(file.get_basename() ?? '') && Boolean(file.get_path());

/** Takes these out of the image into a new folder in `within`; which there are is seen after. */
async function unpack(path, offset, names, within, cancellable) {
    const folder = within.get_child(`${GLib.uuid_string_random()}`);
    const process = Gio.Subprocess.new(['unsquashfs', '-no-progress', '-no-xattrs', '-d', folder.get_path(), '-o',
        `${offset}`, path, ...names],
        Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE);
    let slowId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, SLOW_S, () => {
        slowId = 0;
        process.force_exit();
        return GLib.SOURCE_REMOVE;
    });
    try {
        await process.wait_async(cancellable);
    } finally {
        process.force_exit();
        if (slowId)
            GLib.Source.remove(slowId);
    }
    return folder;
}

/** The file itself, if this one in the image is a link to it. */
async function follow(path, offset, folder, name, within, cancellable) {
    for (let i = 0; i <= MOST_LINKS && name; i++) {
        const file = folder.resolve_relative_path(name);
        const info = await infoOf(file, 'standard::type,standard::symlink-target');
        const type = info?.get_file_type();
        if (type === REGULAR)
            return file;
        if (type !== SYMBOLIC_LINK)
            return null;
        name = linkedPath(name, info.get_symlink_target());
        if (name) // (names are patterns to unsquashfs)
            folder = await unpack(path, offset, [name.replace(/[\\*?[\]]/g, '\\$&')], within, cancellable);
    }
    return null;
}

/** 'svg', 'png' and so on, by what is in it: .DirIcon doesn't say. */
function kindOf(bytes) {
    const start = String.fromCharCode(...bytes.slice(0, 1024));
    if (start.startsWith('\x89PNG'))
        return 'png';
    return /<svg[\s>]/i.test(start) ? 'svg' : null;
}

/**
 * What the file says about itself: {name, categories, comment, windowClass, args, picture: {bytes, kind}}, as far as it
 * does; or null, if it is no AppImage, whatever its name says.
 */
async function look(file, within, cancellable) {
    const path = file.get_path();
    const stream = await file.read_async(GLib.PRIORITY_DEFAULT, cancellable);
    const header = await stream.read_bytes_async(HEADER, GLib.PRIORITY_DEFAULT, cancellable);
    const offset = imageOffset(header.toArray()), isMarked = hasMark(header.toArray());
    if (!offset || !stream.can_seek())
        return isMarked ? {} : null;
    stream.seek(offset, GLib.SeekType.SET, null);
    const magic = await stream.read_bytes_async(4, GLib.PRIORITY_DEFAULT, cancellable);
    stream.close(null);
    const hasImage = new TextDecoder().decode(magic.toArray()) === 'hsqs';
    if (!hasImage || !GLib.find_program_in_path('unsquashfs'))
        return hasImage || isMarked ? {} : null;
    return lookInside(path, offset, within, cancellable).catch(e => {
        cancellable.set_error_if_cancelled();
        console.warn(`dockster: can't look into ${path}: ${e.message}`);
        return {}; // it can be started all the same
    });
}

async function lookInside(path, offset, within, cancellable) {
    const folder = await unpack(path, offset, ['*.desktop', '.DirIcon', '*.png', '*.svg'], within, cancellable);
    const names = (await filesIn(folder)).map(child => child.get_basename());
    const about = {};
    const entry = names.find(name => name.endsWith('.desktop'));
    const entryFile = entry && await follow(path, offset, folder, entry, within, cancellable);
    let icon = null;
    if (entryFile) {
        const keys = new GLib.KeyFile();
        keys.load_from_bytes(new GLib.Bytes(await readFile(entryFile)), GLib.KeyFileFlags.NONE);
        const read = (key, get = 'get_string') => {
            try {
                return get === 'get_string' ? keys.get_string(ENTRY, key) : keys.get_locale_string(ENTRY, key, null);
            } catch {
                return '';
            }
        };
        Object.assign(about, {
            name: read('Name', 'locale'),
            comment: read('Comment', 'locale'),
            categories: read('Categories'),
            windowClass: read('StartupWMClass'),
        });
        icon = read('Icon');
        try {
            about.args = GLib.shell_parse_argv(read('Exec'))[1].slice(1);
        } catch {} // it has none, or none that can be read
    }
    for (const name of [`${icon}.svg`, `${icon}.png`, '.DirIcon',
        ...names.filter(n => /\.(svg|png)$/.test(n))].filter(n => names.includes(n))) {
        const picture = await follow(path, offset, folder, name, within, cancellable);
        if (!picture || (await infoOf(picture, 'standard::size')).get_size() > MOST_BYTES)
            continue;
        const bytes = await readFile(picture), kind = kindOf(bytes);
        if (kind)
            return {...about, picture: {bytes, kind}};
    }
    return about;
}

/** Makes it an app of the user's; says its id. Called off while it is looked into, nothing is left of it. */
export async function addAppImage(file, cancellable) {
    const path = file.get_path();
    const slug = nameFrom(file.get_basename()).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app';
    const stem = `${PREFIX}${slug}-${GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, path, -1).slice(0, 8)}`;
    const within = Gio.File.new_for_path(GLib.dir_make_tmp('dockster-XXXXXX'));
    let about;
    try {
        about = await look(file, within, cancellable);
    } finally {
        await removeAll(within);
    }
    cancellable.set_error_if_cancelled();
    if (!about)
        throw new Error(_('This file isn’t an AppImage.'));
    let icon = UNKNOWN.find(name => new St.IconTheme().has_icon(name)) ?? UNKNOWN.at(-1);
    if (about.picture) {
        const picture = dataFile('appimages', `${stem}.${about.picture.kind}`);
        await writeFile(picture, about.picture.bytes);
        icon = picture.get_path();
    }
    // A file from the web can't be started until it is allowed to.
    const info = await file.query_info_async('unix::mode', Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, null);
    const mode = info.get_attribute_uint32('unix::mode');
    if (!(mode & 0o100))
        await setMode(file, mode & 0o7777 | 0o100);

    const words = [path, ...about.args?.length ? about.args : ['%U']]
        .map(word => /^%[a-zA-Z]$/.test(word) ? word : GLib.shell_quote(word).replaceAll('%', '%%'));
    const keys = new GLib.KeyFile();
    const values = {
        Type: 'Application',
        Name: about.name || nameFrom(file.get_basename()),
        Comment: about.comment,
        Exec: words.join(' '),
        Icon: icon,
        Categories: about.categories,
        StartupWMClass: about.windowClass,
        [MARK]: path,
    };
    for (const [key, value] of Object.entries(values)) {
        if (value)
            keys.set_string(ENTRY, key, value);
    }
    cancellable.set_error_if_cancelled(); // without this file, it is no app
    const id = `${stem}.desktop`, launcher = launchers().get_child(id);
    await makeFolder(launchers());
    await writeFile(launcher, new TextEncoder().encode(keys.to_data()[0]));
    return id;
}
