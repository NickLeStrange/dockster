// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the user has put on the desktop: apps, app folders, folders, widgets and Show Apps, behind all windows. They are
// the very same items as on the dock (item.js), in a DesktopArea for each display that answers to them as a dock does.
//
// The `desktop-items` setting has them, (key, display, x, y): the middle of its picture, from the display's corner.
// What is in the app folders is in `desktop-groups`, as `app-groups` has it for the dock.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {SHOW_APPS} from '../shared/layout.js';
import {AppGroupIcon} from './appGroups.js';
import {DockAppIcon} from './appIcon.js';
import {folderUri, putOn, readGroups, readPinned, takeOff, widgetSetting, writeGroups} from './contents.js';
import {DesktopPanel} from './desktopPanel.js';
import {makeDraggable} from './dragging.js';
import {DockFolderIcon} from './folders.js';
import {groupKey} from './pinned.js';
import {DockMenus} from './popup.js';
import {setPlaced} from './reading.js';
import {ShowAppsButton} from './showApps.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';
import {WIDGET_LOOKS, WIDGETS} from './widgets.js';

const ITEMS_TYPE = 'a(ssii)';
const GRID = 16; // px: they line up easily
const NAME_ROOM = 48; // px: under an item, and between two
const PADDING = 4; // of an item, as in the stylesheet
const DRAGGED_OPACITY = 90;

/** An item with its name under it: always for what has a name, for widgets only while the pointer is on them. */
const DesktopItem = GObject.registerClass(
class DesktopItem extends St.BoxLayout {
    constructor(icon) {
        super({style_class: 'dockster-desktop-item', orientation: Clutter.Orientation.VERTICAL});
        this.icon = icon;
        icon.x_align = Clutter.ActorAlign.CENTER;
        this._name = new St.Label({style_class: 'dockster-desktop-name', x_align: Clutter.ActorAlign.CENTER});
        const text = this._name.clutter_text;
        if (icon instanceof DockWidget) // what it shows, such as the date in full
            text.set({ellipsize: Pango.EllipsizeMode.NONE, line_wrap: true, line_alignment: Pango.Alignment.CENTER});
        else
            text.ellipsize = Pango.EllipsizeMode.END;
        this.add_child(icon);
        this.add_child(this._name);
        icon.connect('notify::accessible-name', () => this.syncName());
        this.syncName();
    }

    syncName() {
        this._name.text = this.icon.labelText;
        this._name.opacity = !(this.icon instanceof DockWidget) || this.icon.hover ? 255 : 0;
    }

    /** How see-through a widget is, and what it is on. */
    syncPanel() {
        const {icon} = this, {settings} = icon.dock;
        if (!(icon instanceof DockWidget))
            return;
        icon.frame.opacity = Math.round((100 - settings.get_int('desktop-widget-transparency')) * 2.55);
        const wanted = settings.get_boolean('desktop-panel');
        if (!wanted) {
            this.dropPanel();
        } else {
            this._panel ??= new DesktopPanel(this);
            this._panel.sync();
        }
    }

    get panel() {
        return this._panel ?? null;
    }

    dropPanel() {
        this._panel?.destroy();
        this._panel = null;
    }
});

