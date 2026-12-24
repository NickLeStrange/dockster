// SPDX-License-Identifier: GPL-2.0-or-later
//
// A large panel over most of one display, the rest of that display darker behind it, until it is closed: with its button,
// Escape or a click beside it.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const FADE_MS = 180;
const PART = 0.9; // of the display

export const Overlay = GObject.registerClass({
    Signals: {'closed': {}},
}, class Overlay extends St.Widget {
    constructor(monitor, {name, styleClass = ''}) {
        super({style_class: 'dockster-overlay', reactive: true, can_focus: true, layout_manager: new Clutter.BinLayout(), opacity: 0,
            x: monitor.x, y: monitor.y, width: monitor.width, height: monitor.height, accessible_name: name});
        this.panel = new St.BoxLayout({style_class: `popup-menu-content dockster-overlay-panel ${styleClass}`, reactive: true,
            orientation: Clutter.Orientation.VERTICAL, x_expand: true, y_expand: true,
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER,
            width: Math.round(monitor.width * PART), height: Math.round(monitor.height * PART)});
        this.add_child(this.panel);
        // Both on the dark part: a click may begin in a menu or a text and end there.
        let pressed = false;
        const beside = event => global.stage.get_event_actor(event) === this;
        this.connect('button-press-event', (_a, event) => {
            pressed = beside(event);
            return Clutter.EVENT_PROPAGATE;
        });
        this.connect('button-release-event', (_a, event) => {
            if (!pressed || !beside(event))
                return Clutter.EVENT_PROPAGATE;
            this.close();
            return Clutter.EVENT_STOP;
        });
        this.connect('key-press-event', (_a, event) => {
            if (event.get_key_symbol() !== Clutter.KEY_Escape)
                return Clutter.EVENT_PROPAGATE;
            this.close();
            return Clutter.EVENT_STOP;
        });
        this.connect('destroy', () => this._release());
    }

    open() {
        Main.layoutManager.addTopChrome(this);
        this._grab = Main.pushModal(this, {actionMode: Shell.ActionMode.POPUP});
        this.ease({opacity: 255, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    _release() {
        if (!this._grab)
            return;
        Main.popModal(this._grab);
        this._grab = null;
        this.emit('closed');
    }

    close() {
        if (!this._grab)
            return;
        this.grab_key_focus(); // before anything typed in goes
        this._release();
        this.reactive = false;
        this.ease({opacity: 0, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD, onStopped: () => this.destroy()});
    }
});
