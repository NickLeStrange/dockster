// SPDX-License-Identifier: GPL-2.0-or-later
//
// What cats look like: the colours of a coat, and where on the body each is.

import {shadesOf} from './petModel.js';

const PINK = [240, 150, 156];
const isStripe = (along, many, wide) => (along * many) % 1 < wide;

/** Stripes over the back and around the legs and tail, and an M on the forehead. */
function tabby(name, [forward, up, side], along) {
    switch (name) {
    case 'body':
        return up < -0.35 ? 'pale' : up > -0.1 && isStripe(along + Math.abs(side) * 0.05, 4.2, 0.36) ? 'mark' : 'main';
    case 'neck':
        return forward > 0.35 && up < 0.5 ? 'pale' : 'main';
    case 'leg':
        return along > 0.72 ? 'pale' : isStripe(along + 0.1, 2.6, 0.36) ? 'mark' : 'main';
    case 'tail':
        return along > 0.86 || isStripe(along, 5, 0.4) ? 'mark' : 'main';
    case 'head':
        if (along) // the cheeks
            return forward > 0.3 && up < 0.1 ? 'pale' : 'main';
        return up > 0.5 && [0, 0.36].some(at => Math.abs(Math.abs(side) - at) < 0.09) ? 'mark'
            : Math.abs(side) > 0.8 && Math.abs(up + 0.05) < 0.12 ? 'mark' : 'main';
    default:
        return {muzzle: 'pale', inner: 'inner'}[name] ?? 'main';
    }
}

/** Dark, with a white chest, face and socks. */
function tuxedo(name, [forward, up, side], along) {
    switch (name) {
    case 'body':
        return up < -0.45 || along > 0.85 && forward > 0.55 ? 'pale' : 'main';
    case 'neck':
        return forward > 0.2 ? 'pale' : 'main';
    case 'leg':
        return along > 0.55 ? 'pale' : 'main';
    case 'head':
        return along ? forward > 0.25 && up < 0.35 ? 'pale' : 'main'
            : forward > 0.5 && Math.abs(side) < 0.16 - up * 0.2 ? 'pale' : 'main';
    default:
        return {muzzle: 'pale', inner: 'inner'}[name] ?? 'main';
    }
}

/** Pale, with a dark face, ears, feet and tail. */
function points(name, [forward, up], along) {
    switch (name) {
    case 'leg':
        return along > 0.45 ? 'mark' : 'main';
    case 'head':
        return forward > 0.62 && up < 0.42 ? 'mark' : 'main';
    default:
        return {muzzle: 'mark', ear: 'mark', tail: 'mark', inner: 'inner'}[name] ?? 'main';
    }
}

/** Patches: [along, up, side, how large, which]; the last that is there counts. */
const patchOf = (patches, [along, up, side]) => patches.findLast(([a, u, s, r]) =>
    Math.hypot((along - a) * 1.7, up - u, (side - s) * 0.8) < r)?.[4] ?? 'main';

/** White, with patches of ginger and black: no two sides are the same. */
function calico(name, [forward, up, side], along, which) {
    switch (name) {
    case 'body':
        return patchOf([[0.05, 0.6, 0.5, 0.75, 'mark'], [0.5, 0.75, 0.3, 0.52, 'dark'], [0.95, 0.8, 0.7, 0.5, 'mark'],
            [0.15, 0.7, -0.8, 0.6, 'dark'], [0.75, 0.7, -0.8, 0.55, 'mark']], [along, up, side]);
    case 'leg':
        return along < 0.3 ? ['dark', 'mark', 'main', 'mark'][which] : 'main';
    case 'tail':
        return along < 0.42 ? 'mark' : along < 0.9 ? 'dark' : 'main';
    case 'head':
        if (along) // the cheeks
            return Math.abs(side) > 0.35 && Math.abs(up + 0.15) < 0.4 ? 'blush' : 'main';
        return up > -0.05 && side > 0.16 + forward * 0.12 ? 'mark' : up > 0 && side < -0.2 - forward * 0.12 ? 'dark' : 'main';
    case 'ear':
        return which > 0 ? 'mark' : 'dark';
    default:
        return name === 'inner' ? 'inner' : 'main';
    }
}

/** Golden, with spots like a leopard's. */
function bengal(name, normal, along) {
    const [forward, up, side] = normal;
    if (name === 'body') {
        if (up < -0.4)
            return 'pale';
        const across = along * 5, down = Math.atan2(side, up) * 1.9 + (Math.floor(across) % 2) * 0.5 + 9;
        return Math.hypot(across % 1 - 0.5, down % 1 - 0.5) < 0.3 ? 'mark' : 'main';
    }
    return name === 'neck' && forward < 0.35 ? 'main' : tabby(name, normal, along);
}

const plain = name => name === 'inner' ? 'inner' : 'main';

/** eyes: one colour, or one for each */
const coat = (colourOf, {eyes, nose = [226, 112, 124], main, mark = main, pale = main, inner = PINK, ...more}) => ({
    colourOf, eyes: Array.isArray(eyes[0]) ? eyes : [eyes, eyes], nose,
    shades: Object.fromEntries(Object.entries({main, mark, pale, inner, ...more})
        .map(([name, colour]) => [name, shadesOf(colour)])),
});

export const COATS = {
    calico: coat(calico, {main: [250, 246, 242], mark: [240, 150, 62], dark: [66, 58, 72], blush: [255, 204, 196],
        eyes: [120, 196, 92]}),
    ginger: coat(tabby, {main: [240, 152, 66], mark: [204, 98, 40], pale: [255, 236, 208], eyes: [116, 190, 84]}),
    grey: coat(tabby, {main: [142, 146, 162], mark: [86, 88, 108], pale: [232, 232, 238], eyes: [236, 190, 70]}),
    tuxedo: coat(tuxedo, {main: [72, 70, 88], pale: [246, 244, 246], eyes: [150, 214, 96]}),
    siamese: coat(points, {main: [244, 228, 202], mark: [116, 84, 76], eyes: [92, 176, 240], inner: [196, 140, 132],
        nose: [70, 46, 50]}),
    bengal: coat(bengal, {main: [226, 170, 98], mark: [104, 62, 42], pale: [250, 230, 196],
        eyes: [112, 200, 130]}),
    russian: coat(plain, {main: [118, 130, 156], eyes: [122, 220, 110], inner: [176, 140, 156], nose: [82, 78, 98]}),
    black: coat(plain, {main: [54, 50, 64], eyes: [250, 204, 70], inner: [120, 84, 100], nose: [96, 70, 84]}),
    white: coat(plain, {main: [250, 248, 250], eyes: [[98, 180, 244], [240, 184, 60]]}),
};
