// SPDX-License-Identifier: GPL-2.0-or-later
//
// Everything back to how the dock came.

import {endBrowserAccess} from './accessibility.js';
import {UPDATE_KEYS} from './updateKeys.js';

const KEPT = [...UPDATE_KEYS, 'start-known-apps', 'backup-folder', 'backup-when', 'backup-offered', 'data-restored'];
const FOLDER_KEYS = ['folders', 'app-groups', 'own-separators', 'dock-order', 'taskbar-order', 'taskbar-places', 'dock-fly-out',
    'item-places', 'desktop-items',
    'desktop-groups'];

/** Pinned apps are GNOME's own, so they stay. */
export function restoreDefaults(settings, {keepFolders}) {
    endBrowserAccess(settings);
    for (const key of settings.settings_schema.list_keys()) {
        if (!KEPT.includes(key) && (!keepFolders || !FOLDER_KEYS.includes(key)))
            settings.reset(key);
    }
}
