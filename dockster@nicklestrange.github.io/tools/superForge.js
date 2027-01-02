#!@GJS@ -m
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Makes the pictures of a super theme, so that GNOME Shell only has to show them. Run by dock/superPictures.js:
//   gjs -m superForge.js THEME JOBS [tidy]
// JOBS: a list, as JSON, of {folder, element: which of the theme's things, w, h, l, r, m, scale, layout}.
// Each folder gets the pictures and look.json, that last: what is there is whole. A line on stdout says each is done.
// tidy: themes that weren't used for long lose theirs.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {Painter} from './superPainter.js';
import {writePng} from '../shared/pngFile.js';
import {readLook} from '../shared/superLookFile.js';
import {SuperTheme} from '../shared/superTheme.js';

const PROGRAM = new Gio.Credentials().get_unix_pid(); // several may be at the same one
const KEPT = 12; // themes with pictures: each change to one makes another

function remove(file) {
    if (file.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === Gio.FileType.DIRECTORY) {
        for (const info of file.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null))
            remove(file.get_child(info.get_name()));
    }
    file.delete(null);
}

function removeAll(folder) {
    try {
        remove(folder);
    } catch {} // it isn't there; or another program is at it as well
}

/** Of the themes in this folder, those used longest ago go, but not the one that is made now. */
function tidy(now) {
    const folder = now.get_parent();
    const all = [], files = folder.enumerate_children('standard::name,standard::type,time::modified',
        Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
    for (const info of files) {
        if (info.get_file_type() === Gio.FileType.DIRECTORY && /^[0-9a-f]{64}$/.test(info.get_name()))
            all.push([info.get_modification_date_time().to_unix(), folder.get_child(info.get_name())]);
    }
    all.sort(([a], [b]) => b - a).slice(KEPT).filter(([, old]) => !old.equal(now)).forEach(([, old]) => removeAll(old));
    // What a program that was ended left behind
    const hourAgo = GLib.DateTime.new_now_utc().to_unix() - 3600;
    try {
        for (const info of now.enumerate_children('standard::name,time::modified', Gio.FileQueryInfoFlags.NONE, null)) {
            if (info.get_name().endsWith('.part') && info.get_modification_date_time().to_unix() < hourAgo)
                removeAll(now.get_child(info.get_name()));
        }
    } catch {} // another program has cleared it away meanwhile
}

const read = path => new TextDecoder().decode(GLib.file_get_contents(path)[1]);

function isWhole(folder) {
    try {
        return Boolean(readLook(folder));
    } catch {
        return false;
    }
}

/** One thing in one size, into its folder. */
function draw(theme, {folder, element, ...size}) {
    if (isWhole(folder)) // another has made it meanwhile
        return;
    removeAll(Gio.File.new_for_path(folder)); // left by a crash, or changed since
    const part = `${folder}.${PROGRAM}.part`;
    GLib.mkdir_with_parents(part, 0o700);
    let count = 0;
    const {layers, bleed} = new Painter(theme, theme.thing(element), size, surface => {
        const name = `${count++}.png`;
        writePng(surface, GLib.build_filenamev([part, name]));
        surface.finish();
        return name;
    });
    GLib.file_set_contents(GLib.build_filenamev([part, 'look.json']), JSON.stringify({bleed: bleed * size.scale, layers}));
    try {
        Gio.File.new_for_path(part).move(Gio.File.new_for_path(folder), Gio.FileCopyFlags.NONE, null, null);
    } catch (e) {
        removeAll(Gio.File.new_for_path(part));
        if (!isWhole(folder))
            throw e;
    }
}

const [themePath, list, tidies] = ARGV;
let failed = false;
const attempt = work => {
    try {
        return work();
    } catch (e) {
        printerr(e.message);
        failed = true;
        return null;
    }
};
const jobs = JSON.parse(list), theme = attempt(() => new SuperTheme(read(themePath), GLib.path_get_dirname(themePath)));
if (theme) {
    jobs.forEach(job => attempt(() => { // (one that is wrong doesn't keep the others)
        draw(theme, job);
        print(job.folder);
    }));
}
if (jobs.length && tidies)
    attempt(() => tidy(Gio.File.new_for_path(jobs[0].folder).get_parent()));
System.exit(failed ? 1 : 0);
