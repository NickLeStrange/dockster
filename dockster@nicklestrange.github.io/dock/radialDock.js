// SPDX-License-Identifier: GPL-2.0-or-later
//
// Has the radial dock (radial.js) come and go, by its hotkey, and tells it what changes meanwhile.

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {prepareRing, Radial} from './radial.js';

const PREPARE_MS = 700; // after a change: often more follow

export class RadialDock {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._ring = null;
        this._settings.connectObject('changed', (_settings, key) => {
            if (key !== 'pip-place')
                this._ring?.queueRefresh();
            if (/^(radial-|icon-zoom|key-radial)/.test(key))
                this.prepareSoon();
        }, this);
        Main.layoutManager.connectObject('monitors-changed', () => this._ring?.close({now: true}), this);
    }

    /** What is on the docks, or their theme, may be another: what a super theme has for the ring is made beforehand. */
    prepareSoon() {
        this._prepareId ||= GLib.timeout_add(GLib.PRIORITY_LOW, PREPARE_MS, () => {
            this._prepareId = 0;
            this.prepare();
            return GLib.SOURCE_REMOVE;
        });
    }

    prepare() {
        if (this._settings.get_strv('key-radial').length)
            this._docks.all.filter(dock => dock.skin?.on && dock.monitor).forEach(prepareRing);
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
        if (this._prepareId)
            GLib.Source.remove(this._prepareId);
        this._prepareId = 0;
        this.close();
        this._settings.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
    }
}
