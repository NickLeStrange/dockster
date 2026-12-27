// SPDX-License-Identifier: GPL-2.0-or-later
//
// Turning the mouse wheel over the dock. Over an app it changes how loud that is, goes through its windows, or both:
// the volume while it plays sound, else its windows. Anywhere else, and where an app has no use for it, it can go to
// another workspace.

import Clutter from 'gi://Clutter';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {cycleWindows} from './apps.js';

const VOLUME_STEP = 0.05; // of full volume, for a notch of the wheel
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

/** Whether the settings say that the wheel over an app changes its volume. */
export const wheelTurnsVolume = settings => ['volume', 'both'].includes(settings.get_string('wheel-on-app'));

/** For the icon of one app, or of several. */
export class AppWheel {
    constructor(item) {
        this._item = item;
        this._turned = 0; // notches: a touchpad sends many small ones
        item.connect('scroll-event', (_actor, event) => this._scroll(event));
    }

    _scroll(event) {
        const {dock, app, apps = app ? [app] : []} = this._item, {sounds} = dock.docks;
        if (wheelTurnsVolume(dock.settings) && apps.some(one => sounds.playedBy(one).length)) {
            sounds.turn(apps, notches(event) * VOLUME_STEP);
            return Clutter.EVENT_STOP;
        }
        const cycles = ['windows', 'both'].includes(dock.settings.get_string('wheel-on-app'));
        const windows = cycles ? apps.flatMap(one => dock.windowsFor(one)) : [];
        if (windows.length < 2 || Main.overview.visible)
            return Clutter.EVENT_PROPAGATE;
        this._turned += notches(event);
        if (Math.abs(this._turned) >= 1) {
            cycleWindows(windows, this._turned > 0 ? -1 : 1);
            this._turned = 0;
        }
        return Clutter.EVENT_STOP;
    }
}

/** Over the rest of the dock. */
export function scrollWorkspaces(settings, event) {
    return settings.get_boolean('wheel-on-dock') ? Main.wm.handleWorkspaceScroll(event) : Clutter.EVENT_PROPAGATE;
}
