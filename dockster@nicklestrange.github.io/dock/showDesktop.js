// SPDX-License-Identifier: GPL-2.0-or-later
//
// The thin button at the end of the taskbar: a click shows all open windows in the overview or, if the user wants that
// instead, puts all windows of the workspace away, and another one brings them back. It fills the corner of the screen,
// so throwing the pointer there is enough. In a super theme it is as large as all else, with a sign of the theme's.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {SHOW_DESKTOP} from '../shared/layout.js';
import {DockItem} from './item.js';
import {addPlaces, addRemoval} from './places.js';
import {DockPopup} from './popup.js';
import {SuperSign} from './superSign.js';
import {scaleFactor, toggleStyleClass} from './util.js';

const WIDTH = 6; // px, without the room around it
const TYPES = [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG, Meta.WindowType.MODAL_DIALOG, Meta.WindowType.UTILITY];

/** The windows that are put away, for all docks together. */
export class ClearDesktop {
    constructor() {
        this._kept = new Map(); // workspace's index -> windows, the lowest first
    }

    get _open() {
        return global.workspace_manager.get_active_workspace().list_windows().filter(window =>
            !window.minimized && !window.skip_taskbar && TYPES.includes(window.get_window_type()) &&
                window.can_minimize());
    }

    /** Those a click would bring back. */
    get _away() {
        const workspace = global.workspace_manager.get_active_workspace();
        return (this._kept.get(workspace.index()) ??
            []).filter(window => window.minimized && window.located_on_workspace(workspace));
    }

    get isClear() {
        return !this._open.length && this._away.length > 0;
    }

    toggle() {
        Main.overview.hide();
        const open = this._open, index = global.workspace_manager.get_active_workspace_index();
        if (!open.length) {
            const windows = this._away;
            this._forget(index);
            windows.forEach(window => window.unminimize());
            if (windows.length)
                Main.activateWindow(windows.at(-1));
            return;
        }
        this._forget(index);
        const windows = global.display.sort_windows_by_stacking(open);
        this._kept.set(index, windows);
        for (const window of windows) {
            window.connectObject('unmanaged',
                () => this._kept.forEach((list, i) => this._kept.set(i, list.filter(w => w !== window))), this);
            window.minimize();
        }
    }

    _forget(index) {
        this._kept.get(index)?.forEach(window => window.disconnectObject(this));
        this._kept.delete(index);
    }

    stop() {
        [...this._kept.keys()].forEach(index => this._forget(index));
    }
}

export const ShowDesktopButton = GObject.registerClass(
class ShowDesktopButton extends DockItem {
    constructor(dock) {
        super(dock, {name: _('Show desktop button')});
        this.key = SHOW_DESKTOP;
        this.connect('destroy', () => (this._isGone = true));
        this.connect('parent-set', () => this._isGone || this.refresh());
        this.refresh();
    }

    get isLauncher() {
        return false;
    }

    get _opensOverview() {
        return this.dock.settings.get_string('show-desktop-opens') === 'overview';
    }

    get placeKey() {
        return SHOW_DESKTOP;
    }

    get labelText() {
        if (this._opensOverview)
            return Main.overview.visible ? _('Back to your windows') : _('Show all open windows');
        return this.dock.docks.clearDesktop.isClear ? _('Bring your windows back') : _('Show desktop');
    }

    /** It is dressed in a super theme. (Only on the dock: nobody would destroy that sign if it isn't there.) */
    get _isWorn() {
        return Boolean(this.dock.skin?.on && this.get_parent());
    }

    /** Its super theme has a strip for it, as high as the bar. */
    get _isStrip() {
        return this._isWorn && this.dock.skin.isStrip(this);
    }

    makePicture(size) {
        const px = size * scaleFactor();
        if (!this._isWorn)
            return new St.Widget({width: size, height: size});
        const {theme, pictures} = this.dock.skin, element = theme.widget(SHOW_DESKTOP);
        if (!element) // the theme has no signs
            return new St.Icon({icon_name: 'user-desktop-symbolic', icon_size: size, width: px, height: px});
        const {width, height} = theme.sizeOf(element);
        return new SuperSign(this, size, {theme, pictures, element, aspect: width / height});
    }

    refresh() {
        const {dock: {vertical, skin, iconZoomMax}, _isWorn: isWorn} = this;
        toggleStyleClass(this, 'dockster-show-desktop', !isWorn);
        toggleStyleClass(this, 'dockster-lying', vertical);
        this.frame.marks.hide();
        if (isWorn) {
            this.setZoom(1);
            this.image.setSize(skin.widgetSize, iconZoomMax, this._aspect);
            skin.refit(this);
            return;
        }
        this.image.setSize(1, 1);
        this.image.set_size(...vertical ? [1, WIDTH] : [WIDTH, 1]);
    }

    get _aspect() {
        const {theme} = this.dock.skin, element = theme.widget(SHOW_DESKTOP);
        const {width, height} = element ? theme.sizeOf(element) : {width: 1, height: 1};
        return width / height;
    }

    setIconSize() {
        this.refresh();
    }

    sync() {}

    /** A thin one doesn't grow under the pointer: there is nothing to see closer. */
    setZoom(scale) {
        super.setZoom(this._isWorn && !this._isStrip ? scale : 1);
    }

    /** Over the room around it, to the edge of the screen, and into the corner if it is at an end. */
    vfunc_allocate(box) {
        const {dock} = this;
        if (this._isWorn && !this._isStrip) {
            super.vfunc_allocate(box);
            return;
        }
        const items = dock.zoomItems;
        const pad = side => dock.get_theme_node().get_padding(side);
        const [first, last] = [items[0] === this, items.at(-1) === this], {vertical} = dock;
        if (this._isWorn) {
            this._allocateStrip(box, first, last, pad);
            return;
        }
        if (!vertical || first)
            box.y1 -= pad(St.Side.TOP);
        if (!vertical || last)
            box.y2 += pad(St.Side.BOTTOM);
        if (vertical || first)
            box.x1 -= pad(St.Side.LEFT);
        if (vertical || last)
            box.x2 += pad(St.Side.RIGHT);
        super.vfunc_allocate(box);
    }

    /** Into the corner, if nothing of the theme stands there. A click counts on all of the bar's height. */
    _allocateStrip(box, first, last, pad) {
        const [left, right] = this.dock.skin.insets, {x1, y1, x2, y2} = box;
        const by = last && !right ? pad(St.Side.RIGHT) : first && !left ? -pad(St.Side.LEFT) : 0;
        super.vfunc_allocate(new Clutter.ActorBox({x1: x1 + by, y1, x2: x2 + by, y2}));
        const inner = this.frame.get_allocation_box(), above = pad(St.Side.TOP);
        super.vfunc_allocate(new Clutter.ActorBox({x1: x1 + by, y1: y1 - above, x2: x2 + by,
            y2: y2 + pad(St.Side.BOTTOM)}));
        // What is drawn stays where it was
        this.frame.allocate(new Clutter.ActorBox({x1: inner.x1, y1: inner.y1 + above, x2: inner.x2,
            y2: inner.y2 + above}));
        this.slot?.allocate(inner.x1, inner.y1);
    }

    activate() {
        if (this._opensOverview)
            Main.overview.toggle();
        else
            this.dock.docks.clearDesktop.toggle();
    }

    makeMenu() {
        const menu = new DockPopup(this.dock, this.menuSource);
        addPlaces(menu, this.dock, SHOW_DESKTOP);
        menu.addAction(_('Taskbar Settings…'), () => this.dock.openSettings('dock'));
        addRemoval(menu, this);
        return menu;
    }
});
