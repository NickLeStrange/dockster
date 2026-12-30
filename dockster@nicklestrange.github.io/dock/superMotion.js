// SPDX-License-Identifier: GPL-2.0-or-later
//
// How things of a super theme move by themselves, as `animate` says: light comes and goes, wheels turn, signs sway.
// All to the beat of lookClock.js.

const TURN = 2 * Math.PI;

/** How strong light is, as time goes on: 1 for one time through. */
const STRENGTH = {
    pulse: t => 0.66 + 0.34 * Math.sin(t * TURN),
    flicker: t => 0.62 + 0.2 * Math.sin(t * 11) + 0.18 * Math.sin(t * 17.3 + 2),
    blink: t => (t % 1 + 1) % 1 < 0.5 ? 1 : 0,
};

/** How far they go, unless the theme says so: degrees, units, or times the size. */
const FAR = {sway: 6, float: 4, slide: 4, breathe: 0.05};

/** (actor, t, how far, px of a unit) */
const MOVES = {
    turn: (actor, t) => (actor.rotation_angle_z = 360 * (t % 1)),
    sway: (actor, t, far) => (actor.rotation_angle_z = far * Math.sin(t * TURN)),
    float: (actor, t, far, unit) => (actor.translation_y = far * unit * Math.sin(t * TURN)),
    slide: (actor, t, far, unit) => (actor.translation_x = far * unit * Math.sin(t * TURN)),
    breathe: (actor, t, far) => {
        const scale = 1 + far * Math.sin(t * TURN);
        actor.set_scale(scale, scale);
    },
};

/**
 * What to call at each beat, or null: it stands still. It turns round its pivot point. seconds: for once through;
 * delay: how much later than others, in seconds; way: 'back' turns the other way round; unit: px of the stage
 */
export function motionOf(actor, {animate, seconds, delay = 0, amount = null, way = '', opacity = 1, unit = 1}, clock) {
    const strength = STRENGTH[animate], move = MOVES[animate];
    if (!strength && !move)
        return null;
    return () => {
        const t = clock.time ? (clock.time - delay) / seconds * (way === 'back' ? -1 : 1) : 0;
        if (strength)
            actor.opacity = 255 * Math.min(1, opacity * (clock.time ? strength(t) : 1));
        else
            move(actor, t, amount ?? FAR[animate], unit);
    };
}
