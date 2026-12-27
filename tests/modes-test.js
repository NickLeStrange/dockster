// SPDX-License-Identifier: GPL-2.0-or-later
//
// How long window previews and stacks wait, and that who comes from version 1.6 keeps the time (modes.js). gjs -m tests/modes-test.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const dir = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_child('dockster@nicklestrange.github.io').get_path();
const {DOCK_DEFAULTS, splitDelays} = await import(`file://${dir}/shared/modes.js`);
const schemas = GLib.Dir.make_tmp('dockster-XXXXXX');
Gio.Subprocess.new(['glib-compile-schemas', '--targetdir', schemas, `${dir}/schemas`], 0).wait_check(null);
const source = Gio.SettingsSchemaSource.new_from_directory(schemas, Gio.SettingsSchemaSource.get_default(), false);
const settings = new Gio.Settings({settings_schema: source.lookup('org.gnome.shell.extensions.dockster', false), backend: Gio.memory_settings_backend_new()});

let failed = 0;
const test = (name, ok) => {
    failed += !ok;
    print(ok ? 'PASS' : 'FAIL', name);
};
const start = values => {
    settings.settings_schema.list_keys().forEach(key => settings.reset(key));
    Object.entries(values).forEach(([key, value]) => settings.set_value(key, value));
    splitDelays(settings);
};
const waits = () => settings.get_int('preview-delay');

start({});
test('nothing chosen: as it comes', waits() === 900 && !settings.get_user_value('preview-delay'));
test('a dock and a taskbar wait equally long', Number(DOCK_DEFAULTS['preview-delay']) === waits() && !('stack-spread-delay' in DOCK_DEFAULTS));
test('and windows go away alike', DOCK_DEFAULTS['minimize-effect'] === settings.get_default_value('minimize-effect').print(false));
test('a stack spreads out a tenth of a second later', settings.get_int('stack-spread-delay') === 100);
start({'hover-delay': new GLib.Variant('i', 300)});
test('the time chosen goes for the previews too', waits() === 300);
settings.set_int('hover-delay', 1200);
splitDelays(settings);
test('only once', waits() === 300);
start({'other-mode': new GLib.Variant('a{sv}', {'hover-delay': new GLib.Variant('i', 350)})});
test('and in the dock or taskbar that is not in use', settings.get_value('other-mode').deepUnpack()['preview-delay']?.deepUnpack() === 350);
Gio.Subprocess.new(['rm', '-r', schemas], 0).wait(null);
System.exit(failed ? 1 : 0);
