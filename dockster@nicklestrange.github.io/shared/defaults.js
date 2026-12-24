// SPDX-License-Identifier: GPL-2.0-or-later
//
// Everything back to how the dock came.

import {setBrowserTabs} from './accessibility.js';

const KEPT = ['start-known-apps', 'backup-folder', 'backup-when', 'backup-offered', 'data-restored'];
const FOLDER_KEYS = ['folders', 'app-groups', 'dock-order', 'taskbar-order', 'taskbar-places', 'dock-fly-out', 'item-places', 'desktop-items',
    'desktop-groups'];

/** Pinned apps are GNOME's own, so they stay. */
export function restoreDefaults(settings, {keepFolders}) {
    if (settings.get_boolean('browser-tabs'))
        setBrowserTabs(settings, false);
    for (const key of settings.settings_schema.list_keys()) {
        if (!KEPT.includes(key) && (!keepFolders || !FOLDER_KEYS.includes(key)))
            settings.reset(key);
    }
}
