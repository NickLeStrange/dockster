// SPDX-License-Identifier: GPL-2.0-or-later
//
// A menu of the dock: opens away from its edge, looks like GNOME's app menus, and keeps the dock out while it is open.
//
// While one of the dock's menus is open and the pointer comes to a button, GNOME opens the menu that hangs from that
// button. So one that is only for a right-click hangs from what is in the button instead (DockItem.menuSource).

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {movePopup} from './panelMotion.js';
import {AT_ONCE, mainColour, panelLook, PanelSkin, setInk, setUnblurred} from './panelSkin.js';
import {setReading} from './reading.js';
import {rectOf, StandOff} from './standOff.js';
import {scaleFactor} from './util.js';

const CLEAR = 'background-color: transparent; border-color: transparent; box-shadow: none;';
const BESIDE = 2; // px between a menu in a menu and where it was asked for

/**
 * Where a menu for a row of an open menu goes: at the pointer, level with the row; from the keyboard, in its middle.
 */
export function besidePointer(row) {
    const {x, y, width} = rectOf(row), [pointer] = global.get_pointer();
    return {x: row.hover ? pointer : x + width / 2, y, width: 1, height: 1};
}

const mix = (from, to, part) => Math.round(from + (to - from) * part);

/** One menu open at a time, of all on a dock. */
export class DockMenus extends PopupMenu.PopupMenuManager {
    /** What the pointer has come to opens, but not in place of a menu of the same item: a folder's contents. */
    _findMenuForSource(source) {
        const menu = super._findMenuForSource(source);
        return this.activeMenu && menu?.sourceActor.contains(this.activeMenu.sourceActor) ? null : menu;
    }
}

export class DockPopup extends PopupMenu.PopupMenu {
    /**
     * source: what it opens from; within: the open menu it belongs to, which stays open beside it; at: where it
     * opens then, {x, y, width, height}; over: as it, what it opens over, if that is only a part of the source
     */
    constructor(dock, source, {alignment = 0.5, styleClass = 'app-menu', within = null, at = null, over = null} = {}) {
        super(source, alignment, within ? St.Side.LEFT : dock.side);
        this.dock = dock;
        this._within = within;
        this._at = at;
        this._overRect = over;
        this._standOff = new StandOff(this._boxPointer);
        this.actor.add_style_class_name(styleClass);
        const {settings} = dock.docks;
        movePopup(this._boxPointer, settings, this.motionKind, this.isBubble);
        this._settingsId = settings.connect('changed',
            (_s, key) => /^(panels-|transparen|super-)/.test(key) && this._forget());
        this.actor.connect('notify::visible', () => this._isStale && !this.actor.visible && this._forget());
        // At logout GNOME only takes away what is there.
        this._logoutId = Main.uiGroup.connect('destroy', () => this.actor.get_parent() || this.actor.destroy());
        this._makeScroll();
        this._content = this._boxPointer.bin.child;
        this._boxPointer.bin.child = null;
        // the content, and behind it what it is painted with
        const layers = new St.Widget({layout_manager: new Clutter.BinLayout()});
        layers.add_child(this._content);
        this._boxPointer.bin.child = layers;
        this._standOff.content = this._content;
        this._content.add_style_class_name(AT_ONCE);
        // says how the theme has menus
        this._themeProbe = new St.Widget({style_class: 'popup-menu-content', visible: false});
        this.actor.add_child(this._themeProbe);
        this._add();
        this.actor.hide();
        this.connect('open-state-changed', () => dock.autohide.queueCheck());
        // (one manager has one menu open at a time)
        (within ? new PopupMenu.PopupMenuManager(within) : dock.menuManager).addMenu(this);
    }

    open(animate = BoxPointer.PopupAnimation.FULL) {
        if (!this._within)
            // the dock may be on another edge since
            this._boxPointer._userArrowSide = this.dock.sideFor(this.sourceActor);
        this._limitHeight();
        this.prepare();
        super.open(animate);
        this.keepPlace();
    }

    /** Gives it its colours before it opens, for what is made in them (`colour`). */
    prepare() {
        if (this.isOpen)
            return;
        if (!this.actor.get_parent())
            this._add();
        this._matchLook();
    }

    /** GNOME would have Enter on what it hangs from open it, once it has been made; on the dock that uses the item. */
    _onKeyPress() {
        return Clutter.EVENT_PROPAGATE;
    }

    _add() {
        Main.uiGroup.add_child(this.actor);
        setReading(this.actor);
    }

    /** Each time it opens, as the theme can change too: in the user's colours or the theme's. */
    _matchLook() {
        const node = this._themeProbe.get_theme_node();
        const {red, green, blue} = node.get_background_color();
        const theme = {colour: [red, green, blue],
            radius: Math.round(node.get_border_radius(St.Corner.TOPLEFT) / scaleFactor())};
        const look = panelLook(this.dock.docks, theme);
        this._colour = look ? mainColour(look) : theme.colour;
        setInk(this.actor, look, theme);
        if (this._within) {
            this._standOut();
            return;
        }
        this._setSkin(look);
        this._content.set_style(look ? `${CLEAR}${look.dress ? ` padding: ${look.dress.padding}px;` : ''}` : null);
    }

