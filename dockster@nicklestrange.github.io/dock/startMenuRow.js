// SPDX-License-Identifier: GPL-2.0-or-later
//
// A row in the start menu: a picture and a name.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {ALL_BUTTONS} from './buttons.js';
import {Entry} from './superEntry.js';

/** A row that can be clicked: an icon (a name, or an actor) and a text. */
export const Row = GObject.registerClass(
class Row extends Entry {
    constructor(docks, icon, text, {styleClass = '', buttons = ALL_BUTTONS} = {}) {
        const box = new St.BoxLayout({style_class: 'dockster-start-row-box', x_expand: true});
        super(docks, box, {style_class: styleClass, button_mask: buttons, accessible_name: text});
        this.box = box;
        this.box.add_child(typeof icon === 'string'
            ? new St.Icon({icon_name: `${icon}-symbolic`, icon_size: 16})
            : icon);
        const label = new St.Label({text, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this.box.add_child(label);
    }
});
