// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the dock's widgets have in common (widgets.js lists them). Each is there while its setting is on. It is as high
// as an icon, and has a menu to change or remove it.

import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {widgetKey} from '../shared/layout.js';
import {DockItem} from './item.js';
import {addPlaces} from './places.js';
import {DockPopup} from './popup.js';
import {scaleFactor} from './util.js';

/** Something drawn with Cairo: draw(cr, width, height). */
const Face = GObject.registerClass(
class Face extends St.DrawingArea {
    constructor(width, height, draw) {
        super({width: width * scaleFactor(), height: height * scaleFactor()});
        this._draw = draw;
    }

    vfunc_repaint() {
        const cr = this.get_context();
        this._draw(cr, ...this.get_surface_size());
        cr.$dispose();
    }
});

/** Opens the first of these apps that is installed (their ids); says whether one was. */
export function openApp(...ids) {
    const app = ids.filter(Boolean).map(id => Shell.AppSystem.get_default().lookup_app(id)).find(Boolean);
    if (!app)
        return false;
    app.activate();
    Main.overview.hide();
    return true;
}

export const DockWidget = GObject.registerClass(
class DockWidget extends DockItem {
    /** key: of the setting that has it on the dock */
    constructor(dock, key) {
        super(dock, {styleClass: 'dockster-widget'});
        this.key = key;
        this.settings = dock.settings;
        this.connect('destroy', () => this.stop()); // at logout there is nothing else
    }

    // ---- What each widget has of its own ----

    /** How wide it is for its height; only on a dock with room for that. */
    get aspect() {
        return 1;
    }

    get labelText() {
        return '';
    }

    /** Draws it, unless makePicture() makes something else. */
    draw(_cr, _width, _height) {}

    addMenuItems(_menu) {}

    /** It is going: no timers or signals after this. */
    stop() {}

    // ---- For the dock ----

    get placeKey() {
        return widgetKey(this.key);
    }

    get shownAspect() {
        return this.dock.vertical ? 1 : this.aspect;
    }

    makePicture(size) {
        return new Face(size * this.shownAspect, size, (...args) => this.draw(...args));
    }

    /** Made anew: its size, its look or the dock's changed. */
    refresh() {
        this.sync();
        this.image.setSize(this.dock.iconSize, this.dock.iconZoomMax, this.shownAspect);
        this.image.zoomed = this.scale_x > 1.01;
        this.syncLabel();
    }

    /** Drawn again, with what it shows now. */
    repaint() {
        for (const picture of this.image.pictures)
            picture.queue_repaint();
        this.syncLabel();
    }

    syncLabel() {
        this.accessible_name = this.labelText;
        this.dock.previews.syncLabel(this);
    }

    setIconSize() {
        this.refresh();
    }

    makeMenu() {
        const menu = new DockPopup(this.dock, this.menuSource);
        this.addMenuItems(menu);
        if (!menu.isEmpty())
            menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        addPlaces(menu, this.dock, this.placeKey);
        menu.addAction('Widget Settings…', () => this.dock.openSettings());
        menu.addAction('Remove from Dock', () => this.settings.set_boolean(this.key, false));
        return menu;
    }

    /** Made each time: what it says goes with what the widget shows. */
    openMenu() {
        this._menu?.destroy();
        this._menu = null;
        return super.openMenu();
    }
});
