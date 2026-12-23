// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's right-click app menu is assembled from *menu providers*, so it can be extended without touching the
// dock: the built-in items below are providers too, and other extensions can add their own through the dock's API
// (see extension.js).
//
// A provider is {id, order, group?, build(ctx)}. build() adds items with ctx.addAction(label, callback) or
// ctx.addItem(popupMenuItem); providers run in `order`, and a separator goes between different `group`s
// (default: the provider's id).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Dialog from 'resource:///org/gnome/shell/ui/dialog.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';

import {commonFolders} from './folders.js';
import * as Uninstall from './uninstall.js';

export class AppMenu extends PopupMenu.PopupMenu {
    /** icon: an app's on the dock, or in an app folder (then source is what the menu points at) */
    constructor(icon, source = icon) {
        super(source, 0.5, icon.dock.side);
        this._icon = icon;
        this.actor.add_style_class_name('app-menu');
        Main.uiGroup.add_child(this.actor);
        this.actor.hide();
    }

    /** Made anew each time, also when GNOME opens it: the pointer came here from another open menu. */
    open(animate) {
        if (!this.isOpen)
            this._rebuild();
        super.open(animate);
    }

    _rebuild() {
        this.removeAll();
        const icon = this._icon;
        const providers = icon.dock.extension.menuProviders();
        let lastGroup = null;
        for (const provider of providers) {
            const section = new PopupMenu.PopupMenuSection();
            const ctx = {
                app: icon.app,
                icon,
                dock: icon.dock,
                windows: icon.windows,
                menu: section,
                close: () => this.close(),
                addAction: (label, callback) => section.addAction(label, () => callback()),
                addItem: item => section.addMenuItem(item),
            };
            try {
                provider.build(ctx);
            } catch (e) {
                console.warn(`dockster: menu provider ${provider.id}: ${e.message}`);
                continue;
            }
            if (!section.numMenuItems) { // (not isEmpty(): Uninstall is hidden at first)
                section.destroy();
                continue;
            }
            const group = provider.group ?? provider.id;
            if (lastGroup !== null && group !== lastGroup)
                this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            this.addMenuItem(section);
            lastGroup = group;
        }
    }
}

// ---- Built-in providers ----

function windowsProvider(ctx) {
    if (ctx.windows.length < 2)
        return;
    for (const w of ctx.windows) {
        const title = w.get_title() || ctx.app.get_name();
        ctx.addAction(w.minimized ? `${title} (minimised)` : title, () => Main.activateWindow(w));
    }
}

/**
 * New Window, then the app's own actions (from its desktop file). Many apps list a "New Window" action of their own,
 * which is what our New Window runs anyway (Shell.App.open_new_window uses it), so it isn't listed twice; nor is any
 * other action whose name repeats one already shown.
 */
function launchProvider(ctx) {
    const {app} = ctx;
    const shown = new Set();
    if (app.can_open_new_window()) {
        ctx.addAction('New Window', () => ctx.icon.openNewWindow());
        shown.add('new window');
    }
    const appInfo = app.get_app_info();
    for (const action of appInfo?.list_actions() ?? []) {
        const name = appInfo.get_action_name(action);
        const key = name.trim().toLowerCase();
        if (action === 'new-window' && shown.has('new window') || shown.has(key))
            continue;
        shown.add(key);
        ctx.addAction(name, () => {
            app.launch_action(action, global.get_current_time(), -1);
            Main.overview.hide();
        });
    }
}

function pinProvider(ctx) {
    const {app} = ctx;
    if (app.is_window_backed())
        return;
    const favorites = AppFavorites.getAppFavorites();
    const id = app.get_id();
    if (ctx.dock.groupWith(id))
        ctx.addAction('Take Out of Folder', () => ctx.dock.takeOut(id));
    if (favorites.isFavorite(id))
        ctx.addAction('Unpin from Dock', () => favorites.removeFavorite(id));
    else
        ctx.addAction('Pin to Dock', () => favorites.addFavorite(id));
}

const SETTINGS_ID = 'org.gnome.Settings.desktop';
const SETTINGS_START_TIMEOUT_MS = 15000;
const SETTINGS_SETTLE_MS = 500;
let pending = null; // stops waiting for Settings to start

/** Stop anything still waiting to happen (the dock is going). */
export function cancelPending() {
    pending?.();
}

/** GNOME Settings' page for the app: permissions, notifications, storage, default handlers. */
function propertiesProvider(ctx) {
    const {app} = ctx;
    if (app.is_window_backed())
        return;
    ctx.addAction('App Properties', () => {
        openAppProperties(app.get_id().replace(/\.desktop$/, ''));
        Main.overview.hide();
    });
}

