// SPDX-License-Identifier: GPL-2.0-or-later
//
// Icons without their own colours: in black and white, or all in one colour, as the `icon-tint` setting says.

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';

import {parseColour} from '../shared/colours.js';
import {accentColour} from './accent.js';

const NAME = 'dockster-tint';

function inColour([red, green, blue]) {
    return new Clutter.ColorizeEffect({tint: new Cogl.Color({red, green, blue, alpha: 255})});
}

function makeEffect(settings) {
    switch (settings.get_string('icon-tint')) {
    case 'grey':
        return new Clutter.DesaturateEffect({factor: 1});
    case 'accent':
        return inColour(accentColour());
    case 'colour':
        return inColour(parseColour(settings.get_string('icon-tint-colour')) ?? accentColour());
    default:
        return null;
    }
}

/** picture: an icon's (IconImage) */
export function syncTint(picture, settings) {
    picture.remove_effect_by_name(NAME);
    const effect = makeEffect(settings);
    if (effect)
        picture.add_effect_with_name(NAME, effect);
}
