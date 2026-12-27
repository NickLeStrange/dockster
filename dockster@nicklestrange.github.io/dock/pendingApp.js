// SPDX-License-Identifier: GPL-2.0-or-later
//
// Holds the place of an app that was dropped on the dock and isn't ready yet (fileDrops.js): a dim icon with a
// throbber. It is in no setting, and goes when the app's own icon comes, or can't.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {Spinner} from 'resource:///org/gnome/shell/ui/animation.js';

import {_} from '../shared/language.js';
import {DockItem} from './item.js';

const DIM = 90;
const THROBBER = 0.6; // of the icon

export const PendingApp = GObject.registerClass(
class PendingApp extends DockItem {
    /** place: {before: the key of what it goes before, or null for the end, area: of the taskbar} */
    constructor(dock, name, place) {
        super(dock, {name: _('Adding {name}…', {name})});
        this.place = place;
        this.isDone = false; // it goes the next time the dock is put together
        this.sync();
        this.setIconSize(dock.iconSize);
    }

    get labelText() {
        return this.accessible_name;
    }

    /** It can't be dragged, and nothing goes before it. */
    get placeKey() {
        return undefined;
    }

    makePicture(size) {
        const picture = new St.Widget({layout_manager: new Clutter.BinLayout()});
        picture.add_child(new St.Icon({icon_name: 'application-x-executable', icon_size: size, opacity: DIM}));
        const throbber = new Spinner(Math.round(size * THROBBER));
        throbber.set({
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: true,
            y_expand: true,
        });
        throbber.play();
        picture.add_child(throbber);
        return picture;
    }

    /** It has none. */
    openMenu() {}
});
