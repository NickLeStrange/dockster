// SPDX-License-Identifier: GPL-2.0-or-later
//
// Looks that the user made. Each has a folder in Dockster's own, with look.json and its pictures (PNG): nothing in it
// is ever run. look.json has a name, the kind of widget it is for, and `parts` that are drawn one over the other
// (docs/own-looks.md). The setting `own-looks` says which widget has which; the settings window makes them
// (prefs/lookMaker.js).

import Cairo from 'cairo';
import GLib from 'gi://GLib';

import {parseColour} from './colours.js';
import {_} from './language.js';
import {decode} from './openssl.js';
import {Looks} from './pen.js';
import {dataFile, readFile} from './storage.js';

const KEY = 'own-looks', PREFIX = 'own:';
export const LOOK_FILE = 'look.json';
const MOST_PARTS = 24, MOST_TEXT = 80, MOST_FRAMES = 120;
const ID = /^[\w-]{1,64}$/, PICTURE = /^[\w-]{1,64}\.png$/;
const TURN = 2 * Math.PI;

/**
 * The kinds of widget: the settings of their looks; how wide and, on the desktop, how high a look is if it doesn't say;
 * what a text can have in it, each with the widest it gets; and what may be so, for parts that only show then. icon:
 * the widget puts one in it
 */
export const WIDGET_KINDS = {
    clock: {keys: ['digital-clock-look', 'analog-clock-look', 'desktop-digital-look', 'desktop-analog-look'],
        width: 1, height: 2.4,
        fields: {time: '08:08', hours: '08', minutes: '08', half: 'PM', weekday: '', day: '28', month: '', year: '2028',
            date: ''}, states: []},
    calendar: {keys: ['calendar-look', 'desktop-calendar-look'], width: 1, height: 3,
        fields: {weekday: '', day: '28', month: '', year: '2028', date: ''}, states: []},
    weather: {keys: ['weather-look', 'desktop-weather-look'], width: 1, height: 2.4,
        fields: {temperature: '-18°', high: '-18°', low: '-18°', conditions: '', place: ''},
        states: ['clear', 'partly', 'cloudy', 'showers', 'rain', 'storm', 'snow', 'fog', 'wind', 'day', 'night']},
    meter: {keys: ['meter-look', 'desktop-meter-look'], width: 1, height: 2.4, fields: {name: 'CPU', value: '88%'},
        states: ['high']},
    notifications: {keys: ['notifications-look'], width: 1, fields: {}, states: ['waiting', 'quiet']},
    trash: {keys: ['trash-look'], width: 1, fields: {}, states: ['empty', 'full']},
    button: {keys: ['notes-look', 'mindmaps-look', 'clipboard-look', 'passwords-look', 'screenshot-look',
        'magnifier-look', 'startup-look', 'pet-look'],
        width: 1, fields: {}, states: []},
    start: {keys: ['start-menu-look'], width: 1, fields: {}, states: [], icon: [0.19, 0.19, 0.62]},
    tray: {keys: ['tray-look'], width: 1.75, fields: {}, states: [],
        icons: [[0.2, 0.31, 0.38], [0.685, 0.31, 0.38], [1.17, 0.31, 0.38]]},
    workspaces: {keys: ['workspaces-look'], width: 1, fields: {number: '8'}, states: ['current']},
    apps: {keys: ['background-apps-look'], width: 1, fields: {}, states: [], icon: [0.19, 0.19, 0.62]},
    music: {keys: ['music-look', 'desktop-music-look'], width: 3.6, height: 1.8, fields: {title: '', artist: ''},
        states: ['playing', 'paused'], icon: [0.09, 0.09, 0.82]},
    card: {keys: ['desktop-card-look'], width: 2.85, height: 1.35, fields: {name: 'Clipboard', detail: ''}, states: [],
        icon: [0.16, 0.16, 0.68]},
};
export const kindOf = key => Object.keys(WIDGET_KINDS).find(kind => WIDGET_KINDS[kind].keys.includes(key));

/**
 * How a part can move: as for Pen.moving(), or what it does itself; seconds: for each time, if the part doesn't say.
 */
export const PART_MOVES = {
    sway: {turn: 0.035, seconds: 3}, float: {up: 0.04, seconds: 3}, slide: {over: 0.05, seconds: 3},
    breathe: {size: 0.06, seconds: 3},
    shake: {turn: 0.03, seconds: 0.4}, spin: {seconds: 8}, blink: {seconds: 1.6},
};

const isNumber = value => typeof value === 'number' && Number.isFinite(value);

