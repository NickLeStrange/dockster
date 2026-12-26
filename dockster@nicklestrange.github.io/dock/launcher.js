// SPDX-License-Identifier: GPL-2.0-or-later
//
// Opening files and folders with the app that is for them.

import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';

/** As its own object so the tests can watch it. */
export const launcher = {
    open(file) {
        const context = global.create_app_launch_context(global.get_current_time(), -1);
        Gio.AppInfo.launch_default_for_uri_async(file.get_uri(), context, null, (_source, result) => {
            try {
                Gio.AppInfo.launch_default_for_uri_finish(result);
            } catch (e) {
                Main.notifyError(_('Couldn’t open {name}', {name: file.get_basename()}), e.message);
            }
        });
        Main.overview.hide();
    },
};
