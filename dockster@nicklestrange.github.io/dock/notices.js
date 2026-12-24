// SPDX-License-Identifier: GPL-2.0-or-later
//
// How many notifications of each app wait in GNOME's list, the one under the clock.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {appByName} from './matchApp.js';

/** GNOME has two kinds of sources for apps, each with its own name for it; some only have a title. */
const appOf = source => source.app ?? source._app ?? appByName([source.title]);

export class Notices {
    /** changed(): some count may be another now */
    constructor(changed) {
        this._changed = changed;
        this._sources = new Set();
        Main.messageTray.connectObject(
            'source-added', (_tray, source) => this._follow(source),
            'source-removed', (_tray, source) => this._forget(source), this);
        Main.messageTray.getSources().forEach(source => this._follow(source));
    }

    _follow(source) {
        this._sources.add(source);
        source.connectObject('notify::count', () => this._changed(), this);
        this._changed();
    }

    _forget(source) {
        if (this._sources.delete(source))
            source.disconnectObject(this);
        this._changed();
    }

    countFor(app) {
        return [...this._sources].filter(source => appOf(source)?.get_id() === app.get_id())
            .reduce((sum, source) => sum + source.count, 0);
    }

    stop() {
        Main.messageTray.disconnectObject(this);
        this._sources.forEach(source => source.disconnectObject(this));
        this._sources.clear();
    }
}
