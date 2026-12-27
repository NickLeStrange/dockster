// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dockster's own settings window (window/window.js). It is a program of its own (dock/docks.js starts it), as the
// desktop itself can't have such windows. Started again, it shows the window there is.
//   gjs -m settings.js GNOME'S-VERSION [page]

import Adw from 'gi://Adw?version=1';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import 'gi://Gtk?version=4.0';
import System from 'system';

import {SettingsWindow} from '../window/window.js';

const APP_ID = 'io.github.nicklestrange.dockster.Settings'; // also in dock/docks.js
const SCHEMA = 'org.gnome.shell.extensions.dockster';

const folder = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent(), path = folder.get_path();
const [, text] = folder.get_child('metadata.json').load_contents(null);
const metadata = JSON.parse(new TextDecoder().decode(text));

function settings() {
    const source = Gio.SettingsSchemaSource.new_from_directory(`${path}/schemas`,
        Gio.SettingsSchemaSource.get_default(), false);
    return new Gio.Settings({settings_schema: source.lookup(SCHEMA, false)});
}

GLib.set_prgname(APP_ID);
const app = new Adw.Application({application_id: APP_ID, flags: Gio.ApplicationFlags.HANDLES_COMMAND_LINE});
app.connect('command-line', (_app, line) => {
    const [, shellVersion, page] = line.get_arguments();
    let window = app.get_active_window();
    while (window?.transient_for)
        window = window.transient_for;
    if (window) {
        if (page)
            window.turnTo(page);
        window.present();
        return 0;
    }
    window = new SettingsWindow(app, {metadata, path}, settings, shellVersion);
    app.hold();
    window.fill(page).then(() => window.present()).catch(e => {
        console.error(e);
        window.destroy();
    }).finally(() => app.release());
    return 0;
});
app.runAsync([APP_ID, ...System.programArgs]);
