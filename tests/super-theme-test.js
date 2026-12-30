// SPDX-License-Identifier: GPL-2.0-or-later
//
// Reading super themes: Dockster's own and the guide's steps are whole, mistakes are told with their line, and one made
// to keep the computer busy doesn't.
//   gjs -m tests/super-theme-test.js
import Cairo from 'cairo';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';
import {write} from '../dockster@nicklestrange.github.io/shared/superText.js';

const here = Gio.File.new_for_uri(import.meta.url).get_parent().get_parent();
const extension = here.get_child('dockster@nicklestrange.github.io');
const {SuperTheme} = await import(extension.resolve_relative_path('shared/superTheme.js').get_uri());
const read = file => new TextDecoder().decode(file.load_contents(null)[1]);
let failed = 0;
const check = (name, isRight, detail = '') => {
    print(`${isRight ? 'PASS' : 'FAIL'} ${name} ${isRight ? '' : detail}`);
    failed += !isRight;
};
const wrong = text => {
    try {
        new SuperTheme(text);
        return 'nothing';
    } catch (e) {
        return e.message;
    }
};
const theme = inside => `<supertheme name="T"><material name="m"/>\n<dock/>\n${inside}\n</supertheme>`;

const WIDGETS = ['start-menu', 'notes', 'mindmaps', 'clipboard', 'passwords', 'trash', 'music', 'notifications', 'workspaces',
    'tray', 'screenshot', 'magnifier', 'startup', 'pet', 'weather', 'calendar', 'analog-clock', 'cpu'];
for (const name of ['gravelight', 'teahouse', 'lagoon']) {
    const made = new SuperTheme(read(extension.resolve_relative_path(`super-themes/${name}.xml`)));
    const lacks = WIDGETS.filter(widget => !made.widget(widget));
    check(`${name} has a look for each widget, and for fly-outs`, !lacks.length && made.panelStyle(), lacks.join());
}
check('one that says nothing of widgets leaves them alone', !new SuperTheme(theme('')).widget('notes'));
check('one it draws itself takes the place of Dockster’s sign',
    new SuperTheme(theme('<widgets material="m"><widget for="notes" width="150"/></widgets>')).sizeOf(
        new SuperTheme(theme('<widgets material="m"><widget for="notes" width="150"/></widgets>')).widget('notes')).width === 150);

{
    const made = new SuperTheme(read(extension.resolve_relative_path('super-themes/lagoon.xml')));
    const parts = (look, isWide) => made.look('music', look, isWide).children.map(child => child.name);
    check('a look about the sound has its own place for it beside the words',
        ['equaliser', 'soundwave', 'soundring', 'ledmatrix'].every(look => parts(look, true).filter(part => part === 'text').length === 2 &&
            parts(look, true).includes('sound') && parts(look, false).includes('sound') && !parts(look, false).includes('text')) &&
        made.sizeOf(made.look('music', 'equaliser', true)).width === 600);
    let wrong = '';
    try {
        new SuperTheme(theme('<widgets><widget for="music"><sound like="loud"/></widget></widgets>'));
    } catch (e) {
        wrong = e.message;
    }
    check('a sound it doesn’t know is said', wrong.includes('like is one of: bars'), wrong);
}

{
    const ring = inside => new SuperTheme(theme(inside)).focus;
    check('there is a ring for the keyboard, also if a theme says nothing of it', ring('').colour.join() === '255,255,255' && ring('').width === 6, ring(''));
    const own = ring('<focus colour="#ff0000" edge="#ffffff" width="1" round="50"/>');
    check('it can be its own, but never too thin to see', own.colour.join() === '255,0,0' && own.round === 50 && own.width === 4, own);
}

{
    const lines = inside => [true, false].map(isOwn => new SuperTheme(theme(inside)).separatorFor(isOwn)?.get('width') ?? null).join();
    check('separators the user added look like the others, or as a theme has them', lines('<separator width="20"/>') === '20,20' &&
        lines('<separator for="own" width="9"/><separator width="20"/>') === '9,20' && lines('') === ',', lines('<separator width="20"/>'));
}

