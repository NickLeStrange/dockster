// SPDX-License-Identifier: GPL-2.0-or-later
//
// The messages that a screenshot or a recording is saved, with buttons for what to do with it.

import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {_} from '../shared/language.js';

export class SavedNotices {
    constructor() {
        this._sources = new Set();
    }

    /**
     * from, iconName: whose message it is; gicon: on the message, or null; action: on its first button; open(): what
     * that and a click do
     */
    show({from, iconName, title, body, file, gicon = null, action, open}) {
        const source = new MessageTray.Source({title: from, iconName});
        this._sources.add(source);
        source.connect('destroy', () => this._sources.delete(source));
        Main.messageTray.add(source);
        const notification = new MessageTray.Notification({source, title, body, ...gicon && {gicon}});
        notification.addAction(action, open);
        notification.addAction(_('Show in Files'), () => {
            Gio.AppInfo.get_default_for_type('inode/directory', false)?.launch([file],
                global.create_app_launch_context(0, -1));
            Main.overview.hide();
        });
        notification.connect('activated', open);
        source.addNotification(notification);
    }

    /** What it said goes too. (Not when GNOME ends: its list of notifications is gone before the dock.) */
    destroy() {
        this._sources.forEach(source => source.destroy());
    }
}
