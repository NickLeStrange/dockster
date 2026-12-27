// SPDX-License-Identifier: GPL-2.0-or-later
//
// The first time something shows after logging in, drawing it can take long. An animation goes on from where it was
// then, instead of jumping to where it would have been by the clock: its start would never be seen.

const LONGEST_FRAME_MS = 50;
const [SMOOTH_MS, SETTLING_FRAMES, SETTLING_MS] = [34, 4, 1000];

/**
 * timeline: a Clutter.Timeline or transition; to be called before anything else follows its frames. settles: it waits
 * at its start until the frames come smoothly, at least so many of them, but not for ever
 */
export function keepSteady(timeline, {settles = false} = {}) {
    let last = 0, frames = 0, waited = 0;
    timeline.connect('new-frame', (_timeline, now) => {
        const took = timeline.get_delta();
        waited += took;
        settles &&= waited < SETTLING_MS && (++frames <= SETTLING_FRAMES || took > SMOOTH_MS);
        last = settles ? 0 : Math.min(now, last + LONGEST_FRAME_MS);
        if (last < now)
            timeline.advance(last);
    });
}

/** As GNOME's ease(), but steady. */
export function easeSteadily(actor, params, options) {
    actor.ease(params);
    for (const name of Object.keys(params)) {
        const transition = actor.get_transition(name.replaceAll('_', '-'));
        if (transition)
            keepSteady(transition, options);
    }
}
