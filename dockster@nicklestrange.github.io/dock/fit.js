// SPDX-License-Identifier: GPL-2.0-or-later
//
// Makes everything fit along the dock's edge of the screen, however many apps there are: the titles of windows on a
// taskbar get narrower first, then the title of the song goes, then apps go under a button (moreApps.js) or, if the
// user likes that better, the icons get smaller. All of it comes back as soon as there is room again.

import GLib from 'gi://GLib';

import {scaleFactor} from './util.js';

const LEAST_ICON = 16; // px
const LEAST_TITLE = 48;
const SPARE = 4; // px there must be to spare before anything gets as large as it was
const NO_LIMITS = [Infinity, Infinity, 0];
const PLENTY = 3; // icons: with room for this many more, the title of a song needn't wait
const SETTLED_MS = 1200; // nothing came or went for so long
const ROUNDED = 2; // px that rounding can make of each thing on the dock, and the room beside it

export class Fit {
    constructor(dock) {
        this._dock = dock;
        this._iconLimit = this._titleLimit = Infinity;
        this.isTight = true; // there is no room for the title of a song, or it isn't known yet
        this._waitId = 0;
        this._tried = null; // the last step back up, {from: px of an icon, total: px of the dock, count: things on it}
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
        const isFitting = this._dock.settings.get_boolean('fit-icons') && this._dock.monitor;
        const {moreApps} = this._dock;
        // (as if all apps were there)
        const total = isFitting ? this._total + moreApps.extra : 0, more = isFitting ? this._songRoom : 0;
        let limits = isFitting ? this._limits(total + (this.isTight ? more : 0)) : NO_LIMITS;
        const isTooMuch = more > 0 && limits[0] < this._wantedIcon;
        if (isTooMuch)
            limits = this._limits(total - (this.isTight ? 0 : more));
        const isTight = isFitting && (isTooMuch || !more || this.isTight &&
            total + more + PLENTY * this.iconSize * scaleFactor() > this._room && !this._isSettled(total));
        if (isTooMuch || !more || !isTight)
            this.stop(); // nothing to wait for
        limits = this._withMoreApps(limits);
        if (this._mayBe(Math.min(limits[0], this._wantedIcon), total))
            [this._iconLimit] = limits;
        if (limits[1] !== titleWidth + 1 || limits[1] >= this._wantedTitle)
            [, this._titleLimit] = limits;
        if (this.isTight !== isTight) {
            this.isTight = isTight;
            this._dock.widgets.filter(widget => widget.titleRoom).forEach(widget => widget.refresh());
        }
        if (this.titleWidth !== titleWidth)
            this._dock.syncTitles();
        if (this.iconSize !== iconSize)
            this._dock.resizeIcons();
    }

    /** Apps go under the button, so that icons can stay as large as they are. Gives the limits there are then. */
    _withMoreApps([icon, title, over]) {
        const {moreApps, settings} = this._dock, wanted = this._wantedIcon;
        const goes = icon < wanted && !settings.get_boolean('shrink-icons');
        const narrower = Math.max(0, this.titleWidth - LEAST_TITLE) * scaleFactor();
        const left = moreApps.makeRoom(goes ? over : 0, wanted / this.iconSize, narrower);
        if (!goes)
            return [icon, title];
        if (!left)
            return [Infinity, title];
        // Widgets alone are too much: all gets smaller after all.
        const along = this._dock.vertical ? 'height' : 'width';
        const now = this._items.reduce((sum, item) => sum + (item.visible ? item.image[along] : 0), 0);
        const icons = this._dock.skin?.on ? this._room + left : now * wanted / this.iconSize;
        return [Math.max(LEAST_ICON, Math.floor(wanted * (1 - left / icons))), title];
    }

