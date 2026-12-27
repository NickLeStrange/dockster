// SPDX-License-Identifier: GPL-2.0-or-later
//
// Browsers only tell what is in their windows to assistive tools such as screen readers, and only when GNOME says those
// are in use as the browser starts. Listing tabs (dock/browserTabs.js) and asking for a video (dock/browserVideo.js)
// need that. It is a setting of the whole desktop: only the user's own click changes it, and once nothing needs it any
// more it is put back as it was.

import Gio from 'gi://Gio';

const KEY = 'toolkit-accessibility';
const USERS = ['browser-tabs', 'pip-from-browser'];

export const desktopInterface = () => new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
export const isAccessible = desktop => desktop.get_boolean(KEY);
/** Whether the user has switched this on; not whether it came so. */
const wants = (settings, key) => settings.get_user_value(key)?.get_boolean() ?? false;

/** Switches one of the USERS, together with what it needs. */
export function setBrowserAccess(settings, key, on) {
    const desktop = desktopInterface();
    settings.set_boolean(key, on);
    if (on && !isAccessible(desktop)) {
        settings.set_boolean('accessibility-was-off', true);
        desktop.set_boolean(KEY, true);
    } else if (!USERS.some(user => wants(settings, user)) && settings.get_boolean('accessibility-was-off')) {
        settings.reset('accessibility-was-off');
        desktop.set_boolean(KEY, false);
    }
}

/** For when all settings change: none of them needs it. */
export function endBrowserAccess(settings) {
    for (const key of USERS)
        setBrowserAccess(settings, key, false);
}

/** Those that were on in settings kept as text (backup.js). */
export function restoreBrowserAccess(settings, kept) {
    // on before off, or what they need goes off between
    for (const key of USERS.toSorted(key => kept[key] === 'true' ? -1 : 1)) {
        setBrowserAccess(settings, key, kept[key] === 'true');
        if (!(key in kept))
            settings.reset(key);
    }
}

export const isBrowserAccess = key => USERS.includes(key);
