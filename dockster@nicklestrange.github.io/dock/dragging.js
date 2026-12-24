// SPDX-License-Identifier: GPL-2.0-or-later
//
// What can be dragged: everything on the dock, in its app folders, in the start menu and on the desktop, unless the
// dock is locked. Where it can go is up to iconDrops.js (the dock) and dragOff.js (away from it).

import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';

const HOLD_MS = 200; // before a press becomes a drag on a touch screen

/** Lets an icon be dragged. It is its own DND delegate, with its app or group. begun: called when it is */
export function makeDraggable(icon, begun) {
    const {docks} = icon.dock, {settings} = docks;
    const draggable = DND.makeDraggable(icon, {timeoutThreshold: HOLD_MS});
    draggable.connect('drag-begin', () => {
        begun();
        docks.dragOff.begin(icon);
    });
    // The docks of other displays have followed it too.
    const ended = () => {
        docks.dragOff.end();
        docks.desktop.queuePlace(); // back to how it was, unless it has moved
        docks.all.forEach(dock => dock.iconDrops.ended());
    };
    draggable.connect('drag-end', ended);
    draggable.connect('drag-cancelled', ended);
    const sync = () => (draggable.startGesture.enabled = !settings.get_boolean('locked'));
    sync();
    settings.connectObject('changed::locked', sync, icon);
}
