// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the user has chosen for single apps: their icon (`app-icons`) and the options they start with (`app-arguments`),
// by the app's id.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const ICONS = 'app-icons';
export const OPTIONS = 'app-arguments';

export const chosenFor = (settings, key) => settings.get_value(key).deepUnpack();

/** value: a text; empty: nothing special */
export function choose(settings, key, id, value) {
    const {[id]: _old, ...rest} = chosenFor(settings, key);
    settings.set_value(key, new GLib.Variant('a{ss}', value ? {...rest, [id]: value} : rest));
}

/** The user's own image for the app (a Gio.Icon), or null: there is none, or it is gone. */
export function ownIcon(settings, id) {
    const uri = chosenFor(settings, ICONS)[id];
    const file = uri ? Gio.File.new_for_uri(uri) : null;
    return file?.query_exists(null) ? new Gio.FileIcon({file}) : null;
}

/** The words of a command line; throws if a quotation mark is missing. */
export const splitOptions = text => text.trim() ? GLib.shell_parse_argv(text)[1] : [];
