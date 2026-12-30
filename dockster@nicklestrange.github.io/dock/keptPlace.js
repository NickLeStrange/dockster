// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where the user left something on the screen: on which display, and how far from its corner, so that it is there again
// also when the displays are arranged differently.

import Mtk from 'gi://Mtk';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

/** The display with this connector, or null: it isn't connected. */
export function displayAt(docks, connector) {
    const at = docks.connected.find(display => display.connector === connector);
    return at && Main.layoutManager.monitors[at.index] || null;
}

/** [connector, x, y] for a place {x, y, width, height} on the stage; null while no display is connected. */
export function placeFor(docks, {x, y, width, height}) {
    const index = global.display.get_monitor_index_for_rect(new Mtk.Rectangle({
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
    }));
    const m = Main.layoutManager.monitors[index];
    if (!m)
        return null;
    const connector = docks.connected.find(display => display.index === index)?.connector ?? '';
    return [connector, Math.round(x - m.x), Math.round(y - m.y)];
}
