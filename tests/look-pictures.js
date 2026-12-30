// SPDX-License-Identifier: GPL-2.0-or-later
//
// The guide's pictures of the widgets' looks, drawn as the dock draws them. gjs -m tests/look-pictures.js OUTDIR
import Cairo from 'cairo';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

const root = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent(), dir = root.get_child('dockster@nicklestrange.github.io').get_path();
const schemas = GLib.Dir.make_tmp('dockster-XXXXXX');
Gio.Subprocess.new(['glib-compile-schemas', '--targetdir', schemas, `${dir}/schemas`], 0).wait_check(null);
const source = Gio.SettingsSchemaSource.new_from_directory(schemas, Gio.SettingsSchemaSource.get_default(), false);
const settings = new Gio.Settings({settings_schema: source.lookup('org.gnome.shell.extensions.dockster', false), backend: Gio.memory_settings_backend_new()});
const {LOOK_NAMES} = await import(`file://${dir}/prefs/lookNames.js`), {drawLook, lookAspect} = await import(`file://${dir}/shared/lookPictures.js`);
const {write} = await import(`file://${dir}/shared/pen.js`), {roundedBox} = await import(`file://${dir}/shared/shapes.js`);
const [WHITE, SCALE] = [[255, 255, 255], 2]; // drawn at twice its size, for sharp screens

function picture(name, width, height, draw, scale = SCALE) {
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, width * scale, height * scale), cr = new Cairo.Context(surface);
    cr.scale(scale, scale);
    draw(cr);
    cr.$dispose();
    surface.writeToPNG(`${ARGV[0]}/${name}.png`);
}
/** One in the middle of a box, as large as fits. */
function put(cr, key, look, x, y, w, h, time = 0) {
    const aspect = lookAspect(settings, key, look), tall = Math.min(h, w / aspect), wide = tall * aspect;
    cr.save();
    cr.translate(x + (w - wide) / 2, y + (h - tall) / 2);
    drawLook(cr, wide, tall, settings, key, look, time);
    cr.restore();
}
function board(cr, width, height) {
    roundedBox(cr, 0, 0, width, height, [18, 18, 18, 18]);
    cr.setSourceRGB(0.17, 0.17, 0.19);
    cr.fill();
}
/** The looks of a setting, with their names, from one up to another: without the themes. */
function all(name, key, [cellWidth, cellHeight], [from, to] = [0, 20]) {
    const looks = Object.entries(LOOK_NAMES[key]).slice(from, to), across = 5, [w, h] = [cellWidth + 20, cellHeight + 42];
    const [width, height] = [across * w + 20, Math.ceil(looks.length / across) * h + 24];
    picture(name, width, height, cr => {
        board(cr, width, height);
        looks.forEach(([look, title], i) => {
            const [x, y] = [20 + i % across * w, 18 + Math.floor(i / across) * h];
            put(cr, key, look, x, y, cellWidth, cellHeight);
            write(cr, title, x, y + cellHeight + 9, cellWidth, 11.5, WHITE, {alpha: 0.75, weight: 400, like: 'Next twelve hours g'});
        });
    });
}
all('dock-digital-clocks', 'digital-clock-look', [124, 54]);
all('dock-analog-clocks', 'analog-clock-look', [124, 64]);
all('dock-weather', 'weather-look', [124, 56]);
all('dock-background-looks', 'background-apps-look', [124, 56]);
all('dock-music-looks', 'music-look', [150, 44], [0, 24]);
all('dock-desktop-music', 'desktop-music-look', [150, 104], [1, 11]);
all('dock-desktop-meters', 'desktop-meter-look', [150, 104], [11, 41]);

// The ways to show the sound.
const {SOUND_LOOKS} = await import(`file://${dir}/prefs/choices.js`);
settings.set_boolean('music-sound', true);
picture('dock-sound-looks', 640, 3 * 96 + 22, cr => {
    board(cr, 640, 3 * 96 + 22);
    SOUND_LOOKS.forEach(([sound, title], i) => {
        settings.set_string('music-sound-look', sound);
        const [x, y] = [20 + i % 3 * 206, 18 + Math.floor(i / 3) * 96];
        put(cr, 'music-look', 'card', x, y, 188, 56);
        write(cr, title, x, y + 65, 188, 11.5, WHITE, {alpha: 0.75, weight: 400, like: 'Next twelve hours g'});
    });
});
settings.reset('music-sound');

