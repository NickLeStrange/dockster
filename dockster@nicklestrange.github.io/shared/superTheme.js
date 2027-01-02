// SPDX-License-Identifier: GPL-2.0-or-later
//
// A super theme: what its XML says about the dock, slots, orbs, corners, separators and labels. Nothing in it is ever
// run: it is shapes, materials and numbers. tools/superForge.js makes pictures of it, dock/superSkin.js shows them.

import Gio from 'gi://Gio';

import {isLight, mix, parseColour, readable} from './colours.js';
import {ALL_SOUNDS} from './soundLooks.js';
import {Parts, PLACED} from './superParts.js';
import {PATTERNS} from './superPattern.js';
import {readShader} from './superShader.js';
import {readXml, ThemeError} from './superXml.js';

const TOP = ['about', 'colours', 'light', 'material', 'define', 'dock', 'slot', 'orb', 'corner', 'separator', 'widgets',
    'panel', 'crest', 'radial', 'arrow', 'badge', 'focus', 'topbar', 'topbutton', 'windows', 'entry', 'style'];
const PARTS = ['plate', 'fill', 'glow', 'icon', 'symbol', 'text', 'liquid', 'bar', 'sparks', 'sheen', 'cooldown', 'state',
    'use', 'mirror', 'repeat', 'group', 'hand', 'cover', 'apps', 'sound', 'image',
    'shader', 'logo'];
/** What a frame of fly-outs can have in it: nothing that says something. */
const ON_PANELS = ['plate', 'fill', 'glow', 'image', 'shader', 'sparks', 'use', 'mirror', 'repeat', 'group'];
/** And on GNOME's top bar, which also knows when a window needs the room, and what the pointer is on */
const ON_TOP = [...ON_PANELS, 'state', 'bar', 'sheen'];
/** Behind an entry of the start menu */
const ON_ENTRIES = [...ON_PANELS, 'state', 'sheen'];
const WORD = '[\\p{L}\\p{N}_][\\p{L}\\p{N}_ .-]*';
const PICTURE = new RegExp(`^${WORD}(/${WORD})*\\.(png|jpe?g|webp|svg)$`, 'iu'); // beside the theme, or below
const MOST_PICTURES = 200, MOST_CRESTS = 12;
const MOVES = ['pulse', 'flicker', 'blink', 'turn', 'sway', 'float', 'slide', 'breathe'];
const CHOICES = { // what these can be, of an <image>
    fit: ['stretch', 'inside', 'cover', 'tile', 'frame'],
    field: ['level', 'battery'],
    from: ['bottom', 'top', 'left', 'right'],
};
const PLACES = ['top', 'bottom', 'left', 'right', 'top-left', 'top-right', 'bottom-left', 'bottom-right'];
/** Sizes that have to be known before anything is drawn: [least, most] */
const SIZES = {
    ...Object.fromEntries(['width', 'height', 'size'].map(key => [key, [1, 4000]])),
    ...Object.fromEntries(['bleed', 'padding', 'gap', 'rim', 'frame', 'round', 'glass', 'glass-top', 'glass-sides']
        .map(key => [key, [0, 1000]])),
    ...Object.fromEntries(['overlap', 'rise', 'slots-at'].map(key => [key, [-1000, 1000]])),
    ...Object.fromEntries(['ends', 'middle'].map(key => [key, [0, 4000]])),
    'lowered': [10, 4000], 'lower-seconds': [0, 5], 'opacity': [0, 1], 'reflect': [0, 1],
    'reflect-to': [1, 4000], 'stands-at': [0, 1000],
};
/** The same for numbers of a material */
const LAID = {'joint': [0, 100], 'joint-depth': [0, 3], 'vary': [0, 1], 'shades': [0, 16], 'pixels': [0, 50]};
const TAKES = ['turns', 'any'];
const SOFT = ['blur', 'shadow', 'inner', 'bevel', 'outline'];
export const SOFTEST = 100; // the most of those: what they cost grows with it
const METERS = ['cpu', 'memory', 'disk', 'gpu', 'network'];
/** What a theme can bring along: nothing that keeps, sends or changes something. */
const BRINGS = [...METERS, 'start-menu', 'workspaces', 'music', 'notes', 'mindmaps', 'background-apps', 'notifications',
    'tray', 'digital-clock', 'analog-clock', 'calendar', 'trash'];