/** One display's part of the desktop; for the items on it, their dock. */
const DesktopArea = GObject.registerClass(
class DesktopArea extends St.Widget {
    constructor(desktop, {index, connector}) {
        super({style_class: 'dockster-desktop', layout_manager: new Clutter.FixedLayout()});
        this._desktop = desktop;
        this._items = new Map(); // key -> DesktopItem
        this.docks = desktop.docks;
        this.settings = desktop.docks.settings;
        this.monitorIndex = index;
        this.connector = connector;
        this.isDesktop = true;
        this.vertical = false;
        this.iconZoomMax = 1;
        this.side = St.Side.LEFT;
        this.menuManager = new DockMenus(this);
        this.autohide = {queueCheck() {}}; // it is always there
        this.placement = {shownRect: () => ({width: 0, height: 0})}; // and in the way of nothing
        const name = icon => this._items.get(icon.placeKey)?.syncName();
        this.previews = {close() {}, hoverChanged: name, syncLabel: name};
        this.iconDrops = {makeDraggable: (icon, begun = () => {}) => makeDraggable(icon, () => {
            const item = this._items.get(icon.placeKey);
            if (item)
                item.opacity = DRAGGED_OPACITY;
            begun();
        })};
    }

    get monitor() {
        return Main.layoutManager.monitors[this.monitorIndex];
    }

    get items() {
        return [...this._items.values()];
    }

    itemFor(key) {
        return this._items.get(key) ?? null;
    }

    /** How large its picture is, in px: [width, height]. Some of the widgets' are larger than an icon. */
    pictureSize(key) {
        const {icon} = this._items.get(key), {iconSize} = this;
        if (!(icon instanceof DockWidget))
            return [iconSize, iconSize];
        return [icon.get_preferred_width(-1)[1] / scaleFactor() - 2 * PADDING, icon.shownSize];
    }

    // ---- As a dock ----

    /** The dock of this display, or the main one. */
    get _dock() {
        return this.docks.on(this.monitorIndex) ?? this.docks.main;
    }

    get iconSize() {
        return this.settings.get_int('desktop-icon-size');
    }

    /** Menus open beside an item, towards the middle: there they have the whole height of the display. */
    sideFor(actor) {
        const [x] = actor.get_transformed_position();
        const [width] = actor.get_transformed_size();
        const m = this.monitor;
        return x + width / 2 < m.x + m.width / 2 ? St.Side.LEFT : St.Side.RIGHT;
    }

    get ink() {
        return [255, 255, 255];
    }

    get trackColour() {
        return 'rgba(0, 0, 0, 0.45)';
    }

    markColours(of, light = false) {
        return this._dock.markColours(of, light);
    }

    windowsFor(app) {
        return this._dock.windowsFor(app);
    }

    get progress() {
        return this.docks.progress;
    }

    progressOf(app) {
        return this._dock.progressOf(app);
    }

    progressOfFolder(uri) {
        return this._dock.progressOfFolder(uri);
    }

    get browserTabs() {
        return this.docks.browserTabs;
    }

    get showApps() {
        return this._dock.showApps;
    }

    menuProviders() {
        return this.docks.menuProviders();
    }

    openSettings(page) {
        this.docks.openSettings(page);
    }

    groupWith(appId) {
        return this.items.map(item => item.icon).find(icon => icon.group?.apps.includes(appId)) ?? null;
    }

    renameGroup(key, name) {
        this._desktop.renameGroup(key, name);
    }

    separateGroup(key) {
        this._desktop.separateGroup(key);
    }

    takeOut(appId) {
        this._desktop.takeOut(appId);
    }

    // ---- What is on it ----

    /** wanted: [{key}]; placeAt() says where */
    setItems(wanted) {
        for (const [key, item] of this._items) {
            if (!wanted.some(w => w.key === key))
                this._forget(key, item);
        }
        for (const {key} of wanted) {
            const item = this._items.get(key), group = this._desktop.groupFor(key);
            if (group && item) {
                const apps = installed(group.apps);
                if (apps.length)
                    item.icon.update({group}, apps);
                else
                    this._forget(key, item);
            } else if (!item) {
                const icon = this._make(key, group);
                if (icon)
                    this._add(key, icon);
            }
            this._items.get(key)?.syncName();
        }
    }

    /** wanted: [{key, x, y}] */
    placeAt(wanted) {
        this._wanted = wanted;
        this.place();
    }

    /** Its icon, or null if the app isn't installed, or this Dockster has no such widget. */
    _make(key, group) {
        if (key === SHOW_APPS)
            return new ShowAppsButton(this);
        if (folderUri(key))
            return new DockFolderIcon(this, folderUri(key));
        if (widgetSetting(key)) {
            const Widget = WIDGETS.find(([name]) => name === widgetSetting(key))?.[1];
            return Widget ? new Widget(this, widgetSetting(key)) : null;
        }
        const apps = installed(group?.apps ?? [key]);
        if (!apps.length)
            return null;
        return group ? new AppGroupIcon(this, {key, group}, apps) : new DockAppIcon(this, apps[0]);
    }

    _add(key, icon) {
        const item = new DesktopItem(icon);
        this._items.set(key, item);
        this.add_child(item);
        item.syncPanel();
        item.connectObject('notify::width', () => this._desktop.queuePlace(), this);
    }

    _forget(key, item) {
        this._items.delete(key);
        item.disconnectObject(this);
        item.dropPanel();
        item.icon.destroy(); // with its menus
        item.destroy();
    }

    /** Each where it belongs, but always where it can be reached: the display may be smaller than it was. */
    place() {
        const {monitor: m} = this, scale = scaleFactor();
        const area = Main.layoutManager.getWorkAreaForMonitor(this.monitorIndex);
        this.set_position(m.x, m.y);
        this.set_size(m.width, m.height);
        for (const {key, x, y} of this._wanted ?? []) {
            const item = this._items.get(key);
            if (!item)
                continue;
            item.opacity = 255;
            const above = (this.pictureSize(key)[1] / 2 + PADDING) * scale;
            const [, , width, height] = item.get_preferred_size();
            const within = (at, size, start, length) =>
                Math.round(Math.max(start, Math.min(at, start + length - size)));
            item.set_position(within(x - width / 2, width, area.x - m.x, area.width),
                within(y - above, height, area.y - m.y, area.height));
        }
    }

    onSettingChanged(key) {
        const icons = this.items.map(item => item.icon);
        if (key === 'desktop-icon-size') {
            icons.forEach(icon => icon.setIconSize(this.iconSize));
            this.sync();
            this._desktop.queueSpread();
        } else if (key === 'show-apps-image') {
            icons.filter(icon => icon instanceof ShowAppsButton || icon.key === 'show-start-menu')
                .forEach(icon => icon.setIconSize(this.iconSize));
        } else if (key === 'start-menu-icon') {
            icons.find(icon => icon.key === 'show-start-menu')?.refresh();
        } else if (key === 'app-icons') {
            icons.filter(icon => icon.app || icon.apps).forEach(icon => icon.setIconSize(this.iconSize));
            this.sync();
        } else if (key.startsWith('icon-tint')) {
            icons.forEach(icon => icon.syncTint());
        } else if (WIDGET_LOOKS.test(key)) {
            this.refreshWidgets();
        } else if (key.startsWith('indicator-') || key.startsWith('stack-') || key === 'show-progress' ||
            key === 'icon-motion') {
            this.sync();
        } else if (key === 'desktop-widget-transparency' || key === 'desktop-blur' || key.startsWith('desktop-panel')) {
            this.items.forEach(item => item.syncPanel());
        }
    }

    refreshWidgets() {
        this.items.map(item => item.icon).filter(icon => icon instanceof DockWidget).forEach(icon => icon.refresh());
        this._desktop.queuePlace();
    }

    /** Marks and progress. */
    sync() {
        this.items.forEach(({icon}) => icon.sync());
    }

    destroy() {
        for (const [key, item] of this._items)
            this._forget(key, item);
        super.destroy();
    }
});

