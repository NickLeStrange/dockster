// SPDX-License-Identifier: GPL-2.0-or-later
//
// The wallpaper beside and below a dock that keeps its room, as the overview comes and goes. GNOME's picture of the
// desktop ends where windows end, so that strip would only get its wallpaper back once the overview is gone.

import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const GONE_AT = 0.5; // of the way into the overview

/** The part of its display that a dock keeps free of windows, from one side to the other, or null */
function stripOf({monitor: m, position, placement}) {
    if (!m || !placement.reserves)
        return null;
    const area = Main.layoutManager.getWorkAreaForMonitor(m.index), {x, y, width, height} = m;
    const [right, bottom] = [area.x + area.width, area.y + area.height];
    return {
        left: {x, y, width: area.x - x, height},
        right: {x: right, y, width: x + width - right, height},
        top: {x, y, width, height: area.y - y},
        bottom: {x, y: bottom, width, height: y + height - bottom},
    }[position];
}

/** A window that reaches into it is in GNOME's picture: nothing may cover that. */
const hasWindow = ({x, y, width, height}) => global.workspace_manager.get_active_workspace().list_windows()
    .filter(w => !w.minimized && w.window_type !== Meta.WindowType.DESKTOP).map(w => w.get_frame_rect())
    .some(r => r.x < x + width && x < r.x + r.width && r.y < y + height && y < r.y + r.height);

export class OverviewEdge {
    constructor(docks) {
        this._docks = docks;
        this._strips = [];
        this._state = Main.overview._overview.controls._stateAdjustment; // 0: closed, 1: open, 2: all apps
        Main.overview.connectObject('showing', () => this._begin(), 'hiding', () => this._begin(),
            'hidden', () => this._end(), this);
    }

    _begin() {
        this._end();
        for (const strip of this._docks.all.map(stripOf)) {
            if (!strip || strip.width <= 0 || strip.height <= 0 || hasWindow(strip))
                continue;
            const actor = new St.Widget({name: 'docksterOverviewEdge', reactive: false, clip_to_allocation: true,
                layout_manager: new Clutter.FixedLayout(), ...strip});
            actor.add_child(new Clutter.Clone({source: Main.layoutManager._backgroundGroup, x: -strip.x, y: -strip.y}));
            Main.layoutManager.overviewGroup.add_child(actor);
            actor.connect('destroy', () => (this._strips = this._strips.filter(one => one !== actor)));
            this._strips.push(actor);
        }
        if (this._strips.length)
            this._state.connectObject('notify::value', () => this._fade(), this);
        this._fade();
    }

    _fade() {
        const opacity = 255 * Math.max(0, 1 - this._state.value / GONE_AT);
        this._strips.forEach(strip => (strip.opacity = opacity));
    }

    _end() {
        this._state.disconnectObject(this);
        [...this._strips].forEach(strip => strip.destroy());
    }

    destroy() {
        Main.overview.disconnectObject(this);
        this._end();
    }
}
