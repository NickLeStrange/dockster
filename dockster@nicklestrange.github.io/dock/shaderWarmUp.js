// SPDX-License-Identifier: GPL-2.0-or-later
//
// The first time the graphics card draws with a shader, a program has to be made for it, and all of the screen waits
// for that. So it is done while a theme loads (superLoading.js), on a dot that nobody sees, one shader at a time.

import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ShaderEffect} from './shaderEffect.js';

const FAINT = 1; // of 255: what is quite clear isn't drawn

const known = new Set(); // classes of effects: GNOME keeps the program of each

function effectsOn(actor) {
    const own = actor.get_effects().filter(effect => effect instanceof ShaderEffect).map(effect => effect.constructor);
    return [...own, ...actor.get_children().flatMap(effectsOn)];
}

/** The shaders on these actors that weren't drawn yet. */
export const newShadersOn = actors =>
    [...new Set(actors.filter(Boolean).flatMap(effectsOn))].filter(one => !known.has(one));

/** Has it drawn in the next frame. Gives the dot, to be destroyed after that. */
export function warmUp(shader) {
    known.add(shader);
    const dot = new St.Widget({width: 1, height: 1, opacity: FAINT});
    dot.add_effect(new shader());
    Main.layoutManager.uiGroup.add_child(dot);
    return dot;
}
