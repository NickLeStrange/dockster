// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the user has chosen for single apps: their icon (`app-icons`) and the options they start with (`app-arguments`),
// by the app's id.

import GLib from 'gi://GLib';

export const ICONS = 'app-icons';
export const OPTIONS = 'app-arguments';

export const chosenFor = (settings, key) => settings.get_value(key).deepUnpack();

/** value: a text; empty: nothing special */
export function choose(settings, key, id, value) {
    const {[id]: _old, ...rest} = chosenFor(settings, key);
    settings.set_value(key, new GLib.Variant('a{ss}', value ? {...rest, [id]: value} : rest));
}

/**
 * The user's own image for the app (a Gio.Icon), or null: there is none, or it is gone.
 * pictureAt(uri): looks whether it is there; the dock and the settings window each do that their own way
 */
export const ownIcon = (settings, id, pictureAt) => pictureAt(chosenFor(settings, ICONS)[id]);

/** The words of a command line; throws if a quotation mark is missing. */
export const splitOptions = text => text.trim() ? GLib.shell_parse_argv(text)[1] : [];
