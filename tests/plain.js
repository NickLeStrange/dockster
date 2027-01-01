// SPDX-License-Identifier: GPL-2.0-or-later
//
// Prints a schema override that makes Dockster start as a plain dock, also after reset(), for the tests, but for "fresh", and
// the recordings: gjs -m tests/plain.js > FOLDER/plain.gschema.override. Only the previews come sooner, to
// wait less, and windows go into a black hole, whose drawing check-run.py knows.
import Gio from 'gi://Gio';

const root = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_path();
const {DOCK_DEFAULTS} = await import(`file://${root}/dockster@nicklestrange.github.io/shared/modes.js`);
print('[org.gnome.shell.extensions.dockster]');
for (const [key, value] of Object.entries({...DOCK_DEFAULTS, 'preview-delay': '350', 'minimize-effect': "'black-hole'", taskbar: 'false', 'super-brings': 'false', 'taskbar-tiles': 'true', 'taskbar-places': '[]'}))
    print(`${key}=${value}`);
