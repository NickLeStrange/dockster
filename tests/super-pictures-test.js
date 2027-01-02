// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pictures of super themes, and pictures that are written at all: what is damaged, missing or made twice at once
// comes right by itself, and what can't be made isn't tried for ever. Run by super-pictures-test.sh.

import Cairo from 'cairo';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {writePng} from '../dockster@nicklestrange.github.io/shared/pngFile.js';
import {paintWidget} from '../dockster@nicklestrange.github.io/prefs/superPicture.js';
import {SuperPictures} from '../dockster@nicklestrange.github.io/shared/superPictures.js';
import {SuperTheme} from '../dockster@nicklestrange.github.io/shared/superTheme.js';
import {copyTheme, themeTitle, userFolder} from '../dockster@nicklestrange.github.io/shared/superThemes.js';

let failed = 0;
const check = (name, isRight, detail = '') => {
    print(`${isRight ? 'PASS' : 'FAIL'} ${name} ${isRight ? '' : detail}`);
    failed += !isRight;
};
const exists = path => GLib.file_test(path, GLib.FileTest.EXISTS);
const sleep = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));
const waitFor = async (is, ms = 30000) => {
    for (let waited = 0; waited < ms && !is(); waited += 50)
        await sleep(50);
    return Boolean(is());
};
const home = GLib.get_home_dir();

function pngChecks() {
    const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, 40, 30), path = `${home}/a.png`;
    const fails = to => {
        try {
            writePng(surface, to);
            return false;
        } catch (e) {
            return e.message.length > 0;
        }
    };
    check('a picture is written', !fails(path) && Cairo.ImageSurface.createFromPNG(path).getWidth() === 40 && !exists(`${path}.part`));
    check('one that can’t be is said', fails(`${home}/no such folder/a.png`));
    const modeOf = () => Gio.File.new_for_path(path).query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode') & 0o777;
    GLib.chmod(path, 0o600);
    writePng(surface, path);
    check('one only the user could read stays so', modeOf() === 0o600 && !exists(`${path}.part`), modeOf().toString(8));
    GLib.mkdir_with_parents(`${path}.part/in the way`, 0o755);
    check('if it fails, the one before stays', fails(path) && Cairo.ImageSurface.createFromPNG(path).getHeight() === 30);
}

const theme = (slot, name = 'Test') => `<supertheme name="${name}"><material name="m"/><dock height="80"/><slot for="*" width="60" height="60">${slot}</slot></supertheme>`;
const GOOD = '<plate w="w" h="h" material="m"/>';

function open(text, path = `${home}/theme.xml`) {
    GLib.file_set_contents(path, text);
    const said = {made: 0, wrong: []}, read = new SuperTheme(text);
    const pictures = new SuperPictures(path, read, {made: () => said.made++, failed: message => said.wrong.push(message)});
    const job = (w, element = read.things.findIndex(e => e.name === 'slot')) => ({element, w, h: 60, scale: 1, layout: 'dock'});
    return {pictures, said, job, folder: pictures._folder};
}