/** The start menu with the user's own logo, in a theme that has no place for one: that, and nothing of the theme's */
const LOGO = '<widget><state when="logo"><logo x="0" y="0" w="100" h="100"/></state><state when="no-logo"/></widget>';
const LONGEST_SUM = 1000; // numbers and signs in it
const FONT = /^[\w ,-]*$/;
const LAYOUTS = ['dock', 'taskbar'];
const ownPart = name => Gio.File.new_for_uri(import.meta.url).resolve_relative_path(`../../super-themes/parts/${name}`);
const readOwn = name =>
    readXml(new TextDecoder().decode(ownPart(name).load_contents(null)[1])).children;

/** "w-20", "w/2+4": numbers with those in `known` (w, h, l, r, m), + - * / and brackets. */
export function calc(text, known, line) {
    const tokens = String(text).match(/\d*\.?\d+|[A-Za-z]+|[-+*/()]|\S/g) ?? [];
    let i = 0;
    const fail = () => {
        throw new ThemeError(`“${String(text).slice(0, 60)}” isn’t a size`, line);
    };
    const atom = () => {
        const token = tokens[i++];
        if (token === '-')
            return -atom();
        if (token === '+')
            return atom();
        if (token === '(') {
            const value = sum();
            return tokens[i++] === ')' ? value : fail();
        }
        if (Object.hasOwn(known, token))
            return known[token];
        return /^[\d.]+$/.test(token ?? '') ? Number(token) : fail();
    };
    const product = () => {
        let value = atom();
        while (tokens[i] === '*' || tokens[i] === '/')
            value = tokens[i++] === '*' ? value * atom() : value / atom();
        return value;
    };
    const sum = () => {
        let value = product();
        while (tokens[i] === '+' || tokens[i] === '-')
            value = tokens[i++] === '+' ? value + product() : value - product();
        return value;
    };
    if (tokens.length > LONGEST_SUM)
        fail();
    const value = sum();
    return i < tokens.length || !Number.isFinite(value) ? fail() : value;
}

/** Whether this is a sum, and not only a number or a word */
function isSum(text) {
    try {
        return /[-+*/]/.test(text) && Number.isFinite(calc(text, {w: 1, h: 1, l: 1, r: 1, m: 1}));
    } catch {
        return false;
    }
}

