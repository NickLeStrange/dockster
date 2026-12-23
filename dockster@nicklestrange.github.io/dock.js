// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock itself: a strip of app icons on one screen edge of the primary monitor, shown on the desktop and in
// the Activities overview (where it stands in for GNOME's own dash).
//
// Right-click an empty part of it for its own menu (menu.js, DockMenu).
//
// Contents: pinned apps (GNOME favourites, shared with the app grid), then running apps that aren't pinned, then
// folders, widgets (widgets.js) and the "Show Apps" button. Drag an app from the app grid onto the dock to pin it; drag pinned icons to reorder; drop one
// on another to put them in a folder (appGroups.js). dragPreview.js shows where it will go.
//
// Taskbar: while a window on the primary monitor's current workspace is maximised, the dock stretches from edge to edge
// of its side, flush with it and with square corners, icons centred (a setting turns this off); it goes back when no
// such window is left and in the overview. The change is animated (taskbarProgress 0 = dock, 1 = taskbar). Auto-hide
// still applies. The dock's background is an actor of its own under it (backdrop.js).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {DockAppIcon, ShowAppsButton} from './appIcon.js';
import {AppGroupIcon} from './appGroups.js';
import {DockFolderIcon} from './folders.js';
import {AutoHide} from './autohide.js';
import {DockBackdrop} from './backdrop.js';
import {DragPreview} from './dragPreview.js';
import {FileDrops} from './fileDrops.js';
import {appColour, cssColour, iconColour, isLight, parseColour} from './iconColour.js';
import {STYLES} from './indicators.js';
import {DockMenu} from './menu.js';
import {MinimizeEffects} from './minimize.js';
import * as Pinned from './pinned.js';
import {ProgressWatcher} from './progress.js';
import {PreviewController} from './previews.js';
import {DockSeparator} from './separator.js';
import {WIDGETS} from './widgets.js';
import {IconZoom} from './zoom.js';
import {zoomPivot} from './iconImage.js';

const GAP = 6; // px between a floating dock and its screen edge (none as a taskbar, or with `floating` off)
const PADDING = 6; // px between the dock's edge and what is on it (as in stylesheet.css)
const ITEM_RADIUS = 12; // px, the corners of what is on it (the same)
const DEFAULT_COLOUR = [30, 30, 30]; // as `dock-colour`
const [LIGHT, DARK] = [[255, 255, 255], [40, 40, 40]]; // marks without a colour, on a dark dock and a light one
const TASKBAR_MS = 250;

