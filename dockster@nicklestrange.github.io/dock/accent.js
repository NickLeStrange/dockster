// SPDX-License-Identifier: GPL-2.0-or-later
//
// The accent colour the user has chosen in GNOME's settings.

import St from 'gi://St';

/** [r, g, b] */
export function accentColour() {
    const [{red, green, blue}] = St.ThemeContext.get_for_stage(global.stage).get_accent_color();
    return [red, green, blue];
}

/** changed(): it is another one now. Until St.Settings.get().disconnectObject(owner) */
export const followAccent = (changed, owner) => St.Settings.get().connectObject('notify::accent-color', changed, owner);
