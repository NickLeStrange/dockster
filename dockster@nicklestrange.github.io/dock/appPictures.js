// SPDX-License-Identifier: GPL-2.0-or-later
//
// An app's icon: the user's own image, if one is chosen (shared/perApp.js), else the app's. The window to draw on
// screenshots in (tools/editor.js) has no launcher, which is where an icon would come from.

import Gio from 'gi://Gio';
import St from 'gi://St';

import {ownIcon} from '../shared/perApp.js';
import {ownPicture} from './ownPictures.js';
import {scaleFactor} from './util.js';

const EDITOR = 'io.github.nicklestrange.dockster.Screenshot'; // also in tools/editor.js

const isEditor = app => app.is_window_backed() && app.get_windows()[0]?.get_wm_class() === EDITOR;

export function appPicture(settings, app, size) {
    const gicon = ownIcon(settings, app.get_id(), ownPicture) ??
        (isEditor(app) ? new Gio.ThemedIcon({names: ['applets-screenshooter', 'camera-photo-symbolic']}) : null);
    if (!gicon)
        return app.create_icon_texture(size);
    const icon = new St.Icon({gicon, icon_size: size});
    icon.set_size(size * scaleFactor(), size * scaleFactor());
    return icon;
}
