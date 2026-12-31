// SPDX-License-Identifier: GPL-2.0-or-later
//
// The icons and widgets on a dock: makes those the settings, the pinned apps and the running ones ask for, removes the
// rest, and puts them in order with the lines between them.

import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';

import * as Layout from '../shared/layout.js';
import {AppGroupIcon} from './appGroups.js';
import {DockAppIcon} from './appIcon.js';
import {DriveIcon} from './drives.js';
import {DockFolderIcon} from './folders.js';
import {OwnSeparator} from './ownSeparator.js';
import {DockSeparator} from './separator.js';
import {DockWidget} from './widget.js';
import {WIDGETS} from './widgets.js';

/** Destroys those of the map that aren't wanted any more. */
function dropOthers(icons, wanted, drop) {
    for (const [key, icon] of icons) {
        if (!wanted.has(key)) {
            icons.delete(key);
            drop(icon);
        }
    }
}

export class DockItems {
    constructor(dock) {
        this._dock = dock;
        this._settings = dock.settings;
        this._appSystem = Shell.AppSystem.get_default();
        this._favourites = AppFavorites.getAppFavorites();
        this.apps = new Map(); // app id -> DockAppIcon
        this.groups = new Map(); // key (pinned.js) -> AppGroupIcon
        this.folders = new Map(); // folder URI -> DockFolderIcon
        this.drives = new Map(); // folder URI -> DriveIcon
        this.widgets = new Map(); // the setting that switches it on -> DockWidget
        this.pending = []; // PendingApps: those that are being added
        this.running = []; // the icons of running apps that aren't pinned, in order
        this._separators = {running: new DockSeparator(), folders: new DockSeparator(), widgets: new DockSeparator()};
        this.ownSeparators = new Map(); // key -> OwnSeparator
    }

    get separators() {
        return [...Object.values(this._separators), ...this.ownSeparators.values()];
    }

    /**
     * Makes the icons that are missing and removes those that have to go. Returns all that is on the dock, in order.
     */
    sync() {
        const {arrangement, flyOut, moreApps, showDesktop} = this._dock;
        const {pinned, running, beside} = this._syncPinnedAndRunning();
        this.running = running;
        this.pending.filter(({isDone}) => isDone).forEach(item => this._remove(item));
        this.pending = this.pending.filter(({isDone}) => !isDone);

        const items = [...pinned, ...this._syncFolders(), ...this._syncDrives(), ...this._syncWidgets(),
            ...this._syncOwnSeparators()];
        const inFlyOut = this._fillFlyOut();
        const byKey = new Map(items.filter(item => !inFlyOut.includes(item)).map(item => [item.placeKey, item]));
        if (this._wantsShowApps)
            byKey.set(Layout.SHOW_APPS, this._dock.showApps);
        if (inFlyOut.length)
            byKey.set(Layout.FLY_OUT, flyOut);
        byKey.set(Layout.SHOW_DESKTOP, showDesktop); // (in the order only on a taskbar)

        const lay = (keys, area = null) => {
            const inOrder = keys.flatMap(key => key === Layout.RUNNING ? [...running, moreApps] : byKey.get(key) ?? []);
            // An app's other windows, if they have icons of their own, come right after it.
            const withWindows = this._withSeparators(inOrder).flatMap(item => [item, ...beside.get(item.app) ?? []]);
            return this._withPending(withWindows, area);
        };
        return this._dock.isTaskbar
            ? this._layInAreas(arrangement.orderInAreas.map((keys, i) => lay(keys, Layout.AREAS[i])))
            : this._layInRow(lay(arrangement.order));
    }

    get _wantsShowApps() {
        const isReplaced = this._settings.get_boolean('show-start-menu') &&
            this._settings.get_boolean('start-menu-replaces');
        return this._settings.get_boolean('show-apps') && !isReplaced &&
            this._dock.arrangement.showsHere(Layout.SHOW_APPS);
    }

    /** Gives the fly-out its widgets, and returns them. */
    _fillFlyOut() {
        const {arrangement: {order}, flyOut} = this._dock;
        const widgets = [...this.widgets.values()].filter(widget => widget.dock === flyOut.host);
        flyOut.setWidgets(order.map(key => widgets.find(widget => widget.placeKey === key)).filter(Boolean));
        return widgets;
    }

    /** On a dock: all in the middle, after the handle of one that can be dragged about. */
    _layInRow(items) {
        const {free, placement: {spacers: [before, after]}} = this._dock;
        const handle = free.on && !this._settings.get_boolean('locked') ? [free.handle] : [];
        return [before, ...handle, ...items, after];
    }

    _layInAreas(areas) {
        const [before, after] = this._dock.placement.spacers;
        const seen = new Set(); // a line can only be in one place
        const [left, centre, right] = areas.map(items => items.filter(item => !seen.has(item) && seen.add(item)));
        return [...left, before, ...centre, after, ...right];
    }

    /**
     * A line on either side of the running apps, the folders and the widgets, for those that are together; not
     * where the user has put one.
     */
    _withSeparators(items) {
        if (!this._settings.get_boolean('separators'))
            return items;
        const isWidget = icon => icon === this._dock.flyOut ||
            icon instanceof DockWidget && icon.key !== 'show-start-menu';
        const sections = [
            [this._separators.folders, icon => icon instanceof DockFolderIcon],
            [this._separators.widgets, isWidget],
        ];
        if (this._settings.get_boolean('separator-running'))
            sections.unshift([this._separators.running, icon => this.running.includes(icon) ||
                icon === this._dock.moreApps && this.running.length > 0]);
        const at = new Map(); // before which item -> which line
        for (const [separator, belongs] of sections) {
            const first = items.findIndex(belongs), last = items.findLastIndex(belongs);
            const together = items.slice(first, last + 1).every(item => belongs(item) || item instanceof OwnSeparator);
            if (first > 0 && together && !(items[first - 1] instanceof OwnSeparator))
                at.set(items[first], separator);
        }
        return items.flatMap(item => at.has(item) ? [at.get(item), item] : [item]);
    }

