// SPDX-License-Identifier: GPL-2.0-or-later
//
// A row in the start menu: a picture and a name.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {ALL_BUTTONS} from './buttons.js';

/** A row that can be clicked: an icon (a name, or an actor) and a text. */
export const Row = GObject.registerClass(
class Row extends St.Button {
    constructor(icon, text, {styleClass = '', buttons = ALL_BUTTONS} = {}) {
        super({
            style_class: `dockster-start-row ${styleClass}`,
            can_focus: true,
            track_hover: true,
            x_expand: true,
            button_mask: buttons,
            accessible_name: text,
        });
        this.box = new St.BoxLayout({style_class: 'dockster-start-row-box', x_expand: true});
        this.box.add_child(typeof icon === 'string'
            ? new St.Icon({icon_name: `${icon}-symbolic`, icon_size: 16})
            : icon);
        const label = new St.Label({text, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this.box.add_child(label);
        this.set_child(this.box);
    }
});
