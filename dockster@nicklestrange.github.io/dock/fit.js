// SPDX-License-Identifier: GPL-2.0-or-later
//
// Makes everything fit along the dock's edge of the screen, however many apps there are: the titles of windows on a
// taskbar get narrower first, then the icons smaller. Both grow back as soon as there is room again.

import {scaleFactor} from './util.js';

const LEAST_ICON = 16; // px
const LEAST_TITLE = 48;
const SPARE = 4; // px there must be to spare before anything gets as large as it was

export class Fit {
    constructor(dock) {
        this._dock = dock;
        this._iconLimit = this._titleLimit = Infinity;
    }

    get _wantedIcon() {
        return this._dock.settings.get_int('icon-size');
    }

    get _wantedTitle() {
        const {settings, vertical} = this._dock;
        return settings.get_boolean('taskbar') && !vertical && !this._dock.skin?.on && settings.get_boolean('taskbar-titles')
            ? settings.get_int('taskbar-title-width')
            : 0;
    }

    /** px */
    get iconSize() {
        return Math.min(this._wantedIcon, this._iconLimit);
    }

    /** px of the title beside each open app; 0: they have none. */
    get titleWidth() {
        return Math.min(this._wantedTitle, this._titleLimit);
    }

    /** What is on the dock may have changed, or the room for it. */
    sync() {
        if (this._dock.dragging || !this._dock.get_stage())
            return; // it would move under the pointer, or has no size yet
        const {iconSize, titleWidth} = this;
        const limits = this._dock.settings.get_boolean('fit-icons') ? this._limits() : [Infinity, Infinity];
        // The room taken by all else depends on the size too, by a pixel or so: one step back up could go on for ever.
        if (limits[0] !== iconSize + 1 || limits[0] >= this._wantedIcon)
            [this._iconLimit] = limits;
        if (limits[1] !== titleWidth + 1 || limits[1] >= this._wantedTitle)
            [, this._titleLimit] = limits;
        if (this.titleWidth !== titleWidth)
            this._dock.syncTitles();
        if (this.iconSize !== iconSize)
            this._dock.resizeIcons();
    }

    get _room() {
        const {monitor: m, vertical, placement, isTaskbar} = this._dock;
        return (vertical ? m.y + m.height - placement.topEdge : m.width) - (isTaskbar ? 0 : 2 * placement.gap);
    }

    /** The largest that icons and titles can be: [px, px]; Infinity: as large as the user likes. */
    _limits() {
        const dock = this._dock, along = dock.vertical ? 'height' : 'width', scale = scaleFactor();
        if (!dock.monitor)
            return [Infinity, Infinity];
        if (dock.skin?.on) { // all of it is as large as the icons say
            const wide = (dock.placement.naturalSize()[0] + dock.skin.outside) * this._wantedIcon / this.iconSize;
            return [wide <= this._room ? Infinity
                : Math.max(LEAST_ICON, Math.floor(this._wantedIcon * this._room / wide)), Infinity];
        }
        const items = dock.zoomItems.filter(item => item.image?.get_stage() && item !== dock.showDesktop);
        const titles = items.filter(item => item.frame.hasTitle).length;
        const icons = items.reduce((sum, item) => sum + item.image[along], 0);
        const others = dock.placement.naturalSize()[dock.vertical ? 1 : 0] - icons - titles * this.titleWidth * scale;
        const isLimited = this._iconLimit < Infinity || this._titleLimit < Infinity;
        const room = this._room - others - (isLimited ? SPARE : 0);

        const wantedIcons = icons * this._wantedIcon / this.iconSize;
        if (wantedIcons + titles * this._wantedTitle * scale <= room)
            return [Infinity, Infinity];
        const title = titles ? Math.floor((room - wantedIcons) / titles / scale) : 0;
        if (title >= LEAST_TITLE)
            return [Infinity, title];
        const roomForIcons = room - titles * LEAST_TITLE * scale;
        return [Math.max(LEAST_ICON, Math.floor(this._wantedIcon * roomForIcons / wantedIcons)),
            titles ? LEAST_TITLE : Infinity];
    }
}
