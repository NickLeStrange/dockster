// SPDX-License-Identifier: GPL-2.0-or-later
//
// A dock: a strip of app icons on one edge of a display, shown on the desktop and in the Activities overview. docks.js
// makes one for each display that has one.
//
// What is on it: pinned apps (GNOME favourites, shared with the app grid) and app folders, running apps that aren't
// pinned, folders, widgets and Show Apps, in that order or the user's own (shared/layout.js). Each part of what it does
// is a module of its own; this one puts the contents together and passes on what the settings say.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {cssColour, isLight, parseColour} from '../shared/colours.js';
import {average} from '../shared/gradients.js';
import * as Layout from '../shared/layout.js';
import {AppGroupIcon} from './appGroups.js';
import {DockAppIcon} from './appIcon.js';
import {AutoHide} from './autohide.js';
import {DockBackdrop} from './backdrop.js';
import {readPinned, writePinned} from './contents.js';
import {DockMenu} from './dockMenu.js';
import {ownIcon} from '../shared/perApp.js';
import {FileDrops} from './fileDrops.js';
import {FlyOut} from './flyOut.js';
import {DockFolderIcon} from './folders.js';
import {appColour, iconColour} from './iconColour.js';
import {isHidden} from './hiddenIcons.js';
import {IconDrops} from './iconDrops.js';
import {STYLES} from './indicators.js';
import * as Pinned from './pinned.js';
import {Placement} from './placement.js';
import {PreviewController} from './previews.js';
import {DockSeparator} from './separator.js';
import {ShowAppsButton} from './showApps.js';
import {ShowDesktopButton} from './showDesktop.js';
import {SolidBackground} from './solid.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {DockWidget} from './widget.js';
import {WindowIcons} from './windowIcons.js';
import {WIDGET_LOOKS, WIDGETS} from './widgets.js';
import {IconZoom} from './zoom.js';

const [LIGHT, DARK] = [[255, 255, 255], [40, 40, 40]]; // marks without a colour, on a dark dock and a light one
const ZOOM_PIVOTS = {bottom: [0.5, 1], top: [0.5, 0], left: [0, 0.5], right: [1, 0.5]}; // icons grow away from the dock's edge
const ITEM_PADDING = 4; // px either side of an icon, as in the stylesheet
const MARK_SIDES = ['top', 'left', 'right', 'around']; // those the stylesheet makes room for; the bottom has it already

/** Destroys those of the map that aren't wanted any more. */
function dropOthers(icons, wanted, drop) {
    for (const [key, icon] of icons) {
        if (!wanted.has(key)) {
            icons.delete(key);
            drop(icon);
        }
    }
}

