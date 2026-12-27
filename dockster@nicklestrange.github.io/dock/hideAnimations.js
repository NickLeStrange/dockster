// SPDX-License-Identifier: GPL-2.0-or-later
//
// The ways a dock can go out of sight and come back (autohide.js), by the values of the `hide-animation` setting.

import Clutter from 'gi://Clutter';

const SHRUNK = 0.6;
const {EASE_IN_QUAD, EASE_OUT_QUAD, EASE_OUT_BACK, EASE_IN_BACK, EASE_IN_OUT_CUBIC, EASE_OUT_QUINT, EASE_IN_CUBIC,
    EASE_OUT_CUBIC} = Clutter.AnimationMode;
/** As it is while it shows. */
export const REST = {translation_x: 0, translation_y: 0, scale_x: 1, scale_y: 1, rotation_angle_x: 0,
    rotation_angle_y: 0, opacity: 255};
const isUpright = edge => edge === 'left' || edge === 'right';
const TILTED = {bottom: {rotation_angle_x: 80}, top: {rotation_angle_x: -80}, left: {rotation_angle_y: 80},
    right: {rotation_angle_y: -80}};
/**
 * slides: how much of the way off its edge it goes; else it stays in place
 * fades: it fades meanwhile
 * shape(edge): what else becomes of it, for a dock at that edge
 * centred: that is around its middle, not around its edge
 * away, back: how the movement speeds up and slows down
 */
export const ANIMATIONS = {
    slide: {slides: 1},
    'slide-fade': {slides: 1, fades: true},
    fade: {fades: true},
    shrink: {shape: () => ({scale_x: SHRUNK, scale_y: SHRUNK}), fades: true},
    bounce: {slides: 1, away: EASE_IN_BACK, back: EASE_OUT_BACK},
    glide: {slides: 1, away: EASE_IN_OUT_CUBIC, back: EASE_OUT_QUINT},
    sink: {slides: 0.45, fades: true, away: EASE_IN_OUT_CUBIC, back: EASE_OUT_CUBIC},
    recede: {shape: () => ({scale_x: 0.93, scale_y: 0.93}), centred: true, fades: true, away: EASE_IN_OUT_CUBIC,
        back: EASE_OUT_CUBIC},
    curtain: {shape: edge => isUpright(edge) ? {scale_y: 0.02} : {scale_x: 0.02}, fades: true, away: EASE_IN_CUBIC,
        back: EASE_OUT_QUINT},
    tilt: {shape: edge => TILTED[edge], fades: true, away: EASE_IN_CUBIC, back: EASE_OUT_CUBIC},
};