function numberOf(value, usual, low, high) {
    if (value === undefined)
        return usual;
    if (!isNumber(value) || value < low || value > high)
        throw new Error(_('{value} isn’t a number from {low} to {high}', {value: JSON.stringify(value), low, high}));
    return value;
}

function oneOf(value, usual, choices) {
    if (value === undefined)
        return usual;
    if (!choices.includes(value))
        throw new Error(_('“{value}” isn’t one of: {choices}', {value: `${value}`, choices: choices.join(', ')}));
    return value;
}

/** null: the colour of what is straight on the dock. */
function colourOf(value) {
    if (value === undefined || value === 'dock')
        return null;
    const colour = parseColour(`${value}`);
    if (!colour)
        throw new Error(_('“{value}” isn’t a colour such as #3584e4', {value: `${value}`}));
    return colour;
}

const squareOf = value => {
    if (!Array.isArray(value) || value.length !== 3)
        throw new Error(_('an icon needs three numbers: from the left, from the top, and its size'));
    return value.map(number => numberOf(number, 0, -1, 8));
};

/** What can be in a look: each makes, from how look.json has it, draw(p, facts, ink, box). */
const PARTS = {
    picture(part, _kind, pictureOf) {
        if (!PICTURE.test(part.picture))
            throw new Error(_('“{value}” isn’t the name of a PNG picture', {value: `${part.picture}`}));
        const surface = pictureOf(part.picture);
        const frames = numberOf(part.frames, 1, 1, MOST_FRAMES);
        const columns = numberOf(part.columns, frames, 1, frames);
        const [w, h] = [surface.getWidth() / columns, surface.getHeight() / Math.ceil(frames / columns)];
        const seconds = numberOf(part.seconds, 1, 0.1, 600);
        return ({cr, alpha}, _facts, _ink, box, goes) => {
            const frame = Math.min(frames - 1, Math.floor(goes(seconds) * frames));
            const scale = Math.min(box.w / w, box.h / h);
            cr.save();
            cr.translate(box.x + (box.w - w * scale) / 2, box.y + (box.h - h * scale) / 2);
            cr.scale(scale, scale);
            cr.rectangle(0, 0, w, h);
            cr.clip();
            cr.setSourceSurface(surface, -(frame % columns) * w, -Math.floor(frame / columns) * h);
            cr.paintWithAlpha(alpha);
            cr.restore();
        };
    },
    box(part) {
        const colour = colourOf(part.colour);
        const round = numberOf(part.round, 0.2, 0, 1);
        const line = numberOf(part.line, 0, 0, 0.5);
        return ({pen, alpha}, _facts, ink, {x, y, w, h}) =>
            pen.box(x, y, w, h, Math.min(w, h) / 2 * round, colour ?? ink, {alpha, ...line && {line}});
    },
    text(part, kind) {
        const text = `${part.text}`, {fields} = WIDGET_KINDS[kind], colour = colourOf(part.colour);
        if (text.length > MOST_TEXT)
            throw new Error(_('a text can have {count} letters at most', {count: MOST_TEXT}));
        const wrong = [...text.matchAll(/\{(\w+)\}/g)].find(([, name]) => !Object.hasOwn(fields, name));
        if (wrong)
            throw new Error(_('“{value}” isn’t one of: {choices}',
                {value: wrong[0], choices: Object.keys(fields).map(name => `{${name}}`).join(', ')}));
        const fill = facts => text.replace(/\{(\w+)\}/g, (_all, name) => facts[name] ?? '');
        const options = {font: `${part.font ?? 'Sans'}`, weight: numberOf(part.weight, 700, 100, 1000),
            left: part.align === 'left'};
        return ({pen, alpha}, facts, ink, {x, y, w, h}) => {
            const like = {...facts, ...Object.fromEntries(Object.entries(fields).filter(([, widest]) => widest))};
            pen.text(fill(facts), x, y, w, h, colour ?? ink, {...options, alpha, like: fill(like)});
        };
    },
    hand(part) {
        const hand = oneOf(part.hand, 'hour', ['hour', 'minute', 'second']);
        const colour = colourOf(part.colour);
        const thick = numberOf(part.thickness, 0.05, 0.005, 0.5);
        return ({pen, alpha}, {now, seconds}, ink, {x, y, w, h}) => {
            if (!now || hand === 'second' && !seconds)
                return;
            const [hours, minutes, secs] = [now.getHours(), now.getMinutes(), now.getSeconds()];
            const turn = {hour: (hours % 12 + minutes / 60) / 12, minute: minutes / 60, second: secs / 60}[hand] * TURN;
            const [cx, cy, long] = [x + w / 2, y + h / 2, Math.min(w, h) / 2];
            pen.line([[cx, cy], [cx + Math.sin(turn) * long, cy - Math.cos(turn) * long]], thick, colour ?? ink,
                {alpha});
        };
    },
    level(part) {
        const shape = oneOf(part.level, 'bar', ['bar', 'column', 'ring']);
        const colour = colourOf(part.colour);
        const thick = numberOf(part.thickness, 0.1, 0.005, 0.5);
        return ({pen, alpha}, {fraction}, ink, {x, y, w, h}) => {
            const full = Math.max(0, Math.min(1, fraction ?? 0));
            const fill = colour ?? ink;
            const faint = {alpha: alpha * 0.22};
            if (shape === 'ring') {
                const [cx, cy, r] = [x + w / 2, y + h / 2, (Math.min(w, h) - thick) / 2];
                pen.arc(cx, cy, r, 0, 1, thick, fill, faint);
                if (full > 0.005)
                    pen.arc(cx, cy, r, 0, full, thick, fill, {alpha});
                return;
            }
            const round = Math.min(w, h) / 2;
            const long = shape === 'bar' ? Math.max(2 * round, w * full) : Math.max(2 * round, h * full);
            pen.box(x, y, w, h, round, fill, faint);
            if (full > 0)
                pen.box(x, shape === 'bar' ? y : y + h - long, shape === 'bar' ? long : w, shape === 'bar' ? h : long,
                    round, fill, {alpha});
        };
    },
};
const TYPES = Object.keys(PARTS);

