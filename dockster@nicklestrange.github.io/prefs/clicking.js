// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which apps and windows are on the dock, and what clicking one does.

import Adw from 'gi://Adw';

import {setBrowserAccess} from '../shared/accessibility.js';
import {_} from '../shared/language.js';
import {CLICKS_IN_USE} from './choices.js';
import {comboRow, switchRow} from './rows.js';

/** A browser's tabs in its menu: switched together with what browsers need for it (accessibility.js). */
function tabsRow(settings) {
    const row = new Adw.SwitchRow({
        title: _('Browser tabs in the menu'),
        subtitle: _('Right-click a browser on the dock to see its open tabs, and click one to go to it. ' +
            'Close the browser and open it again after turning this on.\n' +
            'Browsers only share their tabs through GNOME’s accessibility support, so that is turned on too. ' +
            'It may make some apps use a little more power. Nothing leaves your computer.'),
    });
    const sync = () => (row.active = settings.get_boolean('browser-tabs'));
    sync();
    settings.connect('changed::browser-tabs', sync);
    row.connect('notify::active', () => {
        if (row.active !== settings.get_boolean('browser-tabs'))
            setBrowserAccess(settings, 'browser-tabs', row.active);
    });
    return row;
}

export function clickingGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('Clicking an app'),
        description: _('What a click does, and what’s in an app’s menu.')});
    group.add(comboRow(settings, 'click-in-use', _('Clicking the app you’re using'),
        _('What a click on its icon does while you’re already in that app.'), CLICKS_IN_USE));
    group.add(switchRow(settings, 'show-recent-files', _('Recent files in the menu'),
        _('Right-click an app to see the files you last opened with it, and open one again.')));
    group.add(tabsRow(settings));
    return group;
}

/** Which apps and windows there are on it. */
export function shownGroup(settings) {
    const group = new Adw.PreferencesGroup({title: _('What shows on the dock'),
        description: _('For when you use more than one screen, or spread your windows over several workspaces. ' +
            'To show an app, folder or widget on some of them only, right-click it on the dock and choose “Show On”.')});
    group.add(switchRow(settings, 'show-running', _('Show running apps that aren’t pinned'),
        _('Pinned apps are the ones you keep on the dock. On: other apps appear there too while they’re open.')));
    group.add(switchRow(settings, 'isolate-displays', _('Only windows of the same display'),
        _('Each dock shows only the open windows on its own screen. Off: every dock shows all of them.')));
    group.add(switchRow(settings, 'isolate-workspaces', _('Only windows of the same workspace'),
        _('The dock shows only the open windows of the workspace you’re on. Off: it shows those of all workspaces.')));
    return group;
}
