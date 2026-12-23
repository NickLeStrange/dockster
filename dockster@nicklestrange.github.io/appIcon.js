// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dock icons.
//   Left click:   not running → launch. Running and focused → minimise all its windows. Otherwise → restore
//                 (unminimise) its windows and focus the most recent one.
//   Middle click: new window.
//   Right click:  app menu (built from the menu providers; see menu.js).
//   Hover:        window previews for running apps (previews.js), or the app's name.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {ALL_BUTTONS} from './buttons.js';
import {IconImage, zoomIcon} from './iconImage.js';
import {appColour, cssColour} from './iconColour.js';
import {AppMenu, PowerMenu} from './menu.js';

const MAX_DOTS = 4;
const UNFOCUSED_DOT_OPACITY = 170;

/** Running dots in `box`: one per window, up to 4, each in its app's icon's most used colour. The focused app's are wider
 * and stronger. windows: [{app, window}] */
export function showDots(box, windows) {
    const focus = global.display.focus_window;
    const focused = windows.find(w => w.window === focus)?.app;
    // The focused app's first: with more than fit, they are among those shown.
    const shown = windows.length > MAX_DOTS ? [...windows].sort((a, b) => (b.app === focused) - (a.app === focused)) : windows;
    box.destroy_all_children();
    for (const {app} of shown.slice(0, MAX_DOTS)) {
        const dot = new St.Widget({
            style_class: 'dockster-dot',
            style: `background-color: ${cssColour(appColour(app))};`,
            opacity: app === focused ? 255 : UNFOCUSED_DOT_OPACITY,
        });
        if (app === focused)
            dot.add_style_class_name('focused');
        box.add_child(dot);
    }
}

export function openNewWindow(app) {
    if (app.can_open_new_window())
        app.open_new_window(-1);
    else
        app.activate();
    Main.overview.hide();
}

/** What a click on an app does: launch, minimise or restore it. */
export function activateApp(dock, app) {
    const windows = dock.windowsFor(app);
    if (!windows.length) {
        if (app.state !== Shell.AppState.STARTING)
            app.activate();
        Main.overview.hide();
        return 'launch';
    }
    if (Main.overview.visible) {
        Main.activateWindow(windows[0]);
        return 'focus';
    }
    if (dock.settings.get_boolean('click-minimizes') && windows.includes(global.display.focus_window) &&
        windows.some(w => !w.minimized)) {
        for (const w of windows)
            w.minimize();
        return 'minimize';
    }
    // Restore: unminimise oldest first so the stacking order is kept, then focus the most recent.
    for (const w of [...windows].reverse()) {
        if (w.minimized)
            w.unminimize();
    }
    Main.activateWindow(windows[0]);
    return 'restore';
}

