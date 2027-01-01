// SPDX-License-Identifier: GPL-2.0-or-later
//
// A dock: a strip of app icons on one edge of a display, shown on the desktop and in the Activities overview. docks.js
// makes one for each display that has one.
//
// What is on it: pinned apps (GNOME favourites, shared with the app grid) and app folders, running apps that aren't
// pinned, folders, widgets and Show Apps, in that order or the user's own (shared/layout.js). Each part of what it does
// is a module of its own; this one holds them together and passes on what the settings say.

import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {isLight} from '../shared/colours.js';
import {isUpright} from '../shared/dockPlace.js';
import {_} from '../shared/language.js';
import {MoreAppsIcon} from './moreApps.js';
import {followAccent} from './accent.js';
import {Arrangement} from './arrangement.js';
import {AutoHide} from './autohide.js';
import {DockColours} from './dockColours.js';
import {DockItems} from './dockItems.js';
import {DockMenu} from './dockMenu.js';
import {settingChanged} from './dockSettings.js';
import {DockWindows} from './dockWindows.js';
import {FileDrops} from './fileDrops.js';
import {Fit} from './fit.js';
import {FlyOut} from './flyOut.js';
import {FreeDock} from './freeDock.js';
import {IconDrops} from './iconDrops.js';
import {HoverMotion} from './hoverMotion.js';
import {isAround} from './indicators.js';
import * as Pinned from './pinned.js';
import {DockLook} from './look.js';
import {PendingApp} from './pendingApp.js';
import {OwnSeparator} from './ownSeparator.js';
import {Placement} from './placement.js';
import {DockMenus} from './popup.js';
import {PreviewController} from './previews.js';
import {setPlaced} from './reading.js';
import {ShowAppsButton} from './showApps.js';
import {ShowDesktopButton} from './showDesktop.js';
import {SolidBackground} from './solid.js';
import {SuperSkin} from './superSkin.js';
import {holdsFocus, scaleFactor, toggleStyleClass} from './util.js';
import {scrollWorkspaces} from './wheel.js';
import {WidgetDrops} from './widgetDrops.js';
import {WindowIcons} from './windowIcons.js';
import {IconZoom} from './zoom.js';

// icons grow away from the dock's edge
const ZOOM_PIVOTS = {bottom: [0.5, 1], top: [0.5, 0], left: [0, 0.5], right: [1, 0.5]};
const ITEM_PADDING = 4; // px either side of an icon, as in the stylesheet
const MARK_SIDES = ['top', 'left', 'right', 'around']; // those the stylesheet makes room for; the bottom has it already

