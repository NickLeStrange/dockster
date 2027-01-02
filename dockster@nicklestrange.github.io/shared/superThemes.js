// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which super themes there are: Dockster's own, and those of the user in a folder of theirs. One is an XML file there,
// or a folder with theme.xml and its pictures.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {picturesOf, SuperTheme} from './superTheme.js';
import {readXml} from './superXml.js';

const IN_FOLDER = 'theme.xml';
const ESCAPED = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'};
const ownFolder = () => Gio.File.new_for_uri(import.meta.url).resolve_relative_path('../../super-themes');

export const userFolder = () => Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'dockster',
    'super-themes']));

/** name: without .xml, or of its folder; the user's own goes before one of the same name that comes with Dockster. */
export function themeFile(name) {
    return [userFolder(), ownFolder()]
        .flatMap(folder => [folder.get_child(`${name}.xml`), folder.get_child(name).get_child(IN_FOLDER)])
        .find(file => file.query_exists(null)) ?? null;
}

/** Whether it comes with Dockster: then it only changes with that, by an update. */
export const isBuiltIn = file => file.has_prefix(ownFolder());

/** {theme, path}; throws what is wrong with it */
export function readTheme(name) {
    const file = themeFile(name), text = new TextDecoder().decode(file.load_contents(null)[1]);
    return {theme: new SuperTheme(text, file.get_parent().get_path()), path: file.get_path()};
}

/** What a theme calls itself, or the name of its file. */
export function themeTitle(name) {
    try {
        const text = new TextDecoder().decode(themeFile(name).load_contents(null)[1]);
        return readXml(text).get('name') || name;
    } catch {
        return name;
    }
}

/** A copy of a theme with its pictures in a folder of the user's, to change: its name. */
export function copyTheme(name) {
    const taken = themeNames(), from = themeFile(name);
    let copy = `my-${name.replace(/^my-/, '').replace(/-\d+$/, '')}`;
    for (let i = 2, first = copy; taken.includes(copy); i++)
        copy = `${first}-${i}`;
    const folder = userFolder().get_child(copy), text = new TextDecoder().decode(from.load_contents(null)[1]);
    GLib.mkdir_with_parents(folder.get_path(), 0o755);
    for (const picture of picturesOf(text)) {
        const to = folder.resolve_relative_path(picture);
        GLib.mkdir_with_parents(to.get_parent().get_path(), 0o755);
        try {
            from.get_parent().resolve_relative_path(picture).copy(to, Gio.FileCopyFlags.NONE, null, null);
        } catch {} // it isn't there: the theme says so
    }
    const title = `My ${themeTitle(name).replace(/^My /, '')}`.replace(/[&<>"]/g, letter => ESCAPED[letter]);
    GLib.file_set_contents(folder.get_child(IN_FOLDER).get_path(),
        text.replace(/(<supertheme[^>]*?\sname\s*=\s*)(["']).*?\2/, (_all, before) => `${before}"${title}"`));
    return copy;
}

/** Their names, in order. */
export function themeNames() {
    const names = new Set();
    for (const folder of [ownFolder(), userFolder()]) {
        try {
            const files = folder.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
            for (let info = files.next_file(null); info; info = files.next_file(null)) {
                if (info.get_name().endsWith('.xml'))
                    names.add(info.get_name().slice(0, -4));
                else if (folder.get_child(info.get_name()).get_child(IN_FOLDER).query_exists(null))
                    names.add(info.get_name());
            }
        } catch {} // there is no such folder yet
    }
    return [...names].sort((a, b) => a.localeCompare(b));
}
