// SPDX-License-Identifier: GPL-2.0-or-later
//
// Makes what is on the screen larger: all of it, or what is under a lens at the pointer. GNOME's own magnifier does
// that; here it is switched on and off, and told how much. The settings GNOME has for it are the user's, and stay as
// they are: once this is off, it is again as those have it.
//
// The wheel zooms anywhere while Super and Ctrl are held. GNOME has the wheel with Super go to another workspace, and
// asks the same function of its for both.

import Clutter from 'gi://Clutter';
import GDesktopEnums from 'gi://GDesktopEnums';
import Gio from 'gi://Gio';
import St from 'gi://St';

import {InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {notches} from './wheel.js';

const {MagnifierScreenPosition: At} = GDesktopEnums;
const POSITIONS = {
    screen: At.FULL_SCREEN, top: At.TOP_HALF, bottom: At.BOTTOM_HALF, left: At.LEFT_HALF, right: At.RIGHT_HALF,
};
const LENS = [0.36, 0.42]; // of the display: how wide and how high
const NOTHING = 1.01; // times: as good as not larger at all

/** 2×, 2.25× */
export const zoomText = zoom => `${Number(zoom.toFixed(2))}×`;

export class Magnifier {
    constructor(docks) {
        this._settings = docks.settings;
        this._followers = new Set();
        this._before = null; // how GNOME has it, while this does something else with it
        this._injections = new InjectionManager();
        this._settings.connectObject('changed::magnifier-wheel', () => this._syncWheel(),
            'changed::magnifier-shape', () => this._before && this._setShape(),
            'changed::magnifier-most', () => this.isOn && this.setZoom(Math.min(this.zoom, this.most)), this);
        Main.magnifier.connectObject?.('active-changed', () => this._tell(), this);
        this._syncWheel();
    }

    get _region() {
        return Main.magnifier.getZoomRegions()[0] ?? null;
    }

    get isOn() {
        return Main.magnifier.isActive();
    }

    /** How many times larger things are. */
    get zoom() {
        return this.isOn ? this._region?.getMagFactor()[0] ?? 1 : 1;
    }

    get most() {
        return this._settings.get_double('magnifier-most');
    }

    toggle() {
        this.setZoom(this.isOn ? 1 : this._settings.get_double('magnifier-start'));
    }

    /** by: notches of the wheel, or steps */
    turn(by) {
        this.setZoom(this.zoom + by * this._settings.get_double('magnifier-step'));
        const icon = Gio.Icon.new_for_string('edit-find-symbolic');
        Main.osdWindowManager.showOne(global.display.get_current_monitor(), icon, zoomText(this.zoom),
            (this.zoom - 1) / (this.most - 1), 1);
    }

    /** 1 or less: off. */
    setZoom(zoom) {
        const to = Math.min(zoom, this.most);
        if (to < NOTHING) {
            this._switchOff();
        } else {
            if (!this.isOn)
                this._switchOn();
            this._region?.setMagFactor(to, to);
        }
        this._tell();
    }

    _switchOn() {
        const region = this._region;
        if (!region)
            return;
        const [zoom] = region.getMagFactor();
        this._before = {zoom, position: region.getScreenPosition(), isLens: region.isLensMode()};
        region.setMagFactor(1, 1); // it grows from there
        this._setShape();
        Main.magnifier.setActive(true);
    }

    _setShape() {
        const region = this._region, shape = this._settings.get_string('magnifier-shape');
        region.setLensMode(shape === 'lens');
        if (shape !== 'lens') {
            region.setScreenPosition(POSITIONS[shape]);
            return;
        }
        const m = Main.layoutManager.currentMonitor ?? Main.layoutManager.primaryMonitor;
        const [width, height] = [Math.round(m.width * LENS[0]), Math.round(m.height * LENS[1])];
        const [x, y] = global.get_pointer();
        region.setViewPort({x: x - width / 2, y: y - height / 2, width, height});
    }

    /** If GNOME's own setting has it on, that is what the user wants to end. */
    _switchOff() {
        const settings = St.Settings.get();
        if (settings.magnifier_active)
            settings.magnifier_active = false;
        this._giveBack();
        Main.magnifier.setActive(false);
    }

    _giveBack() {
        const region = this._region, before = this._before;
        this._before = null;
        if (!before || !region)
            return;
        region.setLensMode(before.isLens);
        region.setScreenPosition(before.position || At.FULL_SCREEN);
        region.setMagFactor(before.zoom, before.zoom);
    }

    _syncWheel() {
        this._injections.clear();
        if (!this._settings.get_boolean('magnifier-wheel'))
            return;
        this._injections.overrideMethod(Main.wm, 'handleWorkspaceScroll', usual => event => {
            const held = global.display.compositorModifiers | Clutter.ModifierType.CONTROL_MASK;
            if ((event.get_state() & held) !== held)
                return usual.call(Main.wm, event);
            const by = notches(event);
            if (by)
                this.turn(by);
            return Clutter.EVENT_STOP;
        });
    }

    /** changed(): it is on or off now, or makes things larger or less so. Returns what ends that. */
    follow(changed) {
        this._followers.add(changed);
        return () => this._followers.delete(changed);
    }

    _tell() {
        this._followers.forEach(changed => changed());
    }

    stop() {
        this._injections.clear();
        this._settings.disconnectObject(this);
        Main.magnifier.disconnectObject?.(this);
        this._followers.clear();
        if (this._before) {
            this._giveBack();
            Main.magnifier.setActive(St.Settings.get().magnifier_active);
        }
    }
}