    /**
     * Whether the title of a song can come: an app often plays before its icon is on the dock, which may take the room.
     */
    _isSettled(total) {
        if (this._waitId === null && Math.abs(total - this._waitTotal) <= SPARE)
            return true;
        if (!this._waitId || Math.abs(total - this._waitTotal) > SPARE) {
            this.stop();
            this._waitTotal = total;
            this._waitId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLED_MS, () => {
                this._waitId = null; // it is over
                this._dock.placement.queueUpdate();
                return GLib.SOURCE_REMOVE;
            });
        }
        return false;
    }

    stop() {
        if (this._waitId)
            GLib.Source.remove(this._waitId);
        this._waitId = 0;
    }

    /**
     * Whether icons may get this large. The room taken by all else depends on their size too, by a pixel or so: a step
     * back up can turn out to be too much, and would go on for ever. So it is tried once for what is on the dock.
     */
    _mayBe(size, total) {
        const {iconSize, _tried: tried} = this, count = this._dock.zoomItems.length;
        if (size < iconSize && tried && (count > tried.count ||
            total - tried.total * iconSize / tried.from > ROUNDED * count * scaleFactor()))
            this._tried = null; // it isn't the step that was too much: there is more on the dock
        if (size !== iconSize + 1)
            return true;
        if (tried?.from === iconSize && Math.abs(tried.total - total) <= SPARE)
            return false;
        this._tried = {from: iconSize, total, count};
        return true;
    }

    /** All with a picture as large as the icons, also what there is no room for */
    get _items() {
        const {zoomItems, moreApps, showDesktop} = this._dock;
        return [...zoomItems, ...moreApps.gone].filter(item => item.image?.get_stage() && item !== showDesktop);
    }

    /** px that all on the dock takes along the edge */
    get _total() {
        const {placement, skin, vertical} = this._dock;
        return placement.naturalSize()[vertical ? 1 : 0] + (skin?.on ? skin.outside + skin.claimed : 0);
    }

    /** px of that for the title of a song, if it is shown */
    get _songRoom() {
        return this._dock.widgets.reduce((sum, widget) => sum + (widget.titleRoom ?? 0), 0);
    }

    get _room() {
        const {monitor: m, vertical, placement, isTaskbar} = this._dock;
        return (vertical ? m.y + m.height - placement.topEdge : m.width) - (isTaskbar ? 0 : 2 * placement.gap);
    }

    /**
     * The largest that icons and titles can be if all takes `total` px: [px, px, too many]; Infinity: as large as the
     * user likes. And how many px are too many with icons that large.
     */
    _limits(total) {
        const dock = this._dock, along = dock.vertical ? 'height' : 'width', scale = scaleFactor();
        if (dock.skin?.on) { // all of it is as large as the icons say
            const wide = total * this._wantedIcon / this.iconSize;
            const room = this._room - (dock.moreApps.gone.length ? SPARE : 0);
            return wide <= room ? NO_LIMITS
                : [Math.max(LEAST_ICON, Math.floor(this._wantedIcon * room / wide)), Infinity, wide - room];
        }
        const items = this._items.filter(item => item !== dock.moreApps);
        const titles = items.filter(item => item.frame.hasTitle).length;
        const icons = items.reduce((sum, item) => sum + item.image[along], 0);
        const others = total - icons - titles * this.titleWidth * scale;
        const isLimited = this._iconLimit < Infinity || this._titleLimit < Infinity ||
            dock.moreApps.gone.length > 0;
        const room = this._room - others - (isLimited ? SPARE : 0);

        const wantedIcons = icons * this._wantedIcon / this.iconSize;
        if (wantedIcons + titles * this._wantedTitle * scale <= room)
            return NO_LIMITS;
        const title = titles ? Math.floor((room - wantedIcons) / titles / scale) : 0;
        if (title >= LEAST_TITLE)
            return [Infinity, title, 0];
        const roomForIcons = room - titles * LEAST_TITLE * scale;
        return [Math.max(LEAST_ICON, Math.floor(this._wantedIcon * roomForIcons / wantedIcons)),
            titles ? LEAST_TITLE : Infinity, wantedIcons - roomForIcons];
    }
}