// Other looks of each widget, of the theme's materials.
const {LOOK_NAMES} = await import(extension.resolve_relative_path('prefs/lookNames.js').get_uri());
const KINDS = [...WIDGETS.slice(0, -1), 'meter', 'digital-clock', 'background-apps'];
for (const name of ['gravelight.xml', 'teahouse.xml', 'lagoon.xml', 'moongarden/theme.xml']) {
    const made = new SuperTheme(read(extension.resolve_relative_path(`super-themes/${name}`)));
    const few = KINDS.filter(kind => made.looksOf(kind).size < 9).join();
    const all = KINDS.flatMap(kind => [...made.looksOf(kind)].map(([look, e]) => [kind, look, e]));
    const faulty = all.filter(([kind, look, e]) => {
        try {
            e.children.forEach(child => made._checkPart(child));
            return !LOOK_NAMES[`${kind}-look`][look] || made.thing(made.idOf(e)) !== e;
        } catch {
            return true;
        }
    }).map(([kind, look]) => `${kind}/${look}`);
    check(`${name} has many looks for each widget, with names, and all are right`, !few && !faulty.length, `${few} ${faulty}`);
}
check('one without materials for them has none', !new SuperTheme(theme('')).looksOf('notes').size);
const ownLook = new SuperTheme(theme('<widgets material="m"><widget for="notes" look="kite" name="Kite"/></widgets>'));
check('a theme can bring its own', ownLook.look('notes', 'kite').get('name') === 'Kite' && ownLook.look('notes', 'cat') &&
    !ownLook.widget('notes').has('look'));

const inkIn = inside => new SuperTheme(theme(inside)).ink('dock').join();
check('signs are white unless it says otherwise', inkIn('') === '255,255,255' &&
    inkIn('<slot for="app"><icon/></slot><slot for="widget"><symbol colour="#102030"/></slot>') === '16,32,48');

/** [width, height] of the ink of a text in a box of 60 by 14, px */
function inkOf(text, size, least) {
    const [w, h] = [200, 60], surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, w, h), cr = new Cairo.Context(surface);
    cr.translate(20, 20);
    write(cr, text, {w: 60, h: 14, size, weight: 500, align: 'start', spacing: 0, shadow: 0, font: '', colours: [[255, 255, 255]], least});
    cr.$dispose();
    const file = GLib.build_filenamev([GLib.get_tmp_dir(), `dockster-ink-${GLib.uuid_string_random()}.png`]);
    surface.writeToPNG(file);
    const picture = GdkPixbuf.Pixbuf.new_from_file(file), px = picture.get_pixels(), at = [[], []];
    GLib.unlink(file);
    const channels = picture.get_n_channels();
    for (let i = 0; i < w * h; i++) {
        const byte = Math.floor(i / w) * picture.get_rowstride() + i % w * channels;
        if (px[byte + channels - 1] > 60 && px[byte] > 60)
            [i % w, Math.floor(i / w)].forEach((v, k) => at[k].push(v));
    }
    return at.map(all => Math.max(...all) - Math.min(...all) + 1);
}
const [tiny, grown, long] = [inkOf('GPU', 6, 0), inkOf('GPU', 6, 11), inkOf('A song with quite a long name', 6, 11)];
check('small writing gets as large as can be read', tiny[1] <= 6 && grown[1] > tiny[1], `${tiny} ${grown}`);
check('and what is too long for that is cut short, not made small', long[0] <= 61 && long[1] >= 8, `${long}`);

const MISTAKES = [
    ['<slot for="*">\n<plaet/></slot>', 'Line 4: There is no <plaet>'],
    ['<slot for="*"><plate material="gold"/></slot>', 'Line 3: There is no material “gold”'],
    ['<slot for="*"><state when="hover"></slot>', 'Line 3:'],
    ['<define name="a"><use part="b"/></define><define name="b"><use part="a"/></define>', 'Line 3: The part “a” uses itself'],
    ['<define name="a"><use part="a"/></define>', 'Line 3: The part “a” uses itself'],
    ['<widgets material="gold"/>', 'Line 3: There is no material “gold”'],
    ['<panel><state when="hover"/></panel>', 'Line 3: A <panel> can’t have a <state>'],
    ['<panel><group animate="sway"><text>a</text></group></panel>', 'Line 3: A <panel> can’t have a <text>'],
    ['<define name="a"><liquid/></define><panel><use part="a"/></panel>', 'Line 3: A <panel> can’t have a <liquid>'],
    ['<panel font="x; } * { color: red"/>', 'Line 3:'],
    ['<corner side="left" lowered="abc"/>', 'Line 3: “abc” isn’t a size'],
    ['<corner side="left" lowered="0"/>', 'Line 3: lowered is from 10'],
    ['<slot for="*" when="lowered"/>', 'Line 3: Only a <corner>'],
    ['<orb for="*" size="0"/>', 'Line 3: size is from 1'],
    ['<slot for="*"><icon inset="50"/></slot>', 'Line 3: inset is 45 at most'],
    ['<radial gap="w"/>', 'Line 3: “w” isn’t a size'],
    ['<panel ink="redd"/>', 'Line 3: “redd” isn’t a colour'],
    ['<slot for="*"><symbol colour="redd"/></slot>', 'Line 3: “redd” isn’t a colour'],
];
for (const [inside, says] of MISTAKES) {
    const said = wrong(theme(inside));
    check(`${inside.replace('\n', ' ')} is told`, said.startsWith(says), said);
}

