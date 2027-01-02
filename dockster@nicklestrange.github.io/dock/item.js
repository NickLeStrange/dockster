// SPDX-License-Identifier: GPL-2.0-or-later
//
// What everything on the dock that can be clicked has in common: apps, app folders, folders, widgets and Show Apps.
// A left click activates it, a right click opens its menu, pointing at it shows its name or previews, and it zooms.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {n_} from '../shared/language.js';
import {PRIMARY_AND_SECONDARY} from './buttons.js';
import {GlassTile} from './glassTile.js';
import {IconImage} from './iconImage.js';
import {IconMotion} from './iconMotion.js';
import {syncTint} from './iconTint.js';
import {IconFrame} from './indicators.js';
import {AppWheel} from './wheel.js';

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
        this.syncTint();
        this.filling = this.makeContent();
        this._frame = new IconFrame(dock, this.filling);
        this.set_child(this._frame);
        this.connect('clicked', (_button, button) => {
            dock.previews.close();
            this.clicked(button);
        });
        if (draggable)
            dock.iconDrops.makeDraggable(this, () => this.menu?.close());
        this.connect('popup-menu', () => this.openMenu());
        this._wheel = new AppWheel(this);
        this._hoverId = this.connect('notify::hover', () => {
            dock.previews.hoverChanged(this);
            dock.hoverMotion?.hoverChanged(this);
        });
    }

    /** What the order on the dock and where it shows go by (shared/layout.js). */
    get placeKey() {
        return this.key;
    }

    /** It opens something, such as an app or a folder: no widget. */
    get isLauncher() {
        return true;
    }

    /** Widgets keep their colours. */
    syncTint() {
        if (this.isLauncher)
            syncTint(this.image, this.dock.settings);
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

    /** app: whose windows are open, or null; lit: it is in use. On a taskbar it stands on a tile then. */
    setOpen(app, lit) {
        const colour = app && this.dock.tileColour?.(app);
        if (!colour) {
            this._tile?.destroy();
            this._tile = null;
            return;
        }
        if (!this._tile) {
            this._tile = new GlassTile();
            this._tile.set_pivot_point(...this.get_pivot_point());
            this.frame.insert_child_at_index(this._tile, 0);
        }
        this._tile.setLook(colour, lit);
    }

    get tile() {
        return this._tile ?? null;
    }

    /** The dock went out of sight, or came back. */
    syncSeen() {
        this._motion?.syncSeen();
    }

    /** What it does while its app starts, and under the pointer. */
    get motion() {
        this._motion ??= new IconMotion(this);
        return this._motion;
    }

    /** Something drawn on all of the button, on its tile and under its picture; it goes by itself. */
    setGround(ground) {
        this._ground = ground;
        ground.connect('destroy', () => {
            if (this._ground === ground)
                this._ground = null;
        });
        this.frame.insert_child_at_index(ground, this._tile ? 1 : 0);
    }

    /** The tile is under all of the button, not only under what is in it. */
    vfunc_allocate(box) {
        super.vfunc_allocate(box);
        const {x1, y1} = this.frame.get_allocation_box();
        this.slot?.allocate(x1, y1); // (superSkin.js)
        for (const under of [this._tile, this._ground])
            under?.allocate(new Clutter.ActorBox({
                x1: -x1,
                y1: -y1,
                x2: box.get_width() - x1,
                y2: box.get_height() - y1,
            }));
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

    /** What a screen reader says: with how many notifications wait. */
    setSpokenName(name, apps) {
        const {count} = this.dock.docks.badgesOf(apps);
        this.accessible_name = count
            ? `${name}, ${n_('1 notification', '{count} notifications', count)}` : name;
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
        this._tile?.set_pivot_point(x, y);
    }

    /** Drawn this much larger (zoom.js), without taking more room; the marks of its windows stay as they are. */
    setZoom(scale) {
        this.set_scale(scale, scale);
        this.marks.set_scale(1 / scale, 1 / scale);
        this._tile?.set_scale(1 / scale, 1 / scale);
        const isLarger = scale > 1.01;
        this.image.zoomed = this._frame.badges.zoomed = isLarger;
        if (this.slot)
            this.slot.zoomed = isLarger;
    }

    destroy() {
        this.dock.hoverMotion?.forget(this);
        this.disconnect(this._hoverId); // its menu closing can still move the hover
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
});
