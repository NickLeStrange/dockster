// SPDX-License-Identifier: GPL-2.0-or-later
//
// The user's own looks: made, kept, given away, opened again, drawn, and refused if something is wrong. gjs -m tests/own-looks-test.js [OUTDIR]
import Cairo from 'cairo';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const temporary = GLib.Dir.make_tmp('dockster-XXXXXX');
GLib.setenv('XDG_DATA_HOME', `${temporary}/data`, true); // before anything asks where data goes
const root = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent(), dir = root.get_child('dockster@nicklestrange.github.io').get_path();
Gio.Subprocess.new(['glib-compile-schemas', '--targetdir', temporary, `${dir}/schemas`], 0).wait_check(null);
const source = Gio.SettingsSchemaSource.new_from_directory(temporary, Gio.SettingsSchemaSource.get_default(), false);
const settings = new Gio.Settings({settings_schema: source.lookup('org.gnome.shell.extensions.dockster', false), backend: Gio.memory_settings_backend_new()});
const own = await import(`file://${dir}/shared/ownLooks.js`), files = await import(`file://${dir}/prefs/lookFiles.js`);
const {lookOf, startOf} = await import(`file://${dir}/prefs/lookRecipe.js`), {makePicture} = await import(`file://${dir}/prefs/ownPictures.js`);
const {drawLook, lookAspect, sampleData} = await import(`file://${dir}/shared/lookPictures.js`), {isAnimated} = await import(`file://${dir}/shared/moving.js`);

let failed = 0;
function check(what, ok) {
    print(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
    failed += ok ? 0 : 1;
}
async function fails(what, run, part) {
    let problem = '';
    try {
        await run();
    } catch (e) {
        problem = e.message;
    }
    check(`${what}: ${problem || 'nothing'}`, problem.includes(part));
}
function drawn(key, name, time = 0, data = null) {
    const h = 96, w = Math.ceil(h * lookAspect(settings, key, name)), surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, w, h), cr = new Cairo.Context(surface);
    drawLook(cr, w, h, settings, key, name, time, data);
    cr.$dispose();
    const file = `${ARGV[0] ?? temporary}/${key}-${name.replace(/\W/g, '-').slice(0, 12)}-${time}.png`;
    surface.writeToPNG(file);
    const pixels = GdkPixbuf.Pixbuf.new_from_file(file).get_pixels();
    return {marked: pixels.some((value, i) => i % 4 === 3 && value > 0), sum: GLib.compute_checksum_for_data(GLib.ChecksumType.SHA256, pixels)};
}
function square(name, [r, g, b], size = 64) {
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, size, size), cr = new Cairo.Context(surface);
    cr.setSourceRGB(r, g, b);
    cr.arc(size / 2, size / 2, size / 2.5, 0, 7);
    cr.fill();
    cr.$dispose();
    surface.writeToPNG(`${temporary}/${name}.png`);
    return Gio.File.new_for_path(`${temporary}/${name}.png`);
}

const [red, green, blue] = [square('red', [1, 0, 0]), square('green', [0, 1, 0]), square('blue', [0, 0, 1])];
const KEYS = Object.values(own.WIDGET_KINDS).flatMap(({keys}) => keys), made = {};
for (const key of KEYS) {
    const id = files.newId(), recipe = {...startOf(key), name: `Mine for ${key}`, background: '#203040'};
    recipe.pictures.main = {move: 'none', ...makePicture([red], own.lookFolder(id), 'picture-0.png')};
    await files.saveLook(id, lookOf(recipe));
    made[key] = id;
    settings.set_string(key, settings.get_default_value(key).unpack());
    own.chooseOwn(settings, key, id);
    const name = own.lookName(settings, key);
    check(`${key}: chosen and drawn, still`, name === own.ownName(id) && !isAnimated(settings, key) &&
        sampleData(settings, key).every(data => drawn(key, name, 0, data).marked));
}
check('all widgets have one', Object.keys(own.chosenOwn(settings)).length === KEYS.length);

own.chooseOwn(settings, 'digital-clock-look', null);
const written = {name: 'Time', widget: 'clock', parts: [{text: '{time}'}]};
await files.saveLook('time', written);
check('the time as a text', drawn('digital-clock-look', 'own:time', 0, {hours: '10', minutes: '24', half: ''}).marked);

