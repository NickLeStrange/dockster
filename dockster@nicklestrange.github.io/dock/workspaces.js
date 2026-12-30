// SPDX-License-Identifier: GPL-2.0-or-later
//
// The workspace switcher: a mark for each workspace, in the look chosen in the settings. A click shows them all, in
// GNOME's overview; scrolling goes to the next, and its menu to any of them. An app dropped on one moves its windows
// there (iconDrops.js).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Ornament} from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_} from '../shared/language.js';
import {LOOKS} from '../shared/looks.js';
import {lookName} from '../shared/ownLooks.js';
import {PLAIN_MOVES} from '../shared/workspaceLooks.js';
import {Face} from './face.js';
import {carry} from './lookPicture.js';
import {SuperSign} from './superSign.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {DockWidget} from './widget.js';
import {sendTo} from './windows.js';

const LOOK = 'workspaces-look';
const CHANGE_MS = 200;
const FADED = 115; // opacity of those that aren't the current one

const DRAWN_ON_SIDE = 0.8; // of an icon's height: a drawn one, on a dock at the side
const POP = 0.7; // what a drawn one grows from as it becomes the current one

/**
 * The plain ones. Sizes are parts of an icon's: [thickness, length, length of the current one], length along the dock;
 * gap: between them.
 */
const PLAIN = {
    dots: {size: [1 / 6, 1 / 6, 1 / 2], gap: 1 / 6, round: true},
    bars: {size: [0.6, 0.1, 0.2], gap: 0.12, round: true},
    numbers: {size: [0.58, 0.58, 0.58], gap: 0.1, text: i => `${i + 1}`},
    names: {size: [0.58, null, null], gap: 0.1, text: i => Meta.prefs_get_workspace_name(i)},
    screens: {size: [0.62, null, null], gap: 0.12, screen: true},
    single: {size: [0.86, 0.86, 0.86], gap: 0, one: true, text: i => `${i + 1}`},
};

