// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a middle click on an app does, or a click with Shift or Ctrl held down: the user's choice for each.

import Clutter from 'gi://Clutter';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {minimise, openNewWindow} from './apps.js';
import {toggleHidden} from './hiddenIcons.js';
import {openAsAdmin, openInTerminal} from './launching.js';
import {askToStop} from './menuWindows.js';
import {KILL} from './processes.js';

const {CONTROL_MASK, SHIFT_MASK} = Clutter.ModifierType;

function minimiseOrRestore(windows) {
    if (!minimise(windows) && windows.length)
        Main.activateWindow(windows[0]);
}

const ACTIONS = {
    'new-window': ({app, dock}) => openNewWindow(dock, app),
    quit: ({app}) => app.request_quit(),
    kill: ({app}) => askToStop(app, KILL),
    minimize: ({windows}) => minimiseOrRestore(windows),
    mute: ({app, dock}) => dock.docks.sounds.toggle([app]),
    hide: ({app, settings, dock}) => !dock.isDesktop && toggleHidden(settings, app.get_id(), app.get_name()),
    terminal: ({app, settings}) => openInTerminal(settings, app),
    administrator: ({app, settings}) => openAsAdmin(settings, app),
    nothing: () => {},
};

/** The setting for a click, or null: it is an ordinary one. */
function settingFor(button) {
    if (button === Clutter.BUTTON_MIDDLE)
        return 'middle-click';
    const [, , held] = global.get_pointer();
    if (held & SHIFT_MASK)
        return 'shift-click';
    return held & CONTROL_MASK ? 'ctrl-click' : null;
}

/** item: an app on the dock, on the desktop or in an app folder. Returns false if the click is an ordinary one. */
export function specialClick({app, dock, windows}, button) {
    const {settings} = dock, key = settingFor(button);
    if (!key)
        return false;
    const action = settings.get_string(key);
    if (action === 'minimize' && !windows.length && key !== 'middle-click')
        return false; // there is nothing to put away: it opens the app
    ACTIONS[action]({app, dock, windows, settings});
    return true;
}