const shader = lines => wrong(theme(`<slot for="*"><shader>${lines}</shader></slot>`));
for (const [lines, says] of [
    ['float a = 1.0, b = sin(a) * 2e-1; vec3 c = mix(colour, colour2, a).rgb; result = vec4(c, b);', 'nothing'],
    ['<![CDATA[ if (uv.x < 0.5) { result = picture(uv).bgra; } ]]>', 'nothing'],
    ['\nfor (;;) {}', 'Line 4: “for” isn’t known'], ['while (true) {}', 'Line 3: “while”'],
    ['} void other() {', 'Line 3: There is a }'], ['float f(float x) { }', 'Line 3: A shader can’t have functions'],
    ['#define X', 'Line 3: “#”'], ['result = cogl_color_in;', 'Line 3: “cogl_color_in”'], ['float gl_x = 1.0;', 'Line 3: “gl_x”'],
    ['wvae = 1.0;', 'Line 3: “wvae”'], ['discard;', 'Line 3: “discard”'], ['', 'Line 3: There is nothing'],
    ['result = vec4(1.0, wvae, 0.0, 1.0);', 'Line 3: “wvae”'], ['float a = 1.0;'.repeat(400), 'Line 3: A <shader> has'],
])
    check(`the shader ${lines.slice(0, 50).trim()} is judged right`, shader(lines).startsWith(says), shader(lines));
for (const name of ['../a.png', '/etc/a.png', 'a/../../b.png', '.hidden.png', 'a.txt', 'a\\b.png', ''])
    check(`“${name}” is no picture of a theme`, wrong(theme(`<slot for="*"><image file="${name}"/></slot>`)).includes('isn’t the name'));
check('names in any language are', wrong(theme('<slot for="*"><image file="Bilder/Übung 1.png"/></slot>')) === 'nothing');
check('a movement that isn’t known is told', wrong(theme('<slot for="*"><group animate="jump"/></slot>')).startsWith('Line 3: animate is'));

const garden = extension.get_child('super-themes').get_child('moongarden');
check('Moon Garden has all its pictures', new SuperTheme(read(garden.get_child('theme.xml')), garden.get_path()).files.size > 10);
check('a picture that isn’t there is told', (() => {
    try {
        return new SuperTheme(theme('<slot for="*"><image file="none.png"/></slot>'), garden.get_path());
    } catch (e) {
        return e.message.startsWith('Line 3: There is no picture');
    }
})() === true);
const {materials = ''} = read(extension.resolve_relative_path('super-themes/lagoon.xml'))
    .match(/(?<materials>( *<material [^>]*>\n)+)/).groups; // the guide's
const further = read(here.resolve_relative_path('docs/super-themes.md')).split('\n## Your own pictures\n')[1];
for (const [, block] of further.split('\n## What a theme is made of')[0].matchAll(/```xml\n([^]*?)```/g)) {
    const inside = /^<(slot|orb|radial|define)/.test(block) ? block : `<slot for="*">${block}</slot>`;
    const said = wrong(theme(materials + inside));
    check(`the guide’s ${block.split('\n')[0]} is right`, said === 'nothing', said);
}

const from = GLib.get_monotonic_time();
const nest = Array.from({length: 40}, (_v, i) => `<define name="p${i}">${`<use part="p${i + 1}"/>`.repeat(10)}</define>`);
check('parts in parts in parts are gone through once', wrong(theme(`${nest.join('')}<define name="p40"/>`)) === 'nothing' &&
    GLib.get_monotonic_time() - from < 1e6);

const [, badges] = read(here.resolve_relative_path('docs/super-themes.md')).split('### Counters and buttons on icons')[1]
    .match(/```xml\n([^]*?)```/);
const said = wrong(theme(`${materials}<widgets material="m"/>${badges}`));
check('the guide’s badges are right', said === 'nothing', said);
for (const name of ['gravelight.xml', 'teahouse.xml', 'lagoon.xml', 'moongarden/theme.xml']) {
    const made = new SuperTheme(read(extension.resolve_relative_path(`super-themes/${name}`)));
    check(`${name} has all badges`, ['count', 'sound', 'media'].every(kind => made.badge(kind, 'dock')));
}

