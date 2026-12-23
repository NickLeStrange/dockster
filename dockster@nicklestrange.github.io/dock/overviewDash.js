// SPDX-License-Identifier: GPL-2.0-or-later
//
// In the overview the dock stands in for GNOME's own dash. The dash stays there, hidden, as high as the dock, so that
// the overview leaves room for it.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {GAP} from './placement.js';

export class OverviewDash {
    constructor(dock) {
        this._dock = dock;
        this._dash = Main.overview.dash;
        this._dash.hide();
        // Hidden, its icons are never drawn, and GNOME 50 throws measuring them: nothing to size until it's back.
        this._dash._adjustIconSize = () => {};
        Main.overview.connectObject(
            'showing', () => this.sync(),
            'hidden', () => this.sync(), this);
    }

    sync() {
        const {dockHeight} = this._dock.placement;
        this._dash.set_height(this._dock.position !== 'bottom' ? 0 : dockHeight < 0 ? -1 : dockHeight + GAP);
    }

    stop() {
        Main.overview.disconnectObject(this);
    }

    destroy() {
        this.stop();
        delete this._dash._adjustIconSize;
        this._dash.set_height(-1);
        this._dash.show();
        this._dash._queueRedisplay();
        this._dash = null;
    }
}
