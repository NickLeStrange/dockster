// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where a dock can be: at an edge of the screen, at one of its ends or in the middle, or free, wherever the user
// dragged it. None of it is for a taskbar, but which edge.

import {N_} from './language.js';

/** [edge, where along it, what that is called], in the order of the menu. */
export const PLACES = [
    ['bottom', 'start', N_('Bottom Left')], ['bottom', 'centre', N_('Bottom Middle')],
    ['bottom', 'end', N_('Bottom Right')],
    ['top', 'start', N_('Top Left')], ['top', 'centre', N_('Top Middle')], ['top', 'end', N_('Top Right')],
    ['left', 'start', N_('Left Side, Top')], ['left', 'centre', N_('Left Side, Middle')],
    ['left', 'end', N_('Left Side, Bottom')],
    ['right', 'start', N_('Right Side, Top')], ['right', 'centre', N_('Right Side, Middle')],
    ['right', 'end', N_('Right Side, Bottom')],
];
const ALONG = {start: 0.05, centre: 0.5, end: 0.95}; // of the room there is, for one that was never dragged
const NEAR = 0.12, FAR = 0.88;

export const isUpright = edge => edge === 'left' || edge === 'right';
export const isFree = settings => settings.get_boolean('dock-free') && !settings.get_boolean('taskbar');

/** px from the start of a stretch of `room` px, for something with this much of it to spare on either side */
export function alignedAt(alignment, room, gap) {
    const middle = Math.max(0, room / 2);
    return Math.round({start: Math.min(gap, middle), end: Math.max(room - gap, middle)}[alignment] ?? middle);
}

/** Lets the dock float, or attaches it again. At first it lies as it did. */
export function setFree(settings, on) {
    if (on && !settings.get_value('dock-places').n_children())
        settings.set_boolean('dock-upright', isUpright(settings.get_string('position')));
    settings.set_boolean('dock-free', on);
}

export function attach(settings, edge, alignment) {
    settings.set_string('position', edge);
    settings.set_string('dock-alignment', alignment);
    settings.set_boolean('dock-free', false);
}

/** Where a free dock is on that display: [across, down], each 0-1 of the room it has there. So it stays on the screen,
 * and at its edge or in its middle, whatever the size of either. */
export function freePlace(settings, connector) {
    const own = settings.get_value('dock-places').lookup_value(connector, null)?.deepUnpack();
    if (own?.every(Number.isFinite))
        return own.map(part => Math.max(0, Math.min(1, part)));
    const edge = settings.get_string('position');
    const along = ALONG[settings.get_string('dock-alignment')];
    const across = edge === 'top' || edge === 'left' ? NEAR : FAR;
    return isUpright(edge) ? [across, along] : [along, across];
}