// The program that draws gives up in time.
const folder = GLib.dir_make_tmp('super-XXXXXX'), path = `${folder}/t.xml`;
GLib.file_set_contents(path, `<supertheme name="T">\n<dock/>\n${nest.join('')}<define name="p40"><fill w="1" h="1"/></define>
<slot for="*"><use part="p0"/></slot></supertheme>`);
const forge = extension.resolve_relative_path('tools/superForge.js').get_path(), started = GLib.get_monotonic_time();
const [, , error] = GLib.spawn_sync(null, ['gjs', '-m', forge, path,
    JSON.stringify([{folder: `${folder}/a/b`, element: 42, w: 100, h: 100, scale: 0.2, layout: 'dock'}])], null,
GLib.SpawnFlags.SEARCH_PATH, null);
const told = new TextDecoder().decode(error);
check('drawing one that never ends stops', told.includes('too much in it') && GLib.get_monotonic_time() - started < 20e6, told);

// Several themes' programs at once clear out the same old pictures; one that is wrong doesn't keep the others.
const cache = `${folder}/cache`, forges = [];
for (let i = 0; i < 40; i++) {
    const old = `${cache}/${`${i}`.padStart(64, '0')}`;
    for (let j = 0; j < 12; j++)
        GLib.mkdir_with_parents(`${old}/${j}`, 0o700);
}
const plain = `${folder}/plain.xml`;
GLib.file_set_contents(plain, theme('<widgets material="m"/>'));
const drawing = (at, element) => ({folder: `${cache}/${'f'.repeat(63)}${at}/${element}`.replace('notes/', 'notes.'), element,
    w: 100, h: 100, scale: 0.1, layout: 'dock'});
for (let i = 0; i < 4; i++)
    forges.push(Gio.Subprocess.new(['gjs', '-m', forge, plain, JSON.stringify([drawing(i, 'notes/cat')]), 'tidy'],
        Gio.SubprocessFlags.STDERR_PIPE | Gio.SubprocessFlags.STDOUT_SILENCE));
const complaints = forges.map(process => process.communicate_utf8(null, null)[2]).join('');
check('themes that tidy up at the same time don’t trip over each other', forges.every(process => process.get_successful()), complaints);
const mixed = Gio.Subprocess.new(['gjs', '-m', forge, plain, JSON.stringify([drawing(5, 'notes/none'), drawing(5, 'notes/owl'),
    drawing(5, 'notes/toast')])], Gio.SubprocessFlags.STDERR_SILENCE | Gio.SubprocessFlags.STDOUT_SILENCE);
mixed.wait(null);
check('one that can’t be drawn doesn’t keep the others', !mixed.get_successful() &&
    GLib.file_test(`${cache}/${'f'.repeat(63)}5/notes.toast/look.json`, GLib.FileTest.EXISTS));
// On the frame of fly-outs each thing that moves counts once, however many mirrors it is in.
const leaves = count => {
    const leaf = '<group cx="5" cy="5" animate="sway"><plate cx="5" cy="5" r="6" material="m"/></group>', file = `${folder}/leaves.xml`;
    const text = theme(`<panel frame="40"><mirror at="w/2"><mirror at="h/2" way="down">${leaf.repeat(count)}</mirror></mirror></panel>`);
    GLib.file_set_contents(file, text);
    const {things, panel} = new SuperTheme(text), job = {folder: `${folder}/leaves-${count}`, element: things.indexOf(panel), w: 320, h: 320,
        scale: 0.5, layout: 'dock'};
    const [, , says] = GLib.spawn_sync(null, ['gjs', '-m', forge, file, JSON.stringify([job])], null, GLib.SpawnFlags.SEARCH_PATH, null);
    return new TextDecoder().decode(says);
};
check('a frame can have 24 things that move, mirrored ones too', leaves(6) === '', leaves(6));
check('and no more', leaves(7).includes('24 things that move at most'), leaves(7));
// How soft something is costs time and memory, and so does noise in a shader.
const {SOFTEST, picturesOf} = await import(extension.resolve_relative_path('shared/superTheme.js').get_uri());
check('no more than so soft', ['blur', 'shadow', 'inner', 'bevel'].every(key =>
    wrong(theme(`<slot for="*"><plate w="w" h="h" material="m" ${key}="${SOFTEST + 1}"/></slot>`)).includes(`${key} is ${SOFTEST} at most`) &&
    wrong(theme(`<slot for="*"><plate w="w" h="h" material="m" ${key}="${SOFTEST}"/></slot>`)) === 'nothing'));
const noisy = count => wrong(theme(`<slot for="*"><shader>result = vec4(${'clouds(p) + '.repeat(count)}0.0);</shader></slot>`));
check('a shader can’t be all clouds', noisy(12) === 'nothing' && noisy(13).includes('clouds 12 times'), noisy(13));
check('pictures are found in either kind of quotes', picturesOf(`<image file='a.png'/><image file = "b/c.svg"/>`).join() === 'a.png,b/c.svg');
GLib.spawn_sync(null, ['rm', '-r', folder], null, GLib.SpawnFlags.SEARCH_PATH, null);
System.exit(failed ? 1 : 0);
