// SPDX-License-Identifier: GPL-2.0-or-later
//
// In an app's menu (menu.js): its windows, and what to do with them.

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_, n_} from '../shared/language.js';
import {group, OPENERS, setOpener, ungroup} from '../shared/windowGroups.js';
import {confirm} from './confirm.js';
import {workspaceCount} from './places.js';
import {END, KILL, processesOf, sharedWith, stopApp} from './processes.js';
import {subMenu} from './reading.js';
import {whoIsApp} from './windowGroups.js';
import {centre, sendTo} from './windows.js';

export function windowsProvider(ctx) {
    if (ctx.windows.length < 2)
        return;
    for (const w of ctx.windows) {
        const title = w.get_title() || ctx.app.get_name();
        ctx.addAction(w.minimized ? _('{name} (minimised)', {name: title}) : title, () => Main.activateWindow(w));
    }
}

/** All of its windows away at once, or back. */
export function minimizeProvider(ctx) {
    const {windows} = ctx;
    const there = windows.filter(window => !window.minimized && window.can_minimize());
    if (there.length) {
        ctx.addAction(windows.length > 1 ? _('Minimise All Windows') : _('Minimise'),
            () => there.forEach(window => window.minimize()));
    } else if (windows.length && windows.every(window => window.minimized)) {
        ctx.addAction(windows.length > 1 ? _('Bring Back All Windows') : _('Bring Back'), () => {
            [...windows].reverse().forEach(window => window.unminimize()); // the one used last ends up on top
            Main.activateWindow(windows[0]);
        });
    }
}

/** Which windows go under this icon (windowGroups.js). */
export function groupProvider(ctx) {
    const {app, dock, windows} = ctx;
    const {settings, docks: {windowGroups: groups}} = dock;
    const id = app.get_id();
    if (dock.isDesktop || settings.get_boolean('locked'))
        return;
    const list = subMenu(_('Group Windows'));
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
        const item = add(_('Windows This App Opens'), () => setOpener(settings, id, !on));
        if (on)
            item.setOrnament(PopupMenu.Ornament.CHECK);
        for (const member of groups.membersOf(app))
            add(_('Ungroup {name}', {name: member.get_name()}), () => ungroup(settings, whoIsApp(member)));
    }
    // An open app that isn't pinned can go under another.
    if (windows.length && !AppFavorites.getAppFavorites().isFavorite(id)) {
        const others = Shell.AppSystem.get_default().get_running()
            .filter(other => other !== app && !other.is_window_backed() && !groups.hostOf(other) &&
                other.get_windows().some(window => !window.skip_taskbar));
        if (others.length)
            list.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Put under the icon of')));
        const putUnder = other => {
            const who = whoIsApp(app, windows[0]); // (now: it may only just have said what it is)
            if (who)
                group(settings, who, other.get_id());
        };
        for (const other of others.sort((a, b) => a.get_name().localeCompare(b.get_name())))
            add(other.get_name(), () => putUnder(other));
    }
    if (list.menu.numMenuItems)
        ctx.addItem(list);
    else
        list.destroy();
}

/** Above all other windows, also when another is in use. */
export function onTopProvider(ctx) {
    const {app, windows} = ctx;
    const show = (item, window, otherwise) =>
        item.setOrnament(window.is_above() ? PopupMenu.Ornament.CHECK : otherwise);
    const toggle = window => {
        if (window.is_above()) {
            window.unmake_above();
        } else {
            window.make_above();
            Main.activateWindow(window);
        }
    };
    if (windows.length === 1) {
        show(ctx.addAction(_('Keep on Top'), () => toggle(windows[0])), windows[0], PopupMenu.Ornament.HIDDEN);
    } else if (windows.length) {
        const list = subMenu(_('Keep on Top'));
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
    const list = subMenu(label);
    for (const display of places) {
        if (display && windows.length > 1)
            list.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(display.name));
        for (const window of windows) {
            list.menu.addAction(windows.length > 1
                ? window.get_title() || app.get_name()
                : _('On {display}', {display: display.name}), () => {
                ctx.close();
                action(window, display?.index ?? null);
            });
        }
    }
    ctx.addItem(list);
}

/** A window's video, small and over everything (pip.js). */
export function pipProvider(ctx) {
    const {app, dock: {docks: {pip}}, windows} = ctx;
    if (!windows.length || !pip.plays(app) && !windows.includes(pip.window))
        return;
    if (windows.includes(pip.window))
        ctx.addAction(_('Close Picture in Picture'), () => pip.close());
    else
        windowsOrDisplays(ctx, _('Picture in Picture'), [], window => pip.open(window));
}

export function centreProvider(ctx) {
    if (ctx.windows.length)
        windowsOrDisplays(ctx, _('Centre Window'), ctx.dock.docks.connected, centre);
}

/** All of its windows to one workspace. GNOME always has an empty one at the end, if it makes them as needed. */
export function workspaceProvider(ctx) {
    const {windows} = ctx, count = workspaceCount();
    if (!windows.length || count < 2)
        return;
    const list = subMenu(_('Move to Workspace'));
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

/** One of several windows, from its own icon. */
export function closeProvider(ctx) {
    const {app, dock, windows: [window], windows} = ctx;
    if (windows.length === 1 && dock.windowsFor(app).length > 1)
        ctx.addAction(_('Close This Window'), () => window.delete(global.get_current_time()));
}

export function quitProvider(ctx) {
    if (!ctx.windows.length)
        return;
    const {length} = ctx.dock.windowsFor(ctx.app);
    const apps = [ctx.app, ...ctx.dock.docks.windowGroups.membersOf(ctx.app)].filter(app => app.get_windows().length);
    ctx.addAction(n_('Quit', 'Quit {count} Windows', length), () => apps.forEach(app => app.request_quit()));
}

/** Asks, then stops the app whether it wants to or not. signal: as in processes.js */
export function askToStop(app, signal) {
    if (!processesOf(app).length)
        return;
    const name = app.get_name(), others = sharedWith(app);
    confirm({
        title: signal === KILL ? _('Kill {name}?', {name}) : _('End {name}’s process?', {name}),
        description: (signal === KILL ? _('{name} stops at once, without a chance to save anything.', {name})
            : _('{name} is told to stop, without asking you about anything that isn’t saved.', {name})) +
            (others.length
                ? `\n\n${_('This also closes {names}, which runs in the same process.', {names: others.join(', ')})}`
                : ''),
        label: signal === KILL ? _('Kill') : _('End Process'),
        action: () => stopApp(app, signal),
    });
}

export function stopProvider(ctx) {
    const {app} = ctx;
    if (!processesOf(app).length)
        return;
    const list = subMenu(_('If It Won’t Quit'));
    for (const [label, signal] of [[_('End Process…'), END], [_('Kill…'), KILL]]) {
        list.menu.addAction(label, () => {
            ctx.close();
            askToStop(app, signal);
        });
    }
    ctx.addItem(list);
}
