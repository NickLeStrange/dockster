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
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {setBrowserTabs} from '../shared/accessibility.js';
import {chosenFor, choose, ICONS, OPTIONS} from '../shared/perApp.js';
import {group, OPENERS, setOpener, ungroup} from '../shared/windowGroups.js';
import {openNewWindow} from './apps.js';
import {isBrowser} from './browserTabs.js';
import {chooseImage} from './chooseImage.js';
import {askOptions, confirm} from './confirm.js';
import {toggleHidden} from './hiddenIcons.js';
import {commandOf, openAsAdmin, openInTerminal, terminalCommand, whyNotAsAdmin} from './launching.js';
import {addPlaces, addRemoval, workspaceCount} from './places.js';
import {DockPopup} from './popup.js';
import {END, KILL, processesOf, sharedWith, stopApp} from './processes.js';
import * as Uninstall from './uninstall.js';
import {whoIsApp} from './windowGroups.js';
import {centre, sendTo} from './windows.js';

export class AppMenu extends DockPopup {
    /** icon: an app's on the dock, or in an app folder (then source is what the menu points at); within: the menu it was
     * opened in, at: and where; chosen(): something was done with the app, so that one can go too */
    constructor(icon, source = icon, {within = null, at = null, chosen = () => {}} = {}) {
        super(icon.dock, source, {within, at, alignment: within ? 0 : 0.5});
        this._icon = icon;
        this._chosen = chosen;
    }

    /** Made anew each time, also when GNOME opens it: the pointer came here from another open menu. */
    open(animate) {
        if (!this.isOpen) {
            this.dock.previews.close();
            this._rebuild();
        }
        super.open(animate);
    }

