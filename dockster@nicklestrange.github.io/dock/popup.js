// SPDX-License-Identifier: GPL-2.0-or-later
//
// A menu of the dock: opens away from its edge, looks like GNOME's app menus, and keeps the dock out while it is open.
//
// While one of the dock's menus is open and the pointer comes to a button, GNOME opens the menu that hangs from that
// button. So one that is only for a right-click hangs from what is in the button instead (DockItem.menuSource).

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

export class DockPopup extends PopupMenu.PopupMenu {
    /** source: what the arrow points at */
    constructor(dock, source, {alignment = 0.5, styleClass = 'app-menu'} = {}) {
        super(source, alignment, dock.side);
        this.dock = dock;
        this.actor.add_style_class_name(styleClass);
        Main.uiGroup.add_child(this.actor);
        this.actor.hide();
        this.connect('open-state-changed', () => dock.autohide.queueCheck());
        dock.menuManager.addMenu(this);
    }
}
