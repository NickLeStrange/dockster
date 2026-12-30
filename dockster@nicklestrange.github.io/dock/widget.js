// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the dock's widgets have in common (widgets.js lists them). Each is there while its setting is on. It is as high
// as an icon, and has a menu to change or remove it.

import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {parseColour} from '../shared/colours.js';
import {_} from '../shared/language.js';
import {widgetKey} from '../shared/layout.js';
import {LOOKS} from '../shared/looks.js';
import {isAnimated} from '../shared/moving.js';
import {lookName, ownId, ownLook} from '../shared/ownLooks.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';
import {Face} from './face.js';
import {DockItem} from './item.js';
import {carry, LookPicture, repaint} from './lookPicture.js';
import {addPlaces, addRemoval} from './places.js';
import {DockPopup} from './popup.js';
import {SuperSign} from './superSign.js';
import {scaleFactor} from './util.js';

const SAME = 'same'; // on the desktop as on the dock

export const findApp = id => Shell.AppSystem.get_default().lookup_app(id);

/** Opens the first of these apps that is installed (their ids); says whether one was. */
export function openApp(...ids) {
    const app = ids.filter(Boolean).map(findApp).find(Boolean);
    if (!app)
        return false;
    app.activate();
    Main.overview.hide();
    return true;
}

