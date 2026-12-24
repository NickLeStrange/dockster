// SPDX-License-Identifier: GPL-2.0-or-later
//
// A menu of the dock: opens away from its edge, looks like GNOME's app menus, and keeps the dock out while it is open.
//
// While one of the dock's menus is open and the pointer comes to a button, GNOME opens the menu that hangs from that
// button. So one that is only for a right-click hangs from what is in the button instead (DockItem.menuSource).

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
        Main.uiGroup.add_child(this.actor);
        this.actor.hide();
        this.connect('open-state-changed', () => dock.autohide.queueCheck());
        // (one manager has one menu open at a time)
        (within ? new PopupMenu.PopupMenuManager(within) : dock.menuManager).addMenu(this);
    }

    open(animate) {
        if (!this._within)
            this._boxPointer._userArrowSide = this.dock.sideFor(this.sourceActor); // the dock may be on another edge since
        super.open(animate);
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
        super.open(animate);
    }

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

    /** The most room there is for it: [width, height] in px of CSS. */
    get room() {
        const {monitor: m, vertical, placement} = this.dock, rect = placement.shownRect(), scale = scaleFactor();
        const panel = Main.layoutManager.panelBox.height + 24 * scale;
        return [m.width - (vertical ? rect.width : 0) - 64 * scale, m.height - (vertical ? 0 : rect.height) - panel - 48 * scale]
            .map(v => Math.floor(v / scale));
    }
}
