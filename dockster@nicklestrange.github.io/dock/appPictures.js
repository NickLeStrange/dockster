// SPDX-License-Identifier: GPL-2.0-or-later
//
// An app's icon: the user's own image, if one is chosen (shared/perApp.js), else the app's. Dockster's own
// windows (tools/) have no launcher, which is where an icon would come from.

import Gio from 'gi://Gio';
import St from 'gi://St';

import {ownIcon} from '../shared/perApp.js';
import {ownPicture} from './ownPictures.js';
import {scaleFactor} from './util.js';

const themed = (...names) => () => new Gio.ThemedIcon({names});
const drawn = name => () => new Gio.FileIcon({
    file: Gio.File.new_for_uri(import.meta.url).get_parent().get_parent().resolve_relative_path(`icons/${name}.svg`),
});

/** By what the windows' programs call themselves: what makes the icon. */
const OWN = {
    'io.github.nicklestrange.dockster.Screenshot': themed('applets-screenshooter', 'camera-photo-symbolic'),
    'io.github.nicklestrange.dockster.MindMaps': drawn('mindmaps'),
    'io.github.nicklestrange.dockster.Settings': themed('preferences-system', 'preferences-system-symbolic'),
};

const iconOf = app => app.is_window_backed() ? OWN[app.get_windows()[0]?.get_wm_class()]?.() : null;

export function appPicture(settings, app, size) {
    const gicon = ownIcon(settings, app.get_id(), ownPicture) ?? iconOf(app);
    if (!gicon)
        return app.create_icon_texture(size);
    const icon = new St.Icon({gicon, icon_size: size});
    icon.set_size(size * scaleFactor(), size * scaleFactor());
    return icon;
}