    _remove(icon) {
        this._dock.previews.forget(icon);
        this._dock.fileDrops.forget(icon);
        this._dock.moreApps.forget(icon);
        icon.destroy();
    }

    _syncPinnedAndRunning() {
        const {windows} = this._dock;
        const installed = new Map(this._favourites.getFavorites().map(app => [app.get_id(), app]));
        const pinned = this._dock.arrangement.pinned.map(entry => ({
            entry,
            apps: (entry.group?.apps ?? [entry.app]).map(id => installed.get(id)).filter(Boolean),
        })).filter(({entry, apps}) => apps.length && this._dock.arrangement.showsHere(entry.key));
        const showsAsRunning = app => !installed.has(app.get_id()) && windows.own(app).length && !windows.hostOf(app) &&
            this._dock.arrangement.showsHere(app.get_id());
        const running = this._settings.get_boolean('show-running')
            ? this._appSystem.get_running().filter(showsAsRunning)
            : [];

        const single = [...pinned.filter(({entry}) => !entry.group).map(({apps}) => apps[0]), ...running];
        dropOthers(this.apps, new Set(single.map(app => app.get_id())), icon => this._remove(icon));
        for (const app of single) {
            const icon = this.apps.get(app.get_id());
            if (!icon)
                this.apps.set(app.get_id(), new DockAppIcon(this._dock, app));
            else if (icon.app !== app)
                icon.setApp(app);
        }

        const groups = pinned.filter(({entry}) => entry.group);
        dropOthers(this.groups, new Set(groups.map(({entry}) => entry.key)), icon => this._remove(icon));
        for (const {entry, apps} of groups) {
            const icon = this.groups.get(entry.key);
            if (icon)
                icon.update(entry, apps);
            else
                this.groups.set(entry.key, new AppGroupIcon(this._dock, entry, apps));
        }
        return {
            pinned: pinned.map(({entry: {key}}) => this.groups.get(key) ?? this.apps.get(key)),
            running: running.map(app => this.apps.get(app.get_id())),
            beside: this._dock.windowIcons.sync(single, icon => this._remove(icon)),
        };
    }

    _syncFolders() {
        const wanted = new Set(this._settings.get_strv('folders')
            .filter(uri => this._dock.arrangement.showsHere(Layout.folderKey(uri))));
        dropOthers(this.folders, wanted, icon => this._remove(icon));
        return [...wanted].map(uri => {
            if (!this.folders.has(uri))
                this.folders.set(uri, new DockFolderIcon(this._dock, uri));
            return this.folders.get(uri);
        });
    }

    _syncDrives() {
        const wanted = [...this._dock.docks.drives.mounts].filter(([uri]) =>
            this._dock.arrangement.showsHere(Layout.driveKey(uri)));
        dropOthers(this.drives, new Set(wanted.map(([uri]) => uri)), icon => this._remove(icon));
        return wanted.map(([uri, mount]) => {
            if (!this.drives.has(uri))
                this.drives.set(uri, new DriveIcon(this._dock, mount));
            return this.drives.get(uri);
        });
    }

    _syncWidgets() {
        const wanted = WIDGETS.filter(([key]) =>
            this._settings.get_boolean(key) && this._dock.arrangement.showsHere(Layout.widgetKey(key)));
        const hostOf = key => this._dock.arrangement.areaOf(Layout.widgetKey(key)) === Layout.IN_FLY_OUT
            ? this._dock.flyOut.host
            : this._dock;
        const stay = wanted.filter(([key]) => this.widgets.get(key)?.dock === hostOf(key));
        dropOthers(this.widgets, new Set(stay.map(([key]) => key)), widget => this._remove(widget));
        return wanted.map(([key, Widget]) => {
            if (!this.widgets.has(key))
                this.widgets.set(key, new Widget(hostOf(key), key));
            return this.widgets.get(key);
        });
    }

    _syncOwnSeparators() {
        const wanted = new Set(this._settings.get_strv('own-separators'));
        dropOthers(this.ownSeparators, wanted, separator => this._remove(separator));
        const missing = [...wanted].filter(key => !this.ownSeparators.has(key));
        missing.forEach(key => this.ownSeparators.set(key, new OwnSeparator(this._dock, key)));
        if (missing.length)
            this._dock.syncSeparators();
        return [...this.ownSeparators.values()];
    }

    /** Puts them where arrangement.place() will put the apps. area: of the taskbar, or null */
    _withPending(items, area) {
        const {running} = this;
        const result = [...items];
        for (const item of this.pending.filter(({place}) => !area || place.area === area)) {
            const before = result.find(other => other.placeKey && other.placeKey === item.place.before);
            let at = before ? result.indexOf(before) : result.length;
            if (before !== running[0] && running.includes(before)) // those stay together
                at = result.findLastIndex(other => running.some(({app}) => app === other.app)) + 1;
            else if (Object.values(this._separators).includes(result[at - 1]))
                at--;
            result.splice(at, 0, item);
        }
        return result;
    }
}
