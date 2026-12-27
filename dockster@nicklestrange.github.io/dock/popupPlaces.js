// SPDX-License-Identifier: GPL-2.0-or-later
//
// Where things pop up: GNOME's notifications (setting `notifications-at`), its pop-ups for the volume, brightness and
// so on (`system-popups-at`), and what apps pop up themselves, as far as they say that is what it is. They stay clear
// of the dock. With the settings as they came, GNOME's are where they always were, but for a volume pop-up that a dock
// at the bottom would cover: that is just above it.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';

import {InjectionManager} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {MessageTray} from 'resource:///org/gnome/shell/ui/messageTray.js';

import {scaleFactor} from './util.js';

const {START, CENTER, END} = Clutter.ActorAlign;
const GAP = 8; // px from the dock
const EDGE = 16; // px from the edges of the screen, for GNOME's pop-ups and apps' own
const USUAL = 'top';
const [SLIDE, SLIDE_MS] = [24, 200]; // px and time a notification at the bottom takes to come and go
const SETTLE_MS = 120; // an app may put its own somewhere right after opening it

/**
 * 'bottom-left' -> [START, END]. An actor from right to left has its start on the right: a PC in Arabic and the like.
 */
function alignsOf(place, {text_direction: direction} = {}) {
    const [left, right] = direction === Clutter.TextDirection.RTL ? [END, START] : [START, END];
    const [first, second] = place === 'centre' ? ['centre'] : place.split('-');
    return [{left, right}[second] ?? CENTER, {top: START, bottom: END}[first] ?? CENTER];
}

