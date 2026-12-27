// SPDX-License-Identifier: GPL-2.0-or-later
//
// A stack of windows spread out: a panel over the dock itself, with an icon for each in the order of the previews
// (previews.js), and its name if that is wanted. The icons come out of the stack on the dock, and go back into it; the
// dock stays as it is, however full.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {isLight} from '../shared/colours.js';
import {poseAt, spreadNamed} from '../shared/stackSpread.js';
import {mainColour, panelLook, PanelSkin, setInk} from './panelSkin.js';
import {RadialHost} from './radialHost.js';
import {keepSteady} from './steady.js';
import {animates, scaleFactor, toggleStyleClass} from './util.js';
import {DockWindowIcon} from './windowIcons.js';

const AROUND = 12; // px beside each icon, at most
const [EDGE, GAP] = [6, 8]; // px at either end, and to the edge of the screen
const NAME = 110;
const LEAST_NAME = 48; // px of CSS: how wide a name is, and with less room there are none
const BESIDE = 4; // px on either side of icons with names
const [ON_LIGHT, ON_DARK] = [[40, 40, 40], [255, 255, 255]];

function middleOf(actor) {
    const [x, y] = actor.get_transformed_position(), [width, height] = actor.get_transformed_size();
    return [x + width / 2, y + height / 2];
}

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
    /** Its name goes with it, so wide: under it, or beside it on the side of a screen. */
    addName(width, isBeside) {
        this._name = new St.Label({
            text: this.labelText,
            style_class: 'dockster-window-name',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._name.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this._name.set_style(`width: ${width}px;${isBeside ? '' : ' text-align: center;'}`);
        const {frame} = this;
        frame.x_align = frame.y_align = Clutter.ActorAlign.CENTER;
        this._both = new St.BoxLayout({style_class: 'dockster-window-named',
            orientation: isBeside ? Clutter.Orientation.HORIZONTAL : Clutter.Orientation.VERTICAL});
        this.set_child(this._both);
        this._both.add_child(frame);
        this._both.add_child(this._name);
    }

    get nameLabel() {
        return this._name ?? null;
    }

    syncTitle() {
        super.syncTitle();
        if (this._name)
            this._name.text = this.labelText;
    }

    /** The middle of its picture in its place, wherever that is drawn at the moment. */
    get middle() {
        const at = this.get_transformed_position();
        const boxes = [this._both, this.frame].filter(Boolean).map(actor => actor.get_allocation_box());
        const {width, height} = this.frame;
        return [at[0] + boxes.reduce((sum, box) => sum + box.x1, width / 2),
            at[1] + boxes.reduce((sum, box) => sum + box.y1, height / 2)];
    }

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
    /**
     * stack: the icon it comes from; theme: {colour, radius} of panels; does: {pointedAt(window or null), used(),
     * emptied()}
     */
    constructor(dock, stack, windows, theme, {pointedAt, used, emptied}) {
        super({layout_manager: new Clutter.FixedLayout(), reactive: true, track_hover: true});
        const {vertical, monitor: m} = dock, panelBox = Main.layoutManager.panelBox.height;
        this._dock = dock;
        this._emptied = emptied;
        this._stack = stack;
        this._progress = 0; // 0: in the stack, 1: all out
        // Nothing of the dock shows through it.
        const look = {
            ...theme,
            gradient: null,
            isChosen: false,
            ...panelLook(dock.docks, theme),
            opacity: 1,
            blur: false,
        };
        this._skin = new PanelSkin();
        this._skin.setLook(look);
        setInk(this, look, theme);
        this.add_child(this._skin);
        this._start = vertical ? m.y + panelBox + GAP : m.x + GAP;
        this._room = (vertical ? m.height - panelBox : m.width) - 2 * GAP;
        const most = Math.floor((this._room - 2 * EDGE) / windows.length / scaleFactor()) - AROUND;
        const size = Math.min(dock.iconSize, most);
        const host = new RowHost(dock, size, isLight(mainColour(look)) ? ON_LIGHT : ON_DARK, {
            used: icon => icon && used(), // (without one: its menu opens)
            hovered: icon => pointedAt(icon.hover ? icon.window : null),
        });
        this._box = new St.BoxLayout({orientation: vertical
            ? Clutter.Orientation.VERTICAL
            : Clutter.Orientation.HORIZONTAL});
        this.add_child(this._box);
        this._icons = windows.map(window => new RowIcon(host, stack.app, window));
        const nameWidth = vertical ? NAME : Math.min(NAME, most);
        if (dock.settings.get_boolean('stack-spread-names') && nameWidth >= LEAST_NAME)
            this._icons.forEach(icon => icon.addName(nameWidth, vertical));
        this._icons.forEach(icon => this._box.add_child(icon));
        windows.forEach(window => window.connectObject('unmanaged', () => this.remove(window), this));
        this.connect('destroy', () => this._stopMoving());
    }

    get icons() {
        return [...this._icons];
    }

    get menuOpen() {
        return this._icons.some(icon => icon.menu?.isOpen);
    }

    /** How far it reaches beyond the dock, px: names need room. */
    get beyond() {
        return this._beyond;
    }

    iconFor(window) {
        return this._icons.find(icon => icon.window === window) ?? null;
    }

    /** This window has gone. */
    remove(window) {
        this.iconFor(window)?.destroy();
        this._icons = this._icons.filter(icon => icon.window !== window);
        if (this._icons.length)
            this._layOut();
        else
            this._emptied();
    }

    /** This window's icon stands out; null: none does. */
    mark(window) {
        this._icons.forEach(icon => toggleStyleClass(icon, 'dockster-item-chosen', icon.window === window));
    }

    /** Out of the stack. */
    spread() {
        this._layOut();
        this._move(1, () => {});
    }

    /** Back into it, and gone. The stack itself may go meanwhile. */
    fold() {
        this._home = this._whereStack();
        Shell.util_set_hidden_from_pick(this, true);
        this._move(0, () => this.destroy());
    }

    /** The middle of the stack and its size. */
    _whereStack() {
        return this._home ?? {middle: middleOf(this._stack), size: this._stack.get_size()};
    }

    /** Right over the dock and as thick, or thicker for the names, with the stack in the middle if there is room. */
    _layOut() {
        const {vertical, placement} = this._dock;
        const dock = placement.shownRect();
        const [axis, across] = vertical ? [1, 0] : [0, 1];
        const own = [this._box.get_preferred_width(-1)[1], this._box.get_preferred_height(-1)[1]];
        const size = [dock.width, dock.height];
        size[axis] = own[axis] + 2 * EDGE;
        this._beyond = this._icons.some(icon => icon.nameLabel)
            ? Math.max(0, own[across] + 2 * BESIDE - size[across])
            : 0;
        size[across] += this._beyond;
        const at = [dock.x, dock.y], middle = this._whereStack().middle[axis];
        at[axis] = Math.round(Math.max(this._start,
            Math.min(middle - size[axis] / 2, this._start + this._room - size[axis])));
        if (['bottom', 'right'].includes(this._dock.position))
            at[across] -= this._beyond;
        this.set_position(...at);
        this.set_size(...size);
        const inside = [EDGE, EDGE];
        inside[across] = Math.round((size[across] - own[across]) / 2);
        this._box.set_position(...inside);
        this._growSkin(this._part ?? 0);
    }

    /** part: how much of its length it has by now. It grows out of the stack. */
    _growSkin(part) {
        this._part = part;
        const axis = this._dock.vertical ? 1 : 0;
        const home = this._whereStack();
        const stack = home.size[axis];
        const from = home.middle[axis] - this.get_position()[axis] - stack / 2;
        const size = this.get_size();
        const at = [0, 0];
        size[axis] = Math.round(stack + (size[axis] - stack) * part);
        at[axis] = Math.round(from * (1 - part));
        this._skin.set_position(...at);
        this._skin.set_size(...size);
        this._skin.opacity = 255 * Math.min(1, part * 3);
    }

    _move(to, done) {
        const from = this._progress;
        const spread = spreadNamed(this._dock.settings.get_string('stack-spread-effect'));
        this._stopMoving();
        if (!animates()) {
            this._place(spread, to);
            done();
            return;
        }
        this._place(spread, from);
        this._timeline = new Clutter.Timeline({actor: this, duration: Math.max(1, spread.ms * Math.abs(to - from))});
        keepSteady(this._timeline);
        this._timeline.connect('new-frame',
            timeline => this._place(spread, from + (to - from) * timeline.get_progress()));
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
        this._growSkin(poseAt(spread, progress, 0, this._icons.length).room);
        const {vertical, position} = this._dock;
        const outwards = position === 'bottom' || position === 'right' ? -1 : 1;
        const from = this._whereStack().middle;
        this._icons.forEach((icon, i) => {
            const {back, out, turn, size, wide, alpha} = poseAt(spread, progress, i, this._icons.length);
            const at = icon.middle;
            const [x, y] = from.map((v, axis) => back ? (v - at[axis]) * back : 0);
            const away = outwards * out * icon.frame.height;
            const isPlaced = progress === 1 || icon.has_allocation() && [x, y].every(Number.isFinite);
            icon.opacity = isPlaced ? 255 * alpha : 0;
            icon.nameLabel?.set_opacity(255 * progress ** 3); // (once its icon is nearly there)
            if (!isPlaced)
                return; // (it has its place from the next frame on)
            icon.frame.set_pivot_point(0.5, 0.5);
            icon.frame.set({translation_x: x + (vertical ? away : 0), translation_y: y + (vertical ? 0 : away),
                rotation_angle_z: turn * 360, scale_x: size * wide, scale_y: size});
        });
    }
});
