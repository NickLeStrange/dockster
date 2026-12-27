// SPDX-License-Identifier: GPL-2.0-or-later
//
// High contrast: the dock and what opens from it in black with a white edge, and nothing on them faint. It follows
// GNOME's own setting, or is always or never on. The user's colours are only set aside meanwhile.
//
// What is drawn asks `on`; for all else a style class is on GNOME's group with everything in it (stylesheet.css).

import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {toggleStyleClass} from './util.js';

const CLASS = 'dockster-contrast';
const BLACK = [0, 0, 0], WHITE = [255, 255, 255];

/** Backgrounds: of the dock as look.js has them, and of panels as panelSkin.js has them. */
export const PLAIN = {colour: BLACK, gradient: null, opacity: 1, chosen: true};
export const PLAIN_PANEL = {colour: BLACK, gradient: null, opacity: 1, isChosen: true, blur: false, isPlain: true};
export const PLAIN_BORDER = {width: 2, colour: WHITE};

export class Contrast {
    /** changed(): it went on or off */
    constructor(settings, changed) {
        this._settings = settings;
        this._changed = changed;
        this.on = this._wanted;
        toggleStyleClass(Main.uiGroup, CLASS, this.on);
        settings.connectObject('changed::contrast', () => this._sync(), this);
        St.Settings.get().connectObject('notify::high-contrast', () => this._sync(), this);
    }

    get _wanted() {
        const when = this._settings.get_string('contrast');
        return when === 'always' || when === 'gnome' && St.Settings.get().high_contrast;
    }

    _sync() {
        if (this.on === this._wanted)
            return;
        this.on = this._wanted;
        toggleStyleClass(Main.uiGroup, CLASS, this.on);
        this._changed();
    }

    stop() {
        this._settings.disconnectObject(this);
        St.Settings.get().disconnectObject(this);
        toggleStyleClass(Main.uiGroup, CLASS, false);
    }
}
