// SPDX-License-Identifier: GPL-2.0-or-later
//
// The windows of apps in the colours of the super theme a dock wears, if the user wants that: it keeps the style sheets
// apps read as they start (shared/appFiles.js). They go with the theme, and with Dockster.

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {appSheets} from '../shared/appColours.js';
import {giveLeave, olderSheetNow, putSheets, restoreApps, takeLeave} from '../shared/appFiles.js';
import {SuperReopen} from './superReopen.js';

const KEYS = ['super-desktop', 'super-apps', 'super-apps-flatpak'];

export class SuperApps {
    constructor(docks) {
        this._docks = docks;
        this._done = null; // what there is now: unknown, as GNOME may have ended before it could be undone
        this.reopening = new SuperReopen(docks);
        KEYS.forEach(key => docks.settings.connectObject(`changed::${key}`, () => this.queue(), this));
        Main.sessionMode.connectObject('updated', () => this.queue(), this);
        this.queue();
    }

    /** Soon, and once for all that happens together. */
    queue() {
        this._idleId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._idleId = 0;
            this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    _sync() {
        const before = olderSheetNow();
        this._change();
        if (olderSheetNow() !== before)
            this.reopening.renewDesktop();
    }

    _change() {
        const {settings, superPanels: {dressed}, contrast} = this._docks;
        if (Main.sessionMode.isLocked) // no dock wears anything then, but apps go on
            return;
        const [isDesktop, isOn, forFlatpak] = KEYS.map(key => settings.get_boolean(key)), isWanted = isDesktop && isOn;
        // As GNOME starts, apps do too, before a dock is dressed: what is there from last time stays so long.
        if (!this._done && isWanted && !dressed && settings.get_boolean('super-themes') && !contrast.on)
            return;
        const style = isWanted && dressed?.theme.windowStyle() || null;
        const key = JSON.stringify([style, forFlatpak]);
        if (key === this._done)
            return;
        this.reopening.offer(JSON.stringify(style && [style, forFlatpak]), !this._done);
        this._done = key;
        if (!style) {
            restoreApps();
            return;
        }
        try {
            putSheets(appSheets(style));
            if (forFlatpak)
                giveLeave();
            else
                takeLeave();
        } catch (e) {
            console.warn(`dockster: apps can't have the theme's colours: ${e.message}`);
        }
    }

    stop() {
        if (this._idleId)
            GLib.Source.remove(this._idleId);
        this._idleId = 0;
        this._docks.settings.disconnectObject(this);
        Main.sessionMode.disconnectObject(this);
        this.reopening.stop();
        restoreApps();
    }
}
