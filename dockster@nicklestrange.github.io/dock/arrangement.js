// SPDX-License-Identifier: GPL-2.0-or-later
//
// The order of what is on a dock, and where each thing is: its area of the taskbar, the fly-out, or only some displays
// and workspaces (shared/layout.js). A dock and a taskbar each have an order of their own.

import GLib from 'gi://GLib';

import * as Layout from '../shared/layout.js';
import {putOn, readPinned, writePinned} from './contents.js';
import {isHidden} from './hiddenIcons.js';
import * as Pinned from './pinned.js';
import {WIDGETS} from './widgets.js';

export class Arrangement {
    constructor(dock) {
        this._dock = dock;
        this._settings = dock.settings;
    }

    /** What is pinned, as pinned.js has it: also apps that aren't installed at the moment. */
    get pinned() {
        return readPinned(this._settings);
    }

    set pinned(entries) {
        writePinned(this._settings, entries);
    }

    /** Whether something is to show on this dock, on the workspace of the moment. */
    showsHere(key) {
        if (!this._dock.keysShown && isHidden(this._settings, key))
            return false;
        const place = this._settings.get_value('item-places').deepUnpack().find(([k]) => k === key);
        return Layout.shownHere(place, {
            connector: this._dock.connector,
            connected: this._dock.docks.all.map(dock => dock.connector).concat(this._dock.connector),
            workspace: global.workspace_manager.get_active_workspace_index(),
        });
    }

    // ---- Order ----

    /** What there is, by key, in the usual order of a dock. */
    _dockKeys(pinned) {
        const folders = this._settings.get_strv('folders').map(Layout.folderKey);
        const drives = [...this._dock.docks.drives.mounts.keys()].map(Layout.driveKey);
        const widgets = WIDGETS.filter(([key]) => this._settings.get_boolean(key))
            .map(([key]) => Layout.widgetKey(key));
        // The start menu is where Show Apps is, and may be there instead of it.
        const start = Layout.widgetKey('show-start-menu');
        const ends = [...widgets.filter(key => key === start), Layout.SHOW_APPS];
        const all = [...pinned.map(({key}) => key), Layout.RUNNING, ...folders, ...drives,
            ...widgets.filter(key => key !== start), ...this._settings.get_strv('own-separators'),
            Layout.FLY_OUT, ...this._dock.isTaskbar && this._settings.get_boolean('taskbar-show-desktop')
                ? [Layout.SHOW_DESKTOP]
                : []];
        return this._settings.get_boolean('show-apps-first') ? [...ends, ...all] : [...all, ...ends];
    }

    /** The same, in the usual order of what it is now. */
    _usualKeys(pinned = this.pinned) {
        const keys = this._dockKeys(pinned);
        return this._dock.isTaskbar ? this._byArea(Layout.taskbarKeys(keys)) : keys;
    }

    /** On a taskbar the order goes from left to right too. */
    _byArea(keys) {
        const there = Map.groupBy(keys, this._areaFinder);
        return [...Layout.AREAS, Layout.IN_FLY_OUT].flatMap(area => there.get(area) ?? []);
    }

    /** The same keys as `order`, for each area of the taskbar: [left, centre, right]. */
    get orderInAreas() {
        const there = Map.groupBy(this.order, this._areaFinder);
        return Layout.AREAS.map(area => there.get(area) ?? []);
    }

    /** The setting with the order of what it is now. */
    get orderKey() {
        return this._dock.isTaskbar ? 'taskbar-order' : 'dock-order';
    }

    /** The keys of all there is, in the order it has. */
    get order() {
        const order = Layout.arrange(this._usualKeys(), this._settings.get_strv(this.orderKey));
        return this._dock.isTaskbar ? this._byArea(order) : order;
    }

    /** Puts something before another (its key; null: at the end). An app that isn't pinned is pinned by it.
     * area: of the taskbar */
    place(key, before, area = null) {
        const icon = this._dock.icons.find(({key: k}) => k === before);
        if (icon && !this.pinned.some(entry => entry.key === before)) {
            // Among the running apps, which stay together: before or after them all.
            const {order} = this;
            before = icon === this._dock.runningIcons[0]
                ? Layout.RUNNING
                : order[order.indexOf(Layout.RUNNING) + 1] ?? null;
        }
        const entries = this.pinned;
        const known = this.order;
        const order = Layout.move(known.includes(key) ? known : [...known, key], key, before);
        if (Layout.isPinnedKey(key)) {
            const next = order.slice(order.indexOf(key) + 1).find(k => Layout.isPinnedKey(k)) ?? null;
            const group = entries.some(entry => entry.key === key && entry.group);
            this.pinned = group ? Pinned.placeGroup(entries, key, next) : Pinned.placeApp(entries, key, next);
        } else if (key.startsWith('folder:')) {
            const uris = this._settings.get_strv('folders');
            this._settings.set_strv('folders',
                order.map(k => uris.find(uri => Layout.folderKey(uri) === k)).filter(Boolean));
        }
        if (area && this._dock.isTaskbar || this.areaOf(key) === Layout.IN_FLY_OUT)
            this.setArea(key, area ?? 'right');
        this._saveOrder(order);
    }

