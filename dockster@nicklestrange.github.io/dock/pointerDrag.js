// SPDX-License-Identifier: GPL-2.0-or-later
//
// Taking hold of something with the pointer or a finger, to move it or to make it larger.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

const START = 6; // px before a press is a drag
const {EVENT_PROPAGATE, EVENT_STOP, EventType} = Clutter;

/** Which one, or null: it is the pointer. */
export const fingerOf = event => event.get_event_sequence()?.get_slot() ?? null;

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
    let press = null; // {at, grab, dragging, finger}
    const letGo = () => {
        press?.grab?.dismiss();
        press = null;
    };
    const began = event => {
        if (press || !when() || onControl(actor, event))
            return EVENT_PROPAGATE;
        press = {at: event.get_coords(), grab: null, dragging: false, finger: fingerOf(event)};
        press.grab = global.stage.grab(actor);
        return EVENT_STOP;
    };
    const went = event => {
        const [x, y] = event.get_coords(), [dx, dy] = [x - press.at[0], y - press.at[1]];
        if (!press.dragging) {
            if (Math.hypot(dx, dy) < START)
                return EVENT_STOP;
            press.dragging = true;
            begun(...press.at);
        }
        moved(dx, dy, x, y);
        return EVENT_STOP;
    };
    const stopped = event => {
        const {dragging} = press;
        letGo();
        if (dragging)
            ended(...event.get_coords());
        return EVENT_STOP;
    };
    const isHeldBy = finger => press !== null && press.finger === finger;
    actor.connect('button-press-event', (_a, event) =>
        event.get_button() === Clutter.BUTTON_PRIMARY ? began(event) : EVENT_PROPAGATE);
    actor.connect('motion-event', (_a, event) => isHeldBy(null) ? went(event) : EVENT_PROPAGATE);
    actor.connect('button-release-event', (_a, event) => isHeldBy(null) ? stopped(event) : EVENT_PROPAGATE);
    actor.connect('touch-event', (_a, event) => {
        if (event.type() === EventType.TOUCH_BEGIN)
            return began(event);
        if (!isHeldBy(fingerOf(event))) // another finger
            return EVENT_PROPAGATE;
        return event.type() === EventType.TOUCH_UPDATE ? went(event) : stopped(event);
    });
    actor.connect('destroy', letGo);
}
