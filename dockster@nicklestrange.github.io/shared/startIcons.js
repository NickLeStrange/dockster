// SPDX-License-Identifier: GPL-2.0-or-later
//
// The start menu's icon, as the `start-menu-icon` setting has it: '' for GNOME's own, 'system' for the logo of this
// PC's system, 'logo:…' for one of logos/, or the address of an image. logos/ isn't in every package of Dockster.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const LOGO = 'logo:';
const folder = () => Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_child('logos');

/** [[value for the setting, name]] of the logos there are, by name. */
export function logos() {
    try {
        const names = JSON.parse(new TextDecoder().decode(folder().get_child('names.json').load_contents(null)[1]));
        return Object.entries(names).map(([id, name]) => [`${LOGO}${id}`, name])
            .sort((a, b) => a[1].localeCompare(b[1]));
    } catch {
        return [];
    }
}

export const systemIcon = () =>
    Gio.ThemedIcon.new_from_names([GLib.get_os_info('LOGO'), 'distributor-logo', 'start-here',
        'start-here-symbolic'].filter(Boolean));

/** A Gio.Icon, or null: GNOME's own, also when the image is gone. pictureAt: as for ownIcon (perApp.js) */
export function startIcon(settings, pictureAt) {
    const value = settings.get_string('start-menu-icon');
    if (!value)
        return null;
    if (value === 'system')
        return systemIcon();
    if (!value.startsWith(LOGO))
        return pictureAt(value);
    const file = folder().get_child(`${value.slice(LOGO.length)}.svg`);
    return file.query_exists(null) ? new Gio.FileIcon({file}) : null;
}