function runSettings(id) {
    try {
        Gio.Subprocess.new(['gnome-control-center', 'applications', id], Gio.SubprocessFlags.NONE);
    } catch (e) {
        Main.notifyError('Could not open app properties', e.message);
    }
}

/**
 * Settings (GNOME 51) only goes to the app asked for when it is already running: started by the request, it shows the
 * list of apps instead. So when it isn't running, ask again once its window is up.
 */
export function openAppProperties(id) {
    const settings = Shell.AppSystem.get_default().lookup_app(SETTINGS_ID);
    const running = settings?.get_windows().length > 0;
    runSettings(id);
    cancelPending();
    if (running || !settings)
        return;
    let timeoutId = 0, changedId = 0;
    const done = () => {
        if (changedId)
            settings.disconnect(changedId);
        if (timeoutId)
            GLib.source_remove(timeoutId);
        changedId = timeoutId = 0;
        pending = null;
    };
    pending = done;
    changedId = settings.connect('windows-changed', () => {
        if (!settings.get_windows().length)
            return;
        done();
        // Its list of apps loads just after the window shows.
        pending = done;
        timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTINGS_SETTLE_MS, () => {
            timeoutId = 0;
            done();
            runSettings(id);
            return GLib.SOURCE_REMOVE;
        });
    });
    timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTINGS_START_TIMEOUT_MS, () => {
        timeoutId = 0;
        done();
        return GLib.SOURCE_REMOVE;
    });
}

/**
 * Uninstall, only for the apps uninstall.js can remove: it shows once that is known.
 */
function uninstallProvider(ctx) {
    const {app} = ctx;
    const appInfo = app.get_app_info();
    if (app.is_window_backed() || !appInfo?.get_filename())
        return;
    const item = new PopupMenu.PopupMenuItem('Uninstall…');
    item.visible = false;
    let gone = false;
    item.connect('destroy', () => (gone = true));
    ctx.addItem(item);
    const args = [app.get_id(), appInfo.get_filename()];
    Uninstall.check(...args).then(result => {
        if (gone || !result.removable)
            return;
        item.visible = true;
        item.connect('activate', () => confirmUninstall(app, args, result));
    }).catch(e => console.warn(`dockster: uninstall check: ${e.message}`));
}

function confirmUninstall(app, args, info) {
    const name = app.get_name();
    const dialog = new ModalDialog.ModalDialog({styleClass: 'dockster-uninstall'});
    const description = info.kind === 'flatpak'
        ? `${name} will be removed. Your files and its settings are kept.`
        : `${name} (package “${info.package}”) will be removed from the system. ` +
          'The change takes effect after you restart.';
    dialog.contentLayout.add_child(new Dialog.MessageDialogContent({title: `Uninstall ${name}?`, description}));
    dialog.setButtons([
        {label: 'Cancel', action: () => dialog.close(), key: 0xff1b /* Escape */, default: true},
        {
            label: `Uninstall ${name}`,
            action: () => {
                dialog.close();
                uninstall(app, args);
            },
        },
    ]);
    dialog.open();
}

async function uninstall(app, args) {
    const name = app.get_name();
    Main.notify(`Uninstalling ${name}…`, '');
    try {
        const message = await Uninstall.remove(...args);
        Main.notify(`${name} was uninstalled`, message);
    } catch (e) {
        Main.notifyError(`Could not uninstall ${name}`, e.message);
    }
}

function quitProvider(ctx) {
    if (!ctx.windows.length)
        return;
    ctx.addAction(ctx.windows.length > 1 ? `Quit ${ctx.windows.length} Windows` : 'Quit',
        () => ctx.app.request_quit());
}

// ---- The dock's own menu: right-click an empty part of the dock ----

const MAX_MENU_APPS = 5; // the user's own (the settings window stops there too)
const DEFAULT_RESOURCE_MANAGER = 'org.gnome.SystemMonitor.desktop';
// Extension Manager if it is installed, else GNOME's own Extensions app.
const EXTENSION_MANAGERS = ['com.mattjakeman.ExtensionManager.desktop', 'org.gnome.Shell.Extensions.desktop'];

export class DockMenu extends PopupMenu.PopupMenu {
    constructor(dock) {
        // Opens at the pointer (GNOME's dummy cursor, as its desktop menu does), away from the dock's edge.
        super(Main.layoutManager.dummyCursor, 0, dock.side);
        this._dock = dock;
        this.actor.add_style_class_name('app-menu');
        Main.uiGroup.add_child(this.actor);
        this.actor.hide();
    }

