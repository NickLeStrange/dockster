// SPDX-License-Identifier: GPL-2.0-or-later
//
// Browsers only tell their open tabs to assistive tools such as screen readers, and only when GNOME says those are in
// use as the browser starts. So listing tabs (dock/browserTabs.js) needs that turned on. It is a setting of the whole
// desktop: only the user's own click changes it, and turning the feature off puts it back as it was.

import Gio from 'gi://Gio';

const KEY = 'toolkit-accessibility';

export function setBrowserTabs(settings, on) {
    const desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    if (on && !desktop.get_boolean(KEY)) {
        settings.set_boolean('accessibility-was-off', true);
        desktop.set_boolean(KEY, true);
    } else if (!on && settings.get_boolean('accessibility-was-off')) {
        settings.reset('accessibility-was-off');
        desktop.set_boolean(KEY, false);
    }
    settings.set_boolean('browser-tabs', on);
}