    _rebuild() {
        this.removeAll();
        const icon = this._icon;
        const providers = icon.dock.menuProviders();
        let lastGroup = null;
        for (const provider of providers) {
            const section = new PopupMenu.PopupMenuSection();
            const ctx = {
                app: icon.app,
                icon,
                dock: icon.dock,
                windows: icon.windows,
                menu: section,
                close: () => {
                    this.close();
                    this._chosen();
                },
                // stays: it only changes what is on the dock
                addAction: (label, callback, {stays = false} = {}) => section.addAction(label, () => {
                    if (!stays)
                        this._chosen();
                    callback();
                }),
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

/** All of its windows away at once, or back. */
function minimizeProvider(ctx) {
    const {windows} = ctx, there = windows.filter(window => !window.minimized && window.can_minimize());
    if (there.length) {
        ctx.addAction(windows.length > 1 ? 'Minimise All Windows' : 'Minimise', () => there.forEach(window => window.minimize()));
    } else if (windows.length && windows.every(window => window.minimized)) {
        ctx.addAction(windows.length > 1 ? 'Bring Back All Windows' : 'Bring Back', () => {
            [...windows].reverse().forEach(window => window.unminimize()); // the one used last ends up on top
            Main.activateWindow(windows[0]);
        });
    }
}

/** Which windows go under this icon (windowGroups.js). */
function groupProvider(ctx) {
    const {app, dock, windows} = ctx, {settings, docks: {windowGroups: groups}} = dock, id = app.get_id();
    if (dock.isDesktop || settings.get_boolean('locked'))
        return;
    const list = new PopupMenu.PopupSubMenuMenuItem('Group Windows');
    const add = (label, callback) => {
        const item = list.menu.addAction(label, () => {
            ctx.close();
            callback();
        });
        item.setOrnament(PopupMenu.Ornament.NONE); // (room for a tick, on all of them)
        return item;
    };
    if (!app.is_window_backed()) {
        const on = settings.get_strv(OPENERS).includes(id);
        const item = add('Windows This App Opens', () => setOpener(settings, id, !on));
        if (on)
            item.setOrnament(PopupMenu.Ornament.CHECK);
        for (const member of groups.membersOf(app))
            add(`Ungroup ${member.get_name()}`, () => ungroup(settings, whoIsApp(member)));
    }
    // An open app that isn't pinned can go under another.
    if (windows.length && !AppFavorites.getAppFavorites().isFavorite(id)) {
        const others = Shell.AppSystem.get_default().get_running().filter(other => other !== app && !other.is_window_backed() && !groups.hostOf(other) &&
            other.get_windows().some(window => !window.skip_taskbar));
        if (others.length)
            list.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem('Put under the icon of'));
        for (const other of others.sort((a, b) => a.get_name().localeCompare(b.get_name())))
            add(other.get_name(), () => group(settings, whoIsApp(app), other.get_id()));
    }
    if (list.menu.numMenuItems)
        ctx.addItem(list);
    else
        list.destroy();
}

// ---- A browser's tabs ----

/** Its tabs, once they are known; or, with that turned off, how to turn it on. */
function tabsProvider(ctx) {
    const {app, dock, windows} = ctx;
    if (!isBrowser(app))
        return;
    if (!dock.settings.get_boolean('browser-tabs')) {
        ctx.addAction('Show Open Tabs Here…', () => offerTabs(app, dock.settings));
        return;
    }
    if (!windows.length)
        return;
    const list = new PopupMenu.PopupSubMenuMenuItem('Open Tabs');
    list.visible = false;
    ctx.addItem(list);
    let closed = false;
    list.connect('destroy', () => (closed = true));
    dock.browserTabs.of(windows).then(found => {
        if (closed)
            return;
        const known = found.filter(({tabs}) => tabs.length);
        list.visible = true;
        if (known.length && known.every(({tabs}) => tabs[0].activate)) {
            fillTabs(list, known, ctx.close);
            return;
        }
        list.label.text = known.length ? `${app.get_name()} doesn’t let other apps switch its tabs`
            : `Restart ${app.get_name()} to see its tabs here`;
        list.setSensitive(false);
    }).catch(e => {
        if (!closed)
            console.warn(`dockster: can't list tabs: ${e.message}`);
    });
}

function fillTabs(list, known, close) {
    list.label.text = `Open Tabs (${known.reduce((sum, {tabs}) => sum + tabs.length, 0)})`;
    known.forEach(({window, tabs}, i) => {
        if (known.length > 1)
            list.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(`Window ${i + 1}`));
        for (const tab of tabs) {
            const item = list.menu.addAction(tab.title, () => {
                close();
                Main.activateWindow(window);
                tab.activate();
            });
            item.label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            item.setOrnament(tab.selected ? PopupMenu.Ornament.DOT : PopupMenu.Ornament.NONE);
        }
    });
    list.menu.actor.add_style_class_name('dockster-tabs');
    list.menu._needsScrollbar = () => true; // GNOME only scrolls in menus with a height of their own
}

function offerTabs(app, settings) {
    const name = app.get_name();
    confirm({
        title: 'Show open tabs in the menu?',
        description: `Right-click ${name} on the dock to see its open tabs, and click one to go straight to it.\n\n` +
            'Browsers only share their tabs through GNOME’s accessibility support, so this turns that on. ' +
            'It may make some apps use a little more power. Nothing leaves your computer, and you can turn it off in Dockster’s settings.\n\n' +
            `Close ${name} and open it again afterwards.`,
        label: 'Turn On',
        action: () => {
            setBrowserTabs(settings, true);
            Main.notify('Open tabs are on', `Close ${name} and open it again to see its tabs in the dock’s menu.`);
        },
    });
}

// ---- What to do with its windows ----

/** Above all other windows, also when another is in use. */
function onTopProvider(ctx) {
    const {app, windows} = ctx;
    const show = (item, window, otherwise) => item.setOrnament(window.is_above() ? PopupMenu.Ornament.CHECK : otherwise);
    const toggle = window => {
        if (window.is_above()) {
            window.unmake_above();
        } else {
            window.make_above();
            Main.activateWindow(window);
        }
    };
    if (windows.length === 1) {
        show(ctx.addAction('Keep on Top', () => toggle(windows[0])), windows[0], PopupMenu.Ornament.HIDDEN);
    } else if (windows.length) {
        const list = new PopupMenu.PopupSubMenuMenuItem('Keep on Top');
        for (const window of windows) {
            show(list.menu.addAction(window.get_title() || app.get_name(), () => {
                ctx.close();
                toggle(window);
            }), window, PopupMenu.Ornament.NONE);
        }
        ctx.addItem(list);
    }
}

/** An entry for each window, or for each display to put them on: with one of both, only the action itself. */
function windowsOrDisplays(ctx, label, displays, action) {
    const {app, windows} = ctx;
    const places = displays.length > 1 ? displays : [null];
    if (windows.length === 1 && places.length === 1) {
        ctx.addAction(label, () => action(windows[0], null));
        return;
    }
    const list = new PopupMenu.PopupSubMenuMenuItem(label);
    for (const display of places) {
        if (display && windows.length > 1)
            list.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(display.name));
        for (const window of windows) {
            list.menu.addAction(windows.length > 1 ? window.get_title() || app.get_name() : `On ${display.name}`, () => {
                ctx.close();
                action(window, display?.index ?? null);
            });
        }
    }
    ctx.addItem(list);
}

/** A window's video, small and over everything (pip.js). */
function pipProvider(ctx) {
    const {app, dock: {docks: {pip}}, windows} = ctx;
    if (!windows.length || !pip.plays(app) && !windows.includes(pip.window))
        return;
    if (windows.includes(pip.window))
        ctx.addAction('Close Picture in Picture', () => pip.close());
    else
        windowsOrDisplays(ctx, 'Picture in Picture', [], window => pip.open(window));
}

function centreProvider(ctx) {
    if (ctx.windows.length)
        windowsOrDisplays(ctx, 'Centre Window', ctx.dock.docks.connected, centre);
}

/** All of its windows to one workspace. GNOME always has an empty one at the end, if it makes them as needed. */
function workspaceProvider(ctx) {
    const {windows} = ctx, count = workspaceCount();
    if (!windows.length || count < 2)
        return;
    const list = new PopupMenu.PopupSubMenuMenuItem('Move to Workspace');
    for (let i = 0; i < count; i++) {
        const workspace = global.workspace_manager.get_workspace_by_index(i);
        const item = list.menu.addAction(Meta.prefs_get_workspace_name(i), () => {
            ctx.close();
            sendTo(windows, i);
        });
        item.setOrnament(windows.every(window => window.get_workspace() === workspace) ? PopupMenu.Ornament.DOT
            : PopupMenu.Ornament.NONE);
    }
    ctx.addItem(list);
}

/** Which displays and workspaces the app's icon is on. */
function placesProvider(ctx) {
    const {app, dock} = ctx;
    if (!app.is_window_backed() && !dock.groupWith(app.get_id()))
        addPlaces(ctx.menu, dock, app.get_id());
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
        ctx.addAction('New Window', () => openNewWindow(ctx.dock.settings, app));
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

/** In a terminal, as administrator, or with the user's own options. Not for what has no launcher. */
function waysProvider(ctx) {
    const {app, dock: {settings}} = ctx, command = commandOf(app);
    if (app.is_window_backed() || !command)
        return;
    const list = new PopupMenu.PopupSubMenuMenuItem('More Ways to Open');
    const add = (label, action) => list.menu.addAction(label, () => {
        ctx.close();
        action();
    });
    if (terminalCommand(settings, app))
        add('In a Terminal', () => openInTerminal(settings, app));
    if (terminalCommand(settings, app, {admin: true}))
        add('In a Terminal, as Administrator (sudo)', () => openInTerminal(settings, app, {admin: true}));
    if (!whyNotAsAdmin(app))
        add('As Administrator…', () => openAsAdmin(settings, app));
    add('Start Options…', () => askOptions({
        name: app.get_name(),
        command: command.join(' '),
        value: chosenFor(settings, OPTIONS)[app.get_id()] ?? '',
        done: text => choose(settings, OPTIONS, app.get_id(), text),
    }));
    ctx.addItem(list);
}

function iconProvider(ctx) {
    const {app, dock: {settings}} = ctx, id = app.get_id(), name = app.get_name();
    if (app.is_window_backed())
        return;
    ctx.addAction('Change Icon…', () => chooseImage(`Icon for ${name}`, uri => choose(settings, ICONS, id, uri),
        message => Main.notifyError('Couldn’t show your images', message)));
    if (chosenFor(settings, ICONS)[id])
        ctx.addAction('Use Its Own Icon', () => choose(settings, ICONS, id, ''));
}

/** Off the dock, but only until the user wants it back. */
function hideProvider(ctx) {
    const {app, dock, icon} = ctx;
    if (!dock.isDesktop && icon.placeKey && !dock.settings.get_boolean('locked'))
        ctx.addAction('Hide Icon', () => toggleHidden(dock.settings, icon.placeKey, app.get_name()), {stays: true});
}

function pinProvider(ctx) {
    const {app, icon, dock} = ctx;
    if (app.is_window_backed() || dock.settings.get_boolean('locked'))
        return;
    if (dock.isDesktop && icon.placeKey) {
        addRemoval(ctx.menu, icon);
        return;
    }
    const favorites = AppFavorites.getAppFavorites();
    const id = app.get_id();
    if (ctx.dock.groupWith(id))
        ctx.addAction('Take Out of Folder', () => ctx.dock.takeOut(id), {stays: true});
    if (favorites.isFavorite(id))
        ctx.addAction('Unpin from Dock', () => favorites.removeFavorite(id), {stays: true});
    else
        ctx.addAction('Pin to Dock', () => favorites.addFavorite(id), {stays: true});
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
function openAppProperties(id) {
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
            GLib.Source.remove(timeoutId);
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
        item.connect('activate', () => {
            ctx.close();
            confirmUninstall(app, args, result);
        });
    }).catch(e => console.warn(`dockster: uninstall check: ${e.message}`));
}

function confirmUninstall(app, args, info) {
    const name = app.get_name();
    confirm({
        title: `Uninstall ${name}?`,
        description: info.kind === 'flatpak' ? `${name} will be removed. Your files and its settings are kept.`
            : info.kind === 'appimage' ? `${name} will be gone from the dock and your apps. The AppImage file stays where it is.`
            : `${name} (package “${info.package}”) will be removed from the system. The change takes effect after you restart.`,
        label: `Uninstall ${name}`,
        action: () => uninstall(app, args),
    });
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

/** One of several windows, from its own icon. */
function closeProvider(ctx) {
    const {app, dock, windows: [window], windows} = ctx;
    if (windows.length === 1 && dock.windowsFor(app).length > 1)
        ctx.addAction('Close This Window', () => window.delete(global.get_current_time()));
}

function quitProvider(ctx) {
    if (!ctx.windows.length)
        return;
    const {length} = ctx.dock.windowsFor(ctx.app);
    const apps = [ctx.app, ...ctx.dock.docks.windowGroups.membersOf(ctx.app)].filter(app => app.get_windows().length);
    ctx.addAction(length > 1 ? `Quit ${length} Windows` : 'Quit', () => apps.forEach(app => app.request_quit()));
}

/** Asks, then stops the app whether it wants to or not. signal: as in processes.js */
export function askToStop(app, signal) {
    if (!processesOf(app).length)
        return;
    const name = app.get_name(), others = sharedWith(app);
    confirm({
        title: signal === KILL ? `Kill ${name}?` : `End ${name}’s process?`,
        description: (signal === KILL ? `${name} stops at once, without a chance to save anything.`
            : `${name} is told to stop, without asking you about anything that isn’t saved.`) +
            (others.length ? `\n\nThis also closes ${others.join(', ')}, which runs in the same process.` : ''),
        label: signal === KILL ? 'Kill' : 'End Process',
        action: () => stopApp(app, signal),
    });
}

function stopProvider(ctx) {
    const {app} = ctx;
    if (!processesOf(app).length)
        return;
    const list = new PopupMenu.PopupSubMenuMenuItem('If It Won’t Quit');
    for (const [label, signal] of [['End Process…', END], ['Kill…', KILL]]) {
        list.menu.addAction(label, () => {
            ctx.close();
            askToStop(app, signal);
        });
    }
    ctx.addItem(list);
}

export const BUILTIN_PROVIDERS = [
    {id: 'windows', order: 10, build: windowsProvider},
    {id: 'minimize', order: 12, build: minimizeProvider},
    {id: 'tabs', order: 15, build: tabsProvider},
    {id: 'launch', order: 20, build: launchProvider},
    {id: 'ways', order: 22, group: 'launch', build: waysProvider},
    {id: 'pip', order: 39, group: 'on-top', build: pipProvider},
    {id: 'on-top', order: 40, build: onTopProvider},
    {id: 'centre', order: 41, group: 'on-top', build: centreProvider},
    {id: 'workspace', order: 42, group: 'on-top', build: workspaceProvider},
    {id: 'pin', order: 50, group: 'app', build: pinProvider},
    {id: 'places', order: 52, group: 'app', build: placesProvider},
    {id: 'hide', order: 53, group: 'app', build: hideProvider},
    {id: 'group', order: 51, group: 'app', build: groupProvider},
    {id: 'icon', order: 54, group: 'app', build: iconProvider},
    {id: 'properties', order: 55, group: 'app', build: propertiesProvider},
    {id: 'uninstall', order: 60, group: 'app', build: uninstallProvider},
    {id: 'close', order: 89, group: 'quit', build: closeProvider},
    {id: 'quit', order: 90, build: quitProvider},
    {id: 'stop', order: 91, group: 'quit', build: stopProvider},
];
