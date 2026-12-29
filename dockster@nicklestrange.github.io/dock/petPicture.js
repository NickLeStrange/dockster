// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pet's pictures on the screen. Each is drawn (petModel.js) the first time it is needed, and kept.

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import St from 'gi://St';

import {COATS} from '../shared/petCoats.js';
import {drawPet, HEIGHT, WIDTH} from '../shared/petModel.js';
import {MOVES} from '../shared/petPoses.js';
import {drawSign} from '../shared/petSigns.js';
import {drawMarks} from '../shared/petThings.js';

const {NEAREST} = Clutter.ScalingFilter; // each pixel stays a square

function contentOf(bytes, width, height) {
    const content = St.ImageContent.new_with_preferred_size(width, height);
    content.set_bytes(global.stage.context.get_backend().get_cogl_context(), bytes, Cogl.PixelFormat.RGBA_8888,
        width, height, width * 4);
    return content;
}

/** The part of a picture that has something on it: {x, y, width, height} */
function filled(bytes) {
    let [left, top, right, bottom] = [WIDTH, HEIGHT, 0, 0];
    for (let i = 3; i < bytes.length; i += 4) {
        if (!bytes[i])
            continue;
        const at = (i - 3) / 4, x = at % WIDTH, y = Math.floor(at / WIDTH);
        [left, top] = [Math.min(left, x), Math.min(top, y)];
        [right, bottom] = [Math.max(right, x + 1), Math.max(bottom, y + 1)];
    }
    return {x: left, y: top, width: right - left, height: bottom - top};
}

export class PetPictures {
    constructor() {
        this._kept = new Map();
        this._coat = '';
    }

    /** One on its way between two poses: it isn't kept. */
    draw(coat, pose, isMirrored) {
        const bytes = drawPet(COATS[coat] ?? COATS.ginger, pose, isMirrored);
        return {content: contentOf(bytes, WIDTH, HEIGHT), box: filled(bytes)};
    }

    /** {content, box}: box: the part with the pet on it */
    get(coat, move, index, isMirrored) {
        if (coat !== this._coat)
            this._kept.clear();
        this._coat = coat;
        const key = `${move} ${index} ${isMirrored}`;
        if (!this._kept.has(key))
            this._kept.set(key, this.draw(coat, MOVES[move][1][index], isMirrored));
        return this._kept.get(key);
    }
}

export const makePicture = () => {
    const actor = new Clutter.Actor();
    actor.set_content_scaling_filters(NEAREST, NEAREST);
    return actor;
};

/** drawn: {width, height, bytes}; px: of the screen for one of its own */
export function setPicture(actor, {width, height, bytes}, px) {
    actor.content = contentOf(bytes, width, height);
    actor.set_size(width * px, height * px);
}

/** Where it scratched. */
export function makeMarks(px) {
    const actor = makePicture();
    setPicture(actor, drawMarks(), px);
    return actor;
}

export function makeSign(name, px) {
    const actor = makePicture();
    setPicture(actor, drawSign(name), px);
    return actor;
}
