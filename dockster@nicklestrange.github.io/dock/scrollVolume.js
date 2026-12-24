// SPDX-License-Identifier: GPL-2.0-or-later
//
// Turning the wheel over an app that plays sound makes it louder or softer.

import Clutter from 'gi://Clutter';

const STEP = 0.05; // of full volume, for a notch of the wheel
const {UP, DOWN, SMOOTH} = Clutter.ScrollDirection;

/** How far the wheel was turned, in notches: up is more. */
export function notches(event) {
    if (event.get_flags() & Clutter.EventFlags.FLAG_POINTER_EMULATED)
        return 0; // the same turn again, in whole notches
    const direction = event.get_scroll_direction();
    if (direction === SMOOTH)
        return -event.get_scroll_delta()[1];
    return direction === UP ? 1 : direction === DOWN ? -1 : 0;
}

/** For an icon with these apps. */
export function scrollVolume(dock, apps, event) {
    const {sounds} = dock.docks;
    if (!dock.settings.get_boolean('scroll-volume') || !apps.some(app => sounds.playedBy(app).length))
        return Clutter.EVENT_PROPAGATE;
    sounds.turn(apps, notches(event) * STEP);
    return Clutter.EVENT_STOP;
}
