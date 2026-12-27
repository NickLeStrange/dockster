// SPDX-License-Identifier: GPL-2.0-or-later
//
// Opens and closes what comes from the dock as the user has chosen (shared/panelMotions.js), instead of as GNOME does.

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';

import {chosenFor, HERE, panelMotion} from '../shared/panelMotions.js';
import {easeSteadily, keepSteady} from './steady.js';
import {animates, scaleFactor} from './util.js';

const {TOP, BOTTOM, LEFT, RIGHT} = St.Side;
// away from the dock, which is on that side
const OUT = {[TOP]: [0, 1], [BOTTOM]: [0, -1], [LEFT]: [1, 0], [RIGHT]: [-1, 0]};
const {EASE_IN_QUAD, EASE_OUT_BACK, EASE_OUT_BOUNCE, EASE_OUT_CUBIC, EASE_OUT_QUAD} = Clutter.AnimationMode;
const MODES = {quad: EASE_OUT_QUAD, cubic: EASE_OUT_CUBIC, back: EASE_OUT_BACK, bounce: EASE_OUT_BOUNCE};
const USUAL = ['opacity', 'scale-x', 'scale-y', 'translation-x', 'translation-y']; // what GNOME's own way changes
const CLOSING = 0.7; // of the time it took to come

function propertiesOf({out, along, wide, tall, turn, lean, alpha}, side) {
    const [x, y] = OUT[side], scale = scaleFactor();
    return {
        translation_x: (x * out + (y ? along : 0)) * scale,
        translation_y: (y * out + (x ? along : 0)) * scale,
        scale_x: y ? wide : tall,
        scale_y: y ? tall : wide,
        rotation_angle_z: turn,
        rotation_angle_x: -y * lean,
        rotation_angle_y: x * lean,
        opacity: Math.round(255 * alpha),
    };
}

/** What stays where it is, as parts of its size. arrow: how far along its side, 0 to 1 */
function pivotOf(from, side, arrow) {
    if (from === 'middle')
        return [0.5, 0.5];
    const along = from === 'arrow' ? arrow : 0.5;
    return {[TOP]: [along, 0], [BOTTOM]: [along, 1], [LEFT]: [0, along], [RIGHT]: [1, along]}[side];
}

/** kind: see chosenFor(); null: as GNOME does it */
function chosenMotion(settings, kind) {
    const {name, speed} = chosenFor(settings, kind), motion = animates() ? panelMotion(name) : null;
    return motion && {...motion, ms: motion.ms * 100 / speed};
}

/** settles: it is drawn for the first time (steady.js) */
function comeIn(actor, motion, side, arrow, settles = false) {
    actor.set_pivot_point(...pivotOf(motion.from, side, arrow));
    actor.set(propertiesOf(motion, side));
    actor.opacity ||= 1; // or it wouldn't be drawn yet
    const {opacity, ...place} = propertiesOf(HERE, side), duration = motion.ms;
    // Not beyond 255, as the others may go for a moment: it would start again from 0.
    easeSteadily(actor, {opacity, duration, mode: EASE_OUT_QUAD}, {settles});
    easeSteadily(actor, {...place, duration, mode: MODES[motion.ease]}, {settles});
}

function goOut(actor, motion, side, arrow, params) {
    actor.set_pivot_point(...pivotOf(motion.from, side, arrow));
    easeSteadily(actor, {...propertiesOf(motion, side), duration: motion.ms * CLOSING, mode: EASE_IN_QUAD, ...params});
}

/** For a panel that isn't a menu. side: the dock's; false: it has to show by itself */
export function showPanel(actor, side, settings) {
    const motion = chosenMotion(settings, 'panels');
    if (motion)
        comeIn(actor, motion, side, 0.5);
    return Boolean(motion);
}

/** params: for ease(), such as what to do then */
export function hidePanel(actor, side, settings, params) {
    const motion = chosenMotion(settings, 'panels');
    if (motion)
        goOut(actor, motion, side, 0.5, params);
    return Boolean(motion);
}

/** Nothing can be clicked or typed any more, as it is going: gestures as of GNOME 51, and yes or no before. */
function mute(box) {
    for (const key of ['_muteInput', '_muteKeys']) {
        if (typeof box[key] === 'boolean')
            box[key] = true;
        else
            box[key].enabled = true;
    }
}

/**
 * box: GNOME's box pointer of a menu; kind: see chosenFor(); settles: the first time it waits until all in it is drawn
 */
export function movePopup(box, settings, kind, settles) {
    const {open, close} = box, {NONE, FULL} = BoxPointer.PopupAnimation;
    const motionFor = animate => animate & FULL ? chosenMotion(settings, kind) : null;
    const usual = animate => chosenFor(settings, kind).name === 'none' ? NONE : animate;
    const settle = () => box.set({...propertiesOf(HERE, box.arrowSide), opacity: box.opacity});
    const arrow = () => {
        const isUpright = box.arrowSide === TOP || box.arrowSide === BOTTOM;
        return Math.max(0, Math.min(1, box._arrowOrigin / (isUpright ? box.width : box.height) || 0));
    };

    let coming = null;
    // Where its arrow is is only known once it has its place.
    box.connect('notify::allocation',
        () => coming && box.set_pivot_point(...pivotOf(coming.from, box.arrowSide, arrow())));

    box.open = function (animate, done) {
        const motion = coming = motionFor(animate);
        box.remove_all_transitions();
        settle(); // (it may have been on its way out)
        open.call(this, motion ? NONE : usual(animate), done);
        if (motion)
            comeIn(this, motion, this.arrowSide, arrow(), settles);
        else
            USUAL.map(name => this.get_transition(name)).filter(Boolean).forEach(way => keepSteady(way));
        settles = false;
    };

    box.close = function (animate, done) {
        const motion = this.visible ? motionFor(animate) : null;
        coming = null;
        if (!motion) {
            close.call(this, usual(animate), done);
            return;
        }
        mute(this);
        this.remove_all_transitions();
        goOut(this, motion, this.arrowSide, arrow(), {onComplete: () => {
            close.call(this, NONE, done);
            settle();
        }});
    };
}
