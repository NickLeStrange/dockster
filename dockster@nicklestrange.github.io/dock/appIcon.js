// SPDX-License-Identifier: GPL-2.0-or-later
//
// An app on the dock.
//   Left click:   not running → launch. Running and focused → minimise all its windows. Otherwise → restore
//                 (unminimise) its windows and focus the most recent one.
//   Middle click: a new window, or what the user chose (middleClick.js).
//   Wheel:        louder or softer, if it plays sound (scrollVolume.js).
//   Right click:  app menu (built from the menu providers; see menu.js).
//   Hover:        window previews for running apps (previews.js), or the app's name.
// With several windows it looks like a stack of them (stackPicture.js), or each window has an icon (windowIcons.js).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';

import {appPicture} from './appPictures.js';
import {activateApp} from './apps.js';
import {ALL_BUTTONS} from './buttons.js';
import {_} from '../shared/language.js';
import {MOST_SHOWN} from '../shared/stackLooks.js';
import {DockItem} from './item.js';
import {AppMenu} from './menu.js';
import {middleClick} from './middleClick.js';
import {stackPicture} from './stackPicture.js';

export const DockAppIcon = GObject.registerClass(
class DockAppIcon extends DockItem {
    /** window: the only one it is for; else it is for all, or the first of those that have icons of their own */
    constructor(dock, app, window = null) {
        super(dock, {buttons: ALL_BUTTONS, name: app.get_name(), draggable: !window});
        this.window = window;
        this.setApp(app);
    }

    get key() {
        return this.app.get_id(); // as in pinned.js
    }

    get labelText() {
        return this.app.get_name();
    }

    get windows() {
        if (this.window)
            return [this.window];
        return this.dock.windowIcons?.apart(this.app)?.slice(0, 1) ?? this.dock.windowsFor(this.app);
    }

    /** How many windows it is a stack of. */
    get stackCount() {
        const {dock, app} = this;
        if (this.window || !app)
            return 1;
        const count = dock.windowIcons ? dock.windowIcons.stackOf(app) : dock.settings.get_boolean('stack-windows') ? dock.windowsFor(app).length : 1;
        return Math.max(1, Math.min(count, MOST_SHOWN));
    }

    get _look() {
        const look = this.dock.settings.get_string('stack-look');
        return this.stackCount > 1 && look !== 'plain' ? `${look} ${this.stackCount} ${this.dock.ink}` : 'plain';
    }

    makePicture(size) {
        const make = px => appPicture(this.dock.settings, this.app, px);
        if (this._look === 'plain')
            return make(size);
        return stackPicture(this.dock.settings.get_string('stack-look'), this.stackCount, size, make, this.dock.ink);
    }

    setIconSize(size) {
        this._shownLook = this._look;
        super.setIconSize(size);
    }

    /** Also for the same app on a new object, which GNOME makes for windows that have no launcher. The icon stays: one
     * replaced between a press and its release would lose the click. */
    setApp(app) {
        this.app?.disconnectObject(this);
        this.app = app;
        app.connectObject(
            'windows-changed', () => {
                this.sync();
                this.dock.windowsChanged?.(app);
            },
            'notify::busy', () => this.dock.progress.queueChanged(), this);
        this.setIconSize(this.dock.iconSize);
        this.setZoom(this.scale_x);
        this.sync();
    }

    sync() {
        const {windows, app, dock} = this;
        if (this._look !== this._shownLook) {
            this.setIconSize(dock.iconSize);
            this.setZoom(this.scale_x);
        }
        this._frame.show(windows.map(window => ({app, window})));
        this._frame.showProgress(dock.progressOf(app), dock.markColours(app));
        this._frame.showBadges(this.window ? [] : dock.docks.windowGroups.withMembers([app]), app.get_name());
        if (!this.window)
            this.accessible_name = windows.length ? _('{name} (running)', {name: app.get_name()}) : app.get_name();
    }

    clicked(button) {
        if (button === Clutter.BUTTON_MIDDLE)
            middleClick(this);
        else
            super.clicked(button);
    }

    activate() {
        return activateApp(this.dock, this.app, this.windows);
    }

    makeMenu() {
        return new AppMenu(this);
    }

    destroy() {
        this.app.disconnectObject(this);
        super.destroy();
    }
});
