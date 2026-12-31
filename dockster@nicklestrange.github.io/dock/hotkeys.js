// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's hotkeys, each a setting of its own (shared by the settings window): GNOME follows them when they change.

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {SHOW_APPS, widgetKey} from '../shared/layout.js';
import {DockKeys} from './dockKeys.js';
import {isHidden, toggleHidden} from './hiddenIcons.js';

const {NORMAL, OVERVIEW, POPUP, SYSTEM_MODAL} = Shell.ActionMode;
const START = widgetKey('show-start-menu');

export class Hotkeys {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this.dockKeys = new DockKeys(docks);
        this._actions = {
            // (its own mode, to close them)
            'key-dock': [NORMAL | OVERVIEW | SYSTEM_MODAL, mask => this._toggleKeys(mask)],
            'key-toggle-dock': [NORMAL, () => this._toggleDocks()],
            'key-apps': [NORMAL | OVERVIEW | POPUP, () => this.openApps()],
            'key-settings': [NORMAL | OVERVIEW, () => docks.openSettings()],
            'key-screenshot': [NORMAL | OVERVIEW | POPUP, () => docks.screenshots.start()],
            'key-record': [NORMAL | OVERVIEW | POPUP, () => docks.screenshots.record()],
            'key-magnifier': [NORMAL | OVERVIEW | POPUP, () => docks.magnifier.toggle()],
            'key-zoom-in': [NORMAL | OVERVIEW | POPUP, () => docks.magnifier.turn(1)],
            'key-zoom-out': [NORMAL | OVERVIEW | POPUP, () => docks.magnifier.turn(-1)],
            'key-pip': [NORMAL, () => docks.pip.toggleAny()],
            'key-radial': [NORMAL | OVERVIEW | SYSTEM_MODAL, (mask, code) => this._toggleRadial(mask, code)],
            'key-hide-icon': [NORMAL, () => this._toggleIcon()],
        };
        for (const [key, [modes, action]] of Object.entries(this._actions)) {
            Main.wm.addKeybinding(key, this._settings, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT, modes,
                (_display, _window, event, binding) => action(binding.get_mask(), event?.get_key_code() ?? 0));
        }
    }

    /** The dock of the display in use, or the main one. */
    get _dock() {
        return this._docks.on(global.display.get_current_monitor()) ?? this._docks.main;
    }

    _toggleKeys(mask) {
        if (this.dockKeys.isOpen)
            this.dockKeys.close();
        else if (this._dock && Main.actionMode !== SYSTEM_MODAL)
            this.dockKeys.open(this._dock, mask);
    }

    _toggleRadial(mask, code) {
        if (this._docks.radial.ring || Main.actionMode !== SYSTEM_MODAL)
            this._docks.radial.toggle(this._dock, mask, code);
    }

    _toggleDocks() {
        const shown = this._docks.all.some(dock => dock.autohide.shown);
        this._docks.all.forEach(dock => dock.autohide.put(!shown));
    }

    /** The start menu, if that is there and Show Apps isn't; else all apps. */
    openApps() {
        const {_docks: docks, _dock: dock} = this;
        const has = (d, key) => d.placedItems.find(item => item.placeKey === key);
        const showApps = docks.all.some(d => has(d, SHOW_APPS)) || docks.desktop.itemFor(SHOW_APPS);
        const owner = [dock, ...docks.all].filter(Boolean).find(d => has(d, START));
        const start = owner ? has(owner, START) : docks.desktop.itemFor(START)?.icon;
        if (!start || showApps) {
            if (Main.overview.visible && Main.overview.dash.showAppsButton.checked)
                Main.overview.hide();
            else
                Main.overview.showApps();
        } else if (owner) {
            owner.autohide.whenOut(() => start.activate());
        } else {
            start.activate();
        }
    }

    /** That of the app in use. */
    _toggleIcon() {
        const app = Shell.WindowTracker.get_default().focus_app, id = app?.get_id();
        if (!id)
            return;
        const there = this._docks.all.map(dock => dock.iconFor(id)).find(Boolean);
        const group = there?.group ? there : null; // (not the button with more apps)
        const key = group ? group.key : id;
        if (there || isHidden(this._settings, key))
            toggleHidden(this._settings, key, group ? group.group.name : app.get_name());
    }

    /** At the end, also when GNOME is destroying the docks. */
    stop() {
        this.dockKeys.close();
        Object.keys(this._actions).forEach(key => Main.wm.removeKeybinding(key));
    }
}
