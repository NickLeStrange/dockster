// SPDX-License-Identifier: GPL-2.0-or-later
//
// An app on the dock.
//   Left click:   not running → launch. Running and focused → minimise all its windows. Otherwise → restore
//                 (unminimise) its windows and focus the most recent one.
//   Middle click: a new window, or what the user chose (middleClick.js).
//   Wheel:        louder or softer, if it plays sound (scrollVolume.js).
//   Right click:  app menu (built from the menu providers; see menu.js).
//   Hover:        window previews for running apps (previews.js), or the app's name.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';

import {appPicture} from './appPictures.js';
import {activateApp} from './apps.js';
import {ALL_BUTTONS} from './buttons.js';
import {DockItem} from './item.js';
import {AppMenu} from './menu.js';
import {middleClick} from './middleClick.js';

export const DockAppIcon = GObject.registerClass(
class DockAppIcon extends DockItem {
    constructor(dock, app) {
        super(dock, {buttons: ALL_BUTTONS, name: app.get_name()});
        this.setApp(app);
    }

    get key() {
        return this.app.get_id(); // as in pinned.js
    }

    get labelText() {
        return this.app.get_name();
    }

    get windows() {
        return this.dock.windowsFor(this.app);
    }

    makePicture(size) {
        return appPicture(this.dock.settings, this.app, size);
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
        this._frame.showBadges([app], app.get_name());
        this.accessible_name = windows.length ? `${app.get_name()} (running)` : app.get_name();
    }

    clicked(button) {
        if (button === Clutter.BUTTON_MIDDLE)
            middleClick(this);
        else
            super.clicked(button);
    }

    activate() {
        return activateApp(this.dock, this.app);
    }

    makeMenu() {
        return new AppMenu(this);
    }

    destroy() {
        this.app.disconnectObject(this);
        super.destroy();
    }
});