/** What a widget has to show, as a look's texts and conditions know it: `is`: what is so now. */
function factsOf(kind, data) {
    const isDegrees = value => isNumber(value) ? `${Math.round(value)}°` : '–';
    switch (kind) {
    case 'weather':
        return {temperature: `${data.temp}`, high: isDegrees(data.high), low: isDegrees(data.low),
            conditions: data.text, place: data.place,
            is: [data.kind, data.day ? 'day' : 'night']};
    case 'meter':
        return {name: data.name, value: data.text, fraction: data.fraction, is: data.fraction >= 0.9 ? ['high'] : []};
    case 'notifications':
        return {is: [data.waiting && 'waiting', data.quiet && 'quiet']};
    case 'trash':
        return {is: [data]};
    case 'workspaces':
        return {number: data.index + 1, is: data.current ? ['current'] : []};
    case 'music':
        return {title: data.title, artist: data.artist, is: [data.playing ? 'playing' : 'paused']};
    case 'clock':
        return {...data, time: `${data.hours}:${data.minutes}${data.half && ` ${data.half}`}`, is: []};
    default:
        return {...data, is: []};
    }
}

function conditionOf(when, kind) {
    const all = [when ?? []].flat().map(state => `${state}`);
    all.forEach(state => oneOf(state.replace(/^!/, ''), '', WIDGET_KINDS[kind].states));
    return is => all.every(state => state.startsWith('!') ? !is.includes(state.slice(1)) : is.includes(state));
}

function readyPart(part, kind, whole, pictureOf) {
    const type = TYPES.find(name => part?.[name] !== undefined);
    if (!type)
        throw new Error(_('it needs one of: {choices}', {choices: TYPES.join(', ')}));
    const draw = PARTS[type](part, kind, pictureOf), shows = conditionOf(part.when, kind);
    const place = {x: numberOf(part.x, 0, -8, 8), y: numberOf(part.y, 0, -2, 2),
        w: numberOf(part.width, whole, 0.01, 8), h: numberOf(part.height, 1, 0.01, 2)};
    const alpha = numberOf(part.opacity, 1, 0, 1);
    const name = oneOf(part.move, null, Object.keys(PART_MOVES));
    const strength = numberOf(part.strength, 1, 0.1, 5);
    const moves = name &&
        {...PART_MOVES[name], ...part.pace !== undefined && {seconds: numberOf(part.pace, 1, 0.1, 600)}};
    for (const way of ['turn', 'up', 'over', 'size']) {
        if (moves?.[way])
            moves[way] *= strength;
    }
    /** extra: how much wider a card is, as its picture is */
    return {isMoving: Boolean(name) || part.frames > 1, draw(pen, facts, ink) {
        if (!shows(facts.is))
            return;
        const {extra = 0} = facts;
        const isAfter = place.x > 0.5;
        const isWide = !isAfter && place.w > whole / 2;
        const box = {...place, x: place.x + (isAfter ? extra : 0), w: place.w + (isWide ? extra : 0)};
        const now = {pen, cr: pen.cr, alpha: name === 'blink' ? alpha * pen.pulse(moves.seconds, 0, 0.15) : alpha};
        const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2];
        const drawn = () => draw(now, facts, ink, box, seconds => pen.goes(seconds));
        if (name === 'spin')
            pen.turning(cx, cy, moves.seconds, drawn);
        else if (name && name !== 'blink')
            pen.moving(cx, name === 'sway' || name === 'shake' ? box.y : cy, moves, drawn);
        else
            drawn();
    }};
}

