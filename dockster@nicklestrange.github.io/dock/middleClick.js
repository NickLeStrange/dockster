// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a middle click on an app does: the user's choice.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {minimise, openNewWindow} from './apps.js';
import {toggleHidden} from './hiddenIcons.js';
import {openAsAdmin, openInTerminal} from './launching.js';
import {askToStop} from './menuWindows.js';
import {KILL} from './processes.js';

function minimiseOrRestore(windows) {
    if (!minimise(windows) && windows.length)
        Main.activateWindow(windows[0]);
}

const ACTIONS = {
    'new-window': ({app, settings}) => openNewWindow(settings, app),
    quit: ({app}) => app.request_quit(),
    kill: ({app}) => askToStop(app, KILL),
    minimize: ({windows}) => minimiseOrRestore(windows),
    mute: ({app, dock}) => dock.docks.sounds.toggle([app]),
    hide: ({app, settings, dock}) => !dock.isDesktop && toggleHidden(settings, app.get_id(), app.get_name()),
    terminal: ({app, settings}) => openInTerminal(settings, app),
    administrator: ({app, settings}) => openAsAdmin(settings, app),
    nothing: () => {},
};

/** item: an app on the dock, on the desktop or in an app folder */
export function middleClick({app, dock, windows}) {
    const {settings} = dock;
    (ACTIONS[settings.get_string('middle-click')] ?? ACTIONS['new-window'])({app, dock, windows, settings});
}