export const DockAppIcon = GObject.registerClass(
class DockAppIcon extends St.Button {
    _init(dock, app) {
        super._init({
            style_class: 'dockster-item',
            reactive: true,
            can_focus: true,
            track_hover: true,
            button_mask: ALL_BUTTONS,
            accessible_name: app.get_name(),
        });
        this._delegate = this; // DND source: dash/app-grid code reads `source.app`
        this.dock = dock;
        this.app = app;

        // Icon with the running dots underneath it (not over it, where light icons would hide them).
        this._layout = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
        this._iconBin = new IconImage(size => this.app.create_icon_texture(size));
        this._dots = new St.BoxLayout({
            style_class: 'dockster-dots',
            x_align: Clutter.ActorAlign.CENTER,
        });
        this._layout.add_child(this._iconBin);
        this._layout.add_child(this._dots);
        this.set_child(this._layout);
        this.setIconSize(dock.iconSize);

        this.connect('clicked', (_b, button) => this._onClicked(button));
        this.connect('notify::hover', () => this.dock.previews.hoverChanged(this));
        this.connect('popup-menu', () => this.openMenu());
        app.connectObject('windows-changed', () => this.sync(), this);

        dock.makeDraggable(this, () => this._menu?.close());
    }

    get key() {
        return this.app.get_id(); // as in pinned.js
    }

    /** The same app on a new object (GNOME does that with windows that have no launcher). The icon stays: one replaced
     * between a press and its release would lose the click. */
    setApp(app) {
        this.app.disconnectObject(this);
        this.app = app;
        app.connectObject('windows-changed', () => this.sync(), this);
        this.setIconSize(this.dock.iconSize);
        this.setZoom(this.scale_x);
        this.sync();
    }

    // DND: what follows the pointer while dragging
    getDragActor() {
        return this.app.create_icon_texture(this.dock.iconSize);
    }

    getDragActorSource() {
        return this._iconBin;
    }

    setIconSize(size) {
        this._iconBin.setSize(size, this.dock.iconZoomMax);
    }

    setZoomPivot(x, y) {
        this.set_pivot_point(x, y);
        this._dots.set_pivot_point(x, y);
    }

    /** Drawn this much larger (zoom.js), without taking more room. */
    setZoom(scale) {
        zoomIcon(this, this._iconBin, this._dots, scale);
    }

    get windows() {
        return this.dock.windowsFor(this.app);
    }

    get isFocused() {
        const focus = global.display.focus_window;
        return Boolean(focus) && this.windows.includes(focus);
    }

    sync() {
        const windows = this.windows;
        showDots(this._dots, windows.map(window => ({app: this.app, window})));
        this.accessible_name = windows.length ? `${this.app.get_name()} (running)` : this.app.get_name();
    }

    _onClicked(button) {
        this.dock.previews.close();
        if (button === Clutter.BUTTON_SECONDARY) {
            this.openMenu();
        } else if (button === Clutter.BUTTON_MIDDLE) {
            this.openNewWindow();
        } else {
            this.activate();
        }
    }

    openNewWindow() {
        openNewWindow(this.app);
    }

    activate() {
        return activateApp(this.dock, this.app);
    }

    openMenu() {
        if (!this._menu) {
            this._menu = new AppMenu(this);
            this._menu.connect('open-state-changed', (_m, open) => {
                if (open)
                    this.dock.previews.close();
                this.dock.autohide.queueCheck();
            });
            this.dock.menuManager.addMenu(this._menu);
        }
        this._menu.rebuild();
        this._menu.open();
        return this._menu;
    }

    get menu() {
        return this._menu ?? null;
    }

    destroy() {
        this.app.disconnectObject(this);
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
});

/** "Show Apps": opens the app grid, or closes the overview when the grid is showing. Right click: lock, log out, suspend,
 * restart, shut down. */
export const ShowAppsButton = GObject.registerClass(
class ShowAppsButton extends St.Button {
    _init(dock) {
        super._init({
            style_class: 'dockster-item',
            reactive: true,
            can_focus: true,
            track_hover: true,
            button_mask: ALL_BUTTONS,
            accessible_name: 'Show Apps',
        });
        this.dock = dock;
        this._icon = new IconImage(size => this._picture(size));
        this.set_child(this._icon);
        this.setIconSize(dock.iconSize);
        this.connect('clicked', (_b, button) => {
            this.dock.previews.close();
            if (button === Clutter.BUTTON_SECONDARY)
                this.openMenu();
            else
                this.toggle();
        });
        this.connect('popup-menu', () => this.openMenu());
        this.connect('notify::hover', () => this.dock.previews.hoverChanged(this));
    }

    openMenu() {
        if (!this._menu) {
            this._menu = new PowerMenu(this);
            this._menu.connect('open-state-changed', () => this.dock.autohide.queueCheck());
            this.dock.menuManager.addMenu(this._menu);
        }
        this._menu.open();
        return this._menu;
    }

    destroy() {
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }

    get labelText() {
        return 'Show Apps';
    }

    /** The user's own image if one is chosen (and still there), else GNOME's grid of dots, a little smaller. */
    _picture(size) {
        const px = size * St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const file = this.customImage;
        const icon = file ? new St.Icon({gicon: new Gio.FileIcon({file}), icon_size: size})
            : new St.Icon({icon_name: 'view-app-grid-symbolic', icon_size: Math.round(size * 0.75)});
        icon.set_size(px, px);
        return icon;
    }

    get customImage() {
        const uri = this.dock.settings.get_string('show-apps-image');
        const file = uri ? Gio.File.new_for_uri(uri) : null;
        return file?.query_exists(null) ? file : null;
    }

    setIconSize(size) {
        this._icon.setSize(size, this.dock.iconZoomMax);
    }

    setZoomPivot(x, y) {
        this.set_pivot_point(x, y);
    }

    setZoom(scale) {
        zoomIcon(this, this._icon, null, scale);
    }

    toggle() {
        const showAppsButton = Main.overview.dash?.showAppsButton;
        if (Main.overview.visible && showAppsButton?.checked)
            Main.overview.hide();
        else
            Main.overview.showApps();
    }
});
