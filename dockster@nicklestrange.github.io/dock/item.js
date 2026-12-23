// SPDX-License-Identifier: GPL-2.0-or-later
//
// What everything on the dock that can be clicked has in common: apps, app folders, folders, widgets and Show Apps.
// A left click activates it, a right click opens its menu, pointing at it shows its name or previews, and it zooms.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {PRIMARY_AND_SECONDARY} from './buttons.js';
import {IconImage} from './iconImage.js';

export const DockItem = GObject.registerClass(
class DockItem extends St.Button {
    constructor(dock, {styleClass = '', buttons = PRIMARY_AND_SECONDARY, name = ''} = {}) {
        super({
            style_class: `dockster-item ${styleClass}`,
            can_focus: true,
            track_hover: true,
            button_mask: buttons,
            accessible_name: name,
        });
        this.dock = dock;
        this.image = new IconImage(size => this.makePicture(size));
        this.connect('clicked', (_button, button) => {
            dock.previews.close();
            this.clicked(button);
        });
        this.connect('popup-menu', () => this.openMenu());
        this._hoverId = this.connect('notify::hover', () => dock.previews.hoverChanged(this));
    }

    /** Its picture, `size` px high. */
    makePicture(_size) {
        return new St.Widget();
    }

    /** A left click. */
    activate() {}

    /** A new menu (popup.js) for a right click; made the first time it is needed. */
    makeMenu() {
        return null;
    }

    clicked(button) {
        if (button === Clutter.BUTTON_SECONDARY)
            this.openMenu();
        else
            this.activate();
    }

    get menu() {
        return this._menu ?? null;
    }

    /** What its menu hangs from (popup.js). */
    get menuSource() {
        return this.child;
    }

    openMenu() {
        this._menu ??= this.makeMenu();
        this._menu.open();
        return this._menu;
    }

    setIconSize(size) {
        this.image.setSize(size, this.dock.iconZoomMax);
    }

    setZoomPivot(x, y) {
        this.set_pivot_point(x, y);
        this.marks?.set_pivot_point(x, y);
    }

    /** Drawn this much larger (zoom.js), without taking more room; the marks of its windows stay as they are. */
    setZoom(scale) {
        this.set_scale(scale, scale);
        this.marks?.set_scale(1 / scale, 1 / scale);
        this.image.zoomed = scale > 1.01;
    }

    destroy() {
        this.disconnect(this._hoverId); // its menu closing can still move the hover
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
});
