// SPDX-License-Identifier: GPL-2.0-or-later
//
// A super theme brings the widgets it was made with, such as the meters in its orbs, and takes them along when it goes.
// Those that were there before stay. One the user takes away stays away until they choose a theme again.
//
// The setting `super-brought` has [the theme, the widgets it wants, those of them that it brought]. A dock and a
// taskbar each have their own (shared/modes.js).

import GLib from 'gi://GLib';

import {isWorn} from '../shared/superWidgets.js';

const KEY = 'super-brought', TYPE = '(sasas)';
const WHEN = ['taskbar', 'position', 'dock-free', 'super-themes', 'super-brings'];

export class SuperBrings {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        for (const key of WHEN)
            this._settings.connectObject(`changed::${key}`, () => this.queueSync(), this);
        this._settings.connectObject('changed', (_settings, key) => this._forget(key), this);
    }

    /** Not at once: a dock that becomes a taskbar changes all of its settings, one after the other. */
    queueSync() {
        this._syncId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._syncId = 0;
            this._sync();
            return GLib.SOURCE_REMOVE;
        });
    }

    _sync() {
        const {_settings: settings} = this, skin = this._docks.main?.skin, worn = isWorn(settings);
        if (worn && !skin?.on)
            return; // set aside for high contrast, or it can't be read
        const [name, had, brought] = settings.get_value(KEY).deepUnpack();
        const brings = worn && settings.get_boolean('super-brings');
        const now = brings ? skin.name : '', wanted = brings ? skin.theme.brings(skin.usualLayout) : [];
        const known = now === name ? had : [], isShown = key => settings.get_boolean(key);
        const come = wanted.filter(key => !known.includes(key) && !isShown(key));
        const go = brought.filter(key => !wanted.includes(key));
        const next = [now, wanted, [...brought.filter(key => !go.includes(key) && isShown(key)), ...come]];
        if (JSON.stringify(next) === JSON.stringify([name, had, brought]))
            return;
        go.forEach(key => settings.set_boolean(key, false));
        come.forEach(key => settings.set_boolean(key, true));
        settings.set_value(KEY, new GLib.Variant(TYPE, next));
    }

    /** What the user switched off is theirs from then on, also once it is back. */
    _forget(key) {
        const [name, had, brought] = key.startsWith('show-') ? this._settings.get_value(KEY).deepUnpack() : ['', [], []];
        if (brought.includes(key) && !this._settings.get_boolean(key))
            this._settings.set_value(KEY, new GLib.Variant(TYPE, [name, had, brought.filter(one => one !== key)]));
    }

    stop() {
        this._settings.disconnectObject(this);
        if (this._syncId)
            GLib.Source.remove(this._syncId);
        this._syncId = 0;
    }
}