    /** What is behind it, or null: the theme's own. */
    _setSkin(look) {
        if (Boolean(look) !== Boolean(this._skin)) {
            this._skin?.destroy();
            this._skin = look ? new PanelSkin() : null;
            if (look)
                this._content.get_parent().insert_child_below(this._skin, this._content);
            setUnblurred(this._content, Boolean(look));
        }
        this._skin?.setLook(look);
    }

    /** Other colours: away until it is opened again, as Blur my Shell only looks at what is added. */
    _forget() {
        this._isStale = this.isOpen || this.actor.visible; // then once it has gone
        if (!this._isStale)
            this.actor.get_parent()?.remove_child(this.actor);
    }

    get skin() {
        return this._skin ?? null;
    }

    /** What it is painted with, [r, g, b]. */
    get colour() {
        return this._colour;
    }

    /** On top of another menu, which has the same colours: a little lighter, with an edge and a shadow. */
    _standOut() {
        const [red, green, blue] = this._colour, dark = red + green + blue < 384;
        const colour = this._colour.map(c => mix(c, 255, dark ? 0.1 : 1));
        const edge = dark ? '255, 255, 255, 0.3' : '0, 0, 0, 0.28';
        this._content.set_style(`background-color: rgb(${colour.join(', ')}); border: 1px solid rgba(${edge}); ` +
            'box-shadow: 0 8px 28px 4px rgba(0, 0, 0, 0.55);');
    }

    /** Whose animation it has (shared/panelMotions.js). */
    get motionKind() {
        return 'menus';
    }

    /** It has whatever it likes in it, instead of menu items. */
    get isBubble() {
        return false;
    }

    /** As far from the dock as all else that opens from it; again when the dock changed. */
    keepPlace() {
        if (!this.isOpen)
            return;
        const {_within: within, _at: at} = this;
        this._standOff.sync(this.dock, this.sourceActor, this._boxPointer._userArrowSide,
            {alignment: this._arrowAlignment, over: this._overRect, ...within ? {at, clear: BESIDE} : {}});
    }

    destroy() {
        this.dock.docks.settings.disconnect(this._settingsId);
        Main.uiGroup.disconnect(this._logoutId);
        this._standOff.destroy();
        super.destroy();
    }

    /** All in it scrolls once it is longer than the screen has room for, as when something in it is unfolded. */
    _makeScroll() {
        this._scroll = new St.ScrollView({
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
        });
        this.box.remove_style_class_name('popup-menu-content'); // (that is the look around it, which stays put)
        this._boxPointer.bin.set_child(new St.Bin({
            style_class: 'popup-menu-content',
            child: this._scroll,
            x_align: Clutter.ActorAlign.FILL,
            y_align: Clutter.ActorAlign.FILL,
        }));
        this._scroll.set_child(this.box);
        this._scroll.vadjustment.connect('changed', () => {
            const unfolded = this._openedSubMenu;
            if (unfolded?.isOpen)
                this._scrollTo(unfolded.sourceActor, unfolded.actor);
        });
        this.connect('active-changed', (_menu, item) => item && this._scrollTo(item));
    }

    /** So that all from one to the other is in view, or at least the first. */
    _scrollTo(first, last = first) {
        const {vadjustment: bar} = this._scroll;
        if (bar.upper <= bar.page_size || !this.box.contains(first))
            return;
        const at = actor => actor.apply_relative_transform_to_point(this.box, new Graphene.Point3D()).y;
        bar.value = Math.min(Math.max(bar.value, at(last) + last.height - bar.page_size), at(first));
    }

    _limitHeight() {
        this._scroll.set_style(`max-height: ${this.room[1]}px;`);
    }

    /** The most room there is for it: [width, height] in px of CSS. */
    get room() {
        const {monitor: m, vertical, placement} = this.dock;
        const rect = placement.shownRect();
        const scale = scaleFactor();
        const panel = Main.layoutManager.panelBox.height + 24 * scale;
        const away = this.dock.docks.settings.get_int('panels-distance') * scale;
        return [m.width - (vertical ? rect.width + away : 0) - 52 * scale,
            m.height - (vertical ? 0 : rect.height + away) - panel - 36 * scale]
            .map(v => Math.floor(v / scale));
    }
}

/** A bubble with whatever is put in its `box` instead of a list of menu items. */
export class DockBubble extends DockPopup {
    constructor(dock, source, {styleClass = ''} = {}) {
        super(dock, source, {styleClass: 'dockster-stack'});
        if (styleClass)
            this.actor.add_style_class_name(styleClass);
    }

    get isBubble() {
        return true;
    }

    get motionKind() {
        return 'panels';
    }

    /** Whoever fills it goes by its `room`. */
    _limitHeight() {}

    _makeScroll() {}

    // GNOME opens a menu only if it has menu items.
    isEmpty() {
        return false;
    }

    /** Takes out what is in it. Something typed in may go only once the keyboard is elsewhere: GNOME's input method. */
    empty() {
        const focus = global.stage.key_focus;
        if (focus && this.box.contains(focus))
            this.actor.grab_key_focus();
        // Out of sight first: with each that goes, GNOME looks what the pointer is on now, and may find one half gone.
        this.box.hide();
        this.box.destroy_all_children();
        this.box.show();
    }
}
