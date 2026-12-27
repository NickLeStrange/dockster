// SPDX-License-Identifier: GPL-2.0-or-later
//
// Pointing at a window's preview (previews.js) for a moment shows the window itself, at its own place and size, with
// nothing but the wallpaper around it. The windows stay as they are: this is a picture right above them, with a clone
// of that one.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Background from 'resource:///org/gnome/shell/ui/background.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const FADE_MS = 160;
const LINGER_MS = 80; // from one preview to the next, it doesn't go in between

export class Peek {
    constructor(settings) {
        this._settings = settings;
        this._window = null; // the one that shows, or is about to
        this._picture = null;
        this._pictures = new Set(); // with those that are fading away
        this._timeoutId = 0;
    }

    /** The window that shows. */
    get window() {
        return this._picture ? this._window : null;
    }

    get picture() {
        return this._picture;
    }

    /** window: the one whose preview the pointer is on, or null */
    point(window) {
        const isWanted = Boolean(window) && this._settings.get_boolean('peek') && !Main.overview.visible;
        const next = isWanted ? window : null;
        if (next === this._window)
            return;
        this._window = next;
        if (next && this._picture)
            this._wait(0, () => this._show(next));
        else if (next)
            this._wait(this._settings.get_int('peek-delay'), () => this._show(next));
        else
            this._wait(LINGER_MS, () => this.hide());
    }

    _wait(ms, action) {
        this._cancel();
        this._timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
            this._timeoutId = 0;
            action();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancel() {
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
    }

    _show(window) {
        const source = window.get_compositor_private();
        const monitor = Main.layoutManager.monitors[window.get_monitor()];
        if (!source || !monitor) {
            this.hide();
            return;
        }
        const picture = new St.Widget({
            x: monitor.x,
            y: monitor.y,
            width: monitor.width,
            height: monitor.height,
            clip_to_allocation: true,
            opacity: 0,
        });
        const wallpaper = new Clutter.Actor();
        picture.add_child(wallpaper);
        const background = new Background.BackgroundManager({
            container: wallpaper,
            monitorIndex: monitor.index,
            controlPosition: false,
        });
        this._pictures.add(picture);
        picture.connect('destroy', () => {
            this._pictures.delete(picture);
            background.destroy();
        });
        picture.add_child(new Clutter.Clone({source, x: source.x - monitor.x, y: source.y - monitor.y}));
        Main.uiGroup.insert_child_above(picture, this._picture ?? global.window_group);
        const before = this._picture;
        this._picture = picture;
        picture.ease({
            opacity: 255,
            duration: FADE_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: () => before?.destroy(),
        });
    }

    hide() {
        this._cancel();
        this._window = null;
        const picture = this._picture;
        this._picture = null;
        picture?.ease({
            opacity: 0,
            duration: FADE_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: () => picture.destroy(),
        });
    }

    /** At once, as the dock goes. */
    destroy() {
        this._cancel();
        this._window = this._picture = null;
        [...this._pictures].forEach(picture => picture.destroy());
    }
}
