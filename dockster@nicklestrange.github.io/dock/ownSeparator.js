// SPDX-License-Identifier: GPL-2.0-or-later
//
// A line the user has put on the dock (dockMenu.js). It looks like those between the sections (separator.js), but can
// be dragged elsewhere, and a right click has a menu to take it off again.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {PRIMARY_AND_SECONDARY} from './buttons.js';
import {takeOff} from './contents.js';
import {DockPopup} from './popup.js';
import {DockSeparator} from './separator.js';

const {CENTER, FILL} = Clutter.ActorAlign;

export const OwnSeparator = GObject.registerClass(
class OwnSeparator extends St.Button {
    constructor(dock, key) {
        super({style_class: 'dockster-own-separator', button_mask: PRIMARY_AND_SECONDARY});
        this.dock = dock;
        this.placeKey = key;
        this.labelText = _('Separator');
        this.accessible_name = this.labelText;
        this._delegate = this; // drag source
        this._line = new DockSeparator();
        this._line.set({x_expand: true, y_expand: true});
        this.set_child(new St.Bin({child: this._line, x_expand: true, y_expand: true, x_align: FILL, y_align: FILL}));
        this.connect('clicked', (_button, button) => {
            if (button === Clutter.BUTTON_SECONDARY)
                this.openMenu();
        });
        dock.iconDrops.makeDraggable(this, () => this.menu?.close());
    }

    /** As DockSeparator's. */
    setLook(...look) {
        const [, vertical] = this._look = look;
        this._line.setLook(...look);
        this._line.set({x_align: vertical ? FILL : CENTER, y_align: vertical ? CENTER : FILL});
    }

    /** As DockSeparator's: a super theme has it look like the others, or in a way of its own. */
    dress(look) {
        this._worn = look;
        this._line.dress(look);
    }

    get menu() {
        return this._menu ?? null;
    }

    openMenu() {
        const {dock} = this;
        if (dock.settings.get_boolean('locked')) {
            dock.dockMenu.openAt(...global.get_pointer());
            return;
        }
        this._menu?.destroy();
        this._menu = new DockPopup(dock, this._line);
        this._menu.addAction(_('Remove Separator'), () => takeOff(dock.settings, this.placeKey));
        this._menu.open();
    }

    // ---- Dragging (iconDrops.js) ----

    /** size: how long it is, px */
    makePicture(size) {
        const [, vertical] = this._look, line = new DockSeparator();
        line.setLook(...this._look);
        line.set({x_align: vertical ? FILL : CENTER, y_align: vertical ? CENTER : FILL});
        if (this._worn)
            line.dress(this._worn);
        else
            line.set(vertical ? {width: size} : {height: size});
        return line;
    }

    getDragActor() {
        return this.makePicture(this.dock.iconSize);
    }

    getDragActorSource() {
        return this._line;
    }

    destroy() {
        this._menu?.destroy();
        this._menu = null;
        super.destroy();
    }
});
