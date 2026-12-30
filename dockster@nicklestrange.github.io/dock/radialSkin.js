// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dresses the radial dock (radial.js) in the super theme that its dock wears: each thing on it stands in a slot, meters
// are orbs, and its disc is the theme's <radial>. What it shows is asked of the dock's own skin (superSkin.js).

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {isMeter} from './superSign.js';
import {Slot} from './superSlot.js';
import {scaleFactor} from './util.js';

const APART = 6, RIM = 45; // units between two slots, and from them to the edge of the disc

export class RadialSkin {
    /** skin: the dock's; made(): there are new pictures */
    constructor(skin, made) {
        this._skin = skin;
        this.iconSize = 0;
        this._stopWaiting = skin.pictures.follow(made);
    }

    get on() {
        return this._skin.on;
    }

    get name() {
        return this._skin.name;
    }

    get theme() {
        return this._skin.theme;
    }

    get pictures() {
        return this._skin.pictures;
    }

    get density() {
        return this._skin.density;
    }

    /** Digital clocks and meters have a sign here as well: all is as wide as it is high. */
    get isRound() {
        return true;
    }

    _unitFor(iconSize) {
        return iconSize * scaleFactor() / (100 - 2 * this._skin.insetOf('app', 'icon', 12));
    }

    get unit() {
        return this._unitFor(this.iconSize);
    }

    /** px, as icons are measured, of the picture of a widget. */
    get widgetSize() {
        return Math.max(8, Math.round((100 - 2 * this._skin.insetOf('widget', 'symbol', 25)) * this.unit / scaleFactor()));
    }

    /** px, as icons are measured, that one with icons of this size needs on the ring */
    lengthOf(iconSize) {
        return (100 + this._number('gap', APART)) * this._unitFor(iconSize) / scaleFactor();
    }

    /** px, as icons are measured, from the middle of one to the edge of the disc */
    rimOf(iconSize) {
        return (50 + this._number('rim', RIM)) * this._unitFor(iconSize) / scaleFactor();
    }

    _number(name, usual) {
        return Math.min(300, Math.max(0, this.theme.number(this.theme.radial, name, usual)));
    }

    _elementFor(item) {
        const {theme} = this, orb = isMeter(item) && this._followsDock(item) &&
            !item.dock.docks.superWidgets.hasShape(item) && theme.widget(item.key.replace('show-', ''));
        if (orb)
            return orb;
        const isStart = item.key === 'show-start-menu' && this._followsDock(item);
        const isApp = item.isLauncher && item.key !== 'show-apps';
        return theme.slot(isApp ? 'app' : isStart ? 'start' : 'widget', 'dock');
    }

    _followsDock(item) {
        return item.dock.docks.superWidgets.followsDock(item);
    }

    dress(item) {
        const element = this._elementFor(item);
        if (!element)
            return;
        const {theme, unit} = this, side = Math.round(100 * unit);
        item.set_size(side, side);
        const job = {element: theme.things.indexOf(element), w: 100, h: 100, scale: unit * this.density, layout: 'dock'};
        const look = this.pictures.get(job);
        item.filling.opacity = theme.find(element, 'icon') || theme.find(element, 'symbol') ? 255 : 0;
        item.filling.style = this._skin.inkStyle;
        if (look)
            (item.slot ?? new Slot(this, item)).show(job, look);
        item.frame.badges?.refresh();
    }

    /** As superSkin.js has it */
    get slotSize() {
        return 100 * this.unit / scaleFactor();
    }

    makeBadge(...badge) {
        return this._skin.makeBadge(...badge);
    }

    makeLook(look) {
        return this._skin.makeLook(look);
    }

    stateOf(item) {
        return this._skin.stateOf(item);
    }

    syncItem(item) {
        item.slot?.sync();
    }

    refit(item) {
        if (item.slot)
            this.dress(item);
    }

    /** The disc, or null: the theme has none, or it is being made. outer: to its edge; radius: to the slots; px */
    makeDisc(outer, radius) {
        const {theme, unit, density} = this, w = 2 * outer / unit;
        if (!theme.radial)
            return null;
        const look = this.pictures.get({element: theme.things.indexOf(theme.radial), w, h: w, m: radius / unit,
            scale: unit * density, layout: 'dock'});
        if (!look)
            return null;
        const disc = new St.Widget({name: 'docksterRadialDisc', layout_manager: new Clutter.FixedLayout(),
            width: 2 * outer, height: 2 * outer, reactive: false});
        disc.set_pivot_point(0.5, 0.5);
        disc.add_child(this.makeLook(look));
        return disc;
    }

    /** What an arrow (St.Button, `size` px) looks like, or null, as with makeDisc(). isBack: turned over */
    makeArrow(button, size, isBack) {
        const {theme, density} = this;
        if (!theme.arrow)
            return null;
        const {width, height} = theme.sizeOf(theme.arrow), scale = size / Math.max(width, height);
        const look = this.pictures.get({element: theme.things.indexOf(theme.arrow), w: width, h: height,
            scale: scale * density, layout: 'dock'});
        if (!look)
            return null;
        const holder = new St.Widget({layout_manager: new Clutter.FixedLayout(), width: size, height: size,
            scale_x: isBack ? -1 : 1});
        holder.set_pivot_point(0.5, 0.5);
        const shown = this.makeLook(look);
        shown.set_position((size - width * scale) / 2, (size - height * scale) / 2);
        holder.add_child(shown);
        const sync = () => shown.setState('hover', button.hover || button.has_key_focus());
        button.connectObject('notify::hover', sync, 'key-focus-in', sync, 'key-focus-out', sync, shown);
        return holder;
    }

    stop() {
        this._stopWaiting();
    }
}