async function pictureChecks() {
    pngChecks();
    const {pictures, said, job, folder} = open(theme(GOOD));
    pictures.get(job(60));
    check('its pictures are made', await waitFor(() => pictures.get(job(60)) && !pictures.isBusy) && said.made === 1 && !said.wrong.length, said.wrong);
    const look = pictures.get(job(60)).folder;

    // Damaged, as after a crash
    GLib.file_set_contents(`${look}/look.json`, '');
    const again = open(theme(GOOD));
    again.pictures.get(again.job(60));
    check('damaged ones are made again, once', await waitFor(() => again.pictures.get(again.job(60)) && !again.pictures.isBusy) &&
        again.pictures.asked === 1 && !again.said.wrong.length, `${again.pictures.asked} ${again.said.wrong}`);

    // Changed by another program: they are made anew, and nothing of the change is shown
    const file = `${look}/look.json`, good = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(file)[1]));
    const shader = {kind: 'shader', x: 0, y: 0, w: 60, h: 60, size: [60, 60], colours: [[1, 1, 1]], speed: 1, round: 0, opacity: 1,
        seconds: 3, unit: 1, delay: 0, code: 'result = vec4(1.0);'};
    const write = layers => GLib.file_set_contents(file, JSON.stringify({...good, layers}));
    const [still] = good.layers, png = `${look}/${still.file}`;
    const ATTACKS = {
        'a shader with a loop': () => write([{...shader, code: 'for (int i = 0; i < 100000000; i++) result += vec4(0.1);'}]),
        'one that breaks out of its place': () => write([{...shader, code: '} void main() {'}]),
        'one full of noise': () => write([{...shader, code: `result = vec4(${'clouds(p) + '.repeat(40)}0.0);`}]),
        'very many shaders': () => write(Array(9).fill(shader)),
        'shaders deep in groups': () => write([{kind: 'group', x: 0, y: 0, opacity: 1, unit: 1, seconds: 1, layers: [{kind: 'state', when: 'hover', layers: Array(9).fill(shader)}]}]),
        'thousands of layers': () => write(Array(5000).fill(still)),
        'ever so many sparks': () => write([{kind: 'sparks', x: 0, y: 0, w: 60, h: 60, rise: 60, count: 1e7, unit: 1, seconds: 1, colour: [1, 1, 1]}]),
        'writing of a huge size': () => write([{kind: 'text', x: 0, y: 0, w: 1e6, h: 1e6, text: 'a', room: 0, size: 9, weight: 500, spacing: 0, shadow: 0, colours: [[1, 1, 1]]}]),
        'a group of nothing': () => write([{kind: 'group', x: 0, y: 0, opacity: 1}]),
        'a state of nothing': () => write([{kind: 'state', when: 'hover'}]),
        'a picture without its file': () => write([{kind: 'still'}]),
        'a shader without colours': () => write([{kind: 'shader', w: 4, h: 4, round: 0, speed: 1, code: 'result = vec4(1.0);'}]),
        'a list that isn’t one': () => write({length: 1}),
        'nothing for a layer': () => write([null]),
        'a place that isn’t one': () => write([{...still, at: ['far', 0]}]),
        'words for numbers': () => write([{...still, x: 'far'}]),
        'a picture from elsewhere': () => write([{...still, file: '../../../../../a.png'}]),
        'a picture that says it is huge': () => {
            const [, bytes] = GLib.file_get_contents(png);
            new DataView(bytes.buffer).setUint32(16, 60000);
            new DataView(bytes.buffer).setUint32(20, 60000);
            GLib.file_set_contents(png, bytes);
        },
        'a pipe instead of a picture': () => GLib.spawn_command_line_sync(`sh -c 'rm ${png} && mkfifo ${png}'`),
        'a pipe instead of what says how': () => GLib.spawn_command_line_sync(`sh -c 'rm ${file} && mkfifo ${file}'`),
        'a link to something endless': () => GLib.spawn_command_line_sync(`ln -sf /dev/zero ${file}`),
    };
    for (const [name, attack] of Object.entries(ATTACKS)) {
        attack();
        const shown = open(theme(GOOD)), first = shown.pictures.get(shown.job(60));
        const isBack = await waitFor(() => shown.pictures.get(shown.job(60)) && !shown.pictures.isBusy);
        const now = shown.pictures.get(shown.job(60));
        check(`${name} isn’t shown, and is made right`, first === null && isBack && !shown.said.wrong.length &&
            JSON.stringify(now.layers) === JSON.stringify(good.layers), `${shown.said.wrong} ${JSON.stringify(now)?.slice(0, 200)}`);
    }
    write([shader]);
    const allowed = open(theme(GOOD));
    check('what a theme can have is let through', allowed.pictures.get(allowed.job(60))?.layers[0].kind === 'shader');
    GLib.spawn_command_line_sync(`rm -r ${look}`);
    const before = open(theme(GOOD));
    before.pictures.get(before.job(60));
    await waitFor(() => before.pictures.get(before.job(60)));

    // Cleared away while they are used
    GLib.spawn_command_line_sync(`rm -r ${folder}`);
    check('those that were cleared away come back', !pictures.get(job(60)) && await waitFor(() => pictures.get(job(60))));

    // Two at once
    const [one, two] = [open(theme(GOOD, 'Two')), open(theme(GOOD, 'Two'))], sizes = [61, 62, 63, 64, 65, 66, 67, 68];
    for (const {pictures: all, job: jobOf} of [one, two])
        sizes.forEach(w => all.get(jobOf(w)));
    const isDone = ({pictures: all, job: jobOf}) => !all.isBusy && sizes.every(w => all.get(jobOf(w)));
    check('two docks can make the same ones', await waitFor(() => isDone(one) && isDone(two)) &&
        !one.said.wrong.length && !two.said.wrong.length, [...one.said.wrong, ...two.said.wrong].join());
    const left = Gio.File.new_for_path(one.folder).enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
    check('and leave nothing behind', ![...left].some(info => info.get_name().endsWith('.part')));

    // One that can't be made, beside one that can
    const odd = open(theme(`${GOOD}<fill x="0" y="0" w="unknown" h="4" fill="#fff"/>`).replace('</supertheme>',
        `<separator width="20" height="60">${GOOD}</separator></supertheme>`));
    odd.pictures.get(odd.job(60));
    odd.pictures.get(odd.job(20, new SuperTheme(theme('')).things.length));
    await waitFor(() => odd.said.wrong.length && !odd.pictures.isBusy);
    check('one that is wrong doesn’t keep the others from showing', odd.said.made === 1 && odd.said.wrong.length === 1, JSON.stringify(odd.said));
    odd.pictures.get(odd.job(60));
    await sleep(300);
    check('and isn’t tried for ever', !odd.pictures.isBusy && odd.pictures.asked === 2, odd.pictures.asked);

    // A program that is ended takes only the one it was at with it
    const many = open(theme(GOOD, 'Many')), widths = Array.from({length: 30}, (_v, i) => 100 + i);
    widths.forEach(w => many.pictures.get(many.job(w)));
    await waitFor(() => many.pictures._processes.length, 5000);
    many.pictures._processes[0].force_exit();
    await waitFor(() => many.said.wrong.length && !many.pictures.isBusy);
    const made = widths.filter(w => many.pictures.get(many.job(w))).length;
    check('one that is ended takes no more than one picture with it', made >= 29, made);

    // The one in use is never the one that goes
    const cache = Gio.File.new_for_path(folder).get_parent().get_path();
    GLib.spawn_command_line_sync(`touch -d 2001-01-01 ${folder}`);
    const used = open(theme(GOOD));
    await sleep(300);
    for (let i = 0; i < 12; i++) {
        GLib.mkdir_with_parents(`${cache}/${`${i}`.padStart(64, '0')}`, 0o700);
        GLib.spawn_command_line_sync(`touch -d 2020-01-${10 + i} ${cache}/${`${i}`.padStart(64, '0')}`);
    }
    const other = open(theme(GOOD, 'Other'));
    other.pictures.get(other.job(60));
    await waitFor(() => other.pictures.get(other.job(60)) && !other.pictures.isBusy);
    check('those of a theme that is used stay', exists(used.folder) && !exists(`${cache}/${'0'.repeat(64)}`));

    // Names in single quotes
    GLib.mkdir_with_parents(`${userFolder().get_path()}/quoted`, 0o755);
    GLib.file_set_contents(`${userFolder().get_path()}/quoted/a.svg`, '<svg/>');
    GLib.file_set_contents(`${userFolder().get_path()}/quoted/theme.xml`,
        `<supertheme format='1' name='Salt &amp; "Sea"'><material name='m'/><dock/><slot for='*'><image file='a.svg'/></slot></supertheme>`);
    const copy = copyTheme('quoted');
    check('a theme in single quotes has its title and pictures, also as a copy', themeTitle('quoted') === 'Salt & "Sea"' &&
        themeTitle(copy) === 'My Salt & "Sea"' && userFolder().get_child(copy).get_child('a.svg').query_exists(null), themeTitle(copy));
}