export const Dock = GObject.registerClass(
class Dockster extends St.BoxLayout {
    /** docks: what the docks share (docks.js); index: of the display it is on */
    constructor(docks, index) {
        super({name: 'dockster', style_class: 'dockster', reactive: true, track_hover: true});
        this.docks = docks;
        this.settings = docks.settings;
        this._index = index;
        this._appSystem = Shell.AppSystem.get_default();
        this._favourites = AppFavorites.getAppFavorites();
        this._icons = new Map(); // app id -> DockAppIcon
        this._groupIcons = new Map(); // key (pinned.js) -> AppGroupIcon
        this._folderIcons = new Map(); // folder URI -> DockFolderIcon
        this._widgets = new Map(); // the setting that switches it on -> DockWidget
        this._running = []; // the icons of running apps that aren't pinned, in order
        this._light = false; // the background is
        this.keysShown = false; // dockKeys.js: what is hidden shows too

        this.menuManager = new PopupMenu.PopupMenuManager(this);
        this.previews = new PreviewController(this);
        this.windowIcons = new WindowIcons(this); // those of single windows, beside their app's
        this.iconDrops = new IconDrops(this);
        this._delegate = this.iconDrops.delegate;
        this.showApps = new ShowAppsButton(this);
        this.flyOut = new FlyOut(this); // the arrow, with the widgets kept behind it
        this.showDesktop = new ShowDesktopButton(this);
        // Before the running apps, the folders and the widgets.
        [this._runningSeparator, this._folderSeparator, this._widgetSeparator] = [1, 2, 3].map(() => new DockSeparator());

        // Space for windows is reserved by an actor of its own (placement.js), not by the dock itself.
        Main.layoutManager.addChrome(this, {trackFullscreen: true});
        this.placement = new Placement(this);
        this.solid = new SolidBackground(this, () => this.syncLook());
        this._makeBackdrop();
        this.zoom = new IconZoom(this);
        this.fileDrops = new FileDrops(this);
        this.autohide = new AutoHide(this);
        this.dockMenu = new DockMenu(this);

        this._connect();
        this._syncZoomSetting();
        this._syncTiles();
        this._syncSpacing();
        this._applyPosition();
        this._syncMarks();
        this.redisplay();
        this.autohide.syncRadial();
    }

    _connect() {
        // GNOME destroys actors directly at logout/shutdown (no extension disable): stop reacting to anything then.
        this.connect('destroy', () => this._stop());
        this.connect('button-release-event', (_actor, event) => {
            if (event.get_button() !== Clutter.BUTTON_SECONDARY)
                return Clutter.EVENT_PROPAGATE;
            this.previews.close();
            this.dockMenu.openAt(...event.get_coords());
            return Clutter.EVENT_STOP;
        });
        this._appSystem.connectObject(
            'installed-changed', () => this.queueRedisplay(),
            'app-state-changed', () => this.queueRedisplay(), this);
        this._favourites.connectObject('changed', () => this.queueRedisplay(), this);
        global.display.connectObject('notify::focus-window', () => this._syncFocus(), this);
        St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor', () => this._resizeIcons(), this);
        this.settings.connectObject('changed', (_settings, key) => this._onSettingChanged(key), this);
    }

    // ---- What it is like ----

    get iconSize() {
        return this.settings.get_int('icon-size');
    }

    /** How large icons can get, times their size: 1 with the zoom off. */
    get iconZoomMax() {
        return this.settings.get_boolean('icon-zoom') ? this.settings.get_int('icon-zoom-size') / 100 : 1;
    }

    /** Hardly thicker than its icons. */
    get skinny() {
        return this.settings.get_boolean(this.isTaskbar ? 'skinny-taskbar' : 'skinny-dock');
    }

    /** The room between two icons: some of it is on them, for their highlight, the rest between them, px. */
    get spacing() {
        const all = this.settings.get_int('item-spacing'), on = Math.min(ITEM_PADDING, Math.floor(all / 2));
        return {on, between: all - 2 * on};
    }

    get position() {
        return this.settings.get_string('position');
    }

    get vertical() {
        return this.position === 'left' || this.position === 'right';
    }

    /** St.Side the dock is on, for menus and previews (they open away from the edge). */
    get side() {
        return {bottom: St.Side.BOTTOM, top: St.Side.TOP, left: St.Side.LEFT, right: St.Side.RIGHT}[this.position];
    }

    /** The same, for what is at this actor (on the desktop it depends on where that is). */
    sideFor(_actor) {
        return this.side;
    }

    /** Where it is when it shows: what opens from it stays clear of that (standOff.js). */
    edgeRect() {
        return this.placement.shownRect();
    }

    get monitor() {
        return Main.layoutManager.monitors[this._index];
    }

    get monitorIndex() {
        return this._index;
    }

    /** As the settings name the display. */
    get connector() {
        return this.docks.connected.find(({index}) => index === this._index)?.connector ?? '';
    }

    get progress() {
        return this.docks.progress;
    }

    get browserTabs() {
        return this.docks.browserTabs;
    }

    onDisplayChanged() {
        this._applyPosition();
        this.queueRedisplay();
    }

    /** It is a taskbar for good: with three areas, an order and a fly-out of its own. */
    get isTaskbar() {
        return this.placement.hasAreas;
    }

    get showAppsFirst() {
        return this.settings.get_boolean('show-apps-first');
    }

    // ---- What is on it ----

    get icons() {
        return [...this._icons.values()];
    }

    /** Those of running apps that aren't pinned, in order. */
    get runningIcons() {
        return this._running;
    }

    get groupIcons() {
        return [...this._groupIcons.values()];
    }

    get folderIcons() {
        return [...this._folderIcons.values()];
    }

    get widgets() {
        return [...this._widgets.values()];
    }

    /** Those with marks and progress. */
    get _markedIcons() {
        return [...this._appIcons, ...this.folderIcons];
    }

    get _appIcons() {
        return [...this.icons, ...this.windowIcons.all, ...this.groupIcons];
    }

    /** An icon's length along the dock with the room around it, px. */
    get itemLength() {
        const lengths = this.zoomItems.filter(item => item.setZoom && item !== this.flyOut && item !== this.showDesktop)
            .map(item => this.vertical ? item.height : item.width);
        return lengths.length ? Math.min(...lengths) : this.iconSize * scaleFactor();
    }

    /** What can be dragged to another place: all but the lines between the sections. */
    get placedItems() {
        return this.zoomItems.filter(item => item.placeKey);
    }

    /** What can be used, by keyboard too: the same and the icons of single windows. */
    get usableItems() {
        return this.zoomItems.filter(item => (item.placeKey || item.window) && item !== this.showDesktop);
    }

    get _separators() {
        return [this._runningSeparator, this._folderSeparator, this._widgetSeparator];
    }

    /** What moves when the icons zoom: everything shown on the dock but the taskbar's spacers. */
    get zoomItems() {
        return this.get_children().filter(child => child.visible && !this.placement.spacers.includes(child));
    }

    /** What files can be dropped on (fileDrops.js). */
    get dropTargets() {
        return [...this.folderIcons, ...this.widgets.filter(widget => widget.isTrash && widget.dock === this)];
    }

    /** The app's icon, or that of the folder it is in. */
    iconFor(appId) {
        return this._icons.get(appId) ?? this.groupWith(appId);
    }

    /** The icon of the app folder this app is in, or null. */
    groupWith(appId) {
        return this.groupIcons.find(icon => icon.group.apps.includes(appId)) ?? null;
    }

    folderIconFor(uri) {
        return this._folderIcons.get(uri) ?? null;
    }

    widgetFor(key) {
        return this._widgets.get(key) ?? null;
    }

    /** An app's windows that belong on this dock, most recently used first, with those of apps that go with it
     * (windowGroups.js). */
    windowsFor(app) {
        const members = this.docks.windowGroups.membersOf(app).filter(other => this._hostOf(other) === app.get_id());
        if (!members.length)
            return this._ownWindows(app);
        const rank = window => [window.located_on_workspace(global.workspace_manager.get_active_workspace()), !window.minimized, window.get_user_time()];
        return [app, ...members].flatMap(one => this._ownWindows(one)).sort((a, b) => {
            const [ranks, others] = [rank(a), rank(b)], i = ranks.findIndex((value, n) => value !== others[n]);
            return i < 0 ? 0 : others[i] - ranks[i];
        });
    }

    /** Whose icon has this app's windows, by its id, or null: its own. The other one has to be there. */
    _hostOf(app) {
        const id = this.docks.windowGroups.hostOf(app), host = id && this._appSystem.lookup_app(id);
        if (!host)
            return null;
        const pinned = this.pinned.find(entry => entry.key === id || entry.group?.apps.includes(id));
        if (pinned && this._favourites.isFavorite(id))
            return this.showsHere(pinned.key) ? id : null;
        return this._ownWindows(host).length && this.showsHere(id) ? id : null;
    }

    /** Only its own: no skip-taskbar windows, nor, if the settings say so, those of other displays or workspaces. */
    _ownWindows(app) {
        const ownDisplay = this.settings.get_boolean('isolate-displays');
        const ownWorkspace = this.settings.get_boolean('isolate-workspaces') && global.workspace_manager.get_active_workspace();
        return app.get_windows().filter(window => !window.skip_taskbar && (!ownDisplay || window.get_monitor() === this._index) &&
            (!ownWorkspace || window.located_on_workspace(ownWorkspace)));
    }

    /** An app has opened or closed one: with icons for them all, there is one more or less. */
    windowsChanged(app) {
        if (this.windowIcons.isOutdated(app))
            this.queueRedisplay();
    }

    /** Whether so many more icons fit on the screen's edge. */
    hasRoomFor(count) {
        const [width, height] = this.placement.naturalSize(), m = this.monitor;
        const [there, room] = this.vertical ? [height, m.height] : [width, m.width];
        return there + count * (this.itemLength + this.get_theme_node().get_length('spacing')) <= room;
    }

    // ---- Order, and where things show (shared/layout.js) ----

    /** What there is, by key, in the usual order of a dock. */
    _dockKeys(pinned) {
        const folders = this.settings.get_strv('folders').map(Layout.folderKey);
        const widgets = WIDGETS.filter(([key]) => this.settings.get_boolean(key)).map(([key]) => Layout.widgetKey(key));
        // The start menu is where Show Apps is, and may be there instead of it.
        const start = Layout.widgetKey('show-start-menu');
        const ends = [...widgets.filter(key => key === start), Layout.SHOW_APPS];
        const all = [...pinned.map(({key}) => key), Layout.RUNNING, ...folders, ...widgets.filter(key => key !== start),
            Layout.FLY_OUT, ...this.isTaskbar && this.settings.get_boolean('taskbar-show-desktop') ? [Layout.SHOW_DESKTOP] : []];
        return this.showAppsFirst ? [...ends, ...all] : [...all, ...ends];
    }

    /** The same, in the usual order of what it is now. */
    _usualKeys(pinned = this.pinned) {
        const keys = this._dockKeys(pinned);
        return this.isTaskbar ? this._byArea(Layout.taskbarKeys(keys)) : keys;
    }

    /** On a taskbar the order goes from left to right too. */
    _byArea(keys) {
        const areas = [...Layout.AREAS, Layout.IN_FLY_OUT];
        return areas.flatMap(area => keys.filter(key => this.areaOf(key) === area));
    }

    get _areaPlaces() {
        return this.settings.get_value('taskbar-places').deepUnpack();
    }

    get _usualAreas() {
        return {apps: this.settings.get_string('taskbar-apps'), start: this.settings.get_string('taskbar-start')};
    }

    /** Where something is on the taskbar (shared/layout.js); on a dock all is in the middle, or in the fly-out. */
    areaOf(key) {
        if (!this.isTaskbar)
            return this.settings.get_strv('dock-fly-out').includes(key) && Layout.canFlyOut(key) ? Layout.IN_FLY_OUT : 'centre';
        return Layout.areaOf(key, this._areaPlaces, this._usualAreas);
    }

    setArea(key, area) {
        if (!this.isTaskbar) {
            const others = this.settings.get_strv('dock-fly-out').filter(k => k !== key);
            this.settings.set_strv('dock-fly-out', area === Layout.IN_FLY_OUT ? [...others, key] : others);
            return;
        }
        this.settings.set_value('taskbar-places', new GLib.Variant('a(ss)', Layout.setArea(this._areaPlaces, key, area, this._usualAreas)));
    }

    /** The setting with the order of what it is now. */
    get orderKey() {
        return this.isTaskbar ? 'taskbar-order' : 'dock-order';
    }

    /** The keys of all there is, in the order it has. */
    get order() {
        const order = Layout.arrange(this._usualKeys(), this.settings.get_strv(this.orderKey));
        return this.isTaskbar ? this._byArea(order) : order;
    }

    /** Puts something before another (its key; null: at the end). An app that isn't pinned is pinned by it.
     * area: of the taskbar */
    place(key, before, area = null) {
        const icon = this.icons.find(({key: k}) => k === before);
        if (icon && !this.pinned.some(entry => entry.key === before)) {
            // Among the running apps, which stay together: before or after them all.
            const {order} = this;
            before = icon === this._running[0] ? Layout.RUNNING : order[order.indexOf(Layout.RUNNING) + 1] ?? null;
        }
        const entries = this.pinned;
        const known = this.order;
        const order = Layout.move(known.includes(key) ? known : [...known, key], key, before);
        if (Layout.isPinnedKey(key)) {
            const next = order.slice(order.indexOf(key) + 1).find(k => Layout.isPinnedKey(k)) ?? null;
            const group = entries.some(entry => entry.key === key && entry.group);
            this.pinned = group ? Pinned.placeGroup(entries, key, next) : Pinned.placeApp(entries, key, next);
        } else if (key.startsWith('folder:')) {
            const uris = this.settings.get_strv('folders');
            this.settings.set_strv('folders', order.map(k => uris.find(uri => Layout.folderKey(uri) === k)).filter(Boolean));
        }
        if (area && this.isTaskbar || this.areaOf(key) === Layout.IN_FLY_OUT)
            this.setArea(key, area ?? 'right');
        this._saveOrder(order);
    }

    _saveOrder(order) {
        // Taken out of a folder of two, an app leaves the other one by itself: `pinned` may have other keys now.
        const usual = this._usualKeys(), there = order.filter(k => usual.includes(k));
        const same = there.length === usual.length && there.every((k, i) => k === usual[i]);
        this.settings.set_strv(this.orderKey, same ? [] : there);
    }

    // ---- The fly-out (flyOut.js) ----

    /** One widget was dropped on another: a fly-out with both, where that one was. */
    makeFlyOut(onto, key) {
        const area = this.areaOf(onto), order = this.order.filter(k => k !== Layout.FLY_OUT && k !== key);
        order.splice(order.indexOf(onto), 1, Layout.FLY_OUT, onto, key);
        if (this.isTaskbar)
            this.setArea(Layout.FLY_OUT, area);
        [onto, key].forEach(k => this.setArea(k, Layout.IN_FLY_OUT));
        this._saveOrder(order);
    }

    /** Back on the dock, in place of the arrow: all that are in it. */
    emptyFlyOut() {
        const keys = Layout.flownOut(this.settings, this.isTaskbar), area = this.areaOf(Layout.FLY_OUT);
        const order = this.order.filter(k => !keys.includes(k));
        order.splice(order.indexOf(Layout.FLY_OUT), 0, ...this.order.filter(k => keys.includes(k)));
        if (this.isTaskbar) {
            this.setArea(Layout.FLY_OUT, 'right');
            // (also those that are switched off)
            this._areaPlaces.filter(([, at]) => at === Layout.IN_FLY_OUT).forEach(([k]) => this.setArea(k, area));
        } else {
            this.settings.set_strv('dock-fly-out', []);
        }
        this._saveOrder(order);
    }

    /** Whether something is to show on this dock, on the workspace of the moment. */
    showsHere(key) {
        if (!this.keysShown && isHidden(this.settings, key))
            return false;
        const place = this.settings.get_value('item-places').deepUnpack().find(([k]) => k === key);
        return Layout.shownHere(place, {
            connector: this.connector,
            connected: this.docks.all.map(dock => dock.connector).concat(this.connector),
            workspace: global.workspace_manager.get_active_workspace_index(),
        });
    }

    // ---- Pinned apps and app folders (pinned.js) ----

    /** The pinned icons, apps and app folders, in order. */
    get pinnedIcons() {
        return this.pinned.map(({key}) => this._groupIcons.get(key) ?? this._icons.get(key)).filter(Boolean);
    }

    /** What is pinned, as pinned.js has it: also apps that aren't installed at the moment. */
    get pinned() {
        return readPinned(this.settings);
    }

    set pinned(entries) {
        writePinned(this.settings, entries);
    }

    renameGroup(key, name) {
        this.pinned = Pinned.rename(this.pinned, key, name);
    }

    separateGroup(key) {
        this.pinned = Pinned.separate(this.pinned, key);
    }

    /** Takes an app out of its folder, to just after it. */
    takeOut(appId) {
        const entries = this.pinned;
        const at = entries.findIndex(entry => entry.group?.apps.includes(appId));
        this.pinned = Pinned.placeApp(entries, appId, entries[at + 1]?.key ?? null);
    }

    // ---- Pinned folders ----

    /** Pins a folder (its URI) after the dock's other folders; nothing happens if it is there already. */
    pinFolder(uri) {
        const pinned = this.settings.get_strv('folders');
        if (!pinned.includes(uri))
            this.settings.set_strv('folders', [...pinned, uri]);
    }

    // ---- Colours ----

    /** The background's gradient, as gradients.js has them, or null: it is one colour. */
    get _gradient() {
        const style = this.settings.get_string('dock-fill');
        if (style === 'solid')
            return null;
        return {style, angle: this.settings.get_int('gradient-angle'), colours: this._coloursOf('gradient-colours')};
    }

    /** A setting's list of colours: at least two, whatever it says. */
    _coloursOf(key) {
        const colours = this.settings.get_strv(key).map(parseColour).filter(Boolean);
        return colours.length > 1 ? colours : this.settings.get_default_value(key).deepUnpack().map(parseColour);
    }

    /** The background's opacity, 0..1, as set. */
    get _opacity() {
        return this.settings.get_boolean('transparent') ? 1 - this.settings.get_int('transparency') / 100 : 1;
    }

    /** How it looks as set, away from windows (solid.js); the radial dock looks like it too. chosen: the user picked that */
    get background() {
        const colour = parseColour(this.settings.get_string('dock-colour')) ?? parseColour(this.settings.get_default_value('dock-colour').unpack());
        const gradient = this._gradient, chosen = Boolean(gradient) || this.settings.get_user_value('dock-colour') !== null;
        return {colour, gradient, opacity: this._opacity, chosen};
    }

    get isLight() {
        return this._light;
    }

    /** What is drawn straight on the dock, [r, g, b]. */
    get ink() {
        return this._light ? DARK : LIGHT;
    }

    /** Behind a bar of progress. */
    get trackColour() {
        return cssColour(this.ink, 0.25);
    }

    /** The colours of the marks of an app's windows (indicators.js) and of its progress; or of a folder's, by its icon.
     * One, or several for a gradient. light: what they are on is, if not the dock. */
    markColours(of, light = this._light) {
        switch (this.settings.get_string('indicator-colour')) {
        case 'app':
            return [this._iconColour(of, light)];
        case 'custom':
            return [parseColour(this.settings.get_string('indicator-custom-colour')) ?? this.ink];
        case 'gradient':
            return this._coloursOf('indicator-gradient-colours');
        default:
            return [light ? DARK : LIGHT];
        }
    }

    _iconColour(of, light) {
        if (!(of instanceof Shell.App))
            return iconColour(of, light);
        const own = ownIcon(this.settings, of.get_id());
        return own ? iconColour(own, light) : appColour(of, light);
    }

    // ---- Background (backdrop.js) ----

    _makeBackdrop() {
        this.backdrop?.destroy();
        this.backdrop = new DockBackdrop(this, {blurrable: this.settings.get_boolean('blur-my-shell')});
        this.backdrop.connectObject('blurred-changed', () => this.syncLook(), this);
        this.syncLook();
    }

    /** Blur my Shell is blurring behind the dock. */
    get blurred() {
        return this.backdrop.blurred;
    }

    syncLook() {
        // Nothing of ours over a blur that is the background itself, unless the user has chosen it.
        const {blurred, solid: {progress}} = this, {colour, gradient, opacity, chosen} = this.solid.blend(this.background);
        this.backdrop.setLook({
            colour,
            gradient: blurred && !chosen && !progress ? null : gradient,
            opacity: blurred ? 0 : opacity,
            // (without a colour of its own, only as far as it turns solid)
            tint: !blurred ? 0 : chosen ? opacity : this.settings.get_int('solid-opacity') / 100 * progress,
            radius: this.placement.cornerRadius,
            edge: this.placement.stuckEdge,
        });
        const light = isLight(gradient ? average(gradient.colours) : colour) && (chosen || !blurred || progress > 0.5);
        if (light === this._light)
            return;
        // What is on the dock has to show on it.
        this._light = light;
        toggleStyleClass(this, 'dockster-light', light);
        this._syncSeparators();
        this._syncMarks();
        this._refreshWidgets();
    }

    /** How far the background reaches past the dock at its start and end, px. */
    setSpread(start, end) {
        // Edge to edge as a taskbar: nowhere to go.
        const room = 1 - this.placement.taskbarProgress;
        this.backdrop.setSpread(Math.max(0, start) * room, Math.max(0, end) * room);
    }

    // ---- Settings ----

    /** Several may change at once (restoring the defaults), so nothing here measures the dock: placement does, once. */
    _onSettingChanged(key) {
        switch (key) {
        case 'position':
            this._applyPosition();
            break;
        case 'hide-mode':
        case 'dodge-distance':
        case 'hide-animation':
        case 'corner-roundness':
            this.placement.queueUpdate();
            break;
        case 'radial-dock':
            this.autohide.syncRadial();
            break;
        case 'icon-size':
            this._resizeIcons();
            break;
        case 'icon-zoom':
        case 'icon-zoom-size':
            this._syncZoomSetting();
            this._resizeIcons();
            break;
        case 'show-running':
        case 'show-apps':
        case 'start-menu-replaces':
        case 'isolate-displays':
        case 'isolate-workspaces':
        case 'item-places':
            this.redisplay();
            break;
        case 'dock-order':
        case 'taskbar-order':
        case 'taskbar-places':
        case 'dock-fly-out':
        case 'hidden-icons': // (not while the menu that says so is still open)
            this.queueRedisplay();
            break;
        case 'folders':
        case 'show-apps-first':
        case 'separators':
        case 'separator-running':
            this.redisplay();
            break;
        case 'app-groups':
            this.queueRedisplay(); // the favourites may be about to change with it
            break;
        case 'show-apps-image':
            this.showApps.setIconSize(this.iconSize);
            this.widgetFor('show-start-menu')?.refresh();
            break;
        case 'start-menu-icon':
            this.widgetFor('show-start-menu')?.refresh();
            break;
        case 'app-icons':
            for (const icon of this._appIcons)
                icon.setIconSize(this.iconSize);
            this._syncMarks(); // their colours
            break;
        case 'stack-windows':
            this.redisplay();
            this._syncMarks();
            break;
        case 'stack-look':
            this._syncMarks();
            break;
        case 'separator-style':
            this._syncSeparators();
            break;
        case 'floating':
            this.syncLook();
            this.placement.queueUpdate();
            break;
        case 'padding-top':
        case 'padding-bottom':
        case 'padding-left':
        case 'padding-right':
        case 'item-spacing':
        case 'skinny-dock':
        case 'skinny-taskbar':
            this._syncSpacing();
            this.placement.queueUpdate();
            break;
        case 'fly-out-look':
            this.flyOut.refresh();
            break;
        case 'taskbar':
            this._syncTiles();
            this._syncSpacing();
            this.redisplay();
            this.autohide.queueCheck();
            break;
        case 'taskbar-apps':
        case 'taskbar-start':
        case 'taskbar-show-desktop':
            this.redisplay();
            break;
        case 'taskbar-tiles':
        case 'taskbar-tile-look':
            this._syncTiles();
            this._syncMarks();
            break;
        case 'stretch':
            this.autohide.queueCheck();
            break;
        case 'transparent':
        case 'transparency':
        case 'dock-colour':
        case 'dock-fill':
        case 'gradient-colours':
        case 'gradient-angle':
            this.syncLook();
            break;
        case 'solid-when':
        case 'solid-distance':
            this.autohide.queueCheck();
            break;
        case 'solid-fill':
        case 'solid-colour':
        case 'solid-opacity':
            this.syncLook();
            break;
        case 'show-progress':
            this.syncProgress();
            break;
        case 'blur-my-shell':
            this._makeBackdrop();
            this.placement.queueUpdate();
            break;
        default:
            if (WIDGETS.some(([shown]) => shown === key))
                this.redisplay();
            else if (WIDGET_LOOKS.test(key))
                this._refreshWidgets();
            else if (key.startsWith('indicator-'))
                this._syncMarks();
        }
    }

    openSettings() {
        this.docks.openSettings();
    }

    menuProviders() {
        return this.docks.menuProviders();
    }

    _applyPosition() {
        this.zoom.reset();
        this.orientation = this.vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        toggleStyleClass(this, 'dockster-vertical', this.vertical);
        this._syncZoomPivots();
        this.flyOut.refresh(); // its arrow points away from the edge
        this.showDesktop.refresh();
        this.syncLook(); // which corners are square
        this._syncSeparators();
        this._refreshWidgets();
        this.placement.syncPanel(); // (another display may be the one with the top bar)
        this.placement.queueUpdate();
    }

    _syncZoomSetting() {
        this.zoom.reset();
        // The highlight behind the icon under the pointer would grow out of the dock with it; the zoom shows which it is.
        toggleStyleClass(this, 'dockster-zooms', this.settings.get_boolean('icon-zoom'));
    }

    /** What there always is a picture of, on the dock or not. */
    get _allItems() {
        return [...this._markedIcons, ...this.widgets, this.showApps, this.flyOut, this.showDesktop];
    }

    _syncZoomPivots() {
        for (const icon of this._allItems)
            icon.setZoomPivot(...ZOOM_PIVOTS[this.position]);
    }

    _resizeIcons() {
        for (const icon of this._allItems)
            icon.setIconSize(this.iconSize);
        this._syncMarks(); // as long as the icons are wide
    }

    /** A tile behind the icons of open apps. */
    _syncTiles() {
        toggleStyleClass(this, 'dockster-taskbar', this.isTaskbar);
        toggleStyleClass(this, 'dockster-tiles', this.isTaskbar && this.settings.get_boolean('taskbar-tiles') &&
            this.settings.get_string('taskbar-tile-look') === 'plain');
    }

    /** What the tile of an open app is lit with (glassTile.js), or null: it has none, or a plain one. */
    tileColour(app) {
        const {settings} = this;
        return this.isTaskbar && settings.get_boolean('taskbar-tiles') && settings.get_string('taskbar-tile-look') === 'glass'
            ? this._iconColour(app, this._light) : null;
    }

    _syncSpacing() {
        toggleStyleClass(this, 'dockster-skinny', this.skinny);
        for (let px = 0; px < ITEM_PADDING; px++)
            toggleStyleClass(this, `dockster-snug-${px}`, px === this.spacing.on);
    }

    _syncSeparators() {
        for (const separator of this._separators)
            separator.setLook(this.settings.get_string('separator-style'), this.vertical, this._light);
    }

    _refreshWidgets() {
        for (const item of [...this.widgets, this.flyOut])
            item.refresh();
    }

    // ---- Marks and progress ----

    _syncMarks() {
        const style = this.settings.get_string('indicator-style');
        const side = 'around' in STYLES[style] ? 'around' : this.settings.get_string('indicator-side');
        for (const other of MARK_SIDES)
            toggleStyleClass(this, `dockster-marks-${other}`, other === side);
        for (const icon of this._allItems)
            icon.sync();
        this.placement.queueUpdate();
    }

    _syncFocus() {
        for (const icon of this._appIcons)
            icon.sync();
        this.autohide.queueCheck();
    }

    syncProgress() {
        for (const icon of this._markedIcons)
            icon.sync();
        this.previews.syncProgress();
    }

    /** Notifications and sounds. */
    syncBadges() {
        for (const icon of this._appIcons)
            icon.sync();
    }

    /** What an app is busy with, as in progress.js. */
    progressOf(app) {
        return this.settings.get_boolean('show-progress') ? this.progress.forApp(app) : null;
    }

    progressOfFolder(uri) {
        return this.settings.get_boolean('show-progress') ? this.progress.forFolder(uri) : null;
    }

    // ---- In use ----

    get dragging() {
        return this.iconDrops.dragging || this.fileDrops.over;
    }

    /** A menu that points at something on the dock is open. */
    get menuOpen() {
        return Boolean(this.menuManager.activeMenu) || Boolean(this.widgetFor('show-tray')?.isOpen);
    }

    /** It is another size, or elsewhere: so is what is open. */
    keepMenuPlace() {
        this.menuManager.activeMenu?.keepPlace?.();
        this.widgetFor('show-tray')?.keepPlace();
    }

    /** Keep the dock up while a menu, a folder's stack, a preview or a drag is in use. */
    get busy() {
        return this.menuOpen || this.previews.isOpen || this.dragging || this.keysShown;
    }

    // ---- Putting the contents together ----

    queueRedisplay() {
        this._redisplayId ??= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._redisplayId = null;
            this.redisplay();
            return GLib.SOURCE_REMOVE;
        });
    }

    redisplay() {
        const contents = this._syncContents();
        // Only touch the actor tree when the order changed (removing an icon would close its open menu).
        const current = this.get_children();
        if (current.length !== contents.length || current.some((child, i) => child !== contents[i])) {
            for (const child of current) {
                if (!contents.includes(child))
                    this.remove_child(child);
            }
            contents.forEach((child, i) => {
                if (child.get_parent() === this)
                    this.set_child_at_index(child, i);
                else
                    this.insert_child_at_index(child, i);
            });
        }
        this._syncZoomPivots();
        if (this.iconDrops.preview.active)
            this.iconDrops.preview.refresh();
        else if (this.zoom.strength > 0)
            this.zoom.wake();
        else
            this.zoom.reset();
        this._syncFocus();
        this.placement.queueUpdate();
    }

    /** Makes the icons that are missing and removes those that have to go. Returns all that is on the dock, in order. */
    _syncContents() {
        const {pinned, running, beside} = this._syncPinnedAndRunning();
        this.syncBadges(); // (their windows may be others now: windowGroups.js)
        const byKey = new Map([...pinned, ...this._syncFolders(), ...this._syncWidgets()].map(icon => [icon.placeKey, icon]));
        const replaced = this.settings.get_boolean('show-start-menu') && this.settings.get_boolean('start-menu-replaces');
        if (this.settings.get_boolean('show-apps') && !replaced && this.showsHere(Layout.SHOW_APPS))
            byKey.set(Layout.SHOW_APPS, this.showApps);
        this._running = running;
        const inFlyOut = this.widgets.filter(widget => widget.dock === this.flyOut.host);
        this.flyOut.setWidgets(this.order.map(key => inFlyOut.find(widget => widget.placeKey === key)).filter(Boolean));
        inFlyOut.forEach(widget => byKey.delete(widget.placeKey));
        if (inFlyOut.length)
            byKey.set(Layout.FLY_OUT, this.flyOut);
        byKey.set(Layout.SHOW_DESKTOP, this.showDesktop); // (in the order only on a taskbar)
        const lay = keys => {
            const items = keys.flatMap(key => key === Layout.RUNNING ? running : byKey.get(key) ?? []);
            return this._withSeparators(items, running).flatMap(item => [item, ...beside.get(item.app) ?? []]);
        };
        const [before, after] = this.placement.spacers;
        if (!this.isTaskbar)
            return [before, ...lay(this.order), after];
        const [left, centre, right] = Layout.AREAS.map(area => lay(this.order.filter(key => this.areaOf(key) === area)));
        const seen = new Set(); // a line can only be in one place
        const once = items => items.filter(item => !seen.has(item) && seen.add(item));
        return [...once(left), before, ...once(centre), after, ...once(right)];
    }

    /** A line on either side of the running apps, the folders and the widgets, for those that are together. */
    _withSeparators(items, running) {
        if (!this.settings.get_boolean('separators'))
            return items;
        const sections = [...this.settings.get_boolean('separator-running') ? [[this._runningSeparator, icon => running.includes(icon)]] : [],
            [this._folderSeparator, icon => icon instanceof DockFolderIcon],
            [this._widgetSeparator, icon => icon === this.flyOut || icon instanceof DockWidget && icon.key !== 'show-start-menu']];
        const at = new Map(); // before which item -> which line
        for (const [separator, belongs] of sections) {
            const first = items.findIndex(belongs), last = items.findLastIndex(belongs);
            const together = items.slice(first, last + 1).every(belongs);
            if (first > 0 && together)
                at.set(items[first], separator);
        }
        return items.flatMap(item => at.has(item) ? [at.get(item), item] : [item]);
    }

    _remove(icon) {
        this.previews.forget(icon);
        this.fileDrops.forget(icon);
        icon.destroy();
    }

    _syncPinnedAndRunning() {
        const installed = new Map(this._favourites.getFavorites().map(app => [app.get_id(), app]));
        const pinned = this.pinned.map(entry => ({
            entry,
            apps: (entry.group?.apps ?? [entry.app]).map(id => installed.get(id)).filter(Boolean),
        })).filter(({entry, apps}) => apps.length && this.showsHere(entry.key));
        const running = this.settings.get_boolean('show-running')
            ? this._appSystem.get_running().filter(app => !installed.has(app.get_id()) && this._ownWindows(app).length && !this._hostOf(app) &&
                this.showsHere(app.get_id())) : [];

        const single = [...pinned.filter(({entry}) => !entry.group).map(({apps}) => apps[0]), ...running];
        dropOthers(this._icons, new Set(single.map(app => app.get_id())), icon => this._remove(icon));
        for (const app of single) {
            const icon = this._icons.get(app.get_id());
            if (!icon)
                this._icons.set(app.get_id(), new DockAppIcon(this, app));
            else if (icon.app !== app)
                icon.setApp(app);
        }

        const groups = pinned.filter(({entry}) => entry.group);
        dropOthers(this._groupIcons, new Set(groups.map(({entry}) => entry.key)), icon => this._remove(icon));
        for (const {entry, apps} of groups) {
            const icon = this._groupIcons.get(entry.key);
            if (icon)
                icon.update(entry, apps);
            else
                this._groupIcons.set(entry.key, new AppGroupIcon(this, entry, apps));
        }
        return {
            pinned: pinned.map(({entry: {key}}) => this._groupIcons.get(key) ?? this._icons.get(key)),
            running: running.map(app => this._icons.get(app.get_id())),
            beside: this.windowIcons.sync(single, icon => this._remove(icon)),
        };
    }

    _syncFolders() {
        const wanted = new Set(this.settings.get_strv('folders').filter(uri => this.showsHere(Layout.folderKey(uri))));
        dropOthers(this._folderIcons, wanted, icon => this._remove(icon));
        return [...wanted].map(uri => {
            if (!this._folderIcons.has(uri))
                this._folderIcons.set(uri, new DockFolderIcon(this, uri));
            return this._folderIcons.get(uri);
        });
    }

    _syncWidgets() {
        const wanted = WIDGETS.filter(([key]) => this.settings.get_boolean(key) && this.showsHere(Layout.widgetKey(key)));
        const hostOf = key => this.areaOf(Layout.widgetKey(key)) === Layout.IN_FLY_OUT ? this.flyOut.host : this;
        const stay = wanted.filter(([key]) => this._widgets.get(key)?.dock === hostOf(key));
        dropOthers(this._widgets, new Set(stay.map(([key]) => key)), widget => this._remove(widget));
        return wanted.map(([key, Widget]) => {
            if (!this._widgets.has(key))
                this._widgets.set(key, new Widget(hostOf(key), key));
            return this._widgets.get(key);
        });
    }

    // ---- The end ----

    /** Everything that is going on or listened to; not the actors: GNOME may be destroying them. */
    _stop() {
        this.autohide.stop();
        this.windowIcons.stop();
        this.previews.destroy();
        this.zoom.destroy();
        this.iconDrops.stop();
        this.fileDrops.stop();
        this.placement.stop();
        this.solid.stop();
        if (this._redisplayId) {
            GLib.Source.remove(this._redisplayId);
            this._redisplayId = null;
        }
        for (const source of [St.ThemeContext.get_for_stage(global.stage), this._appSystem, this._favourites, global.display,
            this.settings])
            source.disconnectObject(this);
    }

    destroy() {
        this.dockMenu.destroy();
        this.fileDrops.destroy();
        this.iconDrops.destroy();
        this.previews.close();
        // Each with its menu; and the separators, which may not be on the dock.
        for (const child of [...this._allItems, ...this._separators])
            child.destroy();
        this.autohide.destroy();
        this.placement.destroy();
        this.backdrop.disconnectObject(this);
        this.backdrop.destroy();
        super.destroy();
    }
});
