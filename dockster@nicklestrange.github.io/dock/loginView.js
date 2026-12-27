// SPDX-License-Identifier: GPL-2.0-or-later
//
// GNOME opens the Activities overview after logging in. With the `skip-overview` setting on, the desktop is there
// instead. Extensions start while GNOME does, so it may or may not have got as far as opening the overview.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {ControlsState} from 'resource:///org/gnome/shell/ui/overviewControls.js';

let hasLoggedIn = false; // the extension can be turned off and on later, with the overview open

export class LoginView {
    constructor(settings) {
        const isLogin = !hasLoggedIn;
        hasLoggedIn = true;
        if (!isLogin || !Main.sessionMode.hasOverview || !settings.get_boolean('skip-overview'))
            return;
        if (!Main.layoutManager._startingUp)
            Main.overview.hide();
        else if (Main.overview.visible) // hidden any sooner, GNOME would never finish starting
            Main.layoutManager.connectObject('startup-complete', () => Main.overview.hide(), this);
        else
            this._startWithoutOverview();
    }

    /** Without an overview, GNOME starts at the desktop. It gets it back as soon as it has started. */
    _startWithoutOverview() {
        const {layoutManager, overview, sessionMode} = Main;
        sessionMode.hasOverview = false;
        if ('_startInOverview' in layoutManager) // GNOME 50 has decided already, and keeps that here
            layoutManager._startInOverview = false;
        overview._overview.controls._stateAdjustment.value = ControlsState.HIDDEN; // it is made as if it were open
        this._isSkipping = true;
        layoutManager.connectObject('startup-complete', () => this.stop(), this);
    }

    stop() {
        Main.layoutManager.disconnectObject(this);
        if (this._isSkipping)
            Main.sessionMode.hasOverview = true;
        this._isSkipping = false;
    }
}
