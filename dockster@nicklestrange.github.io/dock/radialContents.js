// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is on the radial dock (radial.js): the dock's own apps and folders, in the dock's order, and the widgets chosen
// for it.

import Shell from 'gi://Shell';

import {_} from '../shared/language.js';
import {RUNNING, SHOW_APPS, widgetKey} from '../shared/layout.js';
import {nameOf} from '../shared/storage.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';
import {AppGroupIcon} from './appGroups.js';
import {DockAppIcon} from './appIcon.js';
import {folderUri, widgetSetting} from './contents.js';
import {DockFolderIcon} from './folders.js';
import {ShowAppsButton} from './showApps.js';
import {WIDGETS} from './widgets.js';

const START = widgetKey('show-start-menu');

export class RadialContents {
    constructor(dock) {
        this._dock = dock;
        this._settings = dock.settings;
    }

    /** In the dock's own order: pinned with folders, open apps, and widgets. */
    get sections() {
        const {_dock: dock, _settings: settings} = this;
        const keys = dock.arrangement.order.filter(key => key !== RUNNING && dock.arrangement.showsHere(key));
        // Widgets are there or not whatever the dock has.
        const ways = [[START, 'radial-start-menu'],
            [SHOW_APPS, 'radial-show-apps']].filter(([, on]) => settings.get_boolean(on)).map(([key]) => key);
        const wanted = settings.get_strv('radial-widgets').map(widgetKey);
        const widgets = [...new Set([...dock.arrangement.order, ...WIDGETS.map(([name]) => widgetKey(name))])];
        const pinned = new Set(dock.arrangement.pinned.map(({key}) => key));
        return [
            {title: _('Pinned'),
                keys: keys.filter(key => folderUri(key) || pinned.has(key) && this._appsOf(key).length)},
            {title: _('open apps|Open'), keys: dock.runningIcons.map(icon => icon.key)},
            {title: _('Widgets'), keys: [...ways, ...widgets.filter(key => wanted.includes(key) && key !== START)]},
        ];
    }

    /** An app's, or those of an app folder. */
    _appsOf(key) {
        const group = this._dock.arrangement.pinned.find(entry => entry.key === key)?.group;
        return (group?.apps ?? [key]).map(id => Shell.AppSystem.get_default().lookup_app(id)).filter(Boolean);
    }

    /** What it is called, there or on another page. */
    nameOf(key) {
        if (key === SHOW_APPS)
            return _('Show Apps');
        if (folderUri(key))
            return nameOf(folderUri(key));
        const widget = WIDGET_NAMES[widgetSetting(key)];
        if (widget)
            return _(widget);
        return this._dock.arrangement.pinned.find(entry => entry.key === key)?.group?.name ??
            this._appsOf(key)[0]?.get_name() ??
            this._dock.runningIcons.find(icon => icon.key === key)?.app.get_name() ?? '';
    }

    make(key, host) {
        if (key === SHOW_APPS)
            return new ShowAppsButton(host);
        if (folderUri(key))
            return new DockFolderIcon(host, folderUri(key));
        if (widgetSetting(key)) {
            const Widget = WIDGETS.find(([name]) => name === widgetSetting(key))[1];
            return new Widget(host, widgetSetting(key));
        }
        const entry = this._dock.arrangement.pinned.find(({key: k}) => k === key);
        const apps = this._appsOf(key);
        return entry?.group ? new AppGroupIcon(host, entry, apps)
            : new DockAppIcon(host, apps[0] ?? this._dock.runningIcons.find(icon => icon.key === key).app);
    }
}
