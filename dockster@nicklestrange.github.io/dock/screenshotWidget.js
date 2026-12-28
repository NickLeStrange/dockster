// SPDX-License-Identifier: GPL-2.0-or-later
//
// The camera on the dock (screenshot.js does the work). While the screen is recorded, a click ends that.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';

const DELAYS = [3, 10];

export const ScreenshotWidget = GObject.registerClass(
class ScreenshotWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.refresh();
    }

    get labelText() {
        return this.dock.docks.screenshots.recorder.isActive ? _('Stop recording') : _('Take a screenshot');
    }

    get lookKeys() {
        return {dock: 'screenshot-look', desktop: 'desktop-card-look'};
    }

    makeFace(size, width) {
        if (this.look.name !== 'classic')
            return super.makeFace(size, width);
        const tile = new St.Bin({
            style_class: 'dockster-widget-tile dockster-screenshot-tile',
            style: `border-radius: ${Math.round(size * 0.22)}px;`,
            child: new St.Icon({
                icon_name: 'camera-photo-symbolic',
                icon_size: Math.round(size * 0.56),
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            }),
        });
        tile.set_size(size * scaleFactor(), size * scaleFactor());
        return tile;
    }

    activate() {
        this.dock.previews.close();
        const {screenshots} = this.dock.docks;
        if (screenshots.recorder.isActive)
            screenshots.record();
        else
            screenshots.start();
    }

    addMenuItems(menu) {
        const {screenshots} = this.dock.docks;
        menu.addAction(_('Take a Screenshot'), () => screenshots.start());
        for (const seconds of DELAYS)
            menu.addAction(_('Take One in {seconds} Seconds', {seconds}), () => screenshots.start(seconds));
        menu.addAction(screenshots.recorder.isActive ? _('Stop Recording') : _('Record a Video'), () => screenshots.record());
    }
});
