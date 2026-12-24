// SPDX-License-Identifier: GPL-2.0-or-later
//
// A menu of the dock: opens away from its edge, looks like GNOME's app menus, and keeps the dock out while it is open.
//
// While one of the dock's menus is open and the pointer comes to a button, GNOME opens the menu that hangs from that
// button. So one that is only for a right-click hangs from what is in the button instead (DockItem.menuSource).

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {scaleFactor} from './util.js';

export class DockPopup extends PopupMenu.PopupMenu {
    /** source: what the arrow points at; within: the open menu it belongs to, which stays open beside it */
    constructor(dock, source, {alignment = 0.5, styleClass = 'app-menu', within = null} = {}) {
        super(source, alignment, within ? St.Side.LEFT : dock.side);
        this.dock = dock;
        this._within = within;
        this.actor.add_style_class_name(styleClass);
        this._makeScroll();
        Main.uiGroup.add_child(this.actor);
        this.actor.hide();
        this.connect('open-state-changed', () => dock.autohide.queueCheck());
        // (one manager has one menu open at a time)
        (within ? new PopupMenu.PopupMenuManager(within) : dock.menuManager).addMenu(this);
    }

    open(animate) {
        if (!this._within)
            this._boxPointer._userArrowSide = this.dock.sideFor(this.sourceActor); // the dock may be on another edge since
        this._limitHeight();
        super.open(animate);
    }

    /** All in it scrolls once it is longer than the screen has room for, as when something in it is unfolded. */
    _makeScroll() {
        this._scroll = new St.ScrollView({hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC, overlay_scrollbars: true});
        this.box.remove_style_class_name('popup-menu-content'); // (that is the look around it, which stays put)
        this._boxPointer.bin.set_child(new St.Bin({style_class: 'popup-menu-content', child: this._scroll,
            x_align: Clutter.ActorAlign.FILL, y_align: Clutter.ActorAlign.FILL}));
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
        const {monitor: m, vertical, placement} = this.dock, rect = placement.shownRect(), scale = scaleFactor();
        const panel = Main.layoutManager.panelBox.height + 24 * scale;
        return [m.width - (vertical ? rect.width : 0) - 64 * scale, m.height - (vertical ? 0 : rect.height) - panel - 48 * scale]
            .map(v => Math.floor(v / scale));
    }
}

/** A bubble with whatever is put in its `box` instead of a list of menu items. */
export class DockBubble extends DockPopup {
    constructor(dock, source, {styleClass = ''} = {}) {
        super(dock, source, {styleClass: 'dockster-stack'});
        if (styleClass)
            this.actor.add_style_class_name(styleClass);
        // GNOME's theme paints menus on their content box and leaves the bubble's arrow without a colour, so it
        // doesn't show. The bubble is drawn whole instead (box and arrow, one shape) in the theme's own menu colours,
        // read from a hidden stand-in each time it opens (the theme can change, light or dark).
        this._themeProbe = new St.Widget({style_class: 'popup-menu-content', visible: false});
        this.actor.add_child(this._themeProbe);
    }

    open(animate) {
        this._matchTheme();
        this._keepClear();
        super.open(animate);
    }

    /** Whoever fills it goes by its `room`. */
    _limitHeight() {}

    _makeScroll() {}

    _matchTheme() {
        const node = this._themeProbe.get_theme_node();
        const css = c => `rgba(${c.red}, ${c.green}, ${c.blue}, ${(c.alpha / 255).toFixed(3)})`;
        const radius = node.get_border_radius(St.Corner.TOPLEFT);
        const border = node.get_border_width(St.Side.TOP);
        this.actor.set_style(`-arrow-background-color: ${css(node.get_background_color())}; ` +
            `-arrow-border-color: ${css(node.get_border_color(St.Side.TOP))}; -arrow-border-width: ${border}px; ` +
            `-arrow-border-radius: ${radius}px;`);
        this.box.set_style('background-color: transparent; border-color: transparent; box-shadow: none;');
    }

    /** All of the dock's bubbles are as far from it, also those that hang from what is in a button instead of the button. */
    _keepClear() {
        const source = this.sourceActor;
        let button = source;
        while (button && !(button instanceof St.Button))
            button = button.get_parent();
        if (!button)
            return;
        const [inner, outer] = [source, button].map(actor => actor.get_transformed_extents());
        const [first, last] = [outer.get_top_left(), outer.get_bottom_right()], [from, to] = [inner.get_top_left(), inner.get_bottom_right()];
        const gap = {
            [St.Side.BOTTOM]: from.y - first.y,
            [St.Side.TOP]: last.y - to.y,
            [St.Side.LEFT]: last.x - to.x,
            [St.Side.RIGHT]: from.x - first.x,
        }[this.dock.sideFor(source)] / (button.scale_y || 1) / scaleFactor();
        this.actor.set_style(`${this.actor.get_style()} -boxpointer-gap: ${Math.max(0, Math.round(gap))}px;`);
    }

    /** What the theme paints menus with. */
    get themeColour() {
        return this._themeProbe.get_theme_node().get_background_color();
    }

    // GNOME opens a menu only if it has menu items.
    isEmpty() {
        return false;
    }

    /** Takes out what is in it. Something typed in may go only once the keyboard is elsewhere: GNOME's input method. */
    empty() {
        const focus = global.stage.key_focus;
        if (focus && this.box.contains(focus))
            this.actor.grab_key_focus();
        this.box.destroy_all_children();
    }
}
