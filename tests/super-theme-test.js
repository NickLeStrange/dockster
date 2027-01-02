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
const GLASS = ['azure-vista.xml', 'sea-glass.xml', 'skyline-seven.xml'];
const theme = inside => `<supertheme name="T"><material name="m"/>\n<dock/>\n${inside}\n</supertheme>`;

const WIDGETS = ['start-menu', 'notes', 'mindmaps', 'clipboard', 'passwords', 'trash', 'music', 'notifications', 'workspaces',
    'tray', 'screenshot', 'magnifier', 'startup', 'pet', 'weather', 'calendar', 'analog-clock', 'cpu'];
for (const name of ['gravelight', 'teahouse', 'lagoon', 'azure-vista', 'sea-glass', 'skyline-seven', 'afterglow']) {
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
for (const name of ['gravelight.xml', 'teahouse.xml', 'lagoon.xml', 'moongarden/theme.xml', ...GLASS]) {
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
function inkOf(text, size, least, outline = 0) {
    const [w, h] = [200, 60], surface = new Cairo.ImageSurface(Cairo.Format.ARGB32, w, h), cr = new Cairo.Context(surface);
    cr.translate(20, 20);
    write(cr, text, {w: 60, h: 14, size, weight: 500, align: 'start', spacing: 0, shadow: 0, font: '', colours: [[255, 255, 255]], least,
        outline, outlineColour: [255, 255, 255]});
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
const [bare, lined] = [0, 2].map(outline => inkOf('Ho', 12, 0, outline));
check('a line round writing is as wide as it says', lined.every((v, i) => Math.abs(v - bare[i] - 4) <= 1), `${bare} ${lined}`);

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
    ['<material name="b" pattern="brick"/>', 'Line 3: pattern is one of: bricks'],
    ['<material name="b" pattern="bricks" pattern-size="1"/>', 'Line 3: pattern-size is from 2'],
    ['<material name="b" shades="20"/>', 'Line 3: shades is from 0 to 16'],
    ['<slot for="*"><repeat take="all"/></slot>', 'Line 3: take is one of: turns, any'],
    ['<slot for="*"><fill outline="2" outline-colour="redd"/></slot>', 'Line 3: “redd” isn’t a colour'],
    ['<define name="a" c="redd"><symbol colour="{c}"/></define>', 'Line 3: “redd” isn’t a colour'],
    ['<define name="a" c="#fff"><symbol colour="{c}"/></define>\n<slot for="*"><use part="a" c="redd"/></slot>',
        'Line 4: “redd” isn’t a colour'],
    ['<define name="a" c="#fff"/><slot for="*"><use part="a" colour="#000"/></slot>', 'Line 3: The part “a” has no setting “colour”'],
    [`<slot for="*" width="${'('.repeat(2e5)}1${')'.repeat(2e5)}"/>`, 'Line 3: “((('],
    ['<define name="a" w="5"/>', 'Line 3: A setting can’t be called “w”'],
    ['<define name="a" n="1"><use part="a" n="{n}1"/></define>', 'Line 3: The part “a” uses itself'],
];
for (const [inside, says] of MISTAKES) {
    const said = wrong(theme(inside));
    check(`${inside.replace('\n', ' ').slice(0, 200)} is told`, said.startsWith(says), said);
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

// GNOME's top bar, and its style sheet in a theme's colours
const bar = (attributes, inside = '') => wrong(theme(`<topbar ${attributes}>${inside}</topbar>`));
check('a top bar can have what panels can, states and bars', bar('height="40" ink="#fff"',
    '<state when="raised"><glow r="4" animate="pulse"/></state><bar field="battery" w="9" h="2"/>') === 'nothing');
check('but no icon, and not any height', bar('', '<icon/>').includes('A <topbar> can’t have a <icon>') &&
    bar('height="200"').includes('from 24 to 80'), `${bar('', '<icon/>')} ${bar('height="200"')}`);
const buttons = new SuperTheme(theme('<topbutton for="*"/><topbutton for="clock system"/>'));
check('a button of its own comes before the one for all', buttons.topButton('system') === buttons.topButton('clock') &&
    buttons.topButton('other') !== buttons.topButton('clock') && !new SuperTheme(theme('')).topButton('clock'));
const entry = inside => wrong(theme(`<entry>${inside}</entry>`));
check('an entry of the start menu can have states and a gleam, but no texts', entry(
    '<state when="hover"><sheen w="9" h="9"/></state>') === 'nothing' &&
    entry('<text field="name"/>').includes('A <entry> can’t have a <text>') &&
    new SuperTheme(theme('<entry/>')).entry && !new SuperTheme(theme('')).entry, entry('<text field="name"/>'));
const strip = new SuperTheme(theme('<slot for="show-desktop" layout="taskbar"/>'));
check('a strip for Show desktop is only for where it is said', strip.strip('taskbar') && !strip.strip('dock'));
const {recolour} = await import(extension.resolve_relative_path('shared/recolour.js').get_uri());
const look = {colour: [240, 230, 210], ink: [40, 40, 30], accent: [90, 140, 70], accentInk: [255, 255, 255], button: null};
const coloured = body => recolour(`.popup-menu-content { background-color: #36363a; } /* { */ ${body}`, look,
    url => `file:///there/${url}`).split('\n').slice(3).join(' ').trim();
for (const [what, css, says] of [
    ['what menus are painted with, and what is written on them', '.a { background-color: #36363a; color: #fff; }',
        '.a {   background-color: rgba(240, 230, 210, 1.000);   color: rgba(40, 40, 30, 1.000); }'],
    ['colours that are written as words', '.a { color: white; }', '.a {   color: rgba(40, 40, 30, 1.000); }'],
    ['the accent colour', '.a:checked, .b { background-color: -st-accent-color; color: -st-accent-fg-color }',
        '.a:checked, .b {   background-color: rgba(90, 140, 70, 1.000);   color: rgba(255, 255, 255, 1.000); }'],
    ['light and dark change places', '.a { background-color: st-lighten(-st-accent-color, 5%); }',
        '.a {   background-color: st-darken(rgba(90, 140, 70, 1.000), 5%); }'],
    ['what warns stays', '.a { background-color: #c01c28; color: #ffffff; }', '.a {   background-color: #c01c28;   color: #ffffff; }'],
    ['so do sizes and shadows', '.a { padding: 3px; box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.2); }',
        '.a {   padding: 3px;   box-shadow: 0 2px 4px 0 rgba(0, 0, 0, 0.2); }'],
    ['pictures are found from elsewhere', '.a { background-image: url("./b.svg"); }', '.a {   background-image: url("file:///there/./b.svg"); }'],
    ['the login screen is left alone', '.login-dialog { color: #fff; }', ''],
])
    check(`GNOME’s style sheet: ${what}`, coloured(css) === says, coloured(css));

check('over that sheet, only colours', recolour('.a { padding: 3px; border: 1px solid #36363a; border-radius: 9px; color: white; } .b { margin: 2px; }',
    look, undefined, true).replace(/\s+/g, ' ').trim() ===
    '.a { border-color: rgba(240, 230, 210, 1.000); color: rgba(40, 40, 30, 1.000); }');

// The windows of apps
const {contrast} = await import(extension.resolve_relative_path('shared/colours.js').get_uri());
const {appSheets} = await import(extension.resolve_relative_path('shared/appColours.js').get_uri());
const windows = attributes => new SuperTheme(theme(attributes)).windowStyle();
check('apps’ windows: nothing without a <panel> or <windows>', windows('') === null);
check('the colours of the panel, unless it says others', `${windows('<panel colour="#101820"/>').colour}` === '16,24,32' &&
    `${windows('<panel colour="#101820"/><windows colour="#203040"/>').colour}` === '32,48,64');
check('what isn’t a colour is told', wrong(theme('<windows titlebar="red; } * { x"/>')).includes('isn’t a colour'));
const hard = windows('<windows colour="#808080" ink="#888888" accent="#7a7a7a" accent-ink="#777777" titlebar="#fff" sidebar="#000"/>');
check('what is written can be read, whatever the theme says', [['ink', 'colour', 4.5], ['ink', 'card', 4.4], ['titlebarInk', 'titlebar', 4.5],
    ['sidebarInk', 'sidebar', 4.5], ['accentInk', 'accent', 3], ['accentText', 'colour', 4.5]]
    .every(([on, under, least]) => contrast(hard[on], hard[under]) >= least), JSON.stringify(hard));
const sheets = Object.values(appSheets(hard));
check('the style sheets for apps are whole', sheets.length === 2 && sheets.every(css => !/undefined|NaN|null|\[object/.test(css) &&
    css.split('{').length === css.split('}').length));

check('the window that a menu with round corners is in stays clear', sheets[1].includes('window.background.csd:not(.popup)'));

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
const flower = `<define name="flower" petals="#fff" tall="30"><fill fill="{petals}" h="{tall}"/></define>`;
const further = read(here.resolve_relative_path('docs/super-themes.md')).split('\n## Your own pictures\n')[1];
for (const [, block] of further.split('\n## What a theme is made of')[0].matchAll(/```xml\n([^]*?)```/g)) {
    const isWhole = /^<(slot|orb|radial|define|material|topbar|windows|panel|dock)/.test(block);
    const inside = isWhole ? block : `<slot for="*">${block}</slot>`, all = theme(materials + flower + inside);
    const said = wrong(block.startsWith('<dock') ? all.replace('<dock/>', '') : all);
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
for (const name of ['gravelight.xml', 'teahouse.xml', 'lagoon.xml', 'moongarden/theme.xml', ...GLASS]) {
    const made = new SuperTheme(read(extension.resolve_relative_path(`super-themes/${name}`)));
    check(`${name} has all badges`, ['count', 'sound', 'media'].every(kind => made.badge(kind, 'dock')));
}

// Parts with settings.
{
    const filled = (define, use) => {
        const made = new SuperTheme(theme(`${define}<slot for="*">${use}</slot>`)), {children} = made.slot('app', 'dock');
        return {made, parts: children.map(e => made.part(e))};
    };
    const {parts: [usual, own, same]} = filled(`<define name="a" size="20" c="#fff" word="Hi" of="m"><plate w="w-{size}" material="{of}"
        d="M {size} 0 L {w/2-{size}} 1"/><text colour="{c}">{word} {other}</text></define>`,
    '<use part="a"/><use part="a" x="5" size="w/4-1" word="Ho"/><use part="a" size="w/4-1" word="Ho"/>');
    const [[plate, text], [plate2, text2]] = [usual, own].map(part => part.children);
    check('a part has what its settings are', plate.get('w') === 'w-20' && plate.get('d') === 'M 20 0 L {w/2-20} 1' &&
        plate.get('material') === 'm' && text.text === 'Hi {other}', plate.get('d'));
    check('or what a <use/> says, and a sum in a sum stays one', plate2.get('w') === 'w-(w/4-1)' &&
        plate2.get('d') === 'M {w/4-1} 0 L {w/2-(w/4-1)} 1' && text2.text === 'Ho {other}', plate2.get('d'));
    check('the same settings give the same part, wherever it is put', own === same && own !== usual);
    const inner = filled('<define name="a" c="#fff"><fill fill="{c}"/></define><define name="b" d="#000"><use part="a" c="{d}"/></define>',
        '<use part="b" d="#123456"/>');
    check('parts give settings on to parts in them', inner.made.part(inner.parts[0].children[0]).children[0].get('fill') === '#123456');
    const since = GLib.get_monotonic_time();
    const many = Array.from({length: 38}, (_v, i) => `<define name="q${i}" n="1"><use part="q${i + 1}" n="{n}1"/><use part="q${i + 1}" n="{n}2"/>
        </define>`).join('');
    const long = Array.from({length: 38}, (_v, i) => `<define name="q${i}" n="1"><use part="q${i + 1}" n="{n}{n}"/></define>`).join('');
    for (const [name, all] of [['ever more different ones', many], ['ever longer ones', long]])
        check(`${name} are too many`, wrong(theme(`${all}<define name="q38" n="1"/>`)).includes('too many different settings'));
    check('and that is known soon', GLib.get_monotonic_time() - since < 8e6, `${(GLib.get_monotonic_time() - since) / 1e6} s`);
}

// Copies that differ, patterns and squares.
{
    const {copiesOf} = await import(extension.resolve_relative_path('tools/superMatrix.js').get_uri());
    const {calc} = await import(extension.resolve_relative_path('shared/superTheme.js').get_uri());
    const copies = (about, inside = '<fill/><icon/>', luck = 0) => {
        const [e] = new SuperTheme(theme(`<slot for="*"><repeat ${about}>${inside}</repeat></slot>`)).slot('app', 'dock').children;
        return copiesOf(e, [1, 0, 0, 1, 0, 0], (one, key, usual) => one.has(key) ? calc(one.get(key), {}) : usual, 1000, luck);
    };
    const places = (...about) => copies(...about).map(({matrix}) => matrix.map(v => v.toFixed(3)).join()).join(' ');
    check('copies are alike unless they are to differ', copies('every="100"').every(({matrix: [a, , , , x]}, i) => a === 1 && x === 100 * i));
    const varied = 'every="100" vary-x="9" vary-y="5" vary-turn="20" vary-scale="0.3"';
    check('those that differ do so by no more than it says', copies(varied).every(({matrix: [a, b, , , x, y]}, i) =>
        Math.abs(x - 100 * i) <= 9 && Math.abs(y) <= 5 && Math.abs(Math.hypot(a, b) - 1) <= 0.3) && new Set(places(varied).split(' ')).size === 11);
    check('and always in the same way, or in another with another seed or in another copy', places(varied) === places(varied) &&
        places(varied) !== places(`${varied} seed="2"`) && places(varied) !== places(varied, undefined, 7));
    const some = copies('count="400" chance="0.7"').length;
    check('some are left out', some > 240 && some < 320, some);
    const taken = about => copies(about).map(({children}) => children.map(child => child.name).join('+'));
    check('things take turns, or come as they like', taken('count="4" take="turns"').join() === 'fill,icon,fill,icon' &&
        new Set(taken('count="30" take="any"')).size === 2 && taken('count="1"')[0] === 'fill+icon');
    const [{matrix: [a, , c, , e]}] = copies('count="1" vary-turn="50" vary-scale="0.5"', '<group x="0" y="80"/>');
    check('each is turned and resized where it is', Math.abs(c * 80 + e) < 1e-9 && a !== 1, `${c} ${e}`);

    const {PATTERNS} = await import(extension.resolve_relative_path('shared/superPattern.js').get_uri());
    for (const [name, {at, w, h}] of Object.entries(PATTERNS)) {
        const all = Array.from({length: 4000}, (_v, i) => at(i % 80 * 1.7 - 50, Math.floor(i / 80) * 1.3 - 30, w, h));
        const isRight = all.every(([far, column, row]) => far >= -1e-6 && far <= Math.max(w, h) && [column, row].every(Number.isInteger));
        check(`${name} cover all there is`, isRight && new Set(all.map(([, ...piece]) => piece.slice(0, 2).join())).size > 5);
    }

    const {inSquares} = await import(extension.resolve_relative_path('tools/superSquares.js').get_uri());
    const {alpha, x, y, w, h, small} = inSquares({alpha: new Uint8Array(100).fill(255), x: 7, y: 3, w: 10, h: 10}, 4, 0, 0);
    check('a shape in squares is about as large, and starts with a whole one', x % 4 === 0 && y % 4 === 0 && w === small.w * 4 &&
        alpha.length === w * h && alpha.filter(v => v).length === small.alpha.filter(v => v).length * 16 &&
        [64, 96, 144].includes(alpha.filter(v => v).length), alpha.filter(v => v).length);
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
check('pictures are found in either kind of quotes, and as settings of parts',
    picturesOf(`<image file='a.png'/><image file = "b/c.svg"/><use part="a" own-picture="d.png"/>`).join() === 'a.png,b/c.svg,d.png');
// Glass: see-through colours, and what is the same on a dock and a taskbar.
const clear = value => {
    try {
        return new SuperTheme(theme('')).seeThrough(value, 3).map(part => part.toFixed(1)).join();
    } catch (e) {
        return e.message;
    }
};
check('a colour can be see-through', clear('#ff000080') === '255.0,0.0,0.0,0.5' && clear('#00ff00') === '0.0,255.0,0.0,1.0',
    clear('#ff000080'));
check('if it is written right', clear('#ffffff8').includes('isn’t a colour') &&
    wrong(theme('<panel colour="#ffffff80"/>')).includes('isn’t a colour'), clear('#ffffff8'));
const glassy = new SuperTheme(theme('<panel opacity="0.8" glass="0.6"/>')).panelStyle();
check('a panel says how clear it is over a blur', glassy.glass === 0.6 && glassy.opacity === 0.8, JSON.stringify(glassy));
check('and if not, as clear as ever', new SuperTheme(theme('<panel opacity="0.8"/>')).panelStyle().glass === 0.35);
check('it can be without thin lines', new SuperTheme(theme('<panel edges="no"/>')).panelStyle().edge === 0 &&
    new SuperTheme(theme('<panel/>')).panelStyle().edge === 1);

{
    const start = inside => {
        const made = new SuperTheme(theme(`<widgets material="m"><widget for="start-menu notes" width="140">${inside}</widget></widgets>`));
        return {made, e: made.widget('start-menu')};
    };
    const bare = start('<fill w="9" h="9"/>'), own = start('<state when="logo"><logo w="50" h="50"/></state>');
    const [logo, without] = bare.e.children, {made, e} = bare;
    check('a start menu without a place for the user’s logo makes way for it', made.find(logo, 'logo').get('x') === '20' &&
        without.get('when') === 'no-logo' && made.find(without, 'fill') && made.sizeOf(e).width === 140 && made.thing(made.idOf(e)) === e);
    check('another widget drawn alike doesn’t', made.widget('notes').children[0].name === 'fill');
    check('one with a place for it is left as it is', own.e.children.length === 1 && own.e === own.made.widget('notes'));

    const styles = inside => new SuperTheme(theme(inside)).styles.map(([look, name]) => `${look}:${name}`).join();
    check('a theme says in which ways it draws its widgets', styles('<style name="A"/><style look="b" name="B"/>') === 'null:A,b:B' &&
        styles('<style name="A"/>') === '' && styles('') === '');
    const glow = new SuperTheme(read(extension.resolve_relative_path('super-themes/afterglow.xml')));
    const kinds = WIDGETS.filter(name => !['cpu', 'workspaces'].includes(name));
    const lacks = glow.styles.flatMap(([look]) => look ? kinds.filter(name => !glow.look(name, look)).map(name => `${name}/${look}`) : []);
    check('Afterglow has each widget in each of its styles', glow.styles.length === 3 && !lacks.length, lacks.join());
}
const both = new SuperTheme(theme(`<define name="a"><group><fill layout="dock" w="1" h="1"/></group></define>
    <slot for="app"><use part="a"/></slot><slot for="widget"><fill w="1" h="1"/></slot>`));
check('what differs on a taskbar is known, in parts too', both.differsByLayout(both.slot('app', 'dock')) &&
    !both.differsByLayout(both.slot('widget', 'dock')));
GLib.spawn_sync(null, ['rm', '-r', folder], null, GLib.SpawnFlags.SEARCH_PATH, null);
System.exit(failed ? 1 : 0);