export const Dock = GObject.registerClass(
class Dockster extends St.BoxLayout {
    /** docks: what the docks share (docks.js); index: of the display it is on */
    constructor(docks, index) {
        super({
            name: 'dockster',
            style_class: 'dockster',
            reactive: true,
            track_hover: true,
            accessible_name: _('Dock'),
            accessible_role: Atk.Role.TOOL_BAR,
        });
        this.docks = docks;
        this.settings = docks.settings;
        this._index = index;
        this._appSystem = Shell.AppSystem.get_default();
        this._favourites = AppFavorites.getAppFavorites();
        this.items = new DockItems(this);
        this.windows = new DockWindows(this);
        this.colours = new DockColours(this);
        this.arrangement = new Arrangement(this);
        this.look = new DockLook(this, () => this.onLightChanged());
        this.fit = new Fit(this);
        this.keysShown = false; // dockKeys.js: what is hidden shows too

        this.free = new FreeDock(this); // (first: which edge it is at depends on it)
        this.menuManager = new DockMenus(this);
        this.previews = new PreviewController(this);
        this.windowIcons = new WindowIcons(this); // those of single windows, beside their app's
        this.iconDrops = new IconDrops(this);
        this._delegate = this.iconDrops.delegate;
        this.showApps = new ShowAppsButton(this);
        this.flyOut = new FlyOut(this); // the arrow, with the widgets kept behind it
        this.moreApps = new MoreAppsIcon(this); // those there is no room for
        this.showDesktop = new ShowDesktopButton(this);

        // Space for windows is reserved by an actor of its own (placement.js), not by the dock itself.
        Main.layoutManager.addChrome(this, {trackFullscreen: !this.settings.get_boolean('over-fullscreen')});
        setPlaced(this);
        this.placement = new Placement(this);
        this.solid = new SolidBackground(this, () => this.look.sync());
        this.look.makeBackdrop();
        this.zoom = new IconZoom(this);
        this.hoverMotion = new HoverMotion(this);
        this.fileDrops = new FileDrops(this);
        this.widgetDrops = new WidgetDrops(this);
        this.autohide = new AutoHide(this);
        this.dockMenu = new DockMenu(this);

        this._connect();
        // GNOME's Ctrl+Alt+Tab comes to it, and the arrow keys then go along it; screen readers say what it is on.
        Main.ctrlAltTabManager.addGroup(this, _('Dock'), 'shell-focus-dash-symbolic');
        this.syncZoomSetting();
        this.syncTiles();
        this.syncSpacing();
        this.applyPosition();
        this.redisplay();
        this.skin = new SuperSkin(this);
        this.autohide.syncRadial();
    }

    vfunc_allocate(box) {
        const [before, after] = this.placement?.insets ?? [0, 0];
        if (!before && !after) {
            super.vfunc_allocate(box);
            return;
        }
        this.set_allocation(box);
        const inside = this.get_theme_node().get_content_box(box);
        inside.x1 += before;
        inside.x2 -= after;
        this.layout_manager.allocate(this, inside);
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
        this.connect('scroll-event', (_actor, event) => scrollWorkspaces(this.settings, event));
        this.connect('key-press-event', (_actor, event) => this.onKey(event));
        global.stage.connectObject('notify::key-focus', () => this._syncKeyFocus(), this);
        this._appSystem.connectObject(
            'installed-changed', () => this.queueRedisplay(),
            'app-state-changed', (_system, app) => {
                if (app.state !== Shell.AppState.STARTING) // (it has no windows yet: all is as it was)
                    this.queueRedisplay();
            }, this);
        this._favourites.connectObject('changed', () => this.queueRedisplay(), this);
        global.display.connectObject('notify::focus-window', () => this._syncFocus(), this);
        St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor',
            () => this.resizeIcons(), this);
        followAccent(() => {
            this.look.sync();
            this.syncMarks();
            this.syncTints();
        }, this);
        this.settings.connectObject('changed', (_settings, key) => settingChanged(this, key), this);
    }

    /**
     * GNOME hides it while a window is fullscreen, unless the user wants to be able to bring it out then (autohide.js).
     */
    syncFullscreen() {
        const over = this.settings.get_boolean('over-fullscreen');
        Main.layoutManager.untrackChrome(this);
        this.visible = over || !this.monitor?.inFullscreen;
        Main.layoutManager.trackChrome(this, {trackFullscreen: !over});
        this.autohide.onGeometryChanged();
    }

    // ---- What it is like ----

    /** px; smaller than the user's choice if there are too many to fit. */
    get iconSize() {
        return this.fit.iconSize;
    }

    /** px of the window's title beside the icon of an open app, or 0: a taskbar can have these. */
    get titleWidth() {
        return this.fit.titleWidth;
    }

    /** Icons grow under the pointer; beside titles there is no room for that. */
    get zooms() {
        return this.settings.get_boolean('icon-zoom') && !this.titleWidth && !this.skin?.on;
    }

    /** How large icons can get, times their size: 1 with the zoom off. */
    get iconZoomMax() {
        return this.zooms ? this.settings.get_int('icon-zoom-size') / 100 : 1;
    }

    /** Hardly thicker than its icons. */
    get skinny() {
        return this.settings.get_boolean(this.isTaskbar ? 'skinny-taskbar' : 'skinny-dock');
    }

    /** The room between two icons: some of it is on them, for their highlight, the rest between them, px. */
    get spacing() {
        const all = this.settings.get_int('item-spacing');
        const on = Math.min(ITEM_PADDING, Math.floor(all / 2));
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
    get isThere() {
        return this.mapped && this.autohide.inSight;
    }

    /** The same, but not while it rests behind a game or a film either (quiet.js). */
    get isSeen() {
        return this.isThere && !this.docks.quiet.on;
    }

    /** What moves on it waits until it can be seen. */
    syncSeen() {
        this.docks.quiet.sync();
        this.skin?.syncSeen();
        this.docks.lookClock.wake();
        this._allItems.forEach(item => item.syncSeen?.());
        this._markedIcons.forEach(icon => icon.frame.progress.syncSeen(this.isSeen));
    }

    // ---- What is on it ----

    get icons() {
        return [...this.items.apps.values()];
    }

    /** Those of running apps that aren't pinned, in order. */
    get runningIcons() {
        return this.items.running;
    }

    get groupIcons() {
        return [...this.items.groups.values()];
    }

    /** Drives work as folders do. */
    get folderIcons() {
        return [...this.items.folders.values(), ...this.items.drives.values()];
    }

    get widgets() {
        return [...this.items.widgets.values()];
    }

    /** Those with marks and progress. */
    get _markedIcons() {
        return [...this.appIcons, ...this.folderIcons];
    }

    get appIcons() {
        return [...this.icons, ...this.windowIcons.all, ...this.groupIcons, this.moreApps];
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

    /** What can be used, by keyboard too: the same, but for lines, and the icons of single windows. */
    get usableItems() {
        return this.zoomItems.filter(item => (item.placeKey || item.window || item === this.moreApps) &&
            item !== this.showDesktop && !(item instanceof OwnSeparator)).concat(this.skin?.endItems ?? []);
    }

    /** What moves when the icons zoom: everything shown on the dock but the taskbar's spacers. */
    get zoomItems() {
        return this.get_children().filter(child => child.visible && !this.placement.spacers.includes(child));
    }

    /** What files can be dropped on (fileDrops.js). */
    get dropTargets() {
        return [...this.folderIcons, ...this.icons, ...this.windowIcons.all,
            ...this.widgets.filter(widget => widget.isTrash && widget.dock === this)];
    }

    /** The app's icon, or that of what it is in. */
    iconFor(appId) {
        return this.moreApps.holds(appId) ? this.moreApps : this.items.apps.get(appId) ?? this.groupWith(appId);
    }

    /** The icon of the app folder this app is in, or null. */
    groupWith(appId) {
        return this.groupIcons.find(icon => icon.group.apps.includes(appId)) ?? null;
    }

    widgetFor(key) {
        return this.items.widgets.get(key) ?? null;
    }

    windowsFor(app) {
        return this.windows.of(app);
    }

    /** An app has opened or closed one: with icons for them all, there is one more or less. */
    windowsChanged(app) {
        if (this.windowIcons.isOutdated(app))
            this.queueRedisplay();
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

    /** The background is, or what a super theme puts there. */
    get isLight() {
        const ink = this.skin?.ink;
        return ink ? !isLight(ink) : this.look.isLight;
    }

    onLightChanged() {
        toggleStyleClass(this, 'dockster-light', this.isLight);
        this.syncSeparators();
        this.syncMarks();
        this.refreshWidgets();
    }

    get ink() {
        return this.colours.ink;
    }

    get trackColour() {
        return this.colours.trackColour;
    }

    markColours(of, light) {
        return this.colours.marks(of, light);
    }

    colourOf(item) {
        return this.colours.of(item);
    }

    tileColour(app) {
        return this.colours.tile(app);
    }

    // ---- Settings ----

    openSettings(page) {
        this.docks.openSettings(page);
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
        this.skin?.load(); // (it is for the bottom only)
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
        // The highlight behind the icon under the pointer would grow out of the dock with it; the zoom shows which it
        // is.
        toggleStyleClass(this, 'dockster-zooms', this.zooms);
    }

    /** What there always is a picture of, on the dock or not. */
    get _allItems() {
        return [...this._markedIcons, ...this.items.pending, ...this.widgets, this.showApps, this.flyOut,
            this.showDesktop];
    }

    _syncZoomPivots() {
        for (const icon of this._allItems)
            icon.setZoomPivot(...ZOOM_PIVOTS[this.position]);
    }

    resizeIcons() {
        for (const icon of this._allItems)
            icon.setIconSize(this.iconSize);
        this.syncMarks(); // as long as the icons are wide
        this.skin?.sync();
    }

    syncTitles() {
        this.appIcons.forEach(icon => icon.sync());
        this.placement.queueUpdate();
    }

    /** A tile behind the icons of open apps. */
    syncTiles() {
        toggleStyleClass(this, 'dockster-taskbar', this.isTaskbar);
        toggleStyleClass(this, 'dockster-tiles', this.isTaskbar && this.settings.get_boolean('taskbar-tiles') &&
            this.settings.get_string('taskbar-tile-look') === 'plain');
    }

    /** The colours of icons. */
    syncTints() {
        this._allItems.forEach(item => item.syncTint());
    }

    syncSpacing() {
        toggleStyleClass(this, 'dockster-skinny', this.skinny);
        for (let px = 0; px < ITEM_PADDING; px++)
            toggleStyleClass(this, `dockster-snug-${px}`, px === this.spacing.on);
    }

    syncSeparators() {
        for (const separator of this.items.separators)
            separator.setLook(this.settings.get_string('separator-style'), this.vertical, this.isLight);
    }

    refreshWidgets() {
        for (const item of [...this.widgets, this.flyOut])
            item.refresh();
        this.skin?.sync();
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
        if (this.moreApps.visible)
            this.placement.queueUpdate(); // what is in use is on the dock itself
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
        return this.menuOpen || this.previews.isOpen || this.dragging || this.keysShown ||
            this._hasKeys || this.items.pending.length > 0 || this.free.moving;
    }

    /** While the keyboard is on it, it is out. */
    _syncKeyFocus() {
        const has = holdsFocus(this) || Boolean(this.skin?.hasKeys);
        if (has === Boolean(this._hasKeys))
            return;
        this._hasKeys = has;
        this.autohide.update();
    }

    /** Escape goes back to the window that was in use. Also from what a super theme has at its ends. */
    onKey(event) {
        if (this.skin?.goByKey(event))
            return Clutter.EVENT_STOP;
        if (event.get_key_symbol() !== Clutter.KEY_Escape || Main.overview.visible)
            return Clutter.EVENT_PROPAGATE;
        global.display.focus_default_window(event.get_time());
        return Clutter.EVENT_STOP;
    }

    // ---- Apps that are being added ----

    /** Something to see in an app's place until finishPending(). place: as in pendingApp.js */
    addPending(name, place) {
        const item = new PendingApp(this, name, place);
        this.items.pending.push(item);
        this.queueRedisplay();
        return item;
    }

    /** The app's own icon is there from the next redisplay on, or it couldn't be added. */
    finishPending(item) {
        item.isDone = true;
        this.queueRedisplay();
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
        const contents = this.items.sync();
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
        this.skin?.sync();
        this.docks.hotkeys?.dockKeys.follow(this);
        this.docks.radial?.prepareSoon();
        this.placement.queueUpdate();
    }

    // ---- The end ----

    /** Everything that is going on or listened to; not the actors: GNOME may be destroying them. */
    _stop() {
        this.disconnect(this._mappedId);
        this.skin?.stop();
        this.autohide.stop();
        this.previews.destroy();
        this.zoom.destroy();
        this.hoverMotion.destroy();
        this.iconDrops.stop();
        this.fileDrops.stop();
        this.widgetDrops.stop();
        this.free.stop();
        this.fit.stop();
        this.placement.stop();
        this.solid.stop();
        if (this._redisplayId) {
            GLib.Source.remove(this._redisplayId);
            this._redisplayId = null;
        }
        for (const source of [global.stage, St.Settings.get(), St.ThemeContext.get_for_stage(global.stage),
            this._appSystem,
            this._favourites, global.display,
            this.settings])
            source.disconnectObject(this);
    }

    destroy() {
        this.dockMenu.destroy();
        this.fileDrops.destroy();
        this.iconDrops.destroy();
        this.previews.close();
        // Each with its menu; and the separators, which may not be on the dock.
        for (const child of [...this._allItems, ...this.items.separators])
            child.destroy();
        this.autohide.destroy();
        this.free.destroy();
        this.placement.destroy();
        this.look.destroy();
        super.destroy();
    }
});