const THEMES = Object.entries(LOOK_NAMES['digital-clock-look']).slice(20);
picture('dock-themes', 1000, 8 * 78 + 22, cr => {
    board(cr, 1000, 8 * 78 + 22);
    THEMES.forEach(([look, title], i) => {
        const [x, y] = [18 + i % 5 * 196, 16 + Math.floor(i / 5) * 78];
        put(cr, 'digital-clock-look', look, x, y, 80, 46);
        put(cr, 'notifications-look', look, x + 86, y, 44, 46);
        put(cr, 'trash-look', look, x + 134, y, 44, 46);
        write(cr, title, x, y + 51, 178, 11.5, WHITE, {alpha: 0.75, weight: 400, like: 'Next twelve hours g'});
    });
});

const SOME = [
    ['start-menu-look', 'planet'], ['digital-clock-look', 'toaster'], ['trash-look', 'monster'], ['analog-clock-look', 'pizza'], ['weather-look', 'snowglobe'], ['notifications-look', 'duck'], ['calendar-look', 'bear'],
    ['tray-look', 'cassette'], ['notes-look', 'happy'], ['meter-look', 'longcat'], ['passwords-look', 'dragon'], ['screenshot-look', 'instant'], ['clipboard-look', 'crab'], ['analog-clock-look', 'panda'],
];
picture('dock-looks', 780, 212, cr => {
    board(cr, 780, 212);
    SOME.forEach(([key, look], i) => {
        if (!LOOK_NAMES[key][look])
            throw new Error(`${key} has no ${look}`);
        put(cr, key, look, 20 + i % 7 * 106, 22 + Math.floor(i / 7) * 88, 98, 72);
    });
});

picture('dock-desktop-looks', 1000, 590, cr => {
    roundedBox(cr, 0, 0, 1000, 590, [18, 18, 18, 18]);
    const sky = new Cairo.LinearGradient(0, 0, 600, 590);
    sky.addColorStopRGBA(0, 0.16, 0.2, 0.42, 1);
    sky.addColorStopRGBA(0.6, 0.42, 0.33, 0.6, 1);
    sky.addColorStopRGBA(1, 0.85, 0.5, 0.5, 1);
    cr.setSource(sky);
    cr.fill();
    for (const [key, look, ...box] of [
        ['desktop-digital-look', 'aquarium', 30, 28, 300, 160], ['desktop-analog-look', 'cuckoo', 350, 24, 150, 215], ['desktop-calendar-look', 'picture', 520, 28, 175, 235],
        ['desktop-weather-look', 'studio', 715, 28, 255, 180], ['desktop-digital-look', 'airport', 30, 212, 300, 165], ['desktop-meter-look', 'dragon', 350, 262, 160, 115],
        ['desktop-weather-look', 'panorama', 715, 226, 255, 170], ['desktop-calendar-look', 'chocolates', 520, 286, 175, 170], ['desktop-digital-look', 'radio', 30, 402, 220, 160],
        ['desktop-card-look', 'sunrise', 270, 418, 230, 60], ['desktop-card-look', 'wood', 270, 496, 230, 66], ['desktop-calendar-look', 'week', 520, 482, 220, 76], ['desktop-analog-look', 'ferriswheel', 770, 408, 160, 165],
    ]) {
        if (!LOOK_NAMES[key][look])
            throw new Error(`${key} has no ${look}: ${Object.keys(LOOK_NAMES[key])}`);
        put(cr, key, look, ...box);
    }
});

// Looks that move: a picture for each moment, named after it, for join-gif.sh.
const MOVING = [
    ['desktop-digital-look', 'aquarium', 20, 20, 250, 134], ['desktop-weather-look', 'island', 286, 14, 170, 146], ['desktop-meter-look', 'dragon', 470, 20, 190, 134],
    ['analog-clock-look', 'cat', 24, 176, 84, 72], ['trash-look', 'monster', 120, 176, 84, 72], ['notifications-look', 'golden', 214, 176, 84, 72],
    ['weather-look', 'snowglobe', 306, 176, 84, 72], ['meter-look', 'coffee', 398, 176, 84, 72], ['passwords-look', 'dragon', 490, 176, 84, 72], ['calendar-look', 'neon', 580, 176, 84, 72],
];
const FRAME_MS = 70, LAST_MS = 6000;
GLib.mkdir_with_parents(`${ARGV[0]}/moving`, 0o755);
for (let ms = 0; ms < LAST_MS; ms += FRAME_MS) {
    picture(`moving/${`${ms}`.padStart(5, '0')}`, 680, 264, cr => {
        cr.setSourceRGB(0.17, 0.17, 0.19);
        cr.paint();
        for (const [key, look, ...box] of MOVING) {
            if (!LOOK_NAMES[key][look])
                throw new Error(`${key} has no ${look}: ${Object.keys(LOOK_NAMES[key])}`);
            put(cr, key, look, ...box, 100 + ms / 1000);
        }
    }, 1);
}
Gio.Subprocess.new(['rm', '-r', schemas], 0).wait(null);
System.exit(0);
