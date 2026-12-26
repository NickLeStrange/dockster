// SPDX-License-Identifier: GPL-2.0-or-later
//
// Taking hold of something with the pointer, to move it or to make it larger.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

const START = 6; // px before a press is a drag
const {EVENT_PROPAGATE, EVENT_STOP} = Clutter;

/** The press is meant for a button or a text on it. */
export const onControl = (actor, event) => {
    let at = global.stage.get_event_actor(event);
    while (at && at !== actor && !(at instanceof St.Button) && !(at instanceof Clutter.Text))
        at = at.get_parent();
    return at !== actor;
};

/** when(): whether it can be dragged now; begun(x, y): where it was taken; moved(dx, dy, x, y): how far from there, and
 * where it is; ended(x, y); all in px of the stage */
export function onDrag(actor, {when = () => true, begun = () => {}, moved, ended = () => {}}) {
    let press = null;
    const letGo = () => {
        press?.grab?.dismiss();
        press = null;
    };
    actor.connect('button-press-event', (_a, event) => {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY || press || !when() || onControl(actor, event))
            return EVENT_PROPAGATE;
        press = {at: event.get_coords(), grab: null, dragging: false};
        press.grab = global.stage.grab(actor);
        return EVENT_STOP;
    });
    actor.connect('motion-event', (_a, event) => {
        if (!press)
            return EVENT_PROPAGATE;
        const [x, y] = event.get_coords(), [dx, dy] = [x - press.at[0], y - press.at[1]];
        if (!press.dragging) {
            if (Math.hypot(dx, dy) < START)
                return EVENT_STOP;
            press.dragging = true;
            begun(...press.at);
        }
        moved(dx, dy, x, y);
        return EVENT_STOP;
    });
    actor.connect('button-release-event', (_a, event) => {
        if (!press)
            return EVENT_PROPAGATE;
        const {dragging} = press;
        letGo();
        if (dragging)
            ended(...event.get_coords());
        return EVENT_STOP;
    });
    actor.connect('destroy', letGo);
}
