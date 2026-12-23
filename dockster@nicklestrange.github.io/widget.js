// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the dock's widgets have in common (widgets.js lists them). Each is there while its setting is on. It is as high
// as an icon, zooms like one, shows its labelText when pointed at, and has a menu to change or remove it.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {PRIMARY_AND_SECONDARY} from './buttons.js';
import {IconImage, zoomIcon} from './iconImage.js';

/** Something drawn with Cairo: draw(cr, width, height). */
const Face = GObject.registerClass(
class Face extends St.DrawingArea {
    _init(width, height, draw) {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        super._init({width: width * scale, height: height * scale});
        this._draw = draw;
    }

    vfunc_repaint() {
        const cr = this.get_context();
        this._draw(cr, ...this.get_surface_size());
        cr.$dispose();
    }
});

/** Opens the first of these apps that is installed (their ids). */
export function openApp(...ids) {
    const app = ids.filter(Boolean).map(id => Shell.AppSystem.get_default().lookup_app(id)).find(Boolean);
    app?.activate();
    if (app)
        Main.overview.hide();
    return app ?? null;
}

export const DockWidget = GObject.registerClass(
class DockWidget extends St.Button {
    /** key: of the setting that has it on the dock */
    _init(dock, key) {
        super._init({
            style_class: 'dockster-item dockster-widget',
            reactive: true,
            can_focus: true,
            track_hover: true,
            button_mask: PRIMARY_AND_SECONDARY,
        });
        this.dock = dock;
        this.key = key;
        this.settings = dock.settings;
        this._image = new IconImage(size => this.makePicture(size));
        this.set_child(this._image);
        this.connect('clicked', (_b, button) => {
            dock.previews.close();
            if (button === Clutter.BUTTON_SECONDARY)
                this.openMenu();
            else
                this.activate();
        });
        this.connect('popup-menu', () => this.openMenu());
        this.connect('notify::hover', () => dock.previews.hoverChanged(this));
        this.connect('destroy', () => this.stop());
    }

    // ---- What each widget has of its own ----

    /** How wide it is for its height; only on a dock with room for that. */
    get aspect() {
        return 1;
    }

    get labelText() {
        return '';
    }

    /** Draws it, unless makePicture() is another. */
    draw(_cr, _width, _height) {}

    makePicture(size) {
        return new Face(size * this._shownAspect, size, (...args) => this.draw(...args));
    }

    /** A click. */
    activate() {}

    addMenuItems(_menu) {}

    /** It is going: no timers or signals after this. May be called twice. */
    stop() {
        this._destroyed = true;
        this._menu?.destroy();
        this._menu = null;
    }

    // ---- For the dock ----

    get _shownAspect() {
        return this.dock.vertical ? 1 : this.aspect;
    }

    /** Made anew: its size, its look or the dock's changed. */
    refresh() {
        this._image.setSize(this.dock.iconSize, this.dock.iconZoomMax, this._shownAspect);
        this._image.zoomed = this.scale_x > 1.01;
        this.syncLabel();
    }

    /** Drawn again, with what it shows now. */
    repaint() {
        for (const picture of this._image.pictures)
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

    setZoomPivot(x, y) {
        this.set_pivot_point(x, y);
    }

    setZoom(scale) {
        zoomIcon(this, this._image, null, scale);
    }

    /** What a menu hangs from that isn't to open by the pointer coming past (see folders.js). */
    get menuSource() {
        return this._image;
    }

    get menu() {
        return this._menu ?? null;
    }

    openMenu() {
        this._menu?.destroy();
        const menu = this._menu = new PopupMenu.PopupMenu(this.menuSource, 0.5, this.dock.side);
        menu.actor.add_style_class_name('app-menu');
        Main.uiGroup.add_child(menu.actor);
        menu.actor.hide();
        this.addMenuItems(menu);
        if (!menu.isEmpty())
            menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        menu.addAction('Widget Settings…', () => {
            Promise.resolve(this.dock.extension.openPreferences()).catch(e =>
                Main.notifyError('Couldn’t open the dock’s settings', e.message));
        });
        menu.addAction('Remove from Dock', () => this.settings.set_boolean(this.key, false));
        menu.connect('open-state-changed', () => this.dock.autohide.queueCheck());
        this.dock.menuManager.addMenu(menu);
        menu.open();
        return menu;
    }
});