export class PopupPlaces {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._osds = [];
        this._bin = Main.messageTray._bannerBin; // what GNOME's notifications come in
        this._bin.connectObject('destroy', () => (this._bin = null), this);
        this._toasts = new Set(); // windows that say they are notifications
        this._injections = new InjectionManager();
        const place = () => this._placeBanner();
        const come = isNew => this._comeUpwards(isNew);
        const leave = () => this._leave();
        this._injections.overrideMethod(MessageTray.prototype, '_updateShowingNotification',
            original => function (...args) {
                const isNew = !this._bannerBin.opacity;
                place();
                original.call(this, ...args);
                come(isNew);
            });
        this._injections.overrideMethod(MessageTray.prototype, '_hideNotification', original => function (...args) {
            original.call(this, ...args);
            leave();
        });
        this._settings.connectObject('changed::notifications-at', () => {
            this._placeBanner();
            this._placeToasts();
        }, this);
        global.display.connectObject('window-created', (_display, window) => this._follow(window), this);
        Main.layoutManager.connectObject('monitors-changed', () => this._followOsds(), this);
        this._followOsds();
    }

    // ---- Room ----

    /** px the dock takes of this display, from each edge. */
    _taken(index, {evenHidden}) {
        const dock = this._docks.on(index);
        const rect = dock?.placement.shownRect();
        const m = Main.layoutManager.monitors[index];
        const taken = {left: 0, right: 0, top: 0, bottom: 0};
        if (rect && m && !dock.free.on && (evenHidden || dock.autohide.shown)) {
            taken[dock.position] = GAP * scaleFactor() + {
                left: rect.x + rect.width - m.x, right: m.x + m.width - rect.x,
                top: rect.y + rect.height - m.y, bottom: m.y + m.height - rect.y,
            }[dock.position];
        }
        return taken;
    }

    /** What the top bar takes. */
    _top(index) {
        const {panelBox, primaryIndex} = Main.layoutManager;
        return panelBox.visible && index === primaryIndex ? panelBox.height : 0;
    }

    // ---- GNOME's notifications ----

    _placeBanner() {
        const place = this._settings.get_string('notifications-at'), bin = this._bin;
        const {primaryIndex, primaryMonitor: m, panelBox} = Main.layoutManager;
        if (!bin)
            return;
        [bin.x_align, bin.y_align] = alignsOf(place, bin);
        if (!m) {
            bin.style = null;
            return;
        }
        // GNOME keeps them within the work area, if the top bar is there, and that may be without the dock's part
        // already.
        const area = panelBox.visible ? Main.layoutManager.getWorkAreaForMonitor(primaryIndex) : m;
        const taken = this._taken(primaryIndex, {evenHidden: true}); // (a hidden dock may come out under the pointer)
        // In its style: GNOME reads the margins from there again when it is pointed at, and it would jump.
        const margins = [
            taken.top - (area.y - m.y),
            place === USUAL ? 0 : taken.right - (m.x + m.width - area.x - area.width),
            taken.bottom - (m.y + m.height - area.y - area.height),
            place === USUAL ? 0 : taken.left - (area.x - m.x),
        ];
        bin.style = `margin: ${margins.map(px => `${Math.max(0, px) / scaleFactor()}px`).join(' ')};`;
    }

    /**
     * At the bottom it comes from below, where GNOME has it come from above; isNew: it isn't there yet, not even in
     * part.
     */
    _comeUpwards(isNew) {
        const bin = this._bin, atBottom = bin?.y_align === END;
        if (!bin)
            return;
        if (isNew || !atBottom)
            bin.translation_y = atBottom ? SLIDE * scaleFactor() : 0;
        bin.ease({translation_y: 0, duration: SLIDE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    /** And goes back there. */
    _leave() {
        const fade = this._bin?.get_transition('opacity');
        if (!fade)
            return; // gone at once
        // GNOME's goes past 0, which is nearly 255 again: a flash
        fade.set_progress_mode(Clutter.AnimationMode.EASE_OUT_QUAD);
        if (this._bin.y_align === END)
            this._bin.ease({
                translation_y: SLIDE * scaleFactor(),
                duration: SLIDE_MS,
                mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            });
    }

    // ---- GNOME's pop-ups ----

    _followOsds() {
        this._osds.forEach(osd => osd.disconnectObject(this));
        this._osds = Main.osdWindowManager._osdWindows.filter(Boolean);
        for (const osd of this._osds) {
            osd.connectObject('notify::visible', () => {
                if (osd.visible)
                    this._placeOsd(osd);
            }, 'destroy', () => (this._osds = this._osds.filter(other => other !== osd)), this);
        }
    }

    _placeOsd(osd) {
        const index = osd._monitorIndex;
        const taken = this._taken(index, {evenHidden: false});
        const edge = EDGE * scaleFactor();
        const place = this._settings.get_string('system-popups-at');
        [osd.x_align, osd.y_align] = alignsOf(place, osd);
        const own = osd._hbox.get_theme_node().get_margin(St.Side.BOTTOM); // the theme keeps it off the bottom
        osd.set({
            margin_top: osd.y_align === START ? Math.max(this._top(index) + edge, taken.top) : 0,
            margin_bottom: osd.y_align === END ? Math.max(0, taken.bottom - own) : 0,
            margin_left: place.endsWith('left') ? Math.max(edge, taken.left) : 0,
            margin_right: place.endsWith('right') ? Math.max(edge, taken.right) : 0,
        });
    }

    // ---- Apps' own ----

    _follow(window) {
        if (window.get_window_type() !== Meta.WindowType.NOTIFICATION || window.is_override_redirect())
            return;
        this._toasts.add(window);
        window.connectObject(
            'shown', () => this._placeToasts(),
            'size-changed', () => this._queueToasts(),
            'position-changed', () => this._queueToasts(),
            'unmanaged', () => {
                window.disconnectObject(this);
                this._toasts.delete(window);
                this._placeToasts();
            }, this);
    }

    _queueToasts() {
        this._toastsId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
            this._toastsId = 0;
            this._placeToasts();
            return GLib.SOURCE_REMOVE;
        });
    }

    /**
     * One beside the other, from the edge towards the middle. Where the app has them, if notifications are where GNOME
     * has them.
     */
    _placeToasts() {
        const place = this._settings.get_string('notifications-at');
        const index = Main.layoutManager.primaryIndex;
        const m = Main.layoutManager.primaryMonitor, edge = EDGE * scaleFactor();
        if (place === USUAL || !m)
            return;
        const [across, down] = alignsOf(place), taken = this._taken(index, {evenHidden: true});
        const [left, right] = [m.x + Math.max(edge, taken.left), m.x + m.width - Math.max(edge, taken.right)];
        let y = down === START
            ? m.y + Math.max(this._top(index) + edge, taken.top)
            : m.y + m.height - Math.max(edge, taken.bottom);
        for (const window of this._toasts) {
            const {x: nowX, y: nowY, width, height} = window.get_frame_rect();
            const x = {[START]: left, [CENTER]: m.x + (m.width - width) / 2, [END]: right - width}[across];
            const top = down === START ? y : y - height;
            if (Math.round(x) !== nowX || Math.round(top) !== nowY)
                window.move_frame(true, Math.round(x), Math.round(top));
            y += (down === START ? 1 : -1) * (height + GAP * scaleFactor());
        }
    }

    stop() {
        if (this._toastsId)
            GLib.Source.remove(this._toastsId);
        this._toastsId = 0;
        this._injections.clear();
        this._settings.disconnectObject(this);
        global.display.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        this._toasts.forEach(window => window.disconnectObject(this));
        this._toasts.clear();
        const usual = {margin_top: 0, margin_bottom: 0, margin_left: 0, margin_right: 0, x_align: CENTER};
        for (const osd of this._osds) {
            osd.disconnectObject(this);
            osd.set({...usual, y_align: END});
        }
        this._osds = [];
        this._bin?.disconnectObject(this);
        this._bin?.set({style: null, ...usual, y_align: START, translation_y: 0});
        this._bin = null;
    }
}
