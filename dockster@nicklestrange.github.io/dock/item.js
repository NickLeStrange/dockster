// SPDX-License-Identifier: GPL-2.0-or-later
//
// What everything on the dock that can be clicked has in common: apps, app folders, folders, widgets and Show Apps.
// A left click activates it, a right click opens its menu, pointing at it shows its name or previews, and it zooms.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {PRIMARY_AND_SECONDARY} from './buttons.js';
import {IconImage} from './iconImage.js';
import {IconFrame} from './indicators.js';
import {scrollVolume} from './scrollVolume.js';

export const DockItem = GObject.registerClass(
class DockItem extends St.Button {
    constructor(dock, {styleClass = '', buttons = PRIMARY_AND_SECONDARY, name = '', draggable = true} = {}) {
        super({
            style_class: `dockster-item ${styleClass}`,
            can_focus: true,
            track_hover: true,
            button_mask: buttons,
            accessible_name: name,
        });
        this.dock = dock;
        this._delegate = this; // drag source: GNOME's dash and app grid read `source.app`
        this.image = new IconImage(size => this.makePicture(size));
        this._frame = new IconFrame(dock, this.makeContent());
        this.set_child(this._frame);
        this.connect('clicked', (_button, button) => {
            dock.previews.close();
            this.clicked(button);
        });
        if (draggable)
            dock.iconDrops.makeDraggable(this, () => this.menu?.close());
        this.connect('popup-menu', () => this.openMenu());
        this.connect('scroll-event', (_a, event) => scrollVolume(dock, this.apps ?? (this.app ? [this.app] : []), event));
        this._hoverId = this.connect('notify::hover', () => dock.previews.hoverChanged(this));
    }

    /** What the order on the dock and where it shows go by (shared/layout.js). */
    get placeKey() {
        return this.key;
    }

    /** What is in its frame. */
    makeContent() {
        return this.image;
    }

    /** Its picture, `size` px high. */
    makePicture(_size) {
        return new St.Widget();
    }

    /** A left click. */
    activate() {}

    /** A new menu (popup.js) for a right click. */
    makeMenu() {
        return null;
    }

    clicked(button) {
        if (button === Clutter.BUTTON_SECONDARY)
            this.openMenu();
        else
            this.activate();
    }

    /** The marks of its windows, if it has any; else only the room for them, so that everything lines up. */
    get marks() {
        return this._frame.marks;
    }

    /** What its picture is in, with all that is drawn over it. */
    get frame() {
        return this._frame;
    }

    /** Its marks and progress. */
    sync() {
        this._frame.show([]);
    }

    get menu() {
        return this._menu ?? null;
    }

    /** What its menu hangs from (popup.js). */
    get menuSource() {
        return this.dock.menuSource ?? this.child;
    }

    /** Made each time: what it says depends on what the item shows, and on whether the dock is locked. */
    openMenu() {
        this._menu?.destroy();
        this._menu = this.makeMenu();
        this._menu.open();
        return this._menu;
    }

    // ---- Dragging (iconDrops.js) ----

    getDragActor() {
        return this.makePicture(this.dock.iconSize);
    }

    getDragActorSource() {
        return this.image;
    }

    /** What letting an app go on it does, in words, or null: nothing of its own, it goes next to it. */
    describeApp(_app) {
        return null;
    }

    dropApp(_app) {}

    /** The same for whatever is dragged. */
    describeDrop(source) {
        return source.app ? this.describeApp(source.app) : null;
    }

    /** what: {app, key}, as the source may be gone by now */
    takeDrop({app}) {
        this.dropApp(app);
    }

    setIconSize(size) {
        this.image.setSize(size, this.dock.iconZoomMax);
    }

    setZoomPivot(x, y) {
        this.set_pivot_point(x, y);
        this.marks.set_pivot_point(x, y);
    }

    /** Drawn this much larger (zoom.js), without taking more room; the marks of its windows stay as they are. */
    setZoom(scale) {
        this.set_scale(scale, scale);
        this.marks.set_scale(1 / scale, 1 / scale);
        this.image.zoomed = this._frame.badges.zoomed = scale > 1.01;
    }

    destroy() {
        this.disconnect(this._hoverId); // its menu closing can still move the hover
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
});