/**
 * A look as pen.js has them, from what look.json says; throws an Error that tells what is wrong with it.
 * pictureOf(name): its surface
 */
export function readyLook(told, pictureOf) {
    const kind = oneOf(told?.widget, undefined, Object.keys(WIDGET_KINDS));
    if (!kind)
        throw new Error(_('It doesn’t say which widget it’s for.'));
    if (!Array.isArray(told.parts) || !told.parts.length || told.parts.length > MOST_PARTS)
        throw new Error(_('A look needs 1 to {count} parts.', {count: MOST_PARTS}));
    const usual = WIDGET_KINDS[kind], aspect = numberOf(told.width, usual.width, 0.3, 6);
    const parts = told.parts.map((part, i) => {
        try {
            return readyPart(part, kind, aspect, pictureOf);
        } catch (e) {
            throw new Error(_('Part {number}: {problem}', {number: i + 1, problem: e.message}));
        }
    });
    return {
        kind, aspect, name: `${told.name ?? ''}`.slice(0, MOST_TEXT) || _('My look'),
        size: numberOf(told.height, usual.height ?? 1, 0.5, 8),
        isMoving: parts.some(part => part.isMoving), colour: colourOf(told.colour) && told.colour,
        ...usual.icon && {icon: told.icon === undefined ? usual.icon : squareOf(told.icon)},
        ...usual.icons &&
            {places: told.icons === undefined
                ? usual.icons
                : usual.icons.map((_place, i) => squareOf(told.icons?.[i]))},
        draw(p, data, ink) {
            const facts = {extra: data?.extra, ...factsOf(kind, data)};
            parts.forEach(part => part.draw(p, facts, ink));
        },
    };
}

export const lookFolder = id => dataFile('looks', id);
export const ownName = id => `${PREFIX}${id}`;
/** Of a look's name, or null if it isn't the user's own. */
export const ownId = name => name.startsWith(PREFIX) ? name.slice(PREFIX.length) : null;
/** One of the user's own by its name, or null. */
export const ownLook = name => Looks.added.get(name) ?? null;

/** What gets a picture of that folder by its name, for readyLook(). */
export const pictureIn = folder => name => {
    const file = folder.get_child(name);
    if (!file.query_exists(null))
        throw new Error(_('There is no “{name}” in that folder.', {name}));
    return Cairo.ImageSurface.createFromPNG(file.get_path());
};

/** What look.json in a folder says, or null if there is none. */
export async function readLook(folder) {
    const bytes = await readFile(folder.get_child(LOOK_FILE));
    return bytes && JSON.parse(decode(bytes));
}

/** From then on it can be used. Says whether it is there; throws if something is wrong with it. */
export async function loadLook(id) {
    if (!ID.test(id))
        return false;
    const folder = lookFolder(id), told = await readLook(folder);
    if (told)
        Looks.added.set(ownName(id), readyLook(told, pictureIn(folder)));
    return Boolean(told);
}

export const forgetLook = id => Looks.added.delete(ownName(id));

/** The user's own that widgets have now: {the setting of a look: its id}. */
export const chosenOwn = settings => settings.get_value(KEY).deepUnpack();

export function chooseOwn(settings, key, id) {
    const {[key]: old, ...others} = chosenOwn(settings);
    if ((id ?? undefined) !== old)
        settings.set_value(KEY, new GLib.Variant('a{ss}', id ? {...others, [key]: id} : others));
}

/** Wherever the one was, the other is. */
export function replaceOwn(settings, old, id) {
    for (const [key, chosen] of Object.entries(chosenOwn(settings))) {
        if (chosen === old)
            chooseOwn(settings, key, id);
    }
}

/** The name of the look that a widget has, by the setting for it: for Looks.get(). */
export function lookName(settings, key) {
    const id = settings.get_value(KEY).lookup_value(key, null)?.unpack(), name = id && ownName(id);
    return name && Looks.added.get(name)?.kind === kindOf(key) ? name : settings.get_string(key);
}
