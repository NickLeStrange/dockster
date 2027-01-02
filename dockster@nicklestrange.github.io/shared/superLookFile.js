// SPDX-License-Identifier: GPL-2.0-or-later
//
// Reads what tools/superForge.js drew: look.json and its pictures. They are in a folder that other programs can write
// in too, and GNOME Shell shows them. So all that a theme can't have is looked for once more here, such as a shader
// that would keep the graphics card busy.

import Gio from 'gi://Gio';

import {readShader} from './superShader.js';

export const MOST_LAYERS = 300; // in one thing, as are these
export const MOST_SHADERS = 8;
export const MOST_FRAMES = 60;
export const MOST_SPARKS = 60;
export const LARGEST = 40e6; // px of one picture
const LONGEST = 8 << 20; // bytes of look.json
const FARTHEST = 1e9; // any number in it
const NUMBERS = ['x', 'y', 'w', 'h', 'r', 'opacity', 'delay', 'unit', 'seconds', 'speed', 'frames', 'rise', 'count',
    'room', 'shadow', 'outline', 'weight', 'spacing', 'inset', 'cut', 'round'];
/** What each kind can't be shown without (dock/superLook.js): numbers, unless FIELDS says otherwise */
const BOX = 'x y w h';
const NEEDS = Object.fromEntries(Object.entries({
    still: 'file', glow: 'file opacity seconds delay unit', hand: 'file x y', image: `file ${BOX} frames opacity seconds unit`,
    group: 'layers x y opacity unit seconds', state: 'layers when', shader: `${BOX} round speed opacity unit colours size code`,
    liquid: 'x y r look', text: `${BOX} room size weight spacing shadow colours`, bar: `${BOX} unit colour colours`,
    sparks: 'x y w rise count unit seconds colour', sheen: `${BOX} opacity seconds unit`, cover: `${BOX} round`,
    sound: `${BOX} opacity colours`, apps: BOX, logo: BOX, icon: 'inset', symbol: 'inset',
}).map(([kind, keys]) => [kind, keys.split(' ')]));
const isList = (value, length) => Array.isArray(value) && value.length === length && value.every(Number.isFinite);
const isColour = value => isList(value, 3);
const FIELDS = {
    file: value => typeof value === 'string', when: value => typeof value === 'string', layers: Array.isArray,
    code: value => typeof value === 'string', colour: isColour,
    colours: value => Array.isArray(value) && value.length > 0 && value.every(isColour),
    look: value => ['deep', 'colour', 'bright'].every(key => isColour(value?.[key])) &&
        ['speed', 'veins', 'bubbles', 'seed'].every(key => Number.isFinite(value[key])),
};
const PICTURE = /^\d{1,4}\.png$/, PNG = [0x89, 0x50, 0x4e, 0x47]; // how such a file begins

function need(isRight, what) {
    if (!isRight)
        throw new Error(`${what} isn’t as Dockster draws it`);
}

/** The first bytes of a file; not of a link or a pipe, which could be anything. */
function read(folder, name, most) {
    const file = folder.get_child(name);
    const info = file.query_info('standard::type,standard::size', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
    need(info.get_file_type() === Gio.FileType.REGULAR && info.get_size() > 0, name);
    const stream = file.read(null);
    try {
        return {bytes: stream.read_bytes(Math.min(most, info.get_size()), null).toArray(), size: info.get_size()};
    } finally {
        stream.close(null);
    }
}

function checkPicture(folder, name) {
    need(PICTURE.test(name), 'A picture’s name');
    const {bytes} = read(folder, name, 24), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    need(bytes.length === 24 && PNG.every((byte, i) => bytes[i] === byte), name);
    need(view.getUint32(16) * view.getUint32(20) <= LARGEST, name);
}

function checkNumbers(value) {
    if (typeof value === 'number')
        need(Math.abs(value) <= FARTHEST, 'A number');
    else if (value !== null && typeof value === 'object')
        Object.values(value).forEach(checkNumbers);
}

/** Its size with what is drawn round it (dock/superLook.js) */
function areaOf({kind, w = 0, h = 0, r = 0, rise = 0, unit = 0, room = 0}) {
    if (kind === 'liquid')
        return (2 * r) ** 2;
    const around = {bar: 5 * h, sparks: 30 * unit}[kind] ?? room;
    return (w + 2 * around) * ((kind === 'sparks' ? rise : h) + 2 * around);
}

/** What look.json in this folder says; throws if it isn't there, isn't whole, or has what no theme can. */
export function readLook(path) {
    const folder = Gio.File.new_for_path(path), {bytes, size} = read(folder, 'look.json', LONGEST);
    need(size <= LONGEST, 'look.json');
    const look = JSON.parse(new TextDecoder().decode(bytes));
    need(Array.isArray(look?.layers) && Number.isFinite(look.bleed), 'look.json');
    let count = 0, shaders = 0;
    const check = ({layers, ...layer}) => {
        need(++count <= MOST_LAYERS, 'What moves or changes');
        for (const key of NEEDS[layer.kind] ?? []) {
            const value = key === 'layers' ? layers : layer[key], isPair = key === 'size' && layer.kind === 'shader';
            need(isPair ? isList(value, 2) : (FIELDS[key] ?? Number.isFinite)(value), `The ${key} of a ${layer.kind}`);
        }
        checkNumbers(layer);
        need(NUMBERS.every(key => typeof (layer[key] ?? 0) === 'number'), 'A number');
        need(layer.at === undefined || isList(layer.at, 2), 'The place of a picture');
        need(Math.abs(areaOf(layer)) <= LARGEST, 'A size');
        need((layer.count ?? 0) <= MOST_SPARKS && (layer.frames ?? 0) <= MOST_FRAMES, 'A number');
        if (layer.file !== undefined)
            checkPicture(folder, layer.file);
        if (layer.kind === 'shader') {
            need(++shaders <= MOST_SHADERS, 'The number of shaders');
            readShader({text: layer.code, line: 0});
        }
        layers?.forEach(check);
    };
    checkNumbers(look.bleed);
    look.layers.forEach(check);
    return look;
}