const snap = v => Math.round(v / GRID) * GRID;
const installed = ids => ids.map(id => Shell.AppSystem.get_default().lookup_app(id)).filter(Boolean);

export class Desktop {
    constructor(docks) {
        this.docks = docks;
        this._settings = docks.settings;
        this._areas = [];
        this._layer = new St.Widget({layout_manager: new Clutter.FixedLayout()});
        global.window_group.add_child(this._layer);
        setPlaced(this._layer);
        this._layer.connect('destroy', () => { // at logout there is nothing else
            this._stop();
            this._layer = null;
            this._areas = [];
        });
        global.display.connectObject(
            'restacked', () => this._restack(),
            'workareas-changed', () => this.queuePlace(),
            'notify::focus-window', () => this.sync(), this);
        Shell.AppSystem.get_default().connectObject('installed-changed', () => this._queueShow(), this);
        St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor',
            () => this.syncDisplays(), this);
        this._settings.connectObject('changed', (_settings, key) => {
            if (key === 'desktop-items' || key === 'desktop-groups')
                this._queueShow();
            else
                this._areas.forEach(area => area.onSettingChanged(key));
        }, this);
    }

    get areas() {
        return this._areas;
    }

    /** Behind all windows, with everything here in it; null at logout. */
    get layer() {
        return this._layer;
    }

    /** The item the pointer is on, or null. */
    get pointedAt() {
        return this._areas.flatMap(area => area.items).find(({icon}) => icon.hover) ?? null;
    }

    /** The item with this key, on whichever display. */
    itemFor(key) {
        return this._areas.map(area => area.itemFor(key)).find(Boolean) ?? null;
    }

    // ---- The settings ----

    get _items() {
        return this._settings.get_value('desktop-items').deepUnpack().map(([key, connector, x, y]) => ({
            key,
            connector,
            x,
            y,
        }));
    }

    set _items(items) {
        this._settings.set_value('desktop-items',
            new GLib.Variant(ITEMS_TYPE, items.map(i => [i.key, i.connector, i.x, i.y])));
        const groups = readGroups(this._settings, 'desktop-groups');
        const used = groups.filter(({id}) => items.some(i => i.key === groupKey(id)));
        if (used.length < groups.length)
            writeGroups(this._settings, 'desktop-groups', used);
    }

    groupFor(key) {
        return readGroups(this._settings, 'desktop-groups').find(({id}) => groupKey(id) === key) ?? null;
    }

    _setGroup(group) {
        const others = readGroups(this._settings, 'desktop-groups').filter(({id}) => id !== group.id);
        writeGroups(this._settings, 'desktop-groups', [...others, group]);
    }

    /**
     * Where something let go at this place (its middle, on the stage) goes: on the grid, and not onto another. shape:
     * as DockWidget.desktopShape
     */
    _spot({x, y}, key, shape) {
        const {monitors, primaryIndex} = Main.layoutManager;
        const found = monitors.findIndex(m => x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height);
        const index = found < 0 ? primaryIndex : found, m = monitors[index];
        const connector = this.docks.connected.find(display => display.index === index)?.connector;
        if (!m || !connector)
            return null;
        const size = this._sizeOf(key, shape).map(px => px * scaleFactor());
        const others = this._spread().filter(item => item.connector === connector && item.key !== key);
        return {connector, ...this._freeAt(snap(x - m.x), snap(y - m.y), size, others, index)};
    }

    /**
     * That place, or the next one that isn't on any of the others, where it can be reached (DesktopArea.place). size:
     * with that of the others, in px; index: of the display
     */
    _freeAt(x, y, size, others, index) {
        const m = Main.layoutManager.monitors[index], area = Main.layoutManager.getWorkAreaForMonitor(index);
        const within = (at, start, end) => Math.max(start, Math.min(at, end));
        const [left, top] = [area.x - m.x + size[0] / 2, area.y - m.y + size[1] / 2 + PADDING * scaleFactor()];
        const [right, bottom] = [area.x - m.x + area.width - size[0] / 2,
            area.y - m.y + area.height - size[1] / 2 - NAME_ROOM * scaleFactor()];
        [x, y] = [within(x, left, right), within(y, top, bottom)];
        const room = (NAME_ROOM - GRID) * scaleFactor(), [width, height] = size;
        const down = snap(this._settings.get_int('desktop-icon-size') * scaleFactor() + room);
        const isTaken = () => others.some(other => Math.abs(other.x - x) < (width + other.size[0]) / 2 &&
            Math.abs(other.y - y) < (height + other.size[1]) / 2);
        for (let tries = 0; isTaken() && tries < 500; tries++) {
            x = snap(x) + GRID;
            if (x > right)
                [x, y] = [Math.max(left, snap((width + room) / 2)), snap(y) + down];
            if (y > bottom)
                y = top;
        }
        return {x, y};
    }

    /**
     * All of them with where they show for now: [{key, connector, x, y, size}]. Those of a display that isn't there are
     * on the main one, next to what is there; and so are icons that have become larger than the room between them. The
     * settings keep the place each had.
     */
    _spread() {
        const {monitors, primaryIndex} = Main.layoutManager, scale = scaleFactor();
        const connectors = this._areas.map(area => area.connector);
        const main = this._areas.find(area => area.monitorIndex === primaryIndex)?.connector;
        const items = this._items.map(item => ({...item, isGuest: !connectors.includes(item.connector),
            size: this._sizeOf(item.key).map(px => px * scale)}));
        const shown = [];
        for (const {isGuest, ...item} of [...items.filter(i => !i.isGuest), ...items.filter(i => i.isGuest)]) {
            const connector = isGuest ? main : item.connector, area = this._areas.find(a => a.connector === connector);
            // A widget may become larger and smaller by itself, which isn't to push others about.
            const others = shown.filter(other => other.connector === connector &&
                (isGuest || !widgetSetting(other.key) && !widgetSetting(item.key)));
            const at = area ? this._freeAt(item.x, item.y, item.size, others, area.monitorIndex) : {};
            shown.push({...item, connector, ...at});
        }
        return shown;
    }

    /** px of its picture: of one that is here, or of what comes from the dock. */
    _sizeOf(key, {size, aspect} = {size: 1, aspect: 1}) {
        const area = this._areas.find(a => a.itemFor(key));
        const side = this._settings.get_int('desktop-icon-size');
        if (area)
            return area.pictureSize(key);
        return [side * size * aspect, side * size];
    }

    /** From the dock (or one of its app folders) to the desktop. */
    bring(key, at, shape) {
        const group = readPinned(this._settings).find(entry => entry.key === key)?.group;
        if (group)
            this._setGroup(group);
        if (this._set(key, at, shape))
            takeOff(this._settings, key);
    }

    /** To another place; an app may come from an app folder here. */
    moveTo(key, at) {
        if (!this._items.some(item => item.key === key))
            this._leaveGroup(key);
        this._set(key, at);
    }

    _set(key, at, shape) {
        const spot = this._spot(at, key, shape);
        if (spot)
            this._items = [...this._items.filter(item => item.key !== key), {key, ...spot}];
        return Boolean(spot);
    }

    /** Off the desktop, also out of an app folder on it. */
    remove(key) {
        if (this._items.some(item => item.key === key))
            this._items = this._items.filter(item => item.key !== key);
        else
            this._leaveGroup(key);
    }

    /** Onto the dock again, where it usually is. */
    putBack(key) {
        const {main} = this.docks;
        putOn(this._settings, key, this.groupFor(key));
        if (!main.arrangement.pinned.some(entry => entry.key === key) && installed([key]).length)
            main.arrangement.pinned = [...main.arrangement.pinned, {key, app: key}];
        this.remove(key);
    }

    // ---- App folders here ----

    renameGroup(key, name) {
        this._setGroup({...this.groupFor(key), name});
    }

    /** An app folder with one app left is that app. */
    _leaveGroup(appId) {
        const group = readGroups(this._settings, 'desktop-groups').find(({apps}) => apps.includes(appId));
        if (!group)
            return;
        const apps = group.apps.filter(id => id !== appId), key = groupKey(group.id);
        if (apps.length > 1)
            this._setGroup({...group, apps});
        else
            this._items = this._items.map(item => item.key === key ? {...item, key: apps[0]} : item);
    }

    /** Next to where the folder is. */
    takeOut(appId) {
        const group = readGroups(this._settings, 'desktop-groups').find(({apps}) => apps.includes(appId));
        const at = this._stagePlace(groupKey(group.id));
        this._leaveGroup(appId);
        this._set(appId, at);
    }

    separateGroup(key) {
        const {apps} = this.groupFor(key), at = this._stagePlace(key);
        this.remove(key);
        apps.forEach(app => this._set(app, at));
    }

    _stagePlace(key) {
        const {connector, x, y} = this._spread().find(item => item.key === key);
        const m = this._areas.find(area => area.connector === connector)?.monitor ?? Main.layoutManager.primaryMonitor;
        return {x: m.x + x, y: m.y + y};
    }

    refreshWidgets() {
        this._areas.forEach(area => area.refreshWidgets());
    }

    // ---- Showing them ----

    /** The displays, or how large everything is drawn, have changed: all of it anew. */
    syncDisplays() {
        this._areas.forEach(area => area.destroy());
        this._areas = this.docks.connected.map(display => new DesktopArea(this, display));
        this._areas.forEach(area => this._layer.add_child(area));
        this._show();
    }

    _show() {
        const connected = this._areas.map(area => area.connector);
        const main = this._areas.find(area => area.monitorIndex === Main.layoutManager.primaryIndex)?.connector;
        const items = this._items;
        for (const area of this._areas) {
            // Those of a display that isn't there are on the main one for the time being.
            area.setItems(items.filter(({connector}) => (connected.includes(connector)
                ? connector
                : main) === area.connector));
        }
        this._placeAll();
        this._layer.visible = items.length > 0;
        this._restack();
    }

    /** Several settings change together. */
    _placeAll() {
        const shown = this._spread();
        this._areas.forEach(area => area.placeAt(shown.filter(({connector}) => connector === area.connector)));
    }

    /** How large they are has changed. */
    queueSpread() {
        this._mustSpread = true;
        this.queuePlace();
    }

    _queueShow() {
        this._showId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._showId = 0;
            this._show();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Everything where it belongs, also behind a new window. */
    queuePlace() {
        if (!this._layer)
            return;
        this._placeId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._placeId = 0;
            if (this._mustSpread)
                this._placeAll();
            else
                this._areas.forEach(area => area.place());
            this._mustSpread = false;
            this._restack();
            this.docks.lookClock.wake(); // they may be beside a window now
            return GLib.SOURCE_REMOVE;
        });
    }

    /** What apps are busy with, or which window is in use, has changed. */
    sync() {
        this._areas.forEach(area => area.sync());
    }

    /** Behind all windows, but in front of the wallpaper and of an extension's desktop icons, which are a window. */
    _restack() {
        const children = global.window_group.get_children();
        const below = children.findLast(child => child.meta_window?.get_window_type() === Meta.WindowType.DESKTOP) ??
            children.findLast(child => child instanceof Meta.BackgroundGroup);
        if (below && below.get_next_sibling() !== this._layer)
            global.window_group.set_child_above_sibling(this._layer, below);
    }

    /** Everything listened to or waiting. */
    _stop() {
        for (const source of [global.display, Shell.AppSystem.get_default(),
            St.ThemeContext.get_for_stage(global.stage), this._settings])
            source.disconnectObject(this);
        for (const id of [this._showId, this._placeId]) {
            if (id)
                GLib.Source.remove(id);
        }
        this._showId = this._placeId = 0;
    }

    destroy() {
        this._stop();
        this._areas.forEach(area => area.destroy());
        this._layer?.destroy();
    }
}
