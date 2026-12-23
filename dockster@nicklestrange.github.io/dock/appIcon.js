// SPDX-License-Identifier: GPL-2.0-or-later
//
// An app on the dock.
//   Left click:   not running → launch. Running and focused → minimise all its windows. Otherwise → restore
//                 (unminimise) its windows and focus the most recent one.
//   Middle click: new window.
//   Right click:  app menu (built from the menu providers; see menu.js).
//   Hover:        window previews for running apps (previews.js), or the app's name.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';

import {activateApp, openNewWindow} from './apps.js';
import {ALL_BUTTONS} from './buttons.js';
import {IconFrame} from './indicators.js';
import {DockItem} from './item.js';
import {AppMenu} from './menu.js';

export const DockAppIcon = GObject.registerClass(
class DockAppIcon extends DockItem {
    constructor(dock, app) {
        super(dock, {buttons: ALL_BUTTONS, name: app.get_name()});
        this._delegate = this; // drag source: GNOME's dash and app grid read `source.app`
        this._frame = new IconFrame(dock, this.image);
        this.set_child(this._frame);
        this.setApp(app);
        dock.iconDrops.makeDraggable(this, () => this.menu?.close());
    }

    get key() {
        return this.app.get_id(); // as in pinned.js
    }

    get marks() {
        return this._frame.marks;
    }

    get labelText() {
        return this.app.get_name();
    }

    get windows() {
        return this.dock.windowsFor(this.app);
    }

    makePicture(size) {
        return this.app.create_icon_texture(size);
    }

    /** Also for the same app on a new object, which GNOME makes for windows that have no launcher. The icon stays: one
     * replaced between a press and its release would lose the click. */
    setApp(app) {
        this.app?.disconnectObject(this);
        this.app = app;
        app.connectObject(
            'windows-changed', () => this.sync(),
            'notify::busy', () => this.dock.progress.queueChanged(), this);
        this.setIconSize(this.dock.iconSize);
        this.setZoom(this.scale_x);
        this.sync();
    }

    sync() {
        const {windows, app, dock} = this;
        this._frame.show(windows.map(window => ({app, window})));
        this._frame.showProgress(dock.progressOf(app), dock.markColours(app));
        this.accessible_name = windows.length ? `${app.get_name()} (running)` : app.get_name();
    }

    clicked(button) {
        if (button === Clutter.BUTTON_MIDDLE)
            openNewWindow(this.app);
        else
            super.clicked(button);
    }

    activate() {
        return activateApp(this.dock, this.app);
    }

    makeMenu() {
        return new AppMenu(this);
    }

    getDragActor() {
        return this.makePicture(this.dock.iconSize);
    }

    getDragActorSource() {
        return this.image;
    }

    destroy() {
        this.app.disconnectObject(this);
        super.destroy();
    }
});