/** The names of its pictures; also if there is something wrong with it, which readXml() wouldn't have. */
export function picturesOf(text) {
    const names = [...text.matchAll(/\s[\w.-]+\s*=\s*(["'])(.*?)\1/g)].map(([, , name]) => name);
    return [...new Set(names)].filter(name => PICTURE.test(name)).slice(0, MOST_PICTURES);
}

/** The folders those are in, from its own: '' is that itself. */
export function pictureFolders(text) {
    return [...new Set(picturesOf(text).map(name => name.split('/').slice(0, -1).join('/')))].slice(0, 20);
}

/** Whether a corner or orb is what stands there while a window needs the room. */
const isLowered = e => e.get('when') === 'lowered';

export class SuperTheme {
    /** folder: where its pictures are, a path; without one they aren't looked for */
    constructor(text, folder = null) {
        this.folder = folder;
        this.files = new Map(); // name -> when it was changed, and its size
        this.root = readXml(text);
        if (this.root.name !== 'supertheme')
            throw new ThemeError('A theme starts with <supertheme>', this.root.line);
        this.name = this.root.get('name', '');
        this._colours = new Map(this._all('colours').flatMap(e => e.children).map(e => [e.get('name'), e.get('value')]));
        this._filled = new Parts(isSum);
        this.parts = new Map(this._all('define').map(e => [e.get('name'), e]));
        this.light = this._readLight(this._all('light')[0]);
        this.materials = new Map(this._all('material').map(e => [e.get('name'), this._readMaterial(e)]));
        [this.dock] = this._all('dock');
        [this.panel] = this._all('panel');
        this.crests = this._all('crest').slice(0, MOST_CRESTS);
        [this.radial] = this._all('radial');
        [this.topBar] = this._all('topbar');
        [this.windows] = this._all('windows');
        [this.arrow] = this._all('arrow');
        this.focus = this._readFocus(this._all('focus')[0]);
        this._looks = new Map(); // kind of widget -> {look: its element}, of Dockster's own
        this._differs = new Map(); // element -> differsByLayout()
        this._wide = new Map(); // look -> what stands beside the words of a song
        this._widgets = this._readWidgets(this._all('widgets')[0]);
        this.things = [...this.root.children, ...new Set(this._widgets.values())]; // all there can be pictures of
        if (!this.dock)
            throw new ThemeError('There is no <dock>', this.root.line);
        this._check(text);
        this._placeLogo();
    }

    /** What it has for the start menu goes aside for the user's own logo, unless it has a place for that. */
    _placeLogo() {
        const e = this._widgets.get('start-menu');
        if (!e || this.find(e, 'logo'))
            return;
        const {children} = readXml(LOGO), {width} = this.sizeOf(e), [{children: [logo]}, without] = children;
        logo.attributes.set('x', `${(width - 100) / 2}`);
        without.children = e.children;
        const own = Object.assign(Object.create(Object.getPrototypeOf(e)), e, {children});
        this._widgets.set('start-menu', own);
        this.things.push(own);
    }

    _all(name) {
        return this.root.children.filter(e => e.name === name);
    }

    colour(value, line) {
        const said = (this._colours.get(value) ?? value ?? '').replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3');
        const colour = parseColour(said);
        if (!colour)
            throw new ThemeError(`“${value}” isn’t a colour`, line);
        return colour;
    }

    /** The same, and with "#rrggbbaa" how solid it is: [r, g, b, 0..1] */
    seeThrough(value, line) {
        const [, colour, alpha = 'ff'] = value.match(/^(#[\da-f]{6})([\da-f]{2})$/i) ?? [null, value];
        return [...this.colour(colour, line), parseInt(alpha, 16) / 255];
    }

    material(e) {
        if (!e.has('material'))
            throw new ThemeError(`<${e.name}> has no material`, e.line);
        return this.materialNamed(e.get('material'), e);
    }

    materialNamed(name, {line}) {
        const material = this.materials.get(name);
        if (!material)
            throw new ThemeError(`There is no material “${name}”`, line);
        return material;
    }

    number(e, key, usual) {
        return e?.has(key) ? calc(e.get(key), {}, e.line) : usual;
    }

    _readLight(e) {
        const from = this.number(e, 'from', -120) * Math.PI / 180, up = this.number(e, 'height', 45) * Math.PI / 180;
        return {
            way: [Math.cos(from) * Math.cos(up), Math.sin(from) * Math.cos(up), Math.sin(up)],
            colour: this.colour(e?.get('colour') ?? '#ffffff', e?.line),
            shades: this._laid(e, 'shades', 0), pixels: this._laid(e, 'pixels', 0),
        };
    }

    _laid(e, key, usual) {
        const value = this.number(e, key, usual), [least, most] = LAID[key];
        if (value < least || value > most)
            throw new ThemeError(`${key} is from ${least} to ${most}`, e.line);
        return value;
    }

    /** The ring round what the keyboard is on: it has to show on anything, whatever a theme says of it or not. */
    _readFocus(e) {
        const n = (key, usual, least, most) => Math.min(most, Math.max(least, this.number(e, key, usual)));
        return {
            colour: this.colour(e?.get('colour') ?? '#ffffff', e?.line), edge: this.colour(e?.get('edge') ?? '#000000', e?.line),
            width: n('width', 6, 4, 20), round: n('round', 14, 0, 500), inset: n('inset', 0, -20, 30),
        };
    }

    _readMaterial(e) {
        const colour = key => this.colour(e.get(key, '#808080'), e.line), n = (key, usual) => this.number(e, key, usual);
        return {
            dark: colour('dark'), base: colour('base'), bright: colour('light'),
            grain: n('grain', 0), size: Math.max(0.5, n('size', 5)), streak: Math.max(0.1, n('streak', 1)),
            shine: n('shine', 0.5), gloss: n('gloss', 24), wear: n('wear', 0),
            patina: e.has('patina') ? colour('patina') : null, amount: n('patina-amount', 0.4),
            turn: n('turn', 0) * Math.PI / 180, pattern: this._readPattern(e),
            shades: this._laid(e, 'shades', this.light.shades), pixels: this._laid(e, 'pixels', this.light.pixels),
        };
    }

    /** What it is laid of, or null */
    _readPattern(e) {
        const name = e.get('pattern');
        if (!name)
            return null;
        if (!Object.hasOwn(PATTERNS, name))
            throw new ThemeError(`pattern is one of: ${Object.keys(PATTERNS).join(', ')}`, e.line);
        const usual = PATTERNS[name], sizes = e.get('pattern-size', `${usual.w} ${usual.h}`).trim().split(/\s+/);
        const [w, h = w] = sizes.map(size => calc(size, {}, e.line));
        if (Math.min(w, h) < 2 || Math.max(w, h) > 1000)
            throw new ThemeError('pattern-size is from 2 to 1000', e.line);
        return {at: usual.at, w, h, joint: this._laid(e, 'joint', usual.joint), depth: this._laid(e, 'joint-depth', 1),
            vary: this._laid(e, 'vary', 0.12), colour: this.colour(e.get('joint-colour', e.get('dark', '#808080')), e.line)};
    }

    /**
     * {what for: its element}. Dockster's own signs are among them once the theme says what those are made of.
     */
    _readWidgets(section) {
        const all = new Map(), add = e => e.get('for', '').split(' ')
            .forEach(name => all.set(e.has('look') ? `${name}/${e.get('look')}` : name, e));
        if (section?.has('material')) {
            const sign = this.material(section);
            this.materials.set('sign', sign);
            this.materials.set('accent', section.has('accent') ? this.materialNamed(section.get('accent'), section) : sign);
            this._takeParts(readOwn('signs.xml')).forEach(add);
        }
        for (const e of section?.children ?? []) {
            if (e.name !== 'widget')
                throw new ThemeError(`There is no <${e.name}> here`, e.line);
            add(e);
        }
        return all;
    }

    /** Parts of Dockster's own, where the theme has none of that name. Gives the widgets among them. */
    _takeParts(all) {
        all.filter(e => e.name === 'define' && !this.parts.has(e.get('name'))).forEach(e => this.parts.set(e.get('name'), e));
        return all.filter(e => e.name === 'widget');
    }

    /** Whatever can be known to be wrong before anything is drawn. */
    _check(text) {
        this._checked = new Set();
        if (this._named.some(name => !BRINGS.includes(name)))
            throw new ThemeError(`widgets are some of: ${BRINGS.join(', ')}`, this.dock.line);
        for (const e of this.root.children) {
            if (!TOP.includes(e.name))
                throw new ThemeError(`There is no <${e.name}> here`, e.line);
            if (!['about', 'colours', 'light', 'material', 'widgets', 'define'].includes(e.name))
                this._checkSizes(e);
            if (!['about', 'colours', 'light', 'material', 'widgets'].includes(e.name))
                (e.name === 'define' ? this._filled.fill(e) : e).children
                    .forEach(child => this._checkPart(child, e.name === 'define' ? [e.get('name')] : []));
        }
        this._widgets.forEach(e => this._checkSizes(e));
        this._widgets.forEach(e => e.children.forEach(child => this._checkPart(child)));
        for (const e of this.crests) {
            if (!PLACES.includes(e.get('at', 'top')))
                throw new ThemeError(`at is one of: ${PLACES.join(', ')}`, e.line);
        }
        if (this.panel) {
            this._checkFrame(this.panel, ON_PANELS);
            this.panelStyle(); // (says what is wrong with it)
        }
        this._all('topbar').concat(this._all('topbutton')).forEach(e => this._checkFrame(e, ON_TOP));
        this._all('entry').forEach(e => this._checkFrame(e, ON_ENTRIES));
        this.topBarStyle();
        this.windowStyle();
        this.key = `${text}${[...this.files].join()}`; // another as soon as anything of it is
    }

    /** may: what can be in it; done: the parts that were gone through (they don't use themselves: _checkPart) */
    _checkFrame(e, may, outer = e, done = new Set()) {
        if (done.has(e))
            return;
        done.add(e);
        for (const child of e.children) {
            if (!may.includes(child.name))
                throw new ThemeError(`A <${outer.name}> can’t have a <${child.name}>`, child.line);
            this._checkFrame(child.name === 'use' ? this.part(child) : child, may, outer, done);
        }
    }

    _checkSizes(e) {
        if (e.has('when') && !(isLowered(e) && ['corner', 'orb'].includes(e.name)))
            throw new ThemeError('Only a <corner> or an <orb> can have when=“lowered”', e.line);
        for (const [key, [least, most]] of Object.entries(SIZES)) {
            if (!e.has(key) || key === 'lowered' && e.get(key) === 'no')
                continue;
            const size = this.number(e, key);
            if (size < least || size > most)
                throw new ThemeError(`${key} is from ${least} to ${most}`, e.line);
        }
    }

    _checkImage(e) {
        const name = e.get('file', '');
        for (const [key, all] of Object.entries(CHOICES)) {
            if (e.has(key) && !all.includes(e.get(key)))
                throw new ThemeError(`${key} is one of: ${all.join(', ')}`, e.line);
        }
        if (e.name === 'shader' && !name)
            return;
        if (!PICTURE.test(name))
            throw new ThemeError(`“${name}” isn’t the name of a picture: a png, jpg, webp or svg beside the theme`, e.line);
        if (this.files.has(name))
            return;
        if (this.files.size >= MOST_PICTURES)
            throw new ThemeError('There are too many pictures', e.line);
        let stamp = '';
        if (this.folder !== null) {
            const file = Gio.File.new_for_path(this.folder).resolve_relative_path(name);
            try {
                const info = file.query_info('standard::type,standard::size,time::modified,time::modified-usec',
                    Gio.FileQueryInfoFlags.NONE, null);
                if (info.get_file_type() !== Gio.FileType.REGULAR)
                    throw new Error('no file');
                stamp = `${info.get_modification_date_time().format('%s.%f')}-${info.get_size()}`;
            } catch {
                throw new ThemeError(`There is no picture “${name}”`, e.line);
            }
        }
        this.files.set(name, stamp);
    }

    /** around: names of the parts it is in. Each part is gone through once, however often it is used. */
    _checkPart(e, around = []) {
        if (!PARTS.includes(e.name))
            throw new ThemeError(`There is no <${e.name}>`, e.line);
        if (e.has('layout') && !LAYOUTS.includes(e.get('layout')))
            throw new ThemeError('layout is “dock” or “taskbar”', e.line);
        if (e.name === 'image' || e.name === 'shader')
            this._checkImage(e);
        if (e.name === 'sound' && e.has('like') && !Object.hasOwn(ALL_SOUNDS, e.get('like')))
            throw new ThemeError(`like is one of: ${Object.keys(ALL_SOUNDS).join(', ')}`, e.line);
        if (e.name === 'shader')
            readShader(e); // (says what is wrong with it)
        if (e.has('animate') && !MOVES.includes(e.get('animate')))
            throw new ThemeError(`animate is one of: ${MOVES.join(', ')}`, e.line);
        if ((e.name === 'icon' || e.name === 'symbol') && this.number(e, 'inset', 0) > 45)
            throw new ThemeError('inset is 45 at most', e.line);
        if (e.name === 'repeat' && e.has('take') && !TAKES.includes(e.get('take')))
            throw new ThemeError(`take is one of: ${TAKES.join(', ')}`, e.line);
        if (e.has('outline-colour'))
            this.colour(e.get('outline-colour'), e.line);
        for (const key of SOFT) {
            if (Number(e.get(key)) > SOFTEST) // (one that is worked out later ends there)
                throw new ThemeError(`${key} is ${SOFTEST} at most`, e.line);
        }
        if (e.name === 'symbol' && e.has('colour'))
            this.colour(e.get('colour'), e.line);
        if (e.name === 'plate' || e.name === 'symbol' && e.has('material'))
            this.material(e);
        if (e.name === 'use')
            this._checkUse(e, around);
        e.children.forEach(child => this._checkPart(child, around));
    }

    /** The part as it is, then with the settings it gets here: what is wrong with those is told with this line. */
    _checkUse(e, around) {
        const name = e.get('part'), part = this.part(e), usual = this._filled.fill(this.parts.get(name));
        if (around.includes(name))
            throw new ThemeError(`The part “${name}” uses itself`, e.line);
        for (const one of [usual, part]) {
            if (this._checked.has(one))
                continue;
            try {
                one.children.forEach(child => this._checkPart(child, [...around, name]));
            } catch (error) {
                throw one === usual || !(error instanceof ThemeError) ? error : new ThemeError(error.what, e.line);
            }
            this._checked.add(one);
        }
    }

    /** The part that a <use/> is for, with its settings filled in */
    part(e) {
        const name = e.get('part'), part = this.parts.get(name);
        if (!part)
            throw new ThemeError(`There is no part “${name}”`, e.line);
        return this._filled.fill(part, e);
    }

    /** Whether it says where the part goes */
    isPlaced(e) {
        return PLACED.some(key => e.has(key));
    }

    /** The first element of this name in another, also in the parts that uses; or null. */
    find(element, name) {
        return this._findIn(element, e => e.name === name);
    }

    _findIn(element, isIt, seen = new Set()) {
        for (const e of element?.children ?? []) {
            if (isIt(e))
                return e;
            const part = e.name === 'use' ? this.part(e) : e;
            const found = seen.has(part) ? null : this._findIn(part, isIt, seen.add(part));
            if (found)
                return found;
        }
        return null;
    }

    /** Something in it is only for the dock, or only for the taskbar: it looks different there. */
    differsByLayout(element) {
        if (!this._differs.has(element))
            this._differs.set(element, Boolean(this._findIn(element, e => e.has('layout'))));
        return this._differs.get(element);
    }

    // ---- What is for what ----

    /** Those only for this layout come first, and those for just this thing before the ones for all. */
    _for(kind, name, layout, isLow = false) {
        const all = this._all(kind).filter(e => e.get('layout', layout) === layout && isLowered(e) === isLow)
            .sort((a, b) => b.has('layout') - a.has('layout'));
        return all.find(e => e.get('for', '').split(' ').includes(name)) ?? all.find(e => e.get('for') === '*');
    }

    slot(name, layout) {
        return this._for('slot', name, layout) ?? this._for('slot', 'widget', layout) ?? this._for('slot', 'app', layout);
    }

    /** The strip in the corner of a taskbar that is the Show desktop button; null: that is a widget as others are */
    strip(layout) {
        return this._all('slot').find(e => e.get('for', '').split(' ').includes('show-desktop') &&
            e.get('layout', layout) === layout) ?? null;
    }

    /** The colour of what Dockster itself draws in the slots, [r, g, b]: as the one for widgets says. */
    ink(layout) {
        const symbol = this.find(this.slot('widget', layout), 'symbol');
        return this.colour(symbol?.get('colour') ?? '#ffffff', symbol?.line);
    }

    /** isLow: the one for while a window needs the room */
    orb(name, layout, isLow = false) {
        return this._for('orb', name, layout, isLow) ?? null;
    }

    get _named() {
        return this.dock.get('widgets', '').split(/\s+/).filter(Boolean);
    }

    /** The settings that show the widgets it was made with: the meters at its ends, and those it names. */
    brings(layout) {
        const all = new Set(this._named);
        for (const side of ['left', 'right']) {
            const here = METERS.filter(name => this.orb(name, layout)?.get('place') === side);
            const meter = here.some(name => this._named.includes(name)) ? null : here.find(name => !all.has(name));
            if (meter)
                all.add(meter);
        }
        return [...all].map(name => `show-${name}`);
    }

    /** isOwn: for one the user added, which may have a look of its own */
    separatorFor(isOwn) {
        const all = this._all('separator'), [added] = isOwn ? all.filter(e => e.get('for') === 'own') : [];
        return added ?? all.find(e => !e.has('for')) ?? null;
    }

    /** What is on the corner of an icon, or null. kind: count, sound or media */
    badge(kind, layout) {
        return this._for('badge', kind, layout) ?? null;
    }

    /** What the theme has for a widget, or null. name: of its setting, without show- */
    widget(name) {
        const own = this._widgets.get(name);
        if (METERS.includes(name)) {
            const orbs = this._all('orb').filter(e => e.get('place', 'row') === 'row' && !isLowered(e));
            return orbs.find(e => e.get('for', '').split(' ').includes(name)) ?? orbs.find(e => e.get('for') === '*') ?? null;
        }
        return own ?? null;
    }

    /**
     * Other looks of a widget, such as a record for the music: {look: its element}. The theme's own, and those that
     * Dockster makes of its materials (super-themes/parts/looks/), read once they are asked for.
     */
    looksOf(name) {
        const kind = METERS.includes(name) ? 'meter' : name;
        if (!this._looks.has(kind)) {
            const all = new Map(), file = `looks/${kind}.xml`;
            if (this.materials.has('sign') && ownPart(file).query_exists(null)) {
                if (!this._looks.size)
                    this._takeParts(readOwn('looks/common.xml'));
                this._takeParts(readOwn(file)).forEach(e =>
                    (e.get('for') === kind ? all : this._wide).set(e.get('look'), e));
            }
            for (const [key, e] of this._widgets) {
                if (key.startsWith(`${kind}/`))
                    all.set(key.slice(kind.length + 1), e);
            }
            all.forEach((e, look) => (e.id = `${kind}/${look}`));
            this._looks.set(kind, all);
        }
        return this._looks.get(kind);
    }

    /** One of those, or null. isWide: of the music, with the words that the theme has beside a cover */
    look(name, look, isWide = false) {
        const e = this.looksOf(name).get(look) ?? null, wide = isWide && this.widget(`${name}-wide`);
        if (!e || !wide)
            return e;
        const own = this._widgets.get(`${name}-wide/${look}`) ?? this._wide.get(look);
        const words = own?.children.some(child => child.name === 'text') ? []
            : wide.children.filter(child => child.name === 'text');
        return Object.assign(Object.create(Object.getPrototypeOf(wide)), wide,
            {id: `${name}-wide/${look}`, ...own && {attributes: own.attributes},
                children: [...(own ?? e).children, ...words]});
    }

    /** The ways it has to draw all its widgets, [look or null: the usual one, name]: none, or two and more */
    get styles() {
        const all = this._all('style').map(e => [e.get('look'), e.get('name', e.get('look', ''))]);
        return all.length > 1 ? all : [];
    }

    /** What a picture is asked for by (superPictures.js), and what is meant by that. */
    idOf(e) {
        return e.id ?? this.things.indexOf(e);
    }

    thing(id) {
        if (typeof id === 'number')
            return this.things[id];
        const [name, look] = id.split('/');
        return this.look(name.replace('-wide', ''), look, name.endsWith('-wide'));
    }

    /** {width, height} in units */
    sizeOf(e) {
        const size = this.number(e, 'size', 100), usual = e.name === 'orb' || e.name === 'corner' ? size : 100;
        return {width: this.number(e, 'width', usual), height: this.number(e, 'height', usual)};
    }

    /** What fly-outs and menus look like: colours as [r, g, b], and px; null: as ever */
    panelStyle() {
        const e = this.panel;
        if (!e)
            return null;
        const colour = (key, usual) => this.colour(e.get(key, usual), e.line), font = e.get('font', '');
        if (!FONT.test(font))
            throw new ThemeError(`“${font}” isn’t the name of a font`, e.line);
        const ground = colour('colour', '#202024'), accent = colour('accent', '#ffffff');
        return {
            colour: ground, ink: colour('ink', '#ffffff'), accent, font,
            accentInk: e.has('accent-ink') ? colour('accent-ink') : ground,
            button: e.has('button') ? colour('button') : null,
            edge: e.get('edges') === 'no' ? 0 : 1, // how much of thin lines round buttons and menus shows
            opacity: Math.min(1, Math.max(0, this.number(e, 'opacity', 1))),
            glass: Math.min(1, this.number(e, 'glass', 0.35)), // its opacity over a blur
            round: Math.max(0, this.number(e, 'round', 12)),
            frame: Math.min(120, Math.max(1, this.number(e, 'frame', 24))),
            padding: Math.min(80, Math.max(0, this.number(e, 'padding', 14))),
        };
    }

    /** GNOME's top bar: {height: px, ink: [r, g, b]}; null: the theme draws none */
    topBarStyle() {
        const e = this.topBar;
        if (!e)
            return null;
        const height = this.number(e, 'height', 32), ink = e.get('ink', this.panel?.get('ink') ?? '#ffffff');
        if (height < 24 || height > 80)
            throw new ThemeError('height of a <topbar> is from 24 to 80', e.line);
        return {height, ink: this.colour(ink, e.line)};
    }

    /**
     * The colours of apps' windows, as [r, g, b]: those of <windows>, else what goes with <panel>. null: the theme has
     * neither. What is written is always readable on what is behind it.
     */
    windowStyle() {
        const e = this.windows, panel = this.panelStyle();
        if (!e && !panel)
            return null;
        const own = (key, usual) => e?.has(key) ? this.colour(e.get(key), e.line) : usual;
        const colour = own('colour', panel?.colour ?? [32, 32, 36]);
        const ink = readable(own('ink', panel?.ink ?? [255, 255, 255]), colour);
        const accent = own('accent', panel?.accent ?? ink);
        const titlebar = own('titlebar', panel?.button ?? mix(colour, ink, 0.1));
        const sidebar = own('sidebar', isLight(colour) ? mix(colour, ink, 0.06) : mix(colour, [0, 0, 0], 0.25));
        const card = own('card', mix(colour, ink, 0.07));
        return {
            colour, ink: readable(ink, card), accent, accentText: readable(accent, colour),
            accentInk: readable(own('accent-ink', panel?.accentInk ?? colour), accent, 3), // (on buttons, in bold)
            titlebar, titlebarInk: readable(own('titlebar-ink', ink), titlebar),
            sidebar, sidebarInk: readable(own('sidebar-ink', ink), sidebar), card,
        };
    }

    /** What is behind a button in it, or null. name: activities, clock, system or other */
    topButton(name) {
        return this._for('topbutton', name, 'dock') ?? null;
    }

    /** What is behind an entry of the start menu, or null: a plain colour */
    get entry() {
        return this._all('entry')[0] ?? null;
    }

    corner(side, layout, isLow = false) {
        return this._all('corner').find(e => e.get('side') === side && e.get('layout', layout) === layout &&
            isLowered(e) === isLow) ?? null;
    }
}
