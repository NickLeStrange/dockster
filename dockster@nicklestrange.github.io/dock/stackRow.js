// SPDX-License-Identifier: GPL-2.0-or-later
//
// A stack of windows spread out: a row with an icon for each, under the previews (previews.js) and in their order. The
// icons come out of the stack on the dock, and go back into it; the dock itself stays as it is, however full.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {poseAt, spreadNamed} from '../shared/stackSpread.js';
import {RadialHost} from './radialHost.js';
import {keepSteady} from './steady.js';
import {animates, scaleFactor, toggleStyleClass} from './util.js';
import {DockWindowIcon} from './windowIcons.js';

const AROUND = 12; // px beside each icon, at most

/** For the icons in the row, their dock. */
class RowHost extends RadialHost {
    constructor(dock, size, ink, does) {
        super(dock, dock, size, does);
        this.menuManager = dock.menuManager;
        this.autohide = dock.autohide;
        this.vertical = this.onlySquares = false;
        this.previews.syncLabel = () => {};
        this._ink = ink;
    }

    get position() {
        return this._dock.position;
    }

    get side() {
        return this._dock.side;
    }

    sideFor() {
        return this.side;
    }

    get ink() {
        return this._ink;
    }
}

const RowIcon = GObject.registerClass(
class RowIcon extends DockWindowIcon {
    activate() {
        super.activate();
        this.dock.previews.close(this);
    }

    openMenu() {
        const menu = super.openMenu();
        menu.connect('open-state-changed', (_menu, isOpen) => !isOpen && this.dock.previews.hoverChanged(this));
        return menu;
    }
});

export const StackRow = GObject.registerClass(
class StackRow extends St.Widget {
    /** stack: the icon it comes from; room: how long it may be, px; ink: what is drawn on its icons; does: {pointedAt(window
     * or null), used(), moved()} */
    constructor(dock, stack, windows, {room, ink, pointedAt, used, moved}) {
        const {vertical} = dock, {CENTER, FILL} = Clutter.ActorAlign;
        super({layout_manager: new Clutter.FixedLayout(), x_align: vertical ? FILL : CENTER, y_align: vertical ? CENTER : FILL});
        this._dock = dock;
        this._stack = stack;
        this._moved = moved;
        this._progress = 0; // 0: in the stack, 1: all out
        const size = Math.min(dock.iconSize, Math.floor(room / windows.length / scaleFactor()) - AROUND);
        const host = new RowHost(dock, size, ink, {
            used: icon => icon && used(), // (without one: its menu opens)
            hovered: icon => pointedAt(icon.hover ? icon.window : null),
        });
        this._box = new St.BoxLayout({orientation: vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL});
        this.add_child(this._box);
        this._icons = windows.map(window => new RowIcon(host, stack.app, window));
        this._icons.forEach(icon => this._box.add_child(icon));
        this.connect('destroy', () => this._stopMoving());
    }

    get icons() {
        return [...this._icons];
    }

    get menuOpen() {
        return this._icons.some(icon => icon.menu?.isOpen);
    }

    /** This window has gone. */
    remove(window) {
        this._icons.find(icon => icon.window === window)?.destroy();
        this._icons = this._icons.filter(icon => icon.window !== window);
    }

    /** This window's icon stands out; null: none does. */
    mark(window) {
        this._icons.forEach(icon => toggleStyleClass(icon, 'dockster-item-chosen', icon.window === window));
    }

    /** Out of the stack. */
    spread() {
        this._move(1, () => {});
    }

    /** Back into it, with all it is in, which goes with it. */
    fold(popup) {
        Shell.util_set_hidden_from_pick(popup, true);
        this._fades = popup;
        this._move(0, () => popup.destroy());
    }

    _move(to, done) {
        const from = this._progress, spread = spreadNamed(this._dock.settings.get_string('stack-spread-effect'));
        this._stopMoving();
        if (!animates()) {
            this._place(spread, to);
            done();
            return;
        }
        this._place(spread, from);
        this._timeline = new Clutter.Timeline({actor: this, duration: Math.max(1, spread.ms * Math.abs(to - from))});
        keepSteady(this._timeline);
        this._timeline.connect('new-frame', timeline => this._place(spread, from + (to - from) * timeline.get_progress()));
        this._timeline.connect('completed', () => {
            this._stopMoving();
            this._place(spread, to);
            done();
        });
        this._timeline.start();
    }

    _stopMoving() {
        this._timeline?.stop();
        this._timeline = null;
    }

    _place(spread, progress) {
        this._progress = progress;
        if (this._fades)
            this._fades.opacity = 255 * progress;
        else
            this._makeRoom(poseAt(spread, progress, 0, this._icons.length).room);
        const middle = actor => {
            const [x, y] = actor.get_transformed_position(), [width, height] = actor.get_transformed_size();
            return [x + width / 2, y + height / 2];
        };
        const {vertical, position} = this._dock, outwards = position === 'bottom' || position === 'right' ? -1 : 1, from = middle(this._stack);
        this._icons.forEach((icon, i) => {
            const {back, out, turn, size, wide, alpha} = poseAt(spread, progress, i, this._icons.length), at = middle(icon);
            const [x, y] = from.map((v, axis) => back ? (v - at[axis]) * back : 0), away = outwards * out * icon.height;
            const isPlaced = progress === 1 || icon.has_allocation() && [x, y].every(Number.isFinite);
            icon.opacity = isPlaced ? 255 * alpha : 0;
            if (!isPlaced)
                return; // (it has its place from the next frame on)
            icon.frame.set_pivot_point(0.5, 0.5);
            icon.frame.set({translation_x: x + (vertical ? away : 0), translation_y: y + (vertical ? 0 : away),
                rotation_angle_z: turn * 360, scale_x: size * wide, scale_y: size});
        });
    }

    /** part: how much of its thickness it has by now. It grows from the dock's edge, and the previews move away from it. */
    _makeRoom(part) {
        const {vertical, position} = this._dock, across = vertical ? 'width' : 'height';
        const own = (vertical ? this._box.get_preferred_width(-1) : this._box.get_preferred_height(-1))[1];
        this[across] = part < 1 ? Math.round(own * part) : -1;
        const hidden = position === 'top' || position === 'left' ? Math.round(own * part) - own : 0;
        this._box.set_position(vertical ? hidden : 0, vertical ? 0 : hidden);
        this._moved();
    }
});