const id = files.newId(), folder = own.lookFolder(id), moving = {...startOf('notifications-look'), name: 'Ringer / mine'};
moving.pictures.main = {move: 'none', ...makePicture([red, green, blue], folder, 'picture-0.png')};
moving.pictures.waiting = {move: 'shake', ...makePicture([green], folder, 'picture-1.png')};
check('three pictures become the frames of one', moving.pictures.main.frames === 3 && moving.pictures.main.seconds === 0.3);
await files.saveLook(id, lookOf(moving));
own.chooseOwn(settings, 'notifications-look', id);
const name = own.ownName(id), quiet = {waiting: false, quiet: false}, waiting = {waiting: true, quiet: false};
check('it moves', isAnimated(settings, 'notifications-look'));
check('its frames follow each other, and begin again', drawn('notifications-look', name, 0.05, quiet).sum !== drawn('notifications-look', name, 0.15, quiet).sum &&
    drawn('notifications-look', name, 0.05, quiet).sum === drawn('notifications-look', name, 0.35, quiet).sum);
check('it shows another picture while notifications wait', drawn('notifications-look', name, 0, quiet).sum !== drawn('notifications-look', name, 0, waiting).sum);

const shelf = Gio.File.new_for_path(`${temporary}/shelf`);
shelf.make_directory(null);
const given = files.exportLook(id, shelf), again = files.exportLook(id, shelf);
check('a copy to give away, twice', given.get_basename() === 'Ringer - mine' && again.get_basename() === 'Ringer - mine 2');
const opened = await files.importLook(given, 'notifications-look');
check('it opens again, the same', drawn('notifications-look', own.ownName(opened), 0.15, quiet).sum === drawn('notifications-look', name, 0.15, quiet).sum);
check('both are offered', files.ownNames('notifications-look').length === 3);

const write = told => given.get_child('look.json').replace_contents(new TextEncoder().encode(typeof told === 'string' ? told : JSON.stringify(told)), null, false, 0, null);
const TRIES = [
    ['not JSON', '{', 'can’t be read'], ['nothing in it', {}, 'which widget'], ['no parts', {widget: 'clock'}, '1 to'],
    ['another widget', {widget: 'clock', parts: [{text: '{time}'}]}, 'another widget'], ['an unknown field', {widget: 'notifications', parts: [{text: '{time}'}]}, '{time}'],
    ['an unknown state', {widget: 'notifications', parts: [{box: true, when: 'raining'}]}, 'raining'], ['a missing picture', {widget: 'notifications', parts: [{picture: 'no.png'}]}, 'no.png'],
    ['a picture outside the folder', {widget: 'notifications', parts: [{picture: '../../red.png'}]}, 'red.png'],
    ['a number that is too large', {widget: 'notifications', width: 1e9, parts: [{box: true}]}, '1000000000'], ['an unknown part', {widget: 'notifications', parts: [{script: 'x'}]}, 'it needs'],
    ['not even a part', {widget: 'notifications', parts: [null]}, 'it needs'], ['an unknown widget', {widget: 'constructor', parts: [{box: true}]}, 'constructor'],
    ['a field every object has', {widget: 'notifications', parts: [{text: '{constructor}'}]}, 'constructor'],
];
const count = () => [...own.lookFolder('x').get_parent().enumerate_children('standard::name', 0, null)].length, before = count();
for (const [what, told, part] of TRIES) {
    write(told);
    await fails(`refused, ${what}`, () => files.importLook(given, 'notifications-look'), part);
}
check('nothing is left of those', count() === before);
await fails('a picture that is none', () => makePicture([given.get_child('look.json')], folder, 'x.png'), 'can’t be opened');

files.removeLook(settings, id);
check('removed: gone, and the widget has the look of before', !own.lookFolder(id).query_exists(null) &&
    own.lookName(settings, 'notifications-look') === settings.get_string('notifications-look'));
check('a name that isn’t an id loads nothing', !await own.loadLook('../../x'));

Gio.Subprocess.new(['rm', '-r', temporary], 0).wait_check(null);
print(failed ? `${failed} FAILED` : 'all passed');
System.exit(failed ? 1 : 0);
