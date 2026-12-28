// SPDX-License-Identifier: GPL-2.0-or-later
//
// In the overview the dock stands in for GNOME's own dash, on the primary display. The dash stays there, hidden, as
// high as the dock, so that the overview leaves room for it; for a dock at the top the search box moves down. Without a
// dock on that display GNOME's dash is as it always was.

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {GAP} from './placement.js';

export class OverviewDash {
    constructor(docks) {
        this._docks = docks;
        this._dash = Main.overview.dash;
        this._replaced = false;
        Main.overview.connectObject(
            'showing', () => this.sync(),
            'hidden', () => this.sync(), this);
    }

    sync() {
        const dock = this._docks.on(Main.layoutManager.primaryIndex);
        this._replace(Boolean(dock));
        this._leaveTop(dock?.position === 'top' ? dock.placement.shownRect() : null);
        if (!dock)
            return;
        const {dockHeight} = dock.placement;
        this._dash.set_height(dock.position !== 'bottom' ? 0 : dockHeight < 0 ? -1 : dockHeight + GAP);
    }

    /**
     * rect: the dock's, at the top, or null. The overview starts where the work area does, which may be below it
     * already.
     */
    _leaveTop(rect) {
        const search = Main.overview.searchEntry?.get_parent();
        if (!search || !rect && this._margin === undefined)
            return;
        this._margin ??= search.margin_top; // as it was
        const top = rect
            ? rect.y + rect.height - Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex).y
            : 0;
        search.margin_top = Math.max(this._margin, top);
        if (!rect)
            this._margin = undefined;
    }

    _replace(replaced) {
        if (replaced === this._replaced)
            return;
        this._replaced = replaced;
        const dash = this._dash;
        if (replaced) {
            this._before = { // another extension may have changed it
                height: dash.natural_height_set ? dash.natural_height : -1,
                visible: dash.visible,
                sizing: Object.hasOwn(dash, '_adjustIconSize') ? dash._adjustIconSize : null,
            };
            dash.hide();
            // Hidden, its icons are never drawn, and GNOME 50 throws measuring them: nothing to size until it's back.
            dash._adjustIconSize = () => {};
        } else {
            const {height, visible, sizing} = this._before;
            dash.set_height(height);
            dash.visible = visible;
            // What came while it was hidden has no picture yet, which GNOME needs for measuring: first all that is new,
            // then those.
            dash._redisplay();
            for (const child of dash._box.get_children())
                child.child?._delegate?.icon?.ensure_style();
            delete dash._adjustIconSize;
            if (sizing)
                dash._adjustIconSize = sizing;
            dash._queueRedisplay();
        }
    }

    stop() {
        Main.overview.disconnectObject(this);
    }

    destroy() {
        this.stop();
        this._replace(false);
        this._leaveTop(null);
        this._dash = null;
    }
}
