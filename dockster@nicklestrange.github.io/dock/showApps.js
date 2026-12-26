// SPDX-License-Identifier: GPL-2.0-or-later
//
// Show Apps: opens the app grid, or closes the overview when the grid is showing. Right click: lock, log out, suspend,
// restart, shut down.

import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_} from '../shared/language.js';
import {SHOW_APPS} from '../shared/layout.js';
import {DockItem} from './item.js';
import {addPlaces, addRemoval} from './places.js';
import {DockPopup} from './popup.js';
import {followPower, powerActions} from './power.js';
import {scaleFactor} from './util.js';

const GRID_SIZE = 0.75; // GNOME's icon has less room around it than an app's

export const ShowAppsButton = GObject.registerClass(
class ShowAppsButton extends DockItem {
    constructor(dock) {
        super(dock, {name: _('Show Apps')});
        this.sync();
        this.setIconSize(dock.iconSize);
    }

    get labelText() {
        return _('Show Apps');
    }

    get placeKey() {
        return SHOW_APPS;
    }

    /** The user's own image if one is chosen (and still there), else GNOME's grid of dots. */
    makePicture(size) {
        const file = this.customImage;
        const icon = file ? new St.Icon({gicon: new Gio.FileIcon({file}), icon_size: size})
            : new St.Icon({icon_name: 'view-app-grid-symbolic', icon_size: Math.round(size * GRID_SIZE)});
        icon.set_size(size * scaleFactor(), size * scaleFactor());
        return icon;
    }

    get customImage() {
        const uri = this.dock.settings.get_string('show-apps-image');
        const file = uri ? Gio.File.new_for_uri(uri) : null;
        return file?.query_exists(null) ? file : null;
    }

    makeMenu() {
        return new PowerMenu(this);
    }

    activate() {
        if (Main.overview.visible && Main.overview.dash.showAppsButton.checked)
            Main.overview.hide();
        else
            Main.overview.showApps();
    }
});

class PowerMenu extends DockPopup {
    constructor(button) {
        super(button.dock, button);
        this._button = button;
        this._syncs = powerActions().map(({label, allowed, run}, i) => {
            if (i === 2)
                this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            const item = this.addAction(label, () => {
                Main.overview.hide();
                run();
            });
            return () => (item.visible = allowed());
        });
        this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._section = new PopupMenu.PopupMenuSection();
        this.addMenuItem(this._section);
    }

    open(animate) {
        const sync = () => this._syncs.forEach(s => s());
        if (!this._followed)
            followPower(this.actor, sync);
        this._followed = true;
        sync();
        this._section.removeAll();
        addPlaces(this._section, this.dock, SHOW_APPS);
        addRemoval(this._section, this._button);
        super.open(animate);
    }
}