export const Dock = GObject.registerClass(
class Dockster extends St.BoxLayout {
    _init(extension) {
        super._init({
            name: 'dockster',
            style_class: 'dockster',
            reactive: true,
            track_hover: true,
        });
        this._delegate = this.dropDelegate; // drop target for DND
        this.extension = extension;
        this.settings = extension.getSettings();
        this.menuManager = new PopupMenu.PopupMenuManager(this);
        this.previews = new PreviewController(this);
        this._appSystem = Shell.AppSystem.get_default();
        this._favorites = AppFavorites.getAppFavorites();
        this._icons = new Map(); // app id -> DockAppIcon
        this._folderIcons = new Map(); // folder URI -> DockFolderIcon
        this._groupIcons = new Map(); // key (pinned.js) -> AppGroupIcon
        this._widgets = new Map(); // the setting that switches it on -> DockWidget
        this._dragPreview = new DragPreview(this);
        this.progress = new ProgressWatcher(() => this._syncProgress());

        this._showApps = new ShowAppsButton(this);
        // Taskbar: spacers either side keep the icons centred when the dock is stretched.
        this._spacers = [0, 1].map(() => new St.Widget({x_expand: true, y_expand: true, visible: false}));
        this._light = false; // the background's colour is
        this._radius = 0; // px, of a dock's corners
        this._cornerRadius = 0; // the same at the moment: a taskbar has none
        this._spread = [0, 0];
        this._taskbarWanted = false;
        this._taskbar = new St.Adjustment({actor: this, lower: 0, upper: 1, value: 0});
        this._taskbar.connect('notify::value', () => this._reposition());

        this._separator = new DockSeparator(); // before the running apps
        this._folderSeparator = new DockSeparator();
        this._widgetSeparator = new DockSeparator();

        this._applyPosition();
        // Space for windows is reserved by a separate strut actor (see _syncStrut), not by the dock itself.
        Main.layoutManager.addChrome(this, {trackFullscreen: true});

        this._makeBackdrop();

        this.zoom = new IconZoom(this);
        this._syncZoomSetting();
        this.autohide = new AutoHide(this);
        this.minimizeEffect = new MinimizeEffects(this);
        this.fileDrops = new FileDrops(this);
        this._takeOverOverviewDash();

        // Right-click an empty part of the dock (app icons handle their own): resource manager, Extension Manager,
        // Show Apps.
        this.dockMenu = new DockMenu(this);
        this.dockMenu.connect('open-state-changed', () => this.autohide.queueCheck());
        this.menuManager.addMenu(this.dockMenu);
        this.connect('button-release-event', (_a, event) => {
            if (event.get_button() !== Clutter.BUTTON_SECONDARY)
                return Clutter.EVENT_PROPAGATE;
            this.previews.close();
            this.dockMenu.openAt(...event.get_coords());
            return Clutter.EVENT_STOP;
        });

        // GNOME destroys actors directly at logout/shutdown (no extension disable): stop reacting to anything then.
        this.connect('destroy', () => this._stopListening());

        this._appSystem.connectObject(
            'installed-changed', () => this.queueRedisplay(),
            'app-state-changed', () => this.queueRedisplay(), this);
        this._favorites.connectObject('changed', () => this.queueRedisplay(), this);
        global.display.connectObject('notify::focus-window', () => this._syncFocus(), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._applyPosition(), this);
        this.connectObject('notify::allocation', () => this._queueReposition(), this);
        St.ThemeContext.get_for_stage(global.stage).connectObject('notify::scale-factor',
            () => this._resizeIcons(), this);
        this.settings.connectObject('changed', (_s, key) => this._onSettingChanged(key), this);
        Main.overview.connectObject(
            'showing', () => this._syncOverviewDash(),
            'hidden', () => this._syncOverviewDash(),
            // Drags from the app grid.
            'item-drag-end', () => this.dragEnded(),
            'item-drag-cancelled', () => this.dragEnded(), this);
        DND.addDragMonitor(this._dragMonitor = {dragMotion: this._onDragMotion.bind(this)});

        this._syncMarks();
        this.redisplay();
    }

    get iconSize() {
        return this.settings.get_int('icon-size');
    }

    /** How large icons can get, times their size: 1 with the zoom off. */
    get iconZoomMax() {
        return this.settings.get_boolean('icon-zoom') ? this.settings.get_int('icon-zoom-size') / 100 : 1;
    }

    /** What moves when the icons zoom: everything shown on the dock but the taskbar's spacers. */
    get zoomItems() {
        return this.get_children().filter(c => c.visible && !this._spacers.includes(c));
    }

    get position() {
        return this.settings.get_string('position');
    }

    get vertical() {
        return this.position !== 'bottom';
    }

    /** St.Side the dock is on, for menus and previews (they open away from the edge). */
    get side() {
        return {bottom: St.Side.BOTTOM, left: St.Side.LEFT, right: St.Side.RIGHT}[this.position];
    }

    get monitor() {
        return Main.layoutManager.primaryMonitor;
    }

    get icons() {
        return [...this._icons.values()];
    }

    /** The app's icon, or that of the folder it is in. */
    iconFor(appId) {
        return this._icons.get(appId) ?? this.groupWith(appId);
    }

    get showApps() {
        return this._showApps;
    }

    get showAppsFirst() {
        return this.settings.get_boolean('show-apps-first');
    }

    // ---- Pinned apps and app folders (pinned.js) ----

    get groupIcons() {
        return [...this._groupIcons.values()];
    }

    /** The icon of the app folder this app is in, or null. */
    groupWith(appId) {
        return this.groupIcons.find(i => i.group.apps.includes(appId)) ?? null;
    }

    /** The pinned icons, apps and app folders, in order. */
    get pinnedIcons() {
        return this.pinned.map(({key}) => this._groupIcons.get(key) ?? this._icons.get(key)).filter(Boolean);
    }

    /** What is pinned, as pinned.js has it: also apps that aren't installed at the moment. */
    get pinned() {
        const groups = this.settings.get_value('app-groups').deepUnpack().map(([id, name, apps]) => ({id, name, apps}));
        return Pinned.toEntries(global.settings.get_strv('favorite-apps'), groups);
    }

    set pinned(entries) {
        const {favourites, groups} = Pinned.fromEntries(entries);
        this.settings.set_value('app-groups', new GLib.Variant('a(ssas)', groups.map(g => [g.id, g.name, g.apps])));
        global.settings.set_strv('favorite-apps', favourites);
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
        const at = entries.findIndex(e => e.group?.apps.includes(appId));
        this.pinned = Pinned.placeApp(entries, appId, entries[at + 1]?.key ?? null);
    }

    // ---- Pinned folders ----

    get folderIcons() {
        return [...this._folderIcons.values()];
    }

    folderIconFor(uri) {
        return this._folderIcons.get(uri) ?? null;
    }

    /** Pins a folder (a Gio.File, path or URI) at the end of the dock's folders; no-op if it is there already. */
    pinFolder(folder) {
        const uri = typeof folder === 'string'
            ? (folder.includes('://') ? folder : Gio.File.new_for_path(folder).get_uri()) : folder.get_uri();
        const pinned = this.settings.get_strv('folders');
        if (!pinned.includes(uri))
            this.settings.set_strv('folders', [...pinned, uri]);
        return uri;
    }

    unpinFolder(uri) {
        this.settings.set_strv('folders', this.settings.get_strv('folders').filter(u => u !== uri));
    }

    // ---- Widgets (widgets.js) ----

    get widgets() {
        return [...this._widgets.values()];
    }

    widgetFor(key) {
        return this._widgets.get(key) ?? null;
    }

    /** What is drawn straight on the dock, [r, g, b]. */
    get ink() {
        return this._light ? DARK : LIGHT;
    }

    /** What files can be dropped on (fileDrops.js). */
    get dropTargets() {
        return [...this.folderIcons, ...this.widgets.filter(w => w.isTrash)];
    }

    // ---- Background (backdrop.js) ----

    _makeBackdrop() {
        this._backdrop?.destroy();
        this._backdrop = new DockBackdrop(this, {blurrable: this.settings.get_boolean('blur-my-shell')});
        this._backdrop.connectObject('blurred-changed', () => {
            if (this._destroyed)
                return;
            this._syncLook();
        }, this);
        this._syncLook();
    }

    get backdrop() {
        return this._backdrop;
    }

    /** Blur my Shell is blurring behind the dock. */
    get blurred() {
        return Boolean(this._backdrop?.blurred);
    }

    /** The background's opacity, 0..1, as set. */
    get backgroundOpacity() {
        return this.settings.get_boolean('transparent') ? 1 - this.settings.get_int('transparency') / 100 : 1;
    }

    /** px between the dock and its screen edge */
    get gap() {
        return this.settings.get_boolean('floating') ? GAP : 0;
    }

    /** The screen edge the dock sits against, its corners there square ('bottom', 'left', 'right'), or null: floating. */
    get stuckEdge() {
        return this.gap ? null : this.position;
    }

    _syncLook() {
        // Nothing of ours over a blur that is the background itself.
        const colour = this.colour;
        const chosen = this.settings.get_user_value('dock-colour') !== null;
        this._backdrop?.setLook({
            colour,
            opacity: this.blurred ? 0 : this.backgroundOpacity,
            tint: this.blurred && chosen ? this.backgroundOpacity : 0,
            radius: this._cornerRadius,
            edge: this.stuckEdge,
        });
        const light = isLight(colour) && (chosen || !this.blurred);
        if (light === this._light)
            return;
        // What is on the dock has to show on it.
        this._light = light;
        if (light)
            this.add_style_class_name('dockster-light');
        else
            this.remove_style_class_name('dockster-light');
        this._syncSeparators();
        this._syncMarks();
        this._refreshWidgets();
    }

    _refreshWidgets() {
        for (const widget of this.widgets)
            widget.refresh();
    }

    /** The background's colour, [r, g, b]. */
    get colour() {
        return parseColour(this.settings.get_string('dock-colour')) ?? DEFAULT_COLOUR;
    }

    /** The colour of the marks of an app's windows (indicators.js) and of its progress; or of a folder's, by its icon.
     * light: what they are on is, if not the dock. */
    indicatorColour(of, light = this._light) {
        const plain = light ? DARK : LIGHT;
        switch (this.settings.get_string('indicator-colour')) {
        case 'app':
            return of.get_app_info ? appColour(of, light) : iconColour(of, light);
        case 'custom':
            return parseColour(this.settings.get_string('indicator-custom-colour')) ?? plain;
        default:
            return plain;
        }
    }

    /** Behind a bar of progress. */
    get trackColour() {
        return cssColour(this._light ? DARK : LIGHT, 0.25);
    }

    /** What an app is busy with, as in progress.js. */
    progressOf(app) {
        return this.settings.get_boolean('show-progress') ? this.progress.forApp(app) : null;
    }

    progressOfFolder(uri) {
        return this.settings.get_boolean('show-progress') ? this.progress.forFolder(uri) : null;
    }

    _syncProgress() {
        for (const icon of [...this._icons.values(), ...this._groupIcons.values(), ...this._folderIcons.values()])
            icon.sync();
        this.previews.syncProgress();
    }

    _syncMarks() {
        // Room for them on the side they are on (stylesheet.css); all round for those around the icon.
        const style = this.settings.get_string('indicator-style');
        const side = 'around' in STYLES[style] ? 'around' : this.settings.get_string('indicator-side');
        for (const s of ['top', 'left', 'right', 'around']) {
            if (s === side)
                this.add_style_class_name(`dockster-marks-${s}`);
            else
                this.remove_style_class_name(`dockster-marks-${s}`);
        }
        for (const icon of [...this._icons.values(), ...this._groupIcons.values(), ...this._folderIcons.values()])
            icon.sync();
        this._queueReposition();
    }

    /** How far the background reaches past the dock at its start and end, px. */
    setSpread(start, end) {
        // Edge to edge as a taskbar: nowhere to go.
        const spread = [start, end].map(v => Math.max(0, v) * (1 - this._taskbar.value));
        if (spread[0] === this._spread[0] && spread[1] === this._spread[1])
            return;
        this._spread = spread;
        this._backdrop?.setSpread(...spread);
    }

    /** 0 = dock, 1 = taskbar; in between while it changes. */
    get taskbarProgress() {
        return this._taskbar.value;
    }

    get isTaskbar() {
        return this._taskbarWanted;
    }

    /** Become the taskbar, or the dock again, as the windows ask (called on every auto-hide check). */
    syncTaskbar() {
        const want = this._wantsTaskbar();
        if (want === this._taskbarWanted)
            return;
        this._taskbarWanted = want;
        this._taskbar.ease(want ? 1 : 0, {
            duration: TASKBAR_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: () => this._reposition({settled: true}),
        });
    }

    /** Stretching is on, and a window on the primary monitor's current workspace is maximised (not in the overview). */
    _wantsTaskbar() {
        if (this._destroyed || !this.settings.get_boolean('stretch') || Main.overview.visible || Main.overview.animationInProgress)
            return false;
        const index = Main.layoutManager.primaryIndex;
        return global.workspace_manager.get_active_workspace().list_windows().some(w => {
            if (w.get_window_type() !== Meta.WindowType.NORMAL || w.minimized || !w.showing_on_its_workspace() ||
                w.get_monitor() !== index)
                return false;
            return w.is_maximized?.() ?? w.get_maximized() === Meta.MaximizeFlags.BOTH;
        });
    }

    _onSettingChanged(key) {
        if (key === 'position') {
            this._applyPosition();
            this._syncOverviewDash();
            this.autohide.reset();
        } else if (key === 'hide-mode') {
            this._syncStrut();
            this.autohide.reset();
        } else if (key === 'icon-size') {
            this._resizeIcons();
        } else if (key === 'icon-zoom' || key === 'icon-zoom-size') {
            this._syncZoomSetting();
            this._resizeIcons();
        } else if (key === 'show-running' || key === 'folders' || key === 'show-apps-first' ||
            key === 'separators' || WIDGETS.some(([shown]) => shown === key)) {
            this.redisplay();
        } else if (key === 'app-groups') {
            this.queueRedisplay(); // the favourites may be about to change with it
        } else if (key === 'show-apps-image') {
            this._showApps.setIconSize(this.iconSize);
        } else if (key === 'separator-style') {
            this._syncSeparators();
        } else if (key === 'corner-roundness') {
            this._reposition();
        } else if (key === 'floating') {
            this._syncLook();
            this._reposition();
        } else if (key === 'stretch') {
            this.autohide.queueCheck();
        } else if (key === 'transparent' || key === 'transparency' || key === 'dock-colour') {
            this._syncLook();
        } else if (key === 'show-progress') {
            this._syncProgress();
        } else if (/^(trash|calendar|digital-clock|analog-clock|tray|meter)-/.test(key)) {
            this._refreshWidgets();
        } else if (key.startsWith('indicator-')) {
            this._syncMarks();
        } else if (key === 'blur-my-shell') {
            this._makeBackdrop();
            this._reposition();
        }
    }

    _resizeIcons() {
        for (const icon of [...this._icons.values(), ...this._groupIcons.values(), ...this._folderIcons.values(),
            ...this.widgets, this._showApps])
            icon.setIconSize(this.iconSize);
        this._syncMarks(); // as long as the icons are wide
    }

    _syncZoomSetting() {
        this.zoom.reset();
        // The highlight behind the icon under the pointer would grow out of the dock with it; the zoom shows which it is.
        if (this.settings.get_boolean('icon-zoom'))
            this.add_style_class_name('dockster-zooms');
        else
            this.remove_style_class_name('dockster-zooms');
    }

    _applyPosition() {
        for (const icon of this.get_children())
            icon.setZoomPivot?.(...zoomPivot(this.position));
        this.zoom?.reset();
        this._syncLook(); // which corners are square
        this.orientation = this.vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        if (this.vertical)
            this.add_style_class_name('dockster-vertical');
        else
            this.remove_style_class_name('dockster-vertical');
        this._syncSeparators();
        this._refreshWidgets();
        this._queueReposition();
    }

    _syncSeparators() {
        for (const separator of [this._separator, this._folderSeparator, this._widgetSeparator])
            separator.setLook(this.settings.get_string('separator-style'), this.vertical, this._light);
    }

    /**
     * How round the corners are: the setting is in percent of the roundest the dock can be, its ends half circles.
     * Corners rounder than those of the icons' own boxes would cut into the room around the first and last of them,
     * so these move in, by just enough to keep the padding: with the centre of their corner straight below the centre
     * of the dock's, no point of the one is nearer to the other than PADDING.
     */
    _syncCorners() {
        const [width, height] = this._naturalSize();
        const thickness = (this.vertical ? width : height) / St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._radius = Math.floor(thickness / 2 * this.settings.get_int('corner-roundness') / 100);
        const ends = PADDING + Math.max(0, this._radius - ITEM_RADIUS - PADDING);
        const style = this.vertical ? `padding: ${ends}px ${PADDING}px;` : `padding: ${PADDING}px ${ends}px;`;
        if (style !== this.style)
            this.set_style(style);
    }

    _queueReposition() {
        if (this._repositionId || this._destroyed)
            return;
        this._repositionId = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._repositionId = 0;
            if (this._destroyed)
                return GLib.SOURCE_REMOVE;
            this._reposition();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** The dock's own size (its contents), whatever size it has been given as a taskbar. */
    _naturalSize() {
        const node = this.get_theme_node();
        const [, lw] = this.layout_manager.get_preferred_width(this, -1);
        const [, natW] = node.adjust_preferred_width(0, lw);
        const forW = node.adjust_for_width(natW);
        const [, lh] = this.layout_manager.get_preferred_height(this, forW);
        const [, natH] = node.adjust_preferred_height(0, lh);
        return [Math.ceil(natW), Math.ceil(natH)];
    }

    /** Where the dock is at taskbar progress p (0 = dock, `gap` off its edge; 1 = taskbar, edge to edge). */
    _rectAt(p) {
        const m = this.monitor;
        if (!m)
            return null;
        const [natW, natH] = this._naturalSize();
        const w = Math.min(natW, m.width);
        const h = Math.min(natH, m.height);
        // A side taskbar runs below the top bar.
        const top = Main.layoutManager.panelBox.visible ? Main.layoutManager.panelBox.height : 0;
        let dock, bar;
        switch (this.position) {
        case 'left':
            dock = {x: m.x + this.gap, y: m.y + Math.round((m.height - h) / 2), width: w, height: h};
            bar = {x: m.x, y: m.y + top, width: w, height: m.height - top};
            break;
        case 'right':
            dock = {x: m.x + m.width - w - this.gap, y: m.y + Math.round((m.height - h) / 2), width: w, height: h};
            bar = {x: m.x + m.width - w, y: m.y + top, width: w, height: m.height - top};
            break;
        default:
            dock = {x: m.x + Math.round((m.width - w) / 2), y: m.y + m.height - h - this.gap, width: w, height: h};
            bar = {x: m.x, y: m.y + m.height - h, width: m.width, height: h};
        }
        const mix = k => Math.round(dock[k] + (bar[k] - dock[k]) * p);
        return {x: mix('x'), y: mix('y'), width: mix('width'), height: mix('height')};
    }

    /** The rectangle the dock covers when fully shown, as a dock or taskbar (used for intellihide and placement). */
    shownRect() {
        return this._rectAt(this._taskbarWanted ? 1 : 0);
    }

    _reposition({settled = false} = {}) {
        if (this._destroyed)
            return;
        this._syncCorners();
        const p = this._taskbar.value;
        const r = this._rectAt(p);
        if (!r)
            return;
        for (const spacer of this._spacers)
            spacer.visible = p > 0;
        if (this.x !== r.x || this.y !== r.y)
            this.set_position(r.x, r.y);
        if (p > 0)
            this.set_size(r.width, r.height);
        else
            this.set_size(-1, -1); // its own size
        this._backdrop?.setRect(r);
        const radius = this._radius * (1 - p);
        if (radius !== this._cornerRadius) {
            this._cornerRadius = radius;
            this._syncLook();
        }
        this.zoom?.wake(); // the icons may have moved under the pointer
        // Space for windows and the edge barrier follow the settled dock, not every step of the change.
        if (settled || p === 0 || p === 1) {
            this._syncStrut();
            this.autohide?.onGeometryChanged();
            this._syncOverviewDash();
        }
    }

    // With auto-hide off ("Never") windows must stay clear of the dock. GNOME only reserves space (a strut) for chrome
    // that touches the screen edge, and the dock floats on its CSS margin, so an invisible actor covers the dock plus
    // the gap to the edge and reserves the space instead.
    _syncStrut() {
        const m = this.monitor;
        const wanted = !this._destroyed && m && this.settings.get_string('hide-mode') === 'fixed' &&
            this.width > 0 && this.height > 0;
        if (!wanted) {
            this._strut?.destroy(); // the layout manager stops tracking it with it
            this._strut = null;
            return;
        }
        if (!this._strut) {
            const strut = new St.Widget({name: 'docksterStrut', reactive: false});
            strut.connect('destroy', () => {
                if (this._strut === strut)
                    this._strut = null; // e.g. GNOME tearing down the UI at logout
            });
            this._strut = strut;
            Main.layoutManager.addChrome(strut, {affectsStruts: true, trackFullscreen: true});
            Main.layoutManager.uiGroup.set_child_below_sibling(this._strut, null);
        }
        // Where the dock sits when shown (its allocation, without auto-hide's slide), out to the screen edge.
        const [x, y, w, h] = [this.x, this.y, this.width, this.height].map(Math.round);
        let r;
        switch (this.position) {
        case 'left':
            r = [m.x, y, x + w - m.x, h];
            break;
        case 'right':
            r = [x, y, m.x + m.width - x, h];
            break;
        default:
            r = [x, y, w, m.y + m.height - y];
        }
        this._strut.set_position(r[0], r[1]);
        this._strut.set_size(r[2], r[3]);
    }

    queueRedisplay() {
        // Signals can still arrive while the dock is being taken down (e.g. a restart): never redraw a dead dock.
        if (this._redisplayId || this._destroyed)
            return;
        this._redisplayId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._redisplayId = 0;
            if (this._destroyed)
                return GLib.SOURCE_REMOVE;
            this.redisplay();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** The apps the dock shows, in order: [pinned..., running-unpinned...]. */
    _wantedApps() {
        const favorites = this._favorites.getFavorites();
        const favIds = new Set(favorites.map(a => a.get_id()));
        const running = this.settings.get_boolean('show-running')
            ? this._appSystem.get_running().filter(a => !favIds.has(a.get_id()) && this.windowsFor(a).length)
            : [];
        return {favorites, running};
    }

    _removeIcon(icon) {
        this.previews.forget(icon);
        icon.destroy();
    }

    redisplay() {
        const {favorites, running} = this._wantedApps();
        const installed = new Map(favorites.map(a => [a.get_id(), a]));
        // [entry, its apps]: one app, or those in a folder.
        const appsOf = ({app, group}) => (group?.apps ?? [app]).map(id => installed.get(id)).filter(Boolean);
        const pinned = this.pinned.map(entry => [entry, appsOf(entry)]).filter(([, apps]) => apps.length);
        const wanted = [...pinned.filter(([{group}]) => !group).map(([, [app]]) => app), ...running];
        const wantedById = new Map(wanted.map(a => [a.get_id(), a]));

        for (const [id, icon] of this._icons) {
            const app = wantedById.get(id);
            if (!app) {
                this._icons.delete(id);
                this._removeIcon(icon);
            } else if (app !== icon.app) {
                // The same id on a new object: GNOME does that with windows that have no launcher ("window:1"), and the
                // old object has no windows any more.
                icon.setApp(app);
            }
        }
        const groupKeys = new Set(pinned.map(([{key}]) => key));
        for (const [key, icon] of this._groupIcons) {
            if (!groupKeys.has(key)) {
                this._groupIcons.delete(key);
                this._removeIcon(icon);
            }
        }
        const groupIcon = (entry, apps) => {
            const icon = this._groupIcons.get(entry.key);
            if (icon)
                icon.update(entry, apps);
            else
                this._groupIcons.set(entry.key, new AppGroupIcon(this, entry, apps));
            return this._groupIcons.get(entry.key);
        };
        // Pinned folders, as the settings list them (once each).
        const folders = [...new Set(this.settings.get_strv('folders'))];
        for (const [uri, icon] of this._folderIcons) {
            if (!folders.includes(uri)) {
                this._folderIcons.delete(uri);
                this._removeIcon(icon);
            }
        }
        const folderIcon = uri => {
            let icon = this._folderIcons.get(uri);
            if (!icon) {
                icon = new DockFolderIcon(this, uri);
                this._folderIcons.set(uri, icon);
            }
            return icon;
        };
        const widgetKeys = WIDGETS.map(([key]) => key).filter(key => this.settings.get_boolean(key));
        for (const [key, widget] of this._widgets) {
            if (!widgetKeys.includes(key)) {
                this._widgets.delete(key);
                this._removeIcon(widget);
            }
        }
        for (const [key, Widget] of WIDGETS) {
            if (widgetKeys.includes(key) && !this._widgets.has(key))
                this._widgets.set(key, new Widget(this, key));
        }
        // Wanted children in order: favourites, separator, running, separator, folders, separator, widgets, show-apps (or
        // that first).
        const iconFor = app => {
            let icon = this._icons.get(app.get_id());
            if (!icon) {
                icon = new DockAppIcon(this, app);
                this._icons.set(app.get_id(), icon);
            }
            return icon;
        };
        const separators = this.settings.get_boolean('separators');
        const {showAppsFirst} = this;
        const children = [this._spacers[0], ...(showAppsFirst ? [this._showApps] : []), 
            ...pinned.map(([entry, apps]) => entry.group ? groupIcon(entry, apps) : iconFor(apps[0])),
            ...(separators && running.length ? [this._separator] : []),
            ...running.map(iconFor), ...(separators && folders.length ? [this._folderSeparator] : []), ...folders.map(folderIcon),
            ...(separators && widgetKeys.length ? [this._widgetSeparator] : []), ...widgetKeys.map(key => this._widgets.get(key)),
            ...(showAppsFirst ? [] : [this._showApps]), this._spacers[1]];
        // Only touch the actor tree when the order changed (removing an icon would close its open menu).
        const current = this.get_children();
        if (current.length !== children.length || current.some((c, i) => c !== children[i])) {
            for (const child of current) {
                if (!children.includes(child))
                    this.remove_child(child);
            }
            children.forEach((child, i) => {
                if (child.get_parent() === this)
                    this.set_child_at_index(child, i);
                else
                    this.insert_child_at_index(child, i);
            });
        }
        for (const icon of children)
            icon.setZoomPivot?.(...zoomPivot(this.position));
        if (this._dragPreview.active)
            this._dragPreview.refresh();
        else if (this.zoom.strength > 0)
            this.zoom.wake();
        else
            this.zoom.reset();
        this._syncFocus();
        this._queueReposition();
    }

    _syncFocus() {
        for (const icon of [...this._icons.values(), ...this._groupIcons.values()])
            icon.sync();
        this.autohide?.queueCheck();
    }

    /** An app's windows that belong in the dock (no skip-taskbar windows), most recently used first. */
    windowsFor(app) {
        return app.get_windows().filter(w => !w.skip_taskbar);
    }

    /** A menu that points at something on the dock is open. */
    get menuOpen() {
        return Boolean(this.menuManager.activeMenu) || Boolean(this.widgetFor('show-tray')?.isOpen);
    }

    /** Keep the dock up while a menu, a folder's stack, a preview or a drag is in use. */
    get busy() {
        return this.menuOpen || this.previews.isOpen || this.dragging;
    }

    // ---- Overview: our dock replaces GNOME's dash there ----

    _takeOverOverviewDash() {
        this._overviewDash = Main.overview.dash;
        this._overviewDash?.hide();
        // Hidden, its icons are never drawn, and GNOME 50 throws measuring them: nothing to size until it's back.
        if (this._overviewDash)
            this._overviewDash._adjustIconSize = () => {};
        this._syncOverviewDash();
    }

    _syncOverviewDash() {
        // Reserve the dash's slot (bottom) so the overview's layout leaves room for our dock, which is drawn there.
        const dash = this._overviewDash;
        if (!dash)
            return;
        if (this.position === 'bottom') {
            const r = this._rectAt(0); // the overview always shows the dock
            dash.set_height(r ? r.height + this.gap + GAP : -1);
        } else {
            dash.set_height(0);
        }
    }

    _restoreOverviewDash() {
        if (!this._overviewDash)
            return;
        delete this._overviewDash._adjustIconSize;
        this._overviewDash.set_height(-1);
        this._overviewDash.show();
        this._overviewDash._queueRedisplay?.();
        this._overviewDash = null;
    }

    // ---- Drag and drop: pin from the app grid, reorder pinned icons, put apps together ----

    get dragging() {
        return Boolean(this._dragging) || Boolean(this.fileDrops?.over);
    }

    get dragPreview() {
        return this._dragPreview;
    }

    /** Lets an icon (on the dock, or in an app folder) be dragged. It is its own DND delegate, with its app or group. */
    makeDraggable(icon, begun = () => {}) {
        const draggable = DND.makeDraggable(icon, {timeoutThreshold: 200});
        draggable.connect('drag-begin', () => {
            this.previews.close();
            this._dragging = true;
            begun();
        });
        draggable.connect('drag-end', () => this.dragEnded());
        draggable.connect('drag-cancelled', () => this.dragEnded());
    }

    /** What takes drops, for GNOME: the dock, and its background where that reaches past it. */
    get dropDelegate() {
        this._dropDelegate ??= {
            // (both are at the same place, so x and y are the dock's either way)
            handleDragOver: (source, _actor, x, y) => this._dragOver(source, x, y),
            acceptDrop: (source, _actor, x, y) => this._drop(source, x, y),
        };
        return this._dropDelegate;
    }

    _takes(source) {
        return Boolean(source?.group || source?.app && !source.app.is_window_backed?.());
    }

    /** Whether dropping it would pin an app that isn't. */
    wouldPin(source) {
        return Boolean(source.app) && !this._favorites.isFavorite(source.app.get_id());
    }

    /** Whether the app dragged can go together with what this icon is: an app, or an app folder. */
    canCombine(source, icon) {
        if (!source.app)
            return false; // a folder doesn't go into another
        return icon instanceof AppGroupIcon ||
            icon instanceof DockAppIcon && !icon.app.is_window_backed() && icon.key !== source.app.get_id();
    }

    /** What dropping it between two icons does, where that isn't plain to see. */
    describePlacing(source) {
        if (this.wouldPin(source))
            return 'Pin to the dock';
        const group = source.app && this.groupWith(source.app.get_id());
        return group ? `Take out of “${group.group.name}”` : null;
    }

    describeCombining(source, icon) {
        const name = source.app.get_name();
        return icon.group ? `Put ${name} in “${icon.group.name}”` : `New folder with ${icon.app.get_name()} and ${name}`;
    }

    _onDragMotion({source, targetActor}) {
        if (this._takes(source) && !this._dragging) {
            this._dragging = true;
            this.autohide.queueCheck();
        }
        if (!this.contains(targetActor) && !this._backdrop?.contains(targetActor))
            this._dragPreview.leave();
        return DND.DragMotionResult.CONTINUE;
    }

    dragEnded() {
        this._dragging = false;
        if (!this._dropId)
            this._dragPreview.end();
        this.autohide.queueCheck();
    }

    _dragOver(source, x, y) {
        if (!this._takes(source))
            return DND.DragMotionResult.NO_DROP;
        this._dragPreview.motion(source, this.vertical ? y : x);
        return this.wouldPin(source) ? DND.DragMotionResult.COPY_DROP : DND.DragMotionResult.MOVE_DROP;
    }

    _drop(source, x, y) {
        if (!this._takes(source))
            return false;
        this._dragOver(source, x, y); // it may have moved since
        const {target} = this._dragPreview;
        const [group, app] = [source.group && source.key, source.app];
        // Defer: changing what is pinned rebuilds the dock, which must not happen mid-drop.
        if (this._dropId)
            GLib.source_remove(this._dropId);
        this._dropId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._dropId = 0;
            const made = target ? this._put(group, app, target) : null;
            this._dragPreview.end({animate: false});
            this.redisplay();
            // A new folder opens for its name.
            const folder = this._groupIcons.get(made);
            if (folder) {
                this._reposition();
                folder.get_allocation_box(); // lays it out, so there is a place for the stack to point at
                folder.toggleStack({naming: true});
            }
            return GLib.SOURCE_REMOVE;
        });
        this.dragEnded();
        return true;
    }

    /** What was dropped goes where the preview showed it. Returns the key of the folder made with it, if one was. */
    _put(group, app, {onto, before}) {
        const entries = this.pinned;
        if (group) {
            this.pinned = Pinned.placeGroup(entries, group, before);
            return null;
        }
        const id = app.get_id();
        if (!onto) {
            this.pinned = Pinned.placeApp(entries, id, before);
            return null;
        }
        const other = this._icons.get(onto)?.app;
        const made = {
            id: GLib.uuid_string_random(),
            name: Pinned.nameFor(...[app, other].map(a => a?.get_app_info()?.get_categories())),
        };
        this.pinned = Pinned.combine(entries, id, onto, made);
        return Pinned.groupKey(made.id);
    }

    // Idempotent: runs from destroy() and again from the 'destroy' signal (or only from the signal at shutdown).
    _stopListening() {
        this.minimizeEffect?.destroy(); // finishes any window still on its way in
        this.minimizeEffect = null;
        if (this._stopped)
            return;
        this._stopped = this._destroyed = true;
        this.autohide?.stop();
        this.previews.destroy();
        this.zoom?.destroy();
        this._dragPreview.end();
        this.fileDrops?.stop();
        this.progress.stop();
        for (const widget of this.widgets)
            widget.stop();
        St.ThemeContext.get_for_stage(global.stage).disconnectObject(this);
        this._taskbar.remove_transition('value');
        if (this._repositionId)
            global.compositor.get_laters().remove(this._repositionId);
        if (this._redisplayId)
            GLib.source_remove(this._redisplayId);
        if (this._dropId)
            GLib.source_remove(this._dropId);
        this._repositionId = this._redisplayId = this._dropId = 0;
        DND.removeDragMonitor(this._dragMonitor);
        this._appSystem.disconnectObject(this);
        this._favorites.disconnectObject(this);
        global.display.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        Main.overview.disconnectObject(this);
        this.settings.disconnectObject(this);
    }

    destroy() {
        this._destroyed = true;
        this.previews.destroy();
        this.dockMenu.destroy();
        this.fileDrops.destroy();
        this.autohide.destroy();
        this._restoreOverviewDash();
        this._stopListening();
        this._strut?.destroy();
        this._strut = null;
        this._backdrop?.disconnectObject(this);
        this._backdrop?.destroy();
        this._backdrop = null;
        // Each with its menu; and the separators, which may not be on the dock.
        for (const child of [...this._icons.values(), ...this._groupIcons.values(), ...this._folderIcons.values(),
            ...this.widgets, this._showApps, this._separator, this._folderSeparator, this._widgetSeparator])
            child.destroy();
        this._widgets.clear();
        this._icons.clear();
        this._folderIcons.clear();
        this._groupIcons.clear();
        super.destroy();
    }
});
