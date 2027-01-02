// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where the dock is, and its size: a dock at its edge, or off it (freeDock.js), or a taskbar.
//
// The user can have it as a taskbar for good (setting `taskbar`): along its whole edge, with what is on it in three
// areas (shared/layout.js) that the spacers keep apart. The middle one is in the middle of the screen whatever is
// beside it.
//
// Else it becomes one for a time: while a window on the display's current workspace is maximised, the dock stretches
// from edge to edge of its side, flush with it and with square corners, icons centred (a setting turns this off); it
// goes back when no such window is left and in the overview. The change is animated (taskbarProgress 0 = dock, 1 =
// taskbar).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {alignedAt} from '../shared/dockPlace.js';
import {scaleFactor} from './util.js';

export const GAP = 6; // px between a floating dock and its screen edge (none as a taskbar, or with `floating` off)
const USUAL = 6; // px between the dock's edge and what is on it, if the user has it no other way
const SKINNY = 1; // px, the same across a skinny one
const ITEM_RADIUS = 12; // px, the corners of what is on it (as in stylesheet.css)
const TASKBAR_MS = 250;
const PANEL_MS = 200; // as the top bar comes and goes (topBar.js)

export class Placement {
    constructor(dock) {
        this._dock = dock;
        // Between the three areas. On a dock everything is in the middle one: they keep it centred when stretched.
        this.spacers = [0, 1].map(() => new St.Widget({x_expand: true, y_expand: true, visible: false}));
        this.cornerRadius = 0; // px, at the moment: a taskbar has none
        this._ownRadius = 0; // of the dock
        this.insets = [0, 0]; // px at its left and right end where nothing goes: a super theme has something there
        this._weight = 0; // px the spacers have of their own (_balance)
        this._strut = new St.Widget({name: 'docksterStrut', reactive: false});
        this._reserving = false; // the strut keeps room (syncStrut)
        Main.uiGroup.insert_child_at_index(this._strut, 0);
        this._taskbarWanted = false;
        this._taskbar = new St.Adjustment({actor: dock, lower: 0, upper: 1, value: 0});
        this._taskbar.connect('notify::value', () => this.update());
        this._panel = new St.Adjustment({actor: dock, lower: 0, upper: 1000, value: this._panelHeight});
        this._panel.connect('notify::value', () => this.update());
        dock.connectObject('notify::allocation', () => this.queueUpdate(), this);
        Main.layoutManager.panelBox.connectObject('notify::visible', () => this.syncPanel(), 'notify::height',
            () => this._queuePanel(), this);
    }

