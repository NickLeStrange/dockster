// SPDX-License-Identifier: GPL-2.0-or-later
//
// For what is on the radial dock (radial.js), its dock: the very same icons and widgets as on the real one, which it
// asks for whatever isn't its own.

import St from 'gi://St';

import {DockMenus} from './popup.js';

export class RadialHost {
    /**
     * dock: the real one; size: of the icons; does: {hovered(item), used(item), menuChanged()};
     * skin: radialSkin.js, if it wears a super theme
     */
    constructor(actor, dock, size, does, skin = null) {
        this._dock = dock;
        this.docks = dock.docks;
        this.settings = dock.settings;
        this.iconSize = size;
        this.skin = skin;
        this.vertical = this.onlySquares = true; // everything is as wide as it is high
        this.menuManager = new DockMenus(actor);
        this.autohide = {queueCheck: does.menuChanged};
        this.placement = {shownRect: () => ({width: 0, height: 0})}; // menus may use all of the screen
        this.previews = {close: does.used, hoverChanged: does.hovered, syncLabel: does.hovered};
        this.iconDrops = {makeDraggable() {}};
    }

    get monitor() {
        return this._dock.monitor;
    }

    get monitorIndex() {
        return this._dock.monitorIndex;
    }

    get_resource_scale() {
        return this._dock.get_resource_scale();
    }

    get iconZoomMax() {
        return this._dock.iconZoomMax;
    }

    /** Menus are beside what they belong to. */
    get position() {
        return 'left';
    }

    get side() {
        return St.Side.LEFT;
    }

    /** Menus open beside an icon, towards the middle of the screen. */
    sideFor(actor) {
        const [x] = actor.get_transformed_position();
        const [width] = actor.get_transformed_size();
        const m = this.monitor;
        return x + width / 2 < m.x + m.width / 2 ? St.Side.RIGHT : St.Side.LEFT;
    }

    get ink() {
        return this._dock.ink;
    }

    get trackColour() {
        return this._dock.trackColour;
    }

    get progress() {
        return this._dock.progress;
    }

    get browserTabs() {
        return this._dock.browserTabs;
    }

    get showApps() {
        return this._dock.showApps;
    }

    markColours(...args) {
        return this._dock.markColours(...args);
    }

    windowsFor(app) {
        return this._dock.windowsFor(app);
    }

    progressOf(app) {
        return this._dock.progressOf(app);
    }

    progressOfFolder(uri) {
        return this._dock.progressOfFolder(uri);
    }

    groupWith(appId) {
        return this._dock.groupWith(appId);
    }

    renameGroup(key, name) {
        this._dock.renameGroup(key, name);
    }

    separateGroup(key) {
        this._dock.separateGroup(key);
    }

    takeOut(appId) {
        this._dock.takeOut(appId);
    }

    menuProviders() {
        return this._dock.menuProviders();
    }

    openSettings(page) {
        this._dock.openSettings(page);
    }
}
