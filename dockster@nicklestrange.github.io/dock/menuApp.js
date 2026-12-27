// SPDX-License-Identifier: GPL-2.0-or-later
//
// In an app's menu (menu.js): ways to open the app and its latest files, its icon, its place on the dock, and removing
// it.

import Gio from 'gi://Gio';
import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_} from '../shared/language.js';
import {chosenFor, choose, ICONS, OPTIONS} from '../shared/perApp.js';
import {openNewWindow} from './apps.js';
import {chooseImage} from './chooseImage.js';
import {askOptions, confirm} from './confirm.js';
import {toggleHidden} from './hiddenIcons.js';
import {launcher} from './launcher.js';
import {commandOf, openAsAdmin, openInTerminal, terminalCommand, whyNotAsAdmin} from './launching.js';
import {addPlaces, addRemoval} from './places.js';
import {subMenu} from './reading.js';
import {recentFiles} from './recentFiles.js';
import * as Uninstall from './uninstall.js';

/** Which displays and workspaces the app's icon is on. */
export function placesProvider(ctx) {
    const {app, dock} = ctx;
    if (!app.is_window_backed() && !dock.groupWith(app.get_id()))
        addPlaces(ctx.menu, dock, app.get_id());
}

/**
 * New Window, then the app's own actions (from its desktop file). Many apps list a "New Window" action of their own,
 * which is what our New Window runs anyway (Shell.App.open_new_window uses it), so it isn't listed twice; nor is any
 * other action whose name repeats one already shown.
 */
export function launchProvider(ctx) {
    const {app} = ctx;
    const shown = new Set();
    if (app.can_open_new_window()) {
        ctx.addAction(_('New Window'), () => openNewWindow(ctx.dock, app));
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

/** The files opened last with it: a list that shows once they are known, if there are any. */
export function recentProvider(ctx) {
    const {app, dock: {settings}} = ctx;
    if (app.is_window_backed() || !settings.get_boolean('show-recent-files'))
        return;
    const list = subMenu(_('Recent Files')), cancellable = new Gio.Cancellable();
    list.visible = false;
    list.connect('destroy', () => cancellable.cancel());
    ctx.addItem(list);
    recentFiles(app, cancellable).then(files => {
        if (!files.length || cancellable.is_cancelled())
            return;
        for (const file of files) {
            list.menu.addAction(file.get_basename(), () => {
                ctx.close();
                launcher.openWith(app, [file]);
            });
        }
        list.visible = true;
    }).catch(e => console.warn(`dockster: recent files: ${e.message}`));
}

/** In a terminal, as administrator, or with the user's own options. Not for what has no launcher. */
export function waysProvider(ctx) {
    const {app, dock: {settings}} = ctx, command = commandOf(app);
    if (app.is_window_backed() || !command)
        return;
    const list = subMenu(_('More Ways to Open'));
    const add = (label, action) => list.menu.addAction(label, () => {
        ctx.close();
        action();
    });
    if (terminalCommand(settings, app))
        add(_('In a Terminal'), () => openInTerminal(settings, app));
    if (terminalCommand(settings, app, {admin: true}))
        add(_('In a Terminal, as Administrator…'), () => openInTerminal(settings, app, {admin: true}));
    if (!whyNotAsAdmin(app))
        add(_('As Administrator…'), () => openAsAdmin(settings, app));
    add(_('Start Options…'), () => askOptions({
        name: app.get_name(),
        command: command.join(' '),
        value: chosenFor(settings, OPTIONS)[app.get_id()] ?? '',
        done: text => choose(settings, OPTIONS, app.get_id(), text),
    }));
    ctx.addItem(list);
}

export function iconProvider(ctx) {
    const {app, dock: {settings}} = ctx, id = app.get_id(), name = app.get_name();
    if (app.is_window_backed())
        return;
    ctx.addAction(_('Change Icon…'),
        () => chooseImage(_('Icon for {name}', {name}), uri => choose(settings, ICONS, id, uri),
            message => Main.notifyError(_('Couldn’t show your images'), message)));
    if (chosenFor(settings, ICONS)[id])
        ctx.addAction(_('Use Its Own Icon'), () => choose(settings, ICONS, id, ''));
}

/** Off the dock, but only until the user wants it back. */
export function hideProvider(ctx) {
    const {app, dock, icon} = ctx;
    if (!dock.isDesktop && icon.placeKey && !dock.settings.get_boolean('locked'))
        ctx.addAction(_('Hide Icon'), () => toggleHidden(dock.settings, icon.placeKey, app.get_name()), {stays: true});
}

export function pinProvider(ctx) {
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
        ctx.addAction(_('Take Out of Folder'), () => ctx.dock.takeOut(id), {stays: true});
    if (favorites.isFavorite(id))
        ctx.addAction(_('Unpin from Dock'), () => favorites.removeFavorite(id), {stays: true});
    else
        ctx.addAction(_('Pin to Dock'), () => favorites.addFavorite(id), {stays: true});
}

/**
 * Uninstall, only for the apps uninstall.js can remove: it shows once that is known.
 */
export function uninstallProvider(ctx) {
    const {app} = ctx;
    const appInfo = app.get_app_info();
    if (app.is_window_backed() || !appInfo?.get_filename())
        return;
    const item = new PopupMenu.PopupMenuItem(_('Uninstall…'));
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
        title: _('Uninstall {name}?', {name}),
        description: info.kind === 'flatpak'
            ? _('{name} will be removed. Your files and its settings are kept.', {name})
            : info.kind === 'appimage'
                ? _('{name} will be gone from the dock and your apps. The AppImage file stays where it is.', {name})
            : _('{name} (package “{package}”) will be removed from the system. The change takes effect after you restart.',
                {name, package: info.package}),
        label: _('Uninstall {name}', {name}),
        action: () => uninstall(app, args),
    });
}

async function uninstall(app, args) {
    const name = app.get_name();
    Main.notify(_('Uninstalling {name}…', {name}), '');
    try {
        const message = await Uninstall.remove(...args);
        Main.notify(_('{name} was uninstalled', {name}), message);
    } catch (e) {
        Main.notifyError(_('Could not uninstall {name}', {name}), e.message);
    }
}
