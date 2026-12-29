// SPDX-License-Identifier: GPL-2.0-or-later
//
// Small signs over the pet's head, in pixels: each letter is one of its colours.

const COLOURS = {k: [38, 26, 40], r: [236, 72, 98], p: [255, 160, 176], b: [122, 176, 255], y: [255, 208, 74],
    n: [140, 92, 62], l: [186, 130, 90]};

export const SIGNS = {
    heart: ['.kk.kk.', 'kprkrrk', 'krrrrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...'],
    sleep: ['kkkkkk', 'kbbbbk', 'kkkbbk', '.kbbk.', 'kbbkkk', 'kbbbbk', 'kkkkkk'],
    cross: ['.k...k.', 'krk.krk', '.kr.rk.', '.......', '.kr.rk.', 'krk.krk', '.k...k.'],
    food: ['..kkkk..k', '.kbbbbkkb', 'kbkbbbbbk', 'kbbbbbbbk', '.kbbbbkkb', '..kkkk..k'],
    water: ['...k...', '..kbk..', '.kbbbk.', 'kbbbbbk', 'kbbbbbk', '.kbbbk.', '..kkk..'],
    litter: ['...kk...', '..klnk..', '.klnnnk.', '..knnk..', '.klnnnk.', 'klnnnnnk', '.kkkkkk.'],
    surprise: ['.kkk.', '.kyk.', '.kyk.', '.kyk.', '.kkk.', '.kyk.', '.kkk.'],
};

/** {width, height, bytes: red, green, blue and opacity of each pixel} */
export function drawSign(name) {
    const rows = SIGNS[name], width = rows[0].length;
    return {width, height: rows.length, bytes: new Uint8Array(rows.flatMap(row => [...row]
        .flatMap(key => COLOURS[key] ? [...COLOURS[key], 255] : [0, 0, 0, 0])))};
}