/** In the settings, all of a widget is where the theme puts it: the pictures are cropped to what is on them. */
async function settingsChecks() {
    const folder = `${userFolder().get_path()}/places`, white = 'fill="#ffffff"';
    GLib.mkdir_with_parents(folder, 0o755);
    GLib.file_set_contents(`${folder}/theme.xml`, `<supertheme name="Places"><dock/><slot for="*"/>
        <widgets><widget for="trash" width="100" bleed="20"><fill x="60" y="70" w="20" h="10" ${white}/></widget>
        <widget for="analog-clock" width="100" bleed="20"><hand field="minute" cx="50" cy="50"><fill x="45" y="10" w="10" h="40" ${white}/></hand>
        </widget></widgets></supertheme>`);
    /** [left, top, right, bottom] of what is seen */
    const seen = async key => {
        const surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, 100, 100), cr = new Cairo.Context(surface);
        let isReady = false;
        const paint = () => (isReady = paintWidget(cr, 100, 100, 'places', key, null, paint));
        paint();
        await waitFor(() => isReady);
        const pixbuf = Gdk.pixbuf_get_from_surface(surface, 0, 0, 100, 100);
        const pixels = pixbuf.get_pixels(), rowstride = pixbuf.get_rowstride(), found = [];
        for (let y = 0; y < 100; y++) {
            for (let x = 0; x < 100; x++) {
                if (pixels[y * rowstride + x * 4 + 3] > 128)
                    found.push([x, y]);
            }
        }
        const [xs, ys] = [0, 1].map(i => found.map(at => at[i]));
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs) + 1, Math.max(...ys) + 1];
    };
    const isAt = (is, wanted) => is.every((v, i) => Math.abs(v - wanted[i]) <= 1);
    const still = await seen('trash-look'), hand = await seen('analog-clock-look');
    check('the settings show a drawing in its place', isAt(still, [60, 70, 80, 80]), still);
    // At 0.15 of an hour it points to the right and a little up
    check('and the hand of a clock turns round its middle', hand[0] >= 46 && hand[2] > 80 && hand[1] > 15 && hand[3] < 58, hand);
}

const loop = new GLib.MainLoop(null, false);
pictureChecks().then(settingsChecks).catch(e => check('no errors', false, `${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
System.exit(failed ? 1 : 0);
