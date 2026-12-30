// SPDX-License-Identifier: GPL-2.0-or-later
//
// The colours of what is drawn on a dock: light on a dark one, dark on a light one, or as the settings say.

import Shell from 'gi://Shell';

import {cssColour, parseColour} from '../shared/colours.js';
import {ownIcon} from '../shared/perApp.js';
import {accentColour} from './accent.js';
import {appColour, iconColour} from './iconColour.js';
import {coloursOf} from './look.js';
import {ownPicture, ownPictureColour} from './ownPictures.js';

const LIGHT = [255, 255, 255];
const DARK = [40, 40, 40];

export class DockColours {
    constructor(dock) {
        this._dock = dock;
        this._settings = dock.settings;
    }

    /** In high contrast. */
    get _isPlain() {
        return this._dock.docks.contrast.on;
    }

    /** What is drawn straight on the dock, [r, g, b]. */
    get ink() {
        return this._dock.skin?.ink ?? (this._dock.isLight ? DARK : LIGHT);
    }

    /** Behind a bar of progress. */
    get trackColour() {
        return cssColour(this.ink, this._isPlain ? 0.5 : 0.25);
    }

    /** The colours of the marks of an app's windows (indicators.js) and of its progress; or of a folder's, by its icon.
     * One, or several for a gradient. light: what they are on is, if not the dock. */
    marks(of, light = this._dock.isLight) {
        if (this._isPlain)
            return [light ? DARK : LIGHT];
        switch (this._settings.get_string('indicator-colour')) {
        case 'app':
            return [this._ofIcon(of, light)];
        case 'accent':
            return [accentColour()];
        case 'custom':
            return [parseColour(this._settings.get_string('indicator-custom-colour')) ?? this.ink];
        case 'gradient':
            return coloursOf(this._settings, 'indicator-gradient-colours');
        default:
            return [light ? DARK : LIGHT];
        }
    }

    /** The main colour of an item's picture, for what is drawn around it. */
    of(item) {
        const of = item.app ?? item.apps?.[0];
        return of ? this._ofIcon(of, this._dock.isLight) : this.ink;
    }

    _ofIcon(of, light) {
        if (!(of instanceof Shell.App))
            return iconColour(of, light);
        const own = ownIcon(this._settings, of.get_id(), ownPicture);
        return own ? ownPictureColour(own, light) : appColour(of, light);
    }

    /** What the tile of an open app is lit with (glassTile.js), or null: it has none, or a plain one. */
    tile(app) {
        const {isTaskbar} = this._dock;
        const settings = this._settings;
        return isTaskbar && !this._dock.skin?.on && settings.get_boolean('taskbar-tiles') &&
            settings.get_string('taskbar-tile-look') === 'glass'
            ? this._ofIcon(app, this._dock.isLight) : null;
    }
}
