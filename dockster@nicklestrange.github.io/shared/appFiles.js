// SPDX-License-Identifier: GPL-2.0-or-later
//
// The style sheets for apps in the user's home folder (~/.config/gtk-4.0/gtk.css and the same for 3.0), which apps read
// as they start, and leave for Flatpak apps to read them. A sheet of the user's own is never touched: ours begins with
// a line that says so. Without these files apps look as GNOME has them.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const MARK = '/* Made by Dockster for its super theme. It goes when that does. To keep this file, take this line out. */';
const FOLDERS = ['gtk-4.0', 'gtk-3.0'];
const [GROUP, KEY] = ['Context', 'filesystems']; // in Flatpak's file of what apps may do
const LEAVE = FOLDERS.map(folder => `xdg-config/${folder}/gtk.css`); // only the sheets: beside them are bookmarks

const fileOf = folder => GLib.build_filenamev([GLib.get_user_config_dir(), folder, 'gtk.css']);

/** 'none', 'ours' or 'own': the user's, or anything that can't be read */
function kindOf(folder) {
    const file = Gio.File.new_for_path(fileOf(folder));
    const type = file.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
    if (type === Gio.FileType.UNKNOWN)
        return 'none';
    if (type !== Gio.FileType.REGULAR)
        return 'own';
    try {
        return new TextDecoder().decode(file.load_contents(null)[1]).startsWith(MARK) ? 'ours' : 'own';
    } catch {
        return 'own';
    }
}

/** Whether the user has style sheets of their own for apps, so that those stay as they are. */
export const hasOwnSheets = () => FOLDERS.some(folder => kindOf(folder) === 'own');

const read = folder => new TextDecoder().decode(GLib.file_get_contents(fileOf(folder))[1]);

/** The sheet of ours for GTK 4 that is there now, or null */
export const sheetNow = () => kindOf(FOLDERS[0]) === 'ours' ? read(FOLDERS[0]) : null;

/** changed() is called whenever that may be another, as long as what this returns is kept. */
export function followSheet(changed) {
    const monitor = Gio.File.new_for_path(fileOf(FOLDERS[0])).monitor_file(Gio.FileMonitorFlags.WATCH_MOVES, null);
    monitor.connect('changed', changed);
    return monitor;
}

/** What is there of ours for GTK 3, or null */
export const olderSheetNow = () => kindOf(FOLDERS[1]) === 'ours' ? read(FOLDERS[1]) : null;

/** sheets: {folder: its text}, as of appColours.js */
export function putSheets(sheets) {
    for (const folder of FOLDERS) {
        if (kindOf(folder) === 'own')
            continue;
        const path = fileOf(folder), text = `${MARK}\n${sheets[folder]}`;
        GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o700);
        GLib.file_set_contents(path, text);
    }
}

function removeSheets() {
    for (const folder of FOLDERS) {
        if (kindOf(folder) === 'ours')
            Gio.File.new_for_path(fileOf(folder)).delete(null);
    }
}

// ---- Flatpak ----

const leaveFile = () => GLib.build_filenamev([GLib.get_user_data_dir(), 'flatpak', 'overrides', 'global']);

/** change(what apps may read) says what they may from now on. */
function changeLeave(change) {
    const path = leaveFile(), all = new GLib.KeyFile();
    const isThere = GLib.file_test(path, GLib.FileTest.EXISTS);
    if (isThere)
        all.load_from_file(path, GLib.KeyFileFlags.KEEP_COMMENTS); // (throws: then it stays as it is)
    let old = [];
    try {
        old = all.get_string_list(GROUP, KEY);
    } catch {} // nothing about files in it
    const now = change(old);
    if (now.length === old.length)
        return;
    if (now.length) {
        all.set_string_list(GROUP, KEY, now);
    } else {
        all.remove_key(GROUP, KEY);
        if (!all.get_keys(GROUP)[0].length)
            all.remove_group(GROUP);
    }
    if (!now.length && !all.get_groups()[0].length) {
        Gio.File.new_for_path(path).delete(null);
        return;
    }
    GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
    all.save_to_file(path);
}

const pathOf = entry => entry.replace(/^!/, '').replace(/:(ro|rw|create)$/, '');

/** Lets Flatpak apps read the sheets. What the user has said about them themself stays, also a no. */
export function giveLeave() {
    changeLeave(old => [...old, ...LEAVE.filter(path => !old.some(entry => pathOf(entry) === path)).map(path => `${path}:ro`)]);
}

export function takeLeave() {
    changeLeave(old => old.filter(entry => !LEAVE.some(path => entry === `${path}:ro`)));
}

/** Apps as GNOME has them, whatever there was of ours. */
export function restoreApps() {
    for (const undo of [removeSheets, takeLeave]) {
        try {
            undo();
        } catch (e) {
            console.warn(`dockster: apps couldn't get GNOME's look back: ${e.message}`);
        }
    }
}
