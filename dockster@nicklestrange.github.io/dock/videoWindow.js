// SPDX-License-Identifier: GPL-2.0-or-later
//
// The little window a browser has taken a video out into, looked after as Dockster's own picture in picture (pip.js):
// over other windows, on every workspace, where the user left it, and not among the browser's windows on the dock.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const clamp = (value, least, most) => Math.max(least, Math.min(value, Math.max(least, most)));

export class VideoWindow {
    /** place(aspect): where it goes, {x, y, width}; moved(rect): the user has put it there; closed(): it is gone */
    constructor(window, {place, moved, closed}) {
        this.window = window;
        this._place = place;
        window.connectObject(
            'shown', () => this._take(),
            'unmanaging', () => {
                this._stop();
                closed();
            }, this);
        global.display.connectObject('grab-op-end', (_display, grabbed) => {
            if (grabbed === window)
                moved(window.get_frame_rect());
        }, this);
        if (window.get_compositor_private()?.visible)
            this._take();
    }

    /** Only once it is there: GNOME can't put a window above others before. */
    _take() {
        if (this._taken)
            return;
        this._taken = true;
        this.window.make_above();
        this.window.stick();
        this.window.hide_from_window_list();
        this.put();
    }

    /** In the shape it has, which is the video's. */
    put() {
        if (!this._taken)
            return;
        const {width: w, height: h} = this.window.get_frame_rect();
        const {x, y, width} = this._place(w / h), height = width * h / w;
        const {monitors, primaryMonitor} = Main.layoutManager;
        const middle = [x + width / 2, y + height / 2];
        const m = monitors.find(at => middle[0] >= at.x && middle[0] < at.x + at.width && middle[1] >= at.y &&
            middle[1] < at.y + at.height) ?? primaryMonitor;
        this.window.move_resize_frame(false,
            ...[clamp(x, m.x, m.x + m.width - width), clamp(y, m.y, m.y + m.height - height), width,
                height].map(Math.round));
    }

    /** It stays, as any other window. */
    letGo() {
        this._stop();
        if (!this._taken)
            return;
        this.window.show_in_window_list();
        this.window.unstick();
        this.window.unmake_above();
    }

    _stop() {
        global.display.disconnectObject(this);
        this.window.disconnectObject(this);
    }
}
