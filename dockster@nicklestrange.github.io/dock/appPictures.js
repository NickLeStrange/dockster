// SPDX-License-Identifier: GPL-2.0-or-later
//
// An app's icon: the user's own image, if one is chosen (shared/perApp.js), else the app's.

import St from 'gi://St';

import {ownIcon} from '../shared/perApp.js';
import {scaleFactor} from './util.js';

export function appPicture(settings, app, size) {
    const gicon = ownIcon(settings, app.get_id());
    if (!gicon)
        return app.create_icon_texture(size);
    const icon = new St.Icon({gicon, icon_size: size});
    icon.set_size(size * scaleFactor(), size * scaleFactor());
    return icon;
}
