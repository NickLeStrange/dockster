// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock itself: a strip of app icons on one screen edge of the primary monitor, shown on the desktop and in
// the Activities overview (where it stands in for GNOME's own dash).
//
// Right-click an empty part of it for its own menu (menu.js, DockMenu).
//
// Contents: pinned apps (GNOME favourites, shared with the app grid), then running apps that aren't pinned, then
// the "Show Apps" button. Drag an app from the app grid onto the dock to pin it; drag pinned icons to reorder.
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
import {DockFolderIcon} from './folders.js';
import {AutoHide} from './autohide.js';
import {DockBackdrop} from './backdrop.js';
import {DockMenu} from './menu.js';
import {MinimizeEffects} from './minimize.js';
import {PreviewController} from './previews.js';
import {DockSeparator} from './separator.js';
import {IconZoom} from './zoom.js';
import {zoomPivot} from './iconImage.js';

const GAP = 6; // px between a floating dock and its screen edge (none as a taskbar, or with `floating` off)
const PADDING = 6; // px between the dock's edge and what is on it (as in stylesheet.css)
const ITEM_RADIUS = 12; // px, the corners of what is on it (the same)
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
        this._delegate = this; // drop target for DND
        this.extension = extension;
        this.settings = extension.getSettings();
        this.menuManager = new PopupMenu.PopupMenuManager(this);
        this.previews = new PreviewController(this);
        this._appSystem = Shell.AppSystem.get_default();
        this._favorites = AppFavorites.getAppFavorites();
        this._icons = new Map(); // app id -> DockAppIcon
        this._folderIcons = new Map(); // folder URI -> DockFolderIcon

        this._showApps = new ShowAppsButton(this);
        // Taskbar: spacers either side keep the icons centred when the dock is stretched.
        this._spacers = [0, 1].map(() => new St.Widget({x_expand: true, y_expand: true, visible: false}));
        this._radius = 0; // px, of a dock's corners
        this._cornerRadius = 0; // the same at the moment: a taskbar has none
        this._spread = [0, 0];
        this._taskbarWanted = false;
        this._taskbar = new St.Adjustment({actor: this, lower: 0, upper: 1, value: 0});
        this._taskbar.connect('notify::value', () => this._reposition());

        this._separator = new DockSeparator(); // before the running apps
        this._folderSeparator = new DockSeparator();

        this._applyPosition();
        // Space for windows is reserved by a separate strut actor (see _syncStrut), not by the dock itself.
        Main.layoutManager.addChrome(this, {trackFullscreen: true});

        this._makeBackdrop();

        this.zoom = new IconZoom(this);
        this._syncZoomSetting();
        this.autohide = new AutoHide(this);
        this.minimizeEffect = new MinimizeEffects(this);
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
            'hidden', () => this._syncOverviewDash(), this);
        DND.addDragMonitor(this._dragMonitor = {dragMotion: this._onDragMotion.bind(this)});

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

    iconFor(appId) {
        return this._icons.get(appId) ?? null;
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
        this._backdrop?.setLook(this.blurred ? 0 : this.backgroundOpacity, this._cornerRadius, this.stuckEdge);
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
            key === 'separators') {
            this.redisplay();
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
        } else if (key === 'transparent' || key === 'transparency') {
            this._syncLook();
        } else if (key === 'blur-my-shell') {
            this._makeBackdrop();
            this._reposition();
        }
    }

    _resizeIcons() {
        for (const icon of [...this._icons.values(), ...this._folderIcons.values(), this._showApps])
            icon.setIconSize(this.iconSize);
        this._queueReposition();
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
        this._queueReposition();
    }

    _syncSeparators() {
        for (const separator of [this._separator, this._folderSeparator])
            separator.setLook(this.settings.get_string('separator-style'), this.vertical);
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

    redisplay() {
        const {favorites, running} = this._wantedApps();
        const wanted = [...favorites, ...running];
        const wantedById = new Map(wanted.map(a => [a.get_id(), a]));

        for (const [id, icon] of this._icons) {
            const app = wantedById.get(id);
            if (!app) {
                this._icons.delete(id);
                icon.destroy();
            } else if (app !== icon.app) {
                // The same id on a new object: GNOME does that with windows that have no launcher ("window:1"), and the
                // old object has no windows any more.
                icon.setApp(app);
            }
        }
        // Pinned folders, as the settings list them (once each).
        const folders = [...new Set(this.settings.get_strv('folders'))];
        for (const [uri, icon] of this._folderIcons) {
            if (!folders.includes(uri)) {
                this._folderIcons.delete(uri);
                icon.destroy();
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
        // Wanted children in order: favourites, separator, running, separator, folders, show-apps (or that first).
        const iconFor = app => {
            let icon = this._icons.get(app.get_id());
            if (!icon) {
                icon = new DockAppIcon(this, app);
                this._icons.set(app.get_id(), icon);
            }
            return icon;
        };
        const separators = this.settings.get_boolean('separators');
        const showAppsFirst = this.settings.get_boolean('show-apps-first');
        const children = [this._spacers[0], ...(showAppsFirst ? [this._showApps] : []), ...favorites.map(iconFor), ...(separators && running.length ? [this._separator] : []),
            ...running.map(iconFor), ...(separators && folders.length ? [this._folderSeparator] : []), ...folders.map(folderIcon),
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
        if (this.zoom.strength > 0)
            this.zoom.wake();
        else
            this.zoom.reset();
        this._syncFocus();
        this._queueReposition();
    }

    _syncFocus() {
        for (const icon of this._icons.values())
            icon.sync();
        this.autohide?.queueCheck();
    }

    /** An app's windows that belong in the dock (no skip-taskbar windows), most recently used first. */
    windowsFor(app) {
        return app.get_windows().filter(w => !w.skip_taskbar);
    }

    /** Keep the dock up while a menu, a folder's stack, a preview or a drag is in use. */
    get busy() {
        return Boolean(this.menuManager.activeMenu) || this.previews.isOpen || this._dragging;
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

    // ---- Drag and drop: pin from the app grid, reorder pinned icons ----

    _onDragMotion(dragEvent) {
        const app = dragEvent.source?.app;
        if (app && !this._dragging) {
            this._dragging = true;
            this.autohide.queueCheck();
        }
        return DND.DragMotionResult.CONTINUE;
    }

    dragEnded() {
        this._dragging = false;
        this.autohide.queueCheck();
    }

    /** Favourites index for a drop at stage point (x, y). */
    _dropIndex(x, y) {
        const favCount = this._favorites.getFavorites().length;
        const icons = this.get_children().filter(c => c instanceof DockAppIcon).slice(0, favCount);
        for (let i = 0; i < icons.length; i++) {
            const [ix, iy] = icons[i].get_transformed_position();
            const [w, h] = icons[i].get_transformed_size();
            const mid = this.vertical ? iy + h / 2 : ix + w / 2;
            if ((this.vertical ? y : x) < mid)
                return i;
        }
        return icons.length;
    }

    handleDragOver(source, _actor, _x, _y, _time) {
        if (!source?.app || source.app.is_window_backed?.())
            return DND.DragMotionResult.NO_DROP;
        return this._favorites.isFavorite(source.app.get_id())
            ? DND.DragMotionResult.MOVE_DROP : DND.DragMotionResult.COPY_DROP;
    }

    acceptDrop(source, _actor, _x, _y, _time) {
        const app = source?.app;
        if (!app || app.is_window_backed?.())
            return false;
        const [x, y] = global.get_pointer();
        const id = app.get_id();
        let pos = this._dropIndex(x, y);
        const favIds = this._favorites.getFavorites().map(a => a.get_id());
        const current = favIds.indexOf(id);
        // Defer: changing favourites rebuilds the dock, which must not happen mid-drop.
        if (this._dropId)
            GLib.source_remove(this._dropId);
        this._dropId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._dropId = 0;
            if (current === -1) {
                this._favorites.addFavoriteAtPos(id, pos);
            } else {
                if (pos > current)
                    pos -= 1;
                if (pos !== current)
                    this._favorites.moveFavoriteToPos(id, pos);
            }
            return GLib.SOURCE_REMOVE;
        });
        this.dragEnded();
        return true;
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
        this.autohide.destroy();
        this._restoreOverviewDash();
        this._stopListening();
        this._strut?.destroy();
        this._strut = null;
        this._backdrop?.disconnectObject(this);
        this._backdrop?.destroy();
        this._backdrop = null;
        // Each with its menu; and the separators, which may not be on the dock.
        for (const child of [...this._icons.values(), ...this._folderIcons.values(), this._showApps, this._separator,
            this._folderSeparator])
            child.destroy();
        this._icons.clear();
        this._folderIcons.clear();
        super.destroy();
    }
});