export const DockWidget = GObject.registerClass(
class DockWidget extends DockItem {
    /** key: of the setting that has it on the dock */
    constructor(dock, key) {
        super(dock, {styleClass: 'dockster-widget'});
        this.key = key;
        this.settings = dock.settings;
        this._data = {}; // what its looks show: whether on the desktop -> lookData()
        this.connect('destroy', () => this.stop()); // at logout there is nothing else
    }

    // ---- What each widget has of its own ----

    /**
     * The settings with its looks (shared/looks.js), if it has any: {dock, desktop}. Desktop: larger ones, or a card
     * with this in it.
     */
    get lookKeys() {
        return {};
    }

    /** What its look shows. onDesktop: it is one of the larger ones */
    lookData(_onDesktop) {
        return {};
    }

    /** As much as there is to show, for one the user made (shared/ownLooks.js). */
    get allData() {
        return this.lookData(true);
    }

    get labelText() {
        return '';
    }

    /** Its picture in the look it has on the dock, `size` px high and `width` times as wide. */
    makeFace(size, width) {
        // (what has no looks is on the dock as it is: a copy of that)
        return this.look ? this._makeDrawn(size, width, this.look, false) : this.getDragActor();
    }

    addMenuItems(_menu) {}

    /** It is going: no timers or signals after this. */
    stop() {}

    // ---- For the dock ----

    get isLauncher() {
        return false;
    }

    get placeKey() {
        return widgetKey(this.key);
    }

    // ---- Its look ----

    /** The one a setting has: {looks, name, clock: for one that moves}. */
    _chosen(key) {
        return key ? {looks: LOOKS[key], name: lookName(this.settings, key), clock: this.clockFor(key)} : null;
    }

    /** What makes the look of this setting move (lookClock.js), or null if it stands still. */
    clockFor(key) {
        return isAnimated(this.settings, key) ? this.dock.docks.lookClock : null;
    }

    /** As on the dock. */
    get look() {
        return this._chosen(this.lookKeys.dock);
    }

    /** One for the desktop only, or null. */
    get desktopLook() {
        return this.dock.isDesktop ? this._ownDesktopLook : null;
    }

    get _ownDesktopLook() {
        const chosen = this._chosen(this.lookKeys.desktop);
        return chosen && chosen.name !== SAME ? chosen : null;
    }

    get _hasCards() {
        return this.lookKeys.desktop === 'desktop-card-look';
    }

    /** The card it is on, if any. */
    get _card() {
        const {desktopLook} = this;
        return this._hasCards && desktopLook ? desktopLook.looks.get(desktopLook.name) : null;
    }

    /** The colour for what is straight on the dock, or on its card. */
    get ink() {
        const colour = this._card?.colour;
        return colour ? parseColour(colour) : this.dock.ink;
    }

    /** How wide it is for its height; only on a dock with room for that. */
    get aspect() {
        const {look} = this;
        return look?.looks.get(look.name).aspect ?? 1;
    }

    /** Its look in a super theme, {theme, pictures, element, aspect}, or null: one of its ordinary looks. */
    get superLook() {
        return this.dock.isDesktop ? null : this.dock.docks.superWidgets.lookFor(this);
    }

    get shownAspect() {
        const {superLook} = this;
        if (superLook)
            return this.dock.vertical ? 1 : superLook.aspect;
        return this.desktopLook ? this.desktopShape.aspect : this.dock.vertical ? 1 : this.aspect;
    }

    /** px it is high: on the desktop some looks are larger than an icon. */
    get shownSize() {
        if (this.dock.skin?.on)
            return this.dock.skin.widgetSize;
        return Math.round(this.dock.iconSize * (this.desktopLook ? this.desktopShape.size : 1));
    }

    /** What it is like on the desktop, also before it is there: {size: its height in icons, aspect}. */
    get desktopShape() {
        const chosen = this._ownDesktopLook;
        if (!chosen)
            return {size: 1, aspect: this.aspect};
        const look = chosen.looks.get(chosen.name);
        return {size: look.size, aspect: look.aspect + (this._hasCards ? this._extraWidth(look) : 0)};
    }

    /** How much wider its card is as its picture is wider than high. */
    _extraWidth(card) {
        return (this.aspect - 1) * card.icon[2];
    }

    makePicture(size) {
        const {_card: card, desktopLook, superLook} = this;
        if (superLook)
            return new SuperSign(this, size, superLook);
        if (card)
            return this._makeCard(size, card);
        return desktopLook
            ? this._makeDrawn(size, this.shownAspect, desktopLook, true)
            : this._makeMovingFace(size, this.shownAspect);
    }

    /** What it shows is asked for once, not for each time a moving one is drawn. */
    _makeDrawn(size, width, {looks, name, clock}, onDesktop) {
        const data = () => this._data[onDesktop] ??= ownId(name) ? this.allData : this.lookData(onDesktop);
        return new Face(size * width, size, (cr, w, h, time) => {
            if (!ownId(name) || ownLook(name)) // one of the user's own may be gone before this is
                looks.draw(cr, w, h, name, data(), this._data.ink ??= this.ink, time);
        }, clock);
    }

    /** What isn't drawn, but one of the system's icons, moves as a whole. */
    _makeMovingFace(size, width) {
        const face = this.makeFace(size, width), {look} = this;
        if (!look?.clock || face instanceof Face || face instanceof LookPicture)
            return face;
        const holder = new St.Widget({width: size * width * scaleFactor(),
            height: size * scaleFactor()}); // (the zoom has its own ideas about how large that is)
        holder.add_child(face);
        carry(face, look.clock, look.looks.get(look.name), size);
        return holder;
    }

    _makeCard(size, card) {
        const extra = this._extraWidth(card);
        const picture = new LookPicture(size, card, {
            ink: this.ink,
            aspect: card.aspect + extra,
            data: () => ({...this.cardText, extra}),
            clock: this.desktopLook.clock,
            icons: [{place: card.icon, make: px => this._makeMovingFace(px, this.aspect)}],
        });
        if (card.colour)
            picture.style = `color: ${card.colour};`; // of its symbolic icons
        return picture;
    }

    /** What a card says: {name, detail}. */
    get cardText() {
        const name = _(WIDGET_NAMES[this.key]);
        const [first] = this.labelText.split('\n');
        const detail = first.replace(/^[^:：]*(: |：)/, '');
        return {name, detail: detail === name ? '' : detail};
    }

    getDragActor() {
        return this.makePicture(this.shownSize);
    }

    /** Made anew: its size, its look or the dock's changed. */
    refresh() {
        this._data = {};
        this.sync();
        this.image.setSize(this.shownSize, this.dock.iconZoomMax, this.shownAspect);
        this.image.zoomed = this.scale_x > 1.01;
        this.dock.skin?.refit(this);
        this.syncLabel();
    }

    /** Drawn again, with what it shows now. */
    repaint() {
        this._data = {};
        this.image.pictures.forEach(repaint);
        this.dock.skin?.syncItem(this);
        this.syncLabel();
    }

    syncLabel() {
        this.accessible_name = this.labelText;
        this.dock.previews.syncLabel(this);
    }

    setIconSize() {
        this.refresh();
    }

    makeMenu() {
        const menu = new DockPopup(this.dock, this.menuSource);
        this.addMenuItems(menu);
        if (!menu.isEmpty())
            menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        addPlaces(menu, this.dock, this.placeKey);
        menu.addAction(_('Widget Settings…'), () => this.dock.openSettings(this.placeKey));
        addRemoval(menu, this);
        return menu;
    }
});
