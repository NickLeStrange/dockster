// SPDX-License-Identifier: GPL-2.0-or-later
//
// The widgets' looks and the window effects: the same ones in the schema, the drawings and the settings window, and each can
// be drawn. gjs -m tests/looks-test.js
import Cairo from 'cairo';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const dir = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().get_child('dockster@nicklestrange.github.io').get_path();
const schemas = GLib.Dir.make_tmp('dockster-XXXXXX');
Gio.Subprocess.new(['glib-compile-schemas', '--targetdir', schemas, `${dir}/schemas`], 0).wait_check(null);
const source = Gio.SettingsSchemaSource.new_from_directory(schemas, Gio.SettingsSchemaSource.get_default(), false);
const settings = new Gio.Settings({settings_schema: source.lookup('org.gnome.shell.extensions.dockster', false), backend: Gio.memory_settings_backend_new()});
const {LOOKS} = await import(`file://${dir}/shared/looks.js`), {LOOK_NAMES} = await import(`file://${dir}/prefs/lookNames.js`);
const {drawLook, lookAspect} = await import(`file://${dir}/prefs/lookPictures.js`);
const {WINDOW_EFFECTS} = await import(`file://${dir}/dock/windowEffects.js`), {EFFECTS} = await import(`file://${dir}/dock/effects.js`);

let failed = 0;
const check = (name, wrong) => {
    failed += wrong.length > 0;
    print(wrong.length ? 'FAIL' : 'PASS', name, wrong.slice(0, 5).join('; '));
};
const choices = key => settings.settings_schema.get_key(key).get_range().recursiveUnpack()[1];
const same = (a, b) => [...a].sort().join() === [...b].sort().join();
const PLAIN = {'workspaces-look': ['dots', 'bars', 'numbers', 'names', 'screens', 'single']}; // made by the dock, not drawn
const keys = Object.keys(LOOKS), isLarge = key => key.startsWith('desktop-');

check('each look is in the schema, drawn, and named', keys.filter(key => !same(choices(key), Object.keys(LOOK_NAMES[key])) ||
    !same(choices(key), [...isLarge(key) ? ['same'] : PLAIN[key] ?? [], ...LOOKS[key].names])));
check('no two of a widget have the same name', keys.filter(key => new Set(Object.values(LOOK_NAMES[key])).size !== choices(key).length));
const howMany = key => key === 'desktop-meter-look' ? 41 : isLarge(key) ? 51 : 60;
check('sixty each; ten larger ones and the themes; forty larger meters', keys.filter(key => choices(key).length !== howMany(key)));

/** How large the file with a look's picture is: next to nothing, if it is empty. */
function drawn(key, name) {
    const height = 96, width = Math.round(height * lookAspect(settings, key, name)), surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, width, height);
    const cr = new Cairo.Context(surface);
    drawLook(cr, width, height, settings, key, name);
    cr.$dispose();
    surface.flush();
    const path = `${schemas}/look.png`;
    surface.writeToPNG(path);
    return Gio.File.new_for_path(path).query_info('standard::size', 0, null).get_size();
}
const wrong = [];
for (const key of keys) {
    for (const name of choices(key)) {
        try {
            if (drawn(key, name) < 350)
                wrong.push(`${key} ${name}: nothing to see`);
        } catch (e) {
            wrong.push(`${key} ${name}: ${e.message}`);
        }
    }
}
check('each is drawn', wrong);

const without = keys => keys.filter(key => key !== 'gnome');
check('the window effects are those of the schema', [['open-effect', WINDOW_EFFECTS], ['close-effect', WINDOW_EFFECTS], ['minimize-effect', EFFECTS]]
    .filter(([key, effects]) => !same(without(choices(key)), Object.keys(effects))).map(([key]) => key));
const rect = {x: 100, y: 80, width: 640, height: 420}, jumps = [];
const extent = pieces => [Math.min(...pieces.map(q => q.x1)), Math.min(...pieces.map(q => q.y1)), Math.max(...pieces.map(q => q.x2)), Math.max(...pieces.map(q => q.y2))];
for (const [id, effect] of Object.entries(WINDOW_EFFECTS)) {
    for (const [turn, scale] of [[1, 1], [-1, 0.5], [1, 2]]) {
        const at = p => effect.at(p, {rect, turn, scale}), start = at(0).filter(q => q.alpha > 0.01);
        if (start.some(q => q.shape || q.angle || q.alpha < 0.99) || extent(start).some((v, i) => Math.abs(v - [100, 80, 740, 500][i]) > 1))
            jumps.push(`${id} doesn't start as the window`);
        if (at(1).some(q => q.alpha > 0.01 && q.x2 - q.x1 > 0.05 && q.y2 - q.y1 > 0.05))
            jumps.push(`${id} leaves something`);
        for (let p = 0; p <= 1; p += 0.01) {
            const pieces = at(p);
            if (pieces.length > 6000 || !pieces.every(q => ['x1', 'y1', 'x2', 'y2', 'alpha'].every(k => Number.isFinite(q[k])) && q.x2 >= q.x1 - 1e-6 && q.y2 >= q.y1 - 1e-6)) {
                jumps.push(`${id}: ${pieces.length} pieces, or bad numbers, at ${p}`);
                break;
            }
        }
    }
}
check('each begins as the window is, and ends with nothing', jumps);
Gio.Subprocess.new(['rm', '-r', schemas], 0).wait(null);
System.exit(failed ? 1 : 0);
