// SPDX-License-Identifier: GPL-2.0-or-later
//
// Icons that are on the dock but not shown (the `hidden-icons` setting, by their key): with a hotkey, or in an app's menu.
// They come out, faded, while the dock's number keys show (dockKeys.js), to be brought back.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {undoable} from './contents.js';

const KEY = 'hidden-icons';

export const isHidden = (settings, key) => settings.get_strv(KEY).includes(key);

/** Hides it, or shows it again. quiet: without a word */
export function toggleHidden(settings, key, name, {quiet = false} = {}) {
    if (settings.get_boolean('locked')) {
        Main.notify('The dock is locked', 'Unlock it to hide or show icons: right-click an empty part of the dock.');
        return;
    }
    const hidden = settings.get_strv(KEY), was = hidden.includes(key);
    const change = () => settings.set_strv(KEY, was ? hidden.filter(k => k !== key) : [...hidden, key]);
    if (quiet)
        change();
    else
        undoable(settings, key, was ? `${name} is back on the dock` : `${name} is hidden from the dock`, change);
}
