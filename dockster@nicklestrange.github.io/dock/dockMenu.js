// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's own menu: right-click an empty part of the dock.

import Gio from 'gi://Gio';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {attach, isFree, PLACES, setFree} from '../shared/dockPlace.js';
import {_} from '../shared/language.js';
import {MAX_MENU_APPS} from '../shared/limits.js';
import {setTaskbar} from '../shared/modes.js';
import {systemMonitor} from '../shared/systemMonitors.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';
import {commonFolders} from './folders.js';
import {DockPopup} from './popup.js';
import {subMenu} from './reading.js';

// Extension Manager if it is installed, else GNOME's own Extensions app.
const EXTENSION_MANAGERS = ['com.mattjakeman.ExtensionManager.desktop', 'org.gnome.Shell.Extensions.desktop'];

export class DockMenu extends DockPopup {
    constructor(dock) {
        // Opens at the pointer (GNOME's dummy cursor, as its desktop menu does), away from the dock's edge.
        super(dock, Main.layoutManager.dummyCursor, {alignment: 0});
    }

    /**
     * Resource manager, Extension Manager, the user's own apps, Add Folder to Dock, the widgets, a separator, where
     * the dock is, locking it, then Show Apps.
     */
    rebuild() {
        this.removeAll();
        const apps = Shell.AppSystem.get_default();
        const resources = systemMonitor(apps.get_installed(), this.dock.settings.get_string('resource-manager'));
        this._addApp(resources && apps.lookup_app(resources.get_id()), _('Resource Manager'));
        const extensions = EXTENSION_MANAGERS.map(id => apps.lookup_app(id)).find(Boolean);
        this._addApp(extensions, _('Extension Manager'));
        const own = this.dock.settings.get_strv('menu-apps').slice(0, MAX_MENU_APPS).map(id => apps.lookup_app(id))
            .filter(Boolean);
        if (own.length)
            this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        own.forEach(app => this._addApp(app));
        this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        const {settings} = this.dock, locked = settings.get_boolean('locked');
        if (!locked) {
            this._addFolders();
            this._addWidgets();
            this.addAction(_('Add Separator'), () => this.dock.arrangement.addSeparator(this._spot));
        }
        if (!locked && !this.dock.isTaskbar)
            this._addPlaces();
        this.addAction(locked ? _('Unlock the Dock') : _('Lock the Dock'),
            () => settings.set_boolean('locked', !locked));
        if (!locked)
            this.addAction(this.dock.isTaskbar ? _('Turn into a Dock') : _('Turn into a Taskbar'),
                () => setTaskbar(settings, !this.dock.isTaskbar));
        this.addAction(_('Show Apps'), () => Main.overview.showApps());
        this.addAction(_('Dockster Settings…'), () => this.dock.openSettings());
    }

    /** Add Folder to Dock: the common folders not pinned yet, and Other Folder… (the dock's settings, for any). */
    _addFolders() {
        const sub = subMenu(_('Add Folder to Dock'));
        const pinned = new Set(this.dock.settings.get_strv('folders'));
        for (const [label, path] of commonFolders()) {
            const uri = Gio.File.new_for_path(path).get_uri();
            if (!pinned.has(uri))
                sub.menu.addAction(label, () => this.dock.pinFolder(uri));
        }
        sub.menu.addAction(_('Other Folder…'), () => this.dock.openSettings('menus'));
        this.addMenuItem(sub);
        this.folderMenu = sub;
    }

    /** Widgets: those on the dock are ticked. It stays open, to choose several. */
    _addWidgets() {
        const {settings} = this.dock, {CHECK, NONE} = PopupMenu.Ornament;
        const sub = subMenu(_('Widgets'));
        for (const [key, name] of Object.entries(WIDGET_NAMES)) {
            const item = new PopupMenu.PopupMenuItem(_(name));
            const sync = () => item.setOrnament(settings.get_boolean(key) ? CHECK : NONE);
            item.activate = () => {
                settings.set_boolean(key, !settings.get_boolean(key));
                sync();
            };
            sync();
            sub.menu.addMenuItem(item);
        }
        this.addMenuItem(sub);
        this.widgetMenu = sub;
    }

    /** Dock Position: each edge and where along it, or free; that where it is now is marked. */
    _addPlaces() {
        const {settings} = this.dock;
        const free = isFree(settings);
        const {DOT, CHECK, NONE} = PopupMenu.Ornament;
        const sub = subMenu(_('Dock Position'));
        const add = (label, ornament, action) => sub.menu.addAction(label, action).setOrnament(ornament);
        add(_('Float Freely'), free ? CHECK : NONE, () => setFree(settings, !free));
        if (free) {
            const upright = settings.get_boolean('dock-upright');
            add(_('Upright'), upright ? CHECK : NONE, () => settings.set_boolean('dock-upright', !upright));
        }
        const now = [settings.get_string('position'), settings.get_string('dock-alignment')].join();
        PLACES.forEach(([edge, alignment, name], i) => {
            if (i % 3 === 0)
                sub.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            add(_(name), !free && now === `${edge},${alignment}` ? DOT : NONE, () => attach(settings, edge, alignment));
        });
        this.addMenuItem(sub);
        this.placeMenu = sub;
    }

    _addApp(app, fallbackLabel) {
        if (!app) {
            const item = new PopupMenu.PopupMenuItem(_('{name} (not installed)', {name: fallbackLabel}));
            item.setSensitive(false);
            this.addMenuItem(item);
            return;
        }
        this.addAction(app.get_name(), () => {
            app.activate();
            Main.overview.hide();
        });
    }

    openAt(x, y) {
        Main.layoutManager.setDummyCursorGeometry(x, y, 0, 0);
        this._spot = this.dock.arrangement.spotAt(x, y); // (the icons may be elsewhere once something is chosen)
        this.rebuild();
        this.open();
    }
}