    /** For place(): {before, area} at this place on the screen, before or after what is nearest. */
    spotAt(x, y) {
        const dock = this._dock;
        const items = dock.placedItems, at = dock.vertical ? y : x;
        const middles = items.map(item => {
            const [left, top] = item.get_transformed_position(), [width, height] = item.get_transformed_size();
            return dock.vertical ? top + height / 2 : left + width / 2;
        });
        const away = middles.map(middle => Math.abs(middle - at));
        const nearest = away.indexOf(Math.min(...away)), item = items[nearest];
        const i = dock.placement.areas.findIndex(area => area.includes(item));
        const isAfter = at > middles[nearest] && item !== dock.showDesktop;
        const next = isAfter ? items[nearest + 1] : item;
        return {before: next?.placeKey ?? null, area: Layout.AREAS[i] ?? null};
    }

    /** A line of the user's own there. */
    addSeparator({before, area}) {
        const key = Layout.separatorKey(GLib.uuid_string_random());
        putOn(this._settings, key);
        this.place(key, before, area);
    }

    _saveOrder(order) {
        // Taken out of a folder of two, an app leaves the other one by itself: `pinned` may have other keys now.
        const usual = this._usualKeys(), there = order.filter(k => usual.includes(k));
        const same = there.length === usual.length && there.every((k, i) => k === usual[i]);
        this._settings.set_strv(this.orderKey, same ? [] : there);
    }

    // ---- Areas of the taskbar ----

    get _areaPlaces() {
        return this._settings.get_value('taskbar-places').deepUnpack();
    }

    get _usualAreas() {
        return {apps: this._settings.get_string('taskbar-apps'), start: this._settings.get_string('taskbar-start')};
    }

    /** Where something is on the taskbar (shared/layout.js); on a dock all is in the middle, or in the fly-out. */
    areaOf(key) {
        return this._areaFinder(key);
    }

    /** What areaOf() does, for many: the settings are read only once. */
    get _areaFinder() {
        if (!this._dock.isTaskbar) {
            const flown = this._settings.get_strv('dock-fly-out');
            return key => flown.includes(key) && Layout.canFlyOut(key) ? Layout.IN_FLY_OUT : 'centre';
        }
        const places = this._areaPlaces, usual = this._usualAreas;
        return key => Layout.areaOf(key, places, usual);
    }

    setArea(key, area) {
        if (!this._dock.isTaskbar) {
            const others = this._settings.get_strv('dock-fly-out').filter(k => k !== key);
            this._settings.set_strv('dock-fly-out', area === Layout.IN_FLY_OUT ? [...others, key] : others);
            return;
        }
        this._settings.set_value('taskbar-places',
            new GLib.Variant('a(ss)', Layout.setArea(this._areaPlaces, key, area, this._usualAreas)));
    }

    // ---- The fly-out (flyOut.js) ----

    /** One widget was dropped on another: a fly-out with both, where that one was. */
    makeFlyOut(onto, key) {
        const area = this.areaOf(onto);
        const order = this.order.filter(k => k !== Layout.FLY_OUT && k !== key);
        order.splice(order.indexOf(onto), 1, Layout.FLY_OUT, onto, key);
        if (this._dock.isTaskbar)
            this.setArea(Layout.FLY_OUT, area);
        [onto, key].forEach(k => this.setArea(k, Layout.IN_FLY_OUT));
        this._saveOrder(order);
    }

    /** Back on the dock, in place of the arrow: all that are in it. */
    emptyFlyOut() {
        const keys = Layout.flownOut(this._settings, this._dock.isTaskbar);
        const area = this.areaOf(Layout.FLY_OUT);
        const order = this.order.filter(k => !keys.includes(k));
        order.splice(order.indexOf(Layout.FLY_OUT), 0, ...this.order.filter(k => keys.includes(k)));
        if (this._dock.isTaskbar) {
            this.setArea(Layout.FLY_OUT, 'right');
            // (also those that are switched off)
            this._areaPlaces.filter(([, at]) => at === Layout.IN_FLY_OUT).forEach(([k]) => this.setArea(k, area));
        } else {
            this._settings.set_strv('dock-fly-out', []);
        }
        this._saveOrder(order);
    }
}
