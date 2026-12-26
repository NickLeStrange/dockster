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

import {cssColour, parseColour} from '../shared/colours.js';
import {isUpright} from '../shared/dockPlace.js';
import * as Layout from '../shared/layout.js';
import {ownIcon} from '../shared/perApp.js';
import {AppGroupIcon} from './appGroups.js';
import {DockAppIcon} from './appIcon.js';
import {Arrangement} from './arrangement.js';
import {AutoHide} from './autohide.js';
import {DockMenu} from './dockMenu.js';
import {settingChanged} from './dockSettings.js';
import {FileDrops} from './fileDrops.js';
import {FlyOut} from './flyOut.js';
import {FreeDock} from './freeDock.js';
import {DockFolderIcon} from './folders.js';
import {appColour, iconColour} from './iconColour.js';
import {IconDrops} from './iconDrops.js';
import {HoverMotion} from './hoverMotion.js';
import {isAround} from './indicators.js';
import * as Pinned from './pinned.js';
import {coloursOf, DockLook} from './look.js';
import {PendingApp} from './pendingApp.js';
import {Placement} from './placement.js';
import {PreviewController} from './previews.js';
import {DockSeparator} from './separator.js';
import {setPlaced} from './reading.js';
import {ShowAppsButton} from './showApps.js';
import {ShowDesktopButton} from './showDesktop.js';
import {SolidBackground} from './solid.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {DockWidget} from './widget.js';
import {WindowIcons} from './windowIcons.js';
import {WIDGETS} from './widgets.js';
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
        this._pending = []; // PendingApps
        this._widgets = new Map(); // the setting that switches it on -> DockWidget
        this._running = []; // the icons of running apps that aren't pinned, in order
        this.arrangement = new Arrangement(this);
        this.look = new DockLook(this, () => this._onLightChanged());
        this.keysShown = false; // dockKeys.js: what is hidden shows too

        this.free = new FreeDock(this); // (first: which edge it is at depends on it)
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
        setPlaced(this);
        this.placement = new Placement(this);
        this.solid = new SolidBackground(this, () => this.look.sync());
        this.look.makeBackdrop();
        this.zoom = new IconZoom(this);
        this.hoverMotion = new HoverMotion(this);
        this.fileDrops = new FileDrops(this);
        this.autohide = new AutoHide(this);
        this.dockMenu = new DockMenu(this);

        this._connect();
        this.syncZoomSetting();
        this.syncTiles();
        this.syncSpacing();
        this.applyPosition();
        this.redisplay();
        this.autohide.syncRadial();
    }

    _connect() {
        // GNOME destroys actors directly at logout/shutdown (no extension disable): stop reacting to anything then.
        this.connect('destroy', () => this._stop());
        this._mappedId = this.connect('notify::mapped', () => this.syncSeen());
        this.connect('button-release-event', (_actor, event) => {
            if (event.get_button() !== Clutter.BUTTON_SECONDARY)
                return Clutter.EVENT_PROPAGATE;
            this.previews.close();
            this.dockMenu.openAt(...event.get_coords());
            return Clutter.EVENT_STOP;
        });
        this._appSystem.connectObject(
            'installed-changed', () => this.queueRedisplay(),
            'app-state-changed', (_system, app) => {
                if (app.state !== Shell.AppState.STARTING) // (it has no windows yet: all is as it was)
                    this.queueRedisplay();
            }, this);
        this._favourites.connectObject('changed', () => this.queueRedisplay(), this);
        global.display.connectObject('notify::focus-window', () => this._syncFocus(), this);
        St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor', () => this.resizeIcons(), this);
        this.settings.connectObject('changed', (_settings, key) => settingChanged(this, key), this);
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
        return this.free.on ? this.free.edge : this.settings.get_string('position');
    }

    get vertical() {
        return isUpright(this.position);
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
        this.applyPosition();
        this.queueRedisplay();
    }

    /** It is a taskbar for good: with three areas, an order and a fly-out of its own. */
    get isTaskbar() {
        return this.placement.hasAreas;
    }

    /** Not while it is hidden, or a fullscreen window is over it (GNOME takes it away then). */
    get isSeen() {
        return this.mapped && this.autohide.inSight;
    }

    /** What moves on it waits until it can be seen. */
    syncSeen() {
        this.docks.lookClock.wake();
        this._allItems.forEach(item => item.syncSeen?.());
        this._markedIcons.forEach(icon => icon.frame.progress.syncSeen(this.isSeen));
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
        return [...this.appIcons, ...this.folderIcons];
    }

    get appIcons() {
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
        const pinned = this.arrangement.pinned.find(entry => entry.key === id || entry.group?.apps.includes(id));
        if (pinned && this._favourites.isFavorite(id))
            return this.arrangement.showsHere(pinned.key) ? id : null;
        return this._ownWindows(host).length && this.arrangement.showsHere(id) ? id : null;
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

    // ---- Pinned apps and app folders (pinned.js) ----

    renameGroup(key, name) {
        this.arrangement.pinned = Pinned.rename(this.arrangement.pinned, key, name);
    }

    separateGroup(key) {
        this.arrangement.pinned = Pinned.separate(this.arrangement.pinned, key);
    }

    /** Takes an app out of its folder, to just after it. */
    takeOut(appId) {
        const entries = this.arrangement.pinned;
        const at = entries.findIndex(entry => entry.group?.apps.includes(appId));
        this.arrangement.pinned = Pinned.placeApp(entries, appId, entries[at + 1]?.key ?? null);
    }

    // ---- Pinned folders ----

    /** Pins a folder (its URI) after the dock's other folders; nothing happens if it is there already. */
    pinFolder(uri) {
        const pinned = this.settings.get_strv('folders');
        if (!pinned.includes(uri))
            this.settings.set_strv('folders', [...pinned, uri]);
    }

    // ---- Colours ----

    /** The background is. */
    get isLight() {
        return this.look.isLight;
    }

    _onLightChanged() {
        toggleStyleClass(this, 'dockster-light', this.isLight);
        this.syncSeparators();
        this.syncMarks();
        this.refreshWidgets();
    }

    /** What is drawn straight on the dock, [r, g, b]. */
    get ink() {
        return this.isLight ? DARK : LIGHT;
    }

    /** Behind a bar of progress. */
    get trackColour() {
        return cssColour(this.ink, 0.25);
    }

    /** The colours of the marks of an app's windows (indicators.js) and of its progress; or of a folder's, by its icon.
     * One, or several for a gradient. light: what they are on is, if not the dock. */
    markColours(of, light = this.isLight) {
        switch (this.settings.get_string('indicator-colour')) {
        case 'app':
            return [this._iconColour(of, light)];
        case 'custom':
            return [parseColour(this.settings.get_string('indicator-custom-colour')) ?? this.ink];
        case 'gradient':
            return coloursOf(this.settings, 'indicator-gradient-colours');
        default:
            return [light ? DARK : LIGHT];
        }
    }

    /** The main colour of an item's picture, for what is drawn around it. */
    colourOf(item) {
        const of = item.app ?? item.apps?.[0];
        return of ? this._iconColour(of, this.isLight) : this.ink;
    }

    _iconColour(of, light) {
        if (!(of instanceof Shell.App))
            return iconColour(of, light);
        const own = ownIcon(this.settings, of.get_id());
        return own ? iconColour(own, light) : appColour(of, light);
    }

    // ---- Settings ----

    openSettings() {
        this.docks.openSettings();
    }

    menuProviders() {
        return this.docks.menuProviders();
    }

    applyPosition() {
        this._applied = this.position;
        this.zoom.reset();
        this.free.handle.sync();
        this.orientation = this.vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        toggleStyleClass(this, 'dockster-vertical', this.vertical);
        this._syncZoomPivots();
        this.flyOut.refresh(); // its arrow points away from the edge
        this.showDesktop.refresh();
        this.look.sync(); // which corners are square
        this.syncSeparators();
        this.refreshWidgets();
        this.syncMarks(); // icons that move do so away from the edge
        this.placement.syncPanel(); // (another display may be the one with the top bar)
    }

    /** A free dock was put elsewhere, maybe nearer to another edge. */
    syncPlace() {
        if (this.position !== this._applied)
            this.applyPosition();
        else
            this.placement.queueUpdate();
    }

    syncZoomSetting() {
        this.zoom.reset();
        this.hoverMotion.sync();
        // The highlight behind the icon under the pointer would grow out of the dock with it; the zoom shows which it is.
        toggleStyleClass(this, 'dockster-zooms', this.settings.get_boolean('icon-zoom'));
    }

    /** What there always is a picture of, on the dock or not. */
    get _allItems() {
        return [...this._markedIcons, ...this._pending, ...this.widgets, this.showApps, this.flyOut, this.showDesktop];
    }

    _syncZoomPivots() {
        for (const icon of this._allItems)
            icon.setZoomPivot(...ZOOM_PIVOTS[this.position]);
    }

    resizeIcons() {
        for (const icon of this._allItems)
            icon.setIconSize(this.iconSize);
        this.syncMarks(); // as long as the icons are wide
    }

    /** A tile behind the icons of open apps. */
    syncTiles() {
        toggleStyleClass(this, 'dockster-taskbar', this.isTaskbar);
        toggleStyleClass(this, 'dockster-tiles', this.isTaskbar && this.settings.get_boolean('taskbar-tiles') &&
            this.settings.get_string('taskbar-tile-look') === 'plain');
    }

    /** What the tile of an open app is lit with (glassTile.js), or null: it has none, or a plain one. */
    tileColour(app) {
        const {settings} = this;
        return this.isTaskbar && settings.get_boolean('taskbar-tiles') && settings.get_string('taskbar-tile-look') === 'glass'
            ? this._iconColour(app, this.isLight) : null;
    }

    syncSpacing() {
        toggleStyleClass(this, 'dockster-skinny', this.skinny);
        for (let px = 0; px < ITEM_PADDING; px++)
            toggleStyleClass(this, `dockster-snug-${px}`, px === this.spacing.on);
    }

    syncSeparators() {
        for (const separator of this._separators)
            separator.setLook(this.settings.get_string('separator-style'), this.vertical, this.isLight);
    }

    refreshWidgets() {
        for (const item of [...this.widgets, this.flyOut])
            item.refresh();
        this.placement.queueUpdate(); // their widths may have changed, though not the taskbar's own
    }

    // ---- Marks and progress ----

    syncMarks() {
        const style = this.settings.get_string('indicator-style');
        const side = isAround(style) ? 'around' : this.settings.get_string('indicator-side');
        for (const other of MARK_SIDES)
            toggleStyleClass(this, `dockster-marks-${other}`, other === side);
        for (const icon of this._allItems)
            icon.sync();
        this.placement.queueUpdate();
    }

    /** Only the icon with the window that was in use, and that with the one that is now. */
    _syncFocus() {
        const focus = global.display.focus_window, last = this._focus;
        this._focus = focus;
        for (const icon of this.appIcons) {
            if (icon.frame.showsWindow(focus) || icon.frame.showsWindow(last))
                icon.sync();
        }
        this.autohide.queueCheck();
    }

    syncProgress() {
        for (const icon of this._markedIcons)
            icon.sync();
        this.previews.syncProgress();
    }

    /** Notifications and sounds. */
    syncBadges() {
        for (const icon of this.appIcons)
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

    /** Keep the dock up while a menu, a folder's stack, a preview or a drag is in use, or an app is being added. */
    get busy() {
        return this.menuOpen || this.previews.isOpen || this.dragging || this.keysShown || this._pending.length > 0 || this.free.moving;
    }

    // ---- Apps that are being added ----

    /** Something to see in an app's place until finishPending(). place: as in pendingApp.js */
    addPending(name, place) {
        const item = new PendingApp(this, name, place);
        this._pending.push(item);
        this.queueRedisplay();
        return item;
    }

    /** The app's own icon is there from the next redisplay on, or it couldn't be added. */
    finishPending(item) {
        item.isDone = true;
        this.queueRedisplay();
    }

    /** Puts them where arrangement.place() will put the apps. area: of the taskbar, or null */
    _withPending(items, running, area) {
        const result = [...items];
        for (const item of this._pending.filter(({place}) => !area || place.area === area)) {
            const before = result.find(other => other.placeKey && other.placeKey === item.place.before);
            let at = before ? result.indexOf(before) : result.length;
            if (before !== running[0] && running.includes(before)) // those stay together
                at = result.findLastIndex(other => running.some(({app}) => app === other.app)) + 1;
            else if (this._separators.includes(result[at - 1]))
                at--;
            result.splice(at, 0, item);
        }
        return result;
    }

    // ---- Putting the contents together ----

    /** Not at once: the menu item that was just clicked may go with its icon. */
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
        this.syncBadges(); // (their windows may be others now: windowGroups.js)
        this.autohide.queueCheck();
        this.placement.queueUpdate();
    }

    /** Makes the icons that are missing and removes those that have to go. Returns all that is on the dock, in order. */
    _syncContents() {
        const {pinned, running, beside} = this._syncPinnedAndRunning();
        this._pending.filter(({isDone}) => isDone).forEach(item => this._remove(item));
        this._pending = this._pending.filter(({isDone}) => !isDone);
        const byKey = new Map([...pinned, ...this._syncFolders(), ...this._syncWidgets()].map(icon => [icon.placeKey, icon]));
        const replaced = this.settings.get_boolean('show-start-menu') && this.settings.get_boolean('start-menu-replaces');
        if (this.settings.get_boolean('show-apps') && !replaced && this.arrangement.showsHere(Layout.SHOW_APPS))
            byKey.set(Layout.SHOW_APPS, this.showApps);
        this._running = running;
        const inFlyOut = this.widgets.filter(widget => widget.dock === this.flyOut.host);
        const {order} = this.arrangement;
        this.flyOut.setWidgets(order.map(key => inFlyOut.find(widget => widget.placeKey === key)).filter(Boolean));
        inFlyOut.forEach(widget => byKey.delete(widget.placeKey));
        if (inFlyOut.length)
            byKey.set(Layout.FLY_OUT, this.flyOut);
        byKey.set(Layout.SHOW_DESKTOP, this.showDesktop); // (in the order only on a taskbar)
        const lay = (keys, area = null) => {
            const items = keys.flatMap(key => key === Layout.RUNNING ? running : byKey.get(key) ?? []);
            return this._withPending(this._withSeparators(items, running).flatMap(item => [item, ...beside.get(item.app) ?? []]), running, area);
        };
        const [before, after] = this.placement.spacers;
        if (!this.isTaskbar)
            return [before, ...this.free.on && !this.settings.get_boolean('locked') ? [this.free.handle] : [], ...lay(order), after];
        const [left, centre, right] = this.arrangement.orderInAreas.map((keys, i) => lay(keys, Layout.AREAS[i]));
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
        const pinned = this.arrangement.pinned.map(entry => ({
            entry,
            apps: (entry.group?.apps ?? [entry.app]).map(id => installed.get(id)).filter(Boolean),
        })).filter(({entry, apps}) => apps.length && this.arrangement.showsHere(entry.key));
        const running = this.settings.get_boolean('show-running')
            ? this._appSystem.get_running().filter(app => !installed.has(app.get_id()) && this._ownWindows(app).length && !this._hostOf(app) &&
                this.arrangement.showsHere(app.get_id())) : [];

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
        const wanted = new Set(this.settings.get_strv('folders').filter(uri => this.arrangement.showsHere(Layout.folderKey(uri))));
        dropOthers(this._folderIcons, wanted, icon => this._remove(icon));
        return [...wanted].map(uri => {
            if (!this._folderIcons.has(uri))
                this._folderIcons.set(uri, new DockFolderIcon(this, uri));
            return this._folderIcons.get(uri);
        });
    }

    _syncWidgets() {
        const wanted = WIDGETS.filter(([key]) => this.settings.get_boolean(key) && this.arrangement.showsHere(Layout.widgetKey(key)));
        const hostOf = key => this.arrangement.areaOf(Layout.widgetKey(key)) === Layout.IN_FLY_OUT ? this.flyOut.host : this;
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
        this.disconnect(this._mappedId);
        this.autohide.stop();
        this.windowIcons.stop();
        this.previews.destroy();
        this.zoom.destroy();
        this.hoverMotion.destroy();
        this.iconDrops.stop();
        this.fileDrops.stop();
        this.free.stop();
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
        this.free.destroy();
        this.placement.destroy();
        this.look.destroy();
        super.destroy();
    }
});
