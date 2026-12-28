// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which mind maps are on the desktop, and where: the setting `mindmaps-pinned`, for the dock and the maps' window.

import GLib from 'gi://GLib';

const KEY = 'mindmaps-pinned';

/**
 * [{id, connector, x, y, width, height}], in px of CSS from the corner of that display; no connector: not placed yet
 */
export const pinsOf = settings => settings.get_value(KEY).deepUnpack().map(([id, connector, x, y, width, height]) =>
    ({id, connector, x, y, width, height}));

export const isPinned = (settings, id) => pinsOf(settings).some(pin => pin.id === id);

/** place: as above, without the id; if it is there already, it goes there */
export function setPinned(settings, id, on, place = {connector: '', x: 0, y: 0, width: 0, height: 0}) {
    const others = pinsOf(settings).filter(pin => pin.id !== id);
    const pins = on ? [...others, {id, ...place}] : others;
    settings.set_value(KEY, new GLib.Variant('a(ssiiii)', pins.map(pin =>
        [pin.id, pin.connector, ...[pin.x, pin.y, pin.width, pin.height].map(Math.round)])));
}
