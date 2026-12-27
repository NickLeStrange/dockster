// SPDX-License-Identifier: GPL-2.0-or-later
//
// Gets the looks that the user made (shared/ownLooks.js) for the widgets that have one. Until then those look as they
// would.

import {chosenOwn, forgetLook, loadLook} from '../shared/ownLooks.js';

export class OwnLooks {
    /** changed(): widgets have to be made anew */
    constructor(settings, changed) {
        this._settings = settings;
        this._changed = changed;
        this._loaded = new Set();
        settings.connectObject('changed::own-looks', () => this.sync(), this);
        this.sync();
    }

    async sync() {
        const wanted = new Set(Object.values(chosenOwn(this._settings)));
        if (!wanted.size && !this._loaded.size)
            return;
        for (const id of wanted) {
            try {
                if (!this._loaded.has(id) && await loadLook(id))
                    this._loaded.add(id);
            } catch (e) {
                console.warn(`dockster: a look of the user's own can't be used: ${e.message}`);
            }
        }
        if (this._isGone)
            return;
        for (const id of [...this._loaded].filter(known => !wanted.has(known))) {
            this._loaded.delete(id);
            forgetLook(id);
        }
        this._changed();
    }

    /** A backup was put back. */
    reload() {
        this._loaded.clear();
        this.sync();
    }

    destroy() {
        this._isGone = true;
        this._settings.disconnectObject(this);
        this._loaded.forEach(forgetLook);
    }
}