    /** Its height changes in the middle of a layout: what goes by that has to wait until that is done. */
    _queuePanel() {
        this._panelId ??= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._panelId = null;
            this.syncPanel();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** What GNOME's top bar takes of this display at the moment, px. */
    get _panelHeight() {
        const {panelBox, primaryIndex} = Main.layoutManager, {docks, monitorIndex} = this._dock;
        return monitorIndex === primaryIndex && panelBox.visible && (docks.topBar?.shown ?? true) ? panelBox.height : 0;
    }

    /** The top bar has come or gone: what is right below it moves along. */
    syncPanel() {
        const height = this._panelHeight;
        if (this._panel.value === height && !this._panel.get_transition('value'))
            return;
        this._panel.remove_transition('value');
        if (this._dock.position === 'bottom' || !this._dock.mapped)
            this._panel.value = height;
        else
            this._panel.ease(height, {
                duration: PANEL_MS,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
                onStopped: () => this.update({settled: true}),
            });
    }

    /** Where a dock at the top has its edge: below GNOME's top bar, if that is there. px of the screen */
    get topEdge() {
        return (this._dock.monitor?.y ?? 0) + Math.round(this._panel.value);
    }

    /** px between the dock and its screen edge */
    get gap() {
        return this._dock.settings.get_boolean('floating') && !this._dock.skin?.on ? GAP : 0;
    }

    /**
     * The screen edge the dock sits against, its corners there square ('bottom', 'top', 'left', 'right'), or null:
     * floating.
     */
    get stuckEdge() {
        return this.gap || this._dock.free.on ? null : this._dock.position;
    }

    /**
     * The sides its border is on: not the one at the screen's edge; along the whole edge, only the one towards the
     * windows.
     */
    get borderSides() {
        const {position} = this._dock;
        const across = {bottom: 'top', top: 'bottom', left: 'right', right: 'left'}[position];
        return this._taskbar.value === 1
            ? [across]
            : ['top', 'right', 'bottom', 'left'].filter(side => side !== this.stuckEdge);
    }

    /** 0 = dock, 1 = taskbar; in between while it changes. */
    get taskbarProgress() {
        return this._taskbar.value;
    }

    get isTaskbar() {
        return this._taskbarWanted;
    }

    /** It is a taskbar for good, with three areas. */
    get hasAreas() {
        return this._dock.settings.get_boolean('taskbar');
    }

    /** It is a dock along an edge, which can stretch. */
    get usualIsDock() {
        return !this.hasAreas && !this._dock.free.on;
    }

    /** What shows in the three areas; on a dock all of it is in the middle one. */
    get areas() {
        const children = this._dock.get_children().filter(child => child.visible || this.spacers.includes(child));
        const [a, b] = this.spacers.map(spacer => children.indexOf(spacer));
        return [children.slice(0, a), children.slice(a + 1, b), children.slice(b + 1)];
    }

    /** Become the taskbar, or the dock again, as the windows ask (called on every auto-hide check). */
    syncTaskbar() {
        const want = this._wantsTaskbar();
        if (want === this._taskbarWanted)
            return;
        const mode = Clutter.AnimationMode.EASE_OUT_QUAD, {skin} = this._dock;
        if (skin?.on) {
            this.slide(TASKBAR_MS, mode, () => {
                this._taskbarWanted = want;
                skin.setWide(want, TASKBAR_MS);
                this._taskbar.remove_transition('value');
                this._taskbar.value = want ? 1 : 0;
            });
            return;
        }
        this._taskbarWanted = want;
        this._taskbar.ease(want ? 1 : 0, {
            duration: TASKBAR_MS,
            mode,
            onStopped: () => this.update({settled: true}),
        });
        this.syncStrut(); // now: a window that is being maximised gets its size once
    }

    /**
     * It always is one; or stretching is on, and a window on the display's current workspace is maximised (not in the
     * overview).
     */
    _wantsTaskbar() {
        if (this.hasAreas)
            return true;
        const {skin} = this._dock;
        if (this._dock.free.on || skin?.on && !skin.canStretch || !this._dock.settings.get_boolean('stretch') ||
            Main.overview.visible ||
            Main.overview.animationInProgress)
            return false;
        const index = this._dock.monitorIndex;
        return global.workspace_manager.get_active_workspace().list_windows().some(window =>
            window.get_window_type() === Meta.WindowType.NORMAL && !window.minimized &&
                window.showing_on_its_workspace() &&
            window.get_monitor() === index && window.is_maximized());
    }

    /**
     * How round the corners are: the setting is in percent of the roundest the dock can be, its ends half circles.
     * Corners rounder than those of the icons' own boxes would cut into the room around the first and last of them,
     * so these move in, by just enough to keep the padding: with the centre of their corner straight below the centre
     * of the dock's, no point of the one is nearer to the other than that.
     */
    _syncCorners() {
        const dock = this._dock;
        this.insets = dock.skin?.on ? dock.skin.insets : [0, 0];
        if (dock.skin?.on) {
            const {padding, spacing} = dock.skin.room;
            dock.set_style(`padding: ${padding.map(px => `${px}px`).join(' ')}; spacing: ${spacing}px;`);
            return;
        }
        const [width, height] = this.naturalSize();
        const thickness = (dock.vertical ? width : height) / scaleFactor();
        this._ownRadius = Math.floor(thickness / 2 * dock.settings.get_int('corner-roundness') / 100);
        const more = this.hasAreas ? 0 : Math.max(0, this._ownRadius - ITEM_RADIUS - USUAL);
        const sides = ['top', 'right', 'bottom', 'left'].map((side, i) => {
            const own = dock.settings.get_int(`padding-${side}`), isEnd = i % 2 === (dock.vertical ? 0 : 1);
            return isEnd ? own + more : dock.skinny ? SKINNY : own;
        });
        dock.set_style(`padding: ${sides.map(px => `${px}px`).join(' ')}; spacing: ${dock.spacing.between}px;`);
    }

    /**
     * change(): a dock with a super theme becomes a taskbar, or its ends leave its things more room now, or less
     * (superSkin.js). All is laid out once, and then glides there from where it was: laid out anew for each frame,
     * windows that move meanwhile would stutter.
     */
    slide(duration, mode, change = () => {}) {
        const {_dock: dock} = this, placeOf = item => dock.x + item.get_allocation_box().x1;
        const canMove = dock.mapped && !dock.dragging && !dock.zoom.strength;
        const from = new Map(canMove ? dock.zoomItems.map(item => [item, placeOf(item) + item.translation_x]) : []);
        change();
        this.update();
        dock.queue_relayout();
        dock.get_allocation_box(); // now, or its things would still say where they were
        for (const item of dock.zoomItems.filter(one => from.has(one))) {
            item.remove_transition('translation_x');
            item.translation_x = from.get(item) - placeOf(item);
            item.ease({translation_x: 0, duration, mode});
        }
    }

    /** The dock's own size (its contents), whatever size it has been given as a taskbar. */
    naturalSize() {
        const dock = this._dock, node = dock.get_theme_node();
        const [, contentWidth] = dock.layout_manager.get_preferred_width(dock, -1);
        const [, width] = node.adjust_preferred_width(0, contentWidth);
        const [, contentHeight] = dock.layout_manager.get_preferred_height(dock, node.adjust_for_width(width));
        const [, height] = node.adjust_preferred_height(0, contentHeight);
        // (not what only keeps the middle in the middle)
        const [across, along] = dock.vertical ? [0, this._weight] : [this._weight, 0];
        const [before, after] = this.insets;
        return [Math.ceil(width) - across + before + after, Math.ceil(height) - along];
    }

    /**
     * The area with less in it gets a wider space beside it, as far as there is room: so the middle one is in the
     * middle.
     */
    _balance(room) {
        const dock = this._dock;
        const along = dock.vertical ? 'height' : 'width';
        const across = dock.vertical ? 'width' : 'height';
        const spacing = dock.get_theme_node().get_length('spacing');
        const lengthOf = item => (dock.vertical
            ? item.get_preferred_height(-1)
            : item.get_preferred_width(-1))[1] + spacing;
        const [left, , right] = this.areas.map(items => items.reduce((sum, item) => sum + lengthOf(item), 0));
        const free = Math.max(0, room - this.naturalSize()[dock.vertical ? 1 : 0]);
        const weights = [right - left, left - right].map(more => Math.round(Math.max(0, Math.min(more, free))));
        this._weight = weights[0] + weights[1];
        this.spacers.forEach((spacer, i) => {
            spacer[along] = weights[i];
            spacer[across] = 0;
        });
    }

    /** px that the spacers make a dock longer, for as long as it is stretched or changing */
    get spacersTake() {
        const isThere = !this.hasAreas && this.spacers[0].visible && this._dock.get_stage();
        return isThere ? this.spacers.length * this._dock.get_theme_node().get_length('spacing') : 0;
    }

    /** Where it will be once it has changed into what it is to be, for those who go ahead of it (superSkin.js). */
    get settledRect() {
        return this._rectAt(this._taskbarWanted ? 1 : 0, this.spacersTake);
    }

    /**
     * Where the dock is at taskbar progress p (0 = dock, `gap` off its edge; 1 = taskbar, edge to edge). less: px that
     * it will be shorter
     */
    _rectAt(p, less = 0) {
        const m = this._dock.monitor;
        if (!m)
            return null;
        const [naturalWidth, naturalHeight] = this.naturalSize();
        const width = Math.min(naturalWidth - less, m.width), height = Math.min(naturalHeight, m.height);
        const top = this.topEdge - m.y; // (a taskbar on a side runs below the top bar too)
        const alignment = this._dock.settings.get_string('dock-alignment');
        const across = m.x + alignedAt(alignment, m.width - width, this.gap);
        const down = Math.min(m.y + alignedAt(alignment, m.height - height, this.gap) +
            (alignment === 'start' ? top : 0), m.y + m.height - height);
        let dock, bar;
        switch (this._dock.position) {
        case 'left':
            dock = {x: m.x + this.gap, y: down, width, height};
            bar = {x: m.x, y: m.y + top, width, height: m.height - top};
            break;
        case 'right':
            dock = {x: m.x + m.width - width - this.gap, y: down, width, height};
            bar = {x: m.x + m.width - width, y: m.y + top, width, height: m.height - top};
            break;
        case 'top':
            dock = {x: across, y: m.y + top + this.gap, width, height};
            bar = {x: m.x, y: m.y + top, width: m.width, height};
            break;
        default:
            dock = {x: across, y: m.y + m.height - height - this.gap, width, height};
            bar = {x: m.x, y: m.y + m.height - height, width: m.width, height};
        }
        if (this._dock.free.on)
            return this._dock.free.rect(dock);
        const mix = key => Math.round(dock[key] + (bar[key] - dock[key]) * p);
        return {x: mix('x'), y: mix('y'), width: mix('width'), height: mix('height')};
    }

    /** The rectangle the dock covers when fully shown, as a dock or taskbar. */
    shownRect() {
        return this._rectAt(this._taskbarWanted ? 1 : 0);
    }

    /** How much of the screen's edge it takes as a dock, with the gap; a free one is at its edge in the overview. */
    get dockHeight() {
        const rect = this._rectAt(this.hasAreas ? 1 : 0);
        return rect ? rect.height + (this.hasAreas ? 0 : this.gap) : -1;
    }

    queueUpdate() {
        this._updateId ??= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._updateId = null;
            this.update();
            return GLib.SOURCE_REMOVE;
        });
    }

    update({settled = false} = {}) {
        const dock = this._dock;
        this._syncCorners();
        dock.fit.sync();
        const p = this._taskbar.value, rect = this._rectAt(p);
        if (!rect)
            return;
        for (const spacer of this.spacers)
            spacer.visible = p > 0 || this.hasAreas;
        this._balance(dock.vertical ? rect.height : rect.width);
        dock.set_position(rect.x, rect.y);
        if (p > 0)
            dock.set_size(rect.width, rect.height);
        else
            dock.set_size(-1, -1); // its own size
        // (a super theme's bar is there at once)
        dock.look.backdrop.setRect(dock.skin?.on ? dock.skin.glassIn(this.settledRect ?? rect) : rect);
        dock.skin?.place();
        const radius = this._ownRadius * (1 - p);
        if (radius !== this.cornerRadius) {
            this.cornerRadius = radius;
            dock.look.sync();
        }
        dock.keepMenuPlace();
        dock.zoom.wake(); // the icons may have moved under the pointer
        // Space for windows and the edge barrier follow the settled dock, not every step of the change.
        if (settled || p === 0 || p === 1) {
            this.syncStrut();
            dock.autohide.onGeometryChanged();
            dock.docks.overviewDash?.sync();
        }
    }

    /** Whether windows leave room for it now. */
    get reserves() {
        return this._reserving;
    }

    // With auto-hide off ("Never") windows must stay clear of the dock. GNOME only reserves space (a strut) for chrome
    // that touches the screen edge, and the dock floats above it, so an invisible actor covers the dock plus the gap to
    // the edge and reserves the space instead.
    syncStrut() {
        const dock = this._dock, m = dock.monitor;
        const wanted = Boolean(m && dock.width && dock.height) && dock.settings.get_string('hide-mode') === 'fixed' &&
            !dock.autohide.away &&
            !dock.free.on;
        if (wanted !== this._reserving) {
            this._reserving = wanted;
            if (wanted)
                Main.layoutManager.trackChrome(this._strut, {affectsStruts: true, trackFullscreen: true});
            else
                Main.layoutManager.untrackChrome(this._strut);
        }
        if (!wanted)
            return;
        // Where the dock sits when shown (its allocation, without auto-hide's slide), out to the screen edge.
        // GNOME would take one that reaches a side of the screen too for that side's: it stays 1 px off.
        // (while it changes: where it is going)
        const isChanging = this._taskbar.value !== (this._taskbarWanted ? 1 : 0);
        const at = isChanging && this.shownRect() || dock;
        const [x1, y1, x2, y2] = [at.x, at.y, at.x + at.width, at.y + at.height].map(Math.round);
        const off = dock.vertical || this._taskbarWanted ? 0 : 1;
        const x = Math.max(x1, m.x + off);
        const y = y1;
        const width = Math.min(x2, m.x + m.width - off) - x, height = y2 - y1;
        this._strut.set({
            left: {x: m.x, y, width: x + width - m.x, height},
            right: {x, y, width: m.x + m.width - x, height},
            bottom: {x, y, width, height: m.y + m.height - y},
            top: {x, y: m.y, width, height: y + height - m.y},
        }[dock.position]);
    }

    /** Stop what is going on, without touching the dock: GNOME may be destroying it. */
    stop() {
        this._taskbar.remove_transition('value');
        this._panel.remove_transition('value');
        Main.layoutManager.panelBox.disconnectObject(this);
        if (this._panelId)
            global.compositor.get_laters().remove(this._panelId);
        this._panelId = null;
        if (this._updateId) {
            global.compositor.get_laters().remove(this._updateId);
            this._updateId = null;
        }
    }

    destroy() {
        this.stop();
        this._dock.disconnectObject(this);
        this._strut.destroy(); // the layout manager stops tracking it with it
    }
}
