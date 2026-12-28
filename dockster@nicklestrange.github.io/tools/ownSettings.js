// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dockster's folder and its settings, for the programs with a window: these run outside GNOME Shell, which would
// otherwise find them.

import Gio from 'gi://Gio';

const SCHEMA = 'org.gnome.shell.extensions.dockster';

export const folder = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent();

export function ownSettings() {
    const source = Gio.SettingsSchemaSource.new_from_directory(`${folder.get_path()}/schemas`,
        Gio.SettingsSchemaSource.get_default(), false);
    return new Gio.Settings({settings_schema: source.lookup(SCHEMA, false)});
}