export const WorkspacesWidget = GObject.registerClass(
class WorkspacesWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        global.workspace_manager.connectObject(
            'notify::n-workspaces', () => this.refresh(),
            'workspaces-reordered', () => this._sync(),
            'active-workspace-changed', () => this._sync(), this);
        global.display.connectObject('restacked', () => this._queueScreens(), 'grab-op-end',
            () => this._queueScreens(), this);
        this.connect('scroll-event', (_a, event) => Main.wm.handleWorkspaceScroll(event));
        this.refresh();
    }

    makeContent() {
        this._marks = new St.BoxLayout({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        return this._marks;
    }

    get _name() {
        const name = lookName(this.settings, LOOK);
        return this.dock.vertical && name === 'names' ? 'numbers' : name; // no room for words on a side
    }

    get _look() {
        const name = this._name;
        return PLAIN[name] ?? {drawn: name};
    }

    get _active() {
        return global.workspace_manager.get_active_workspace_index();
    }

    get labelText() {
        const count = global.workspace_manager.n_workspaces;
        const name = Meta.prefs_get_workspace_name(this._active);
        return _('{name} of {count}', {name, count});
    }

    refresh() {
        const {vertical, iconSize} = this.dock, look = this._look, scale = scaleFactor();
        const px = part => Math.max(2, Math.round(iconSize * part)) * scale;
        this._marks.orientation = vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        this._marks.set_style(`spacing: ${Math.round(iconSize * (look.gap ?? 0))}px;`);
        this._marks.set_size(vertical ? iconSize * scale : -1, vertical ? -1 : iconSize * scale);
        this._marks.destroy_all_children();
        this._shown = this._active;
        const {superLook} = this;
        if (superLook) {
            this._addSigns(superLook);
            return;
        }
        if (look.drawn) {
            this._addDrawn(look.drawn);
            return;
        }
        const [thick, ...lengths] = look.size;
        this._lengths = lengths.map(length => length && px(length));
        this._thickness = px(thick);
        for (let i = 0; i < (look.one ? 1 : global.workspace_manager.n_workspaces); i++) {
            const mark = new St.Widget({
                style_class: look.text || look.screen ? 'dockster-workspace-tile' : 'dockster-workspace',
                layout_manager: new Clutter.BinLayout(),
                clip_to_allocation: Boolean(look.screen),
                style: `border-radius: ${look.round ? iconSize : Math.round(iconSize * 0.12)}px;`,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                x_expand: vertical,
                y_expand: !vertical,
            });
            if (look.text)
                mark.add_child(this._makeLabel(look, iconSize));
            this._marks.add_child(mark);
            carry(mark, this.clockFor(LOOK), {moves: PLAIN_MOVES[this._name]}, iconSize, {index: i});
        }
        this._sync(false);
    }

    /** One of the drawn looks (shared/workspaceLooks.js). */
    _addDrawn(name) {
        const {vertical, iconSize} = this.dock;
        const size = vertical ? iconSize * DRAWN_ON_SIDE : iconSize;
        const {workspace_manager: manager} = global;
        for (let index = 0; index < manager.n_workspaces; index++) {
            const mark = new Face(size * LOOKS[LOOK].get(name).aspect, size, (cr, w, h, time) =>
                LOOKS[LOOK].draw(cr, w, h, name, {index, count: manager.n_workspaces, current: index === this._active},
                    this.dock.ink, time),
            this.clockFor(LOOK));
            mark.set({
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                x_expand: vertical,
                y_expand: !vertical,
            });
            mark.set_pivot_point(0.5, 0.5);
            this._marks.add_child(mark);
        }
        this.syncLabel();
    }

    /** Those of a super theme (superSign.js). */
    _addSigns(superLook) {
        for (let index = 0; index < global.workspace_manager.n_workspaces; index++)
            this._marks.add_child(new SuperSign(this, this.shownSize, superLook, index));
        this.dock.skin?.refit(this);
        this.syncLabel();
    }

    _syncDrawn() {
        const active = this._active, marks = this._marks.get_children();
        marks.forEach(mark => mark.queue_repaint());
        if (this._shown !== active && marks[active]) {
            marks[active].set_scale(POP, POP);
            marks[active].ease({
                scale_x: 1,
                scale_y: 1,
                duration: CHANGE_MS,
                mode: Clutter.AnimationMode.EASE_OUT_BACK,
            });
        }
        this._shown = active;
        this.syncLabel();
    }

    _makeLabel(look, iconSize) {
        const label = new St.Label({x_expand: true, y_expand: true, x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            style: `font-size: ${Math.round(iconSize * (look.one ? 0.46 : 0.28))}px; ` +
                `font-weight: bold; padding: 0 ${look.size[1] ? 0 : Math.round(iconSize * 0.16)}px;`});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;
        return label;
    }

    _sync(animate = true) {
        const active = this._active, {vertical} = this.dock, look = this._look;
        if (this.superLook) {
            this._marks.get_children().forEach(mark => mark.syncSign());
            this.syncLabel();
            return;
        }
        if (look.drawn) {
            this._syncDrawn();
            return;
        }
        this._marks.get_children().forEach((mark, i) => {
            const current = look.one || i === active;
            if (look.text)
                mark.get_first_child().text = look.text(look.one ? active : i);
            toggleStyleClass(mark, 'dockster-workspace-current', current);
            const size = this._sizeOf(current);
            const opacity = current || look.text || look.screen ? 255 : FADED;
            if (size === null) {
                mark.set({[vertical ? 'width' : 'height']: this._thickness, opacity});
                return;
            }
            const [width, height] = vertical ? [this._thickness, size] : [size, this._thickness];
            mark.ease({
                width,
                height,
                opacity,
                duration: animate ? CHANGE_MS : 0,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
        });
        this._drawScreens();
        this.syncLabel();
    }

    /** How long a mark is, or null: as long as what is in it. */
    _sizeOf(current) {
        if (this._look.screen) {
            const m = this.dock.monitor ?? {width: 16, height: 9};
            // On a side of the screen it is the width there is room for.
            return Math.round(this._thickness * (this.dock.vertical
                ? m.height / m.width
                : Math.min(2.4, m.width / m.height)));
        }
        return this._lengths[current ? 1 : 0];
    }

    // ---- Little screens, with the windows on them ----

    _queueScreens() {
        if (this._screensId || !this._look.screen)
            return;
        this._screensId = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, CHANGE_MS, () => {
            this._screensId = 0;
            this._drawScreens();
            return GLib.SOURCE_REMOVE;
        });
    }

    _drawScreens() {
        const m = this.dock.monitor;
        if (!this._look.screen || !m)
            return;
        const [width, height] = this.dock.vertical
            ? [this._thickness, this._sizeOf()]
            : [this._sizeOf(), this._thickness];
        this._marks.get_children().forEach((mark, i) => {
            mark.destroy_all_children();
            const screen = new St.Widget({layout_manager: new Clutter.FixedLayout(), x_expand: true, y_expand: true});
            mark.add_child(screen);
            const workspace = global.workspace_manager.get_workspace_by_index(i);
            const windows = (workspace?.list_windows() ??
                []).filter(window => !window.skip_taskbar && !window.minimized &&
                window.get_monitor() === this.dock.monitorIndex);
            for (const window of global.display.sort_windows_by_stacking(windows)) {
                const r = window.get_frame_rect();
                screen.add_child(new St.Widget({
                    style_class: 'dockster-workspace-window',
                    x: Math.round((r.x - m.x) / m.width * width),
                    y: Math.round((r.y - m.y) / m.height * height),
                    width: Math.max(2, Math.round(r.width / m.width * width)),
                    height: Math.max(2, Math.round(r.height / m.height * height)),
                }));
            }
        });
    }

    repaint() {
        this.refresh();
    }

    setZoom(scale) {
        this.set_scale(scale, scale);
    }

    getDragActor() {
        const [width, height] = this._marks.get_size();
        return new Clutter.Clone({source: this._marks, width, height});
    }

    getDragActorSource() {
        return this._marks;
    }

    // ---- Going there ----

    /** The workspace nearest to the pointer. */
    get _nearest() {
        const pointer = global.get_pointer(), along = this.dock.vertical ? 1 : 0;
        const distances = this._marks.get_children().map(mark => {
            const at = mark.get_transformed_position()[along];
            const length = mark.get_transformed_size()[along];
            return Math.abs(at + length / 2 - pointer[along]);
        });
        return distances.indexOf(Math.min(...distances));
    }

    /** The overview, or back from it. */
    activate() {
        Main.overview.toggle();
    }

    _goTo(index) {
        global.workspace_manager.get_workspace_by_index(index)?.activate(global.get_current_time());
    }

    /** With only the current one showing, an app dropped on it goes to the next. */
    get _dropIndex() {
        if (!this._look.one)
            return this._nearest;
        const active = this._active;
        return active + 1 < global.workspace_manager.n_workspaces ? active + 1 : Math.max(0, active - 1);
    }

    describeApp(app) {
        if (!app || !this.dock.windowsFor(app).length)
            return null;
        this._dropTo = this._dropIndex;
        return _('Move {name} to {place}', {name: app.get_name(), place: Meta.prefs_get_workspace_name(this._dropTo)});
    }

    dropApp(app) {
        sendTo(this.dock.windowsFor(app), this._dropTo);
    }

    addMenuItems(menu) {
        for (let i = 0; i < global.workspace_manager.n_workspaces; i++) {
            const item = menu.addAction(Meta.prefs_get_workspace_name(i), () => this._goTo(i));
            item.setOrnament(i === this._active ? Ornament.DOT : Ornament.NONE);
        }
    }

    stop() {
        global.workspace_manager.disconnectObject(this);
        global.display.disconnectObject(this);
        if (this._screensId) {
            GLib.Source.remove(this._screensId);
            this._screensId = 0;
        }
    }
});
