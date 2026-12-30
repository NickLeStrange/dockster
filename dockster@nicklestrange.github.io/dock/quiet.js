// SPDX-License-Identifier: GPL-2.0-or-later
//
// While a window fills a whole screen, a game or a film gets all of the computer: nothing of Dockster moves, on any
// display, and nothing is measured. It is awake again for as long as the user brings a dock out over that window.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

export class Quiet {
    constructor(docks) {
        this._docks = docks;
        this._followers = new Map(); // who -> what to call
        this.on = false;
        global.display.connectObject('in-fullscreen-changed', () => this.sync(), this);
    }

    get _wanted() {
        const {all, radial} = this._docks;
        return Main.layoutManager.monitors.some(monitor => monitor.inFullscreen) && !radial?.ring &&
            !all.some(dock => dock.isThere && dock.monitor?.inFullscreen);
    }

    /** A window became as large as the screen, or the other way; or a dock came out, or went. */
    sync() {
        const on = this._wanted;
        if (on === this.on)
            return;
        this.on = on;
        this._docks.all.forEach(dock => dock.syncSeen());
        [...this._followers.values()].forEach(changed => changed(on));
    }

    follow(who, changed) {
        this._followers.set(who, changed);
    }

    leave(who) {
        this._followers.delete(who);
    }

    stop() {
        this._followers.clear();
        global.display.disconnectObject(this);
    }
}