    /** Resource manager, Extension Manager, the user's own apps, Add Folder to Dock, then Show Apps. */
    rebuild() {
        this.removeAll();
        const apps = Shell.AppSystem.get_default();
        const resources = apps.lookup_app(this._dock.settings.get_string('resource-manager')) ??
            apps.lookup_app(DEFAULT_RESOURCE_MANAGER);
        this._addApp(resources, 'Resource Manager');
        const extensions = EXTENSION_MANAGERS.map(id => apps.lookup_app(id)).find(Boolean);
        this._addApp(extensions, 'Extension Manager');
        const own = this._dock.settings.get_strv('menu-apps').slice(0, MAX_MENU_APPS).map(id => apps.lookup_app(id)).filter(Boolean);
        if (own.length)
            this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        own.forEach(app => this._addApp(app));
        this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._addFolders();
        this.addAction('Show Apps', () => Main.overview.showApps());
    }

    /** Add Folder to Dock: the common folders not pinned yet, and Other Folder… (the dock's settings, for any). */
    _addFolders() {
        const sub = new PopupMenu.PopupSubMenuMenuItem('Add Folder to Dock');
        const pinned = new Set(this._dock.settings.get_strv('folders'));
        for (const [label, path] of commonFolders()) {
            const uri = Gio.File.new_for_path(path).get_uri();
            if (!pinned.has(uri))
                sub.menu.addAction(label, () => this._dock.pinFolder(uri));
        }
        sub.menu.addAction('Other Folder…', () => {
            try {
                this._dock.extension.openPreferences();
            } catch (e) {
                Main.notifyError('Couldn’t open the dock’s settings', e.message);
            }
        });
        this.addMenuItem(sub);
        this.folderMenu = sub;
    }

    _addApp(app, fallbackLabel) {
        if (!app) {
            const item = new PopupMenu.PopupMenuItem(`${fallbackLabel} (not installed)`);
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
        this.rebuild();
        this.open();
    }
}

// ---- Show Apps' menu ----

/** Not SystemActions' own: that one is only there with several users, or with a hidden setting. */
function logOut() {
    Gio.DBus.session.call('org.gnome.SessionManager', '/org/gnome/SessionManager', 'org.gnome.SessionManager', 'Logout',
        new GLib.Variant('(u)', [0]), null, Gio.DBusCallFlags.NONE, -1, null, (bus, result) => {
            try {
                bus.call_finish(result);
            } catch (e) {
                Main.notifyError('Could not log out', e.message);
            }
        });
}

/** Lock, log out, suspend, restart, shut down: those this PC and its administrator allow. GNOME asks before all but the
 * first and third. */
export class PowerMenu extends PopupMenu.PopupMenu {
    constructor(button) {
        super(button, 0.5, button.dock.side);
        this.actor.add_style_class_name('app-menu');
        Main.uiGroup.add_child(this.actor);
        this.actor.hide();

        this._system = SystemActions.getDefault();
        this._lockdown = new Gio.Settings({schema_id: 'org.gnome.desktop.lockdown'});
        const add = (label, allowed, callback) => {
            const item = this.addAction(label, () => {
                Main.overview.hide();
                callback();
            });
            return () => (item.visible = allowed());
        };
        this._syncs = [
            add('Lock', () => this._system.canLockScreen, () => this._system.activateLockScreen()),
            add('Log Out…', () => !this._lockdown.get_boolean('disable-log-out'), logOut),
        ];
        this.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._syncs.push(
            add('Suspend', () => this._system.canSuspend, () => this._system.activateSuspend()),
            add('Restart…', () => this._system.canRestart, () => this._system.activateRestart()),
            add('Shut Down…', () => this._system.canPowerOff, () => this._system.activatePowerOff()));
        this._system.connectObject('notify', () => this._sync(), this.actor); // until it is destroyed
    }

    _sync() {
        this._syncs.forEach(sync => sync());
    }

    open(animate) {
        this._system.forceUpdate(); // it may take a moment to answer
        this._sync();
        super.open(animate);
    }
}

export const BUILTIN_PROVIDERS = [
    {id: 'windows', order: 10, build: windowsProvider},
    {id: 'launch', order: 20, build: launchProvider},
    {id: 'pin', order: 50, group: 'app', build: pinProvider},
    {id: 'properties', order: 55, group: 'app', build: propertiesProvider},
    {id: 'uninstall', order: 60, group: 'app', build: uninstallProvider},
    {id: 'quit', order: 90, build: quitProvider},
];
