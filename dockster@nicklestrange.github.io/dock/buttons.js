// SPDX-License-Identifier: GPL-2.0-or-later
//
// The mouse buttons a dock icon answers to. GNOME 51 names them PRIMARY, MIDDLE and SECONDARY; GNOME 50 ONE, TWO and
// THREE (and an unknown name is no button at all, not an error).

import St from 'gi://St';

const M = St.ButtonMask;
const PRIMARY = M.PRIMARY ?? M.ONE;
const MIDDLE = M.MIDDLE ?? M.TWO;
const SECONDARY = M.SECONDARY ?? M.THREE;

export const ALL_BUTTONS = PRIMARY | MIDDLE | SECONDARY;
export const PRIMARY_AND_MIDDLE = PRIMARY | MIDDLE;
export const PRIMARY_AND_SECONDARY = PRIMARY | SECONDARY;
