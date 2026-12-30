// SPDX-License-Identifier: GPL-2.0-or-later
//
// Has the radial dock (radial.js) come and go, by its hotkey, and tells it what changes meanwhile.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {Radial} from './radial.js';

export class RadialDock {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._ring = null;
        this._settings.connectObject('changed', (_settings, key) => {
            if (key !== 'pip-place')
                this._ring?.queueRefresh();
        }, this);
        Main.layoutManager.connectObject('monitors-changed', () => this._ring?.close({now: true}), this);
    }

    /** The ring that is there, or null. */
    get ring() {
        return this._ring;
    }

    /** The hotkey was pressed. mask, code: its modifiers and its key, to see when it is let go */
    toggle(dock, mask = 0, code = 0) {
        if (this._ring) {
            this._ring.close();
            return;
        }
        if (!dock)
            return;
        dock.previews.close();
        dock.menuManager.activeMenu?.close();
        const ring = new Radial(dock, {mask, code, held: this._settings.get_boolean('radial-hold')});
        ring.connect('closed', () => {
            if (this._ring === ring)
                this._ring = null;
            this._docks.quiet.sync();
        });
        if (ring.open())
            this._ring = ring;
        this._docks.quiet.sync(); // (it can be over a game)
    }

    /** Notifications, sounds, windows and what apps are busy with. */
    sync() {
        this._ring?.sync();
    }

    close() {
        this._ring?.close({now: true});
    }

    stop() {
        this.close();
        this._settings.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
    }
}
