// SPDX-License-Identifier: GPL-2.0-or-later
//
// A small sign near the bottom of the screen that says what Dockster is at, and how far it is. It takes no clicks:
// whatever is under it can be used meanwhile.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {MonitorConstraint} from 'resource:///org/gnome/shell/ui/layout.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {scaleFactor} from './util.js';

const FADE_MS = 250;
const DONE_MS = 500; // the full bar can be seen
const TRACK_WIDTH = 240;

export class ProgressSign {
    /** above: px to keep free under it, for a dock that stays in sight */
    constructor(index, title, above = 0) {
        // It slides in, which needs no new layout.
        this._width = TRACK_WIDTH * scaleFactor();
        this._fill = new St.Widget({style_class: 'dockster-loading-fill', width: this._width,
            translation_x: -this._width});
        const track = new St.Widget({style_class: 'dockster-loading-track', width: this._width, clip_to_allocation: true,
            x_align: Clutter.ActorAlign.CENTER, layout_manager: new Clutter.FixedLayout()});
        track.add_child(this._fill);
        const box = new St.BoxLayout({style_class: 'dockster-loading', orientation: Clutter.Orientation.VERTICAL,
            x_expand: true, y_expand: true, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.END,
            translation_y: -above});
        this._title = new St.Label({text: title, x_align: Clutter.ActorAlign.CENTER});
        this._detail = new St.Label({style_class: 'dockster-loading-detail', x_align: Clutter.ActorAlign.CENTER,
            visible: false});
        this._detail.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        [this._title, track, this._detail].forEach(part => box.add_child(part));
        this._actor = new St.Widget({name: 'docksterLoading', layout_manager: new Clutter.BinLayout(), opacity: 0});
        this._actor.add_constraint(new MonitorConstraint({index}));
        this._actor.add_child(box);
        this._actor.connect('destroy', () => {
            this._actor = null;
            if (this._doneId)
                GLib.Source.remove(this._doneId);
            this._doneId = 0;
        });
        Main.layoutManager.addTopChrome(this._actor, {trackFullscreen: true});
        this._actor.ease({opacity: 255, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    /** part: 0..1; detail: a smaller line under the bar */
    show(part, detail = '') {
        if (!this._actor)
            return; // GNOME was first, at logout
        this._fill.ease({translation_x: Math.round((part - 1) * this._width), duration: FADE_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        this._detail.text = detail;
        this._detail.visible = Boolean(detail);
    }

    /** title: what it says at the end, a little longer then */
    finish(title = null) {
        this.show(1);
        if (title && this._actor)
            this._title.text = title;
        if (!this._actor)
            return;
        // (a delay of ease() is none at all when GNOME's animations are off)
        this._doneId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, title ? 4 * DONE_MS : DONE_MS, () => {
            this._doneId = 0;
            this._actor.ease({opacity: 0, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_IN_QUAD,
                onComplete: () => this.destroy()});
            return GLib.SOURCE_REMOVE;
        });
    }

    destroy() {
        this._actor?.destroy();
    }
}
