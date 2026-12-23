// SPDX-License-Identifier: GPL-2.0-or-later
//
// The workspace switcher: a dot for each workspace and a longer one for the current, as in GNOME's own top bar. Click a
// dot to go there, or scroll.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Ornament} from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {DockWidget} from './widget.js';

const DOT = 1 / 6; // of an icon's size
const LONG = 3; // dots
const CHANGE_MS = 200;

export const WorkspacesWidget = GObject.registerClass(
class WorkspacesWidget extends DockWidget {
    _init(dock, key) {
        super._init(dock, key);
        this._dots = new St.BoxLayout({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this._image.destroy();
        this._image = null;
        this.set_child(this._dots);
        global.workspace_manager.connectObject(
            'notify::n-workspaces', () => this.refresh(),
            'workspaces-reordered', () => this._sync(),
            'active-workspace-changed', () => this._sync(), this);
        this.connect('scroll-event', (_a, event) => Main.wm.handleWorkspaceScroll(event));
        this.refresh();
    }

    get _active() {
        return global.workspace_manager.get_active_workspace_index();
    }

    get labelText() {
        const count = global.workspace_manager.n_workspaces, name = Meta.prefs_get_workspace_name(this._active);
        return `${name} of ${count}`;
    }

    refresh() {
        const {vertical, iconSize} = this.dock;
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._size = Math.round(iconSize * DOT) * scale;
        this._dots.orientation = vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        this._dots.set_style(`spacing: ${Math.round(iconSize * DOT)}px;`);
        this._dots.set_size(vertical ? iconSize * scale : -1, vertical ? -1 : iconSize * scale);
        this._dots.destroy_all_children();
        for (let i = 0; i < global.workspace_manager.n_workspaces; i++) {
            this._dots.add_child(new St.Widget({style_class: 'dockster-workspace', style: `border-radius: ${iconSize}px;`,
                x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
                x_expand: vertical, y_expand: !vertical}));
        }
        this._sync(false);
    }

    _sync(animate = true) {
        const active = this._active;
        this._dots.get_children().forEach((dot, i) => {
            const length = i === active ? this._size * LONG : this._size;
            dot.ease({
                width: this.dock.vertical ? this._size : length,
                height: this.dock.vertical ? length : this._size,
                opacity: i === active ? 255 : 115,
                duration: animate ? CHANGE_MS : 0,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
        });
        this.syncLabel();
    }

    repaint() {
        this.refresh();
    }

    setZoom(scale) {
        this.set_scale(scale, scale);
    }

    get menuSource() {
        return this._dots;
    }

    /** To the dot nearest to the pointer. */
    activate() {
        const pointer = global.get_pointer(), along = this.dock.vertical ? 1 : 0;
        const distances = this._dots.get_children().map(dot => {
            const at = dot.get_transformed_position()[along], length = dot.get_transformed_size()[along];
            return Math.abs(at + length / 2 - pointer[along]);
        });
        this._goTo(distances.indexOf(Math.min(...distances)));
    }

    _goTo(index) {
        global.workspace_manager.get_workspace_by_index(index)?.activate(global.get_current_time());
    }

    addMenuItems(menu) {
        for (let i = 0; i < global.workspace_manager.n_workspaces; i++) {
            const item = menu.addAction(Meta.prefs_get_workspace_name(i), () => this._goTo(i));
            item.setOrnament(i === this._active ? Ornament.DOT : Ornament.NONE);
        }
    }

    stop() {
        super.stop();
        global.workspace_manager.disconnectObject(this);
    }
});
