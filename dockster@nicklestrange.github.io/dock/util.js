// SPDX-License-Identifier: GPL-2.0-or-later
//
// Small things several modules need.

import St from 'gi://St';

/** Pixels of the screen for one of CSS. */
export function scaleFactor() {
    return St.ThemeContext.get_for_stage(global.stage).scale_factor;
}

/** GNOME 51's setting; GNOME 50 has none (there, turning animations off is the way). */
export function reducedMotion() {
    return St.ReducedMotion !== undefined && St.Settings.get().reducedMotion === St.ReducedMotion.REDUCE;
}

/** Things may move. */
export const animates = () => St.Settings.get().enable_animations && !reducedMotion();

export function toggleStyleClass(actor, name, on) {
    if (on)
        actor.add_style_class_name(name);
    else
        actor.remove_style_class_name(name);
}

/** The keyboard is in it. */
export function holdsFocus(actor) {
    const focus = global.stage.key_focus;
    return Boolean(focus && actor.contains(focus));
}
