// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which of the chosen looks move: the `animated-looks` setting has the keys of their settings, such as 'trash-look'.

import {chooseOwn, lookName, ownId, ownLook} from './ownLooks.js';

const KEY = 'animated-looks';

/** The look that this setting chooses moves; one of the user's own does if anything in it does. */
export const isAnimated = (settings, key) =>
    ownLook(lookName(settings, key))?.isMoving ?? settings.get_strv(KEY).includes(key);

function setAnimated(settings, key, animated) {
    if (animated !== settings.get_strv(KEY).includes(key))
        settings.set_strv(KEY,
            animated ? [...settings.get_strv(KEY), key] : settings.get_strv(KEY).filter(other => other !== key));
}

/** name: also one of the user's own (ownLooks.js) */
export function chooseLook(settings, key, name, animated) {
    if (!ownId(name)) {
        setAnimated(settings, key, animated);
        settings.set_string(key, name);
    }
    chooseOwn(settings, key, ownId(name));
}
