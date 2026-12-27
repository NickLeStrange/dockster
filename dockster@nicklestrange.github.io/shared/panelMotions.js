// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a panel, such as the start menu, comes from the dock and goes back. Only sums: the dock (dock/panelMotion.js) and
// the settings window (prefs/motionPreview.js) both show them.
//
// Each is what differs from being there, before it has come. out: away from the dock, px; along: beside it, px; wide,
// tall: its size; turn: in degrees, in the plane of the screen; lean: the same, out of it, about the dock's edge;
// alpha. from: what stays where it is while it grows: the 'arrow', which is where its icon is, the 'edge' at the dock, or
// its 'middle'. How it goes there: ease (see EASES); ms: how long at a speed of 100%.

export const HERE = {out: 0, along: 0, wide: 1, tall: 1, turn: 0, lean: 0, alpha: 1};

const PANEL_MOTIONS = {
    fade: {alpha: 0, ms: 200},
    slide: {out: -70, alpha: 0, ms: 240, ease: 'cubic'},
    grow: {wide: 0.1, tall: 0.1, alpha: 0, from: 'arrow', ms: 260, ease: 'cubic'},
    pop: {wide: 0.7, tall: 0.7, alpha: 0, from: 'arrow', ms: 320, ease: 'back'},
    bounce: {out: -160, alpha: 0, ms: 560, ease: 'bounce'},
    unroll: {tall: 0.02, alpha: 0.3, from: 'edge', ms: 280, ease: 'cubic'},
    unfold: {wide: 0.02, alpha: 0.3, from: 'middle', ms: 280, ease: 'cubic'},
    drift: {along: -90, alpha: 0, ms: 280, ease: 'cubic'},
    zoom: {wide: 1.35, tall: 1.35, alpha: 0, from: 'middle', ms: 260, ease: 'cubic'},
    swing: {lean: 80, alpha: 0, from: 'edge', ms: 420, ease: 'back'},
    spin: {turn: -90, wide: 0.2, tall: 0.2, alpha: 0, from: 'arrow', ms: 380, ease: 'cubic'},
};

/** What is chosen for the 'start-menu', the 'panels' or the 'menus': {name, speed}, speed in %. */
export function chosenFor(settings, kind) {
    const isOwn = kind === 'menus' && settings.get_string('menus-animation') !== 'same';
    return {name: settings.get_string(`${kind === 'menus' && !isOwn ? 'panels' : kind}-animation`),
        speed: settings.get_int(isOwn ? 'menus-speed' : 'panels-speed')};
}

/** null: that name is 'none' or 'gnome'. */
export const panelMotion = name => PANEL_MOTIONS[name]
    ? {...HERE, from: 'edge', ease: 'quad', ...PANEL_MOTIONS[name]}
    : null;

/** For the settings window: from 0 to 1, as GNOME's easing of that name goes. */
export const EASES = {
    quad: t => t * (2 - t),
    cubic: t => 1 - (1 - t) ** 3,
    back: t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
    bounce: t => {
        const [n, d] = [7.5625, 2.75];
        const at = [[1 / d, 0, 0], [2 / d, 1.5 / d, 0.75], [2.5 / d, 2.25 / d, 0.9375],
            [Infinity, 2.625 / d, 0.984375]].find(([to]) => t < to);
        return n * (t - at[1]) ** 2 + at[2];
    },
};
