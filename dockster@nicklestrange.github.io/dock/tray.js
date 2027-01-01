// SPDX-License-Identifier: GPL-2.0-or-later
//
// The system tray: a click opens GNOME's own system menu (sound, network, Bluetooth, brightness, power…) above the
// dock, so all that it can do is there, also what other extensions add to it. It is the top bar's menu, on loan: it
// goes back there once it has closed. Scrolling changes the volume.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Volume from 'resource:///org/gnome/shell/ui/status/volume.js';

import {_} from '../shared/language.js';
import {LookPicture} from './lookPicture.js';
import {StandOff} from './standOff.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';

const STEP = 0.05; // of full volume, for a notch of the wheel
const VOLUME_ICONS = ['muted', 'low', 'medium', 'high'].map(level => `audio-volume-${level}-symbolic`);

export const TrayWidget = GObject.registerClass(
class TrayWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this._followed = [];
        this._quick = Main.panel.statusArea.quickSettings; // GNOME's system menu in the top bar
        this._control = Volume.getMixerControl();
        this._control.connectObject(
            'state-changed', () => this._followSink(),
            'default-sink-changed', () => this._followSink(), this);
        this.connect('scroll-event', (_a, event) => this._onScroll(event));
        this._followSink();
        // GNOME puts its indicators in the top bar one after the other.
        this._quick._indicators.connectObject('child-added', () => this._followIcons(), this);
        this._followIcons();
    }

    get lookKeys() {
        return {dock: 'tray-look', desktop: 'desktop-card-look'};
    }

    get cardText() {
        const [name, ...rest] = this.labelText.split('. ');
        return {name, detail: rest.join('. ')};
    }

    get labelText() {
        const {volume} = this;
        return volume === null ? _('System') : 
            this._sink.is_muted
                ? _('System. Volume: muted')
                : _('System. Volume: {volume}%', {volume: Math.round(volume * 100)});
    }

    // ---- Its icons ----

    /** What the top bar shows for the network and the battery (or power); it knows best. */
    _followIcons() {
        const icons = [this._quick._network, this._quick._system].map(indicator =>
            indicator?.get_children().filter(c => c instanceof St.Icon) ?? []);
        for (const icon of this._followed)
            icon.disconnectObject(this);
        this._followed = icons.flat();
        for (const icon of this._followed)
            icon.connectObject('notify::gicon', () => this._queueRefresh(), 'notify::visible',
                () => this._queueRefresh(), this);
        [this._networkIcons, this._powerIcons] = icons;
        this.refresh();
    }

    _queueRefresh() {
        if (this._refreshId)
            return;
        this._refreshId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._refreshId = 0;
            this.refresh();
            return GLib.SOURCE_REMOVE;
        });
    }

    get _volumeIcon() {
        const {volume} = this;
        const level = !volume || this._sink.is_muted ? 0 : Math.min(3, Math.max(1, Math.ceil(volume * 3)));
        return new Gio.ThemedIcon({name: VOLUME_ICONS[level]});
    }

    makeFace(size, width) {
        const {look: {looks, name, clock}, ink} = this, look = looks.get(name);
        if (look.only) {
            const gicon = look.only === 'volume'
                ? this._volumeIcon
                : new Gio.ThemedIcon({name: 'emblem-system-symbolic'});
            const px = size * scaleFactor();
            const icon = new St.Icon({gicon, icon_size: Math.round(size * 0.7)});
            icon.set_size(px, px);
            return icon;
        }
        const shown = icons => icons.find(icon => icon.visible && icon.gicon)?.gicon;
        const icons = [shown(this._networkIcons) ?? new Gio.ThemedIcon({name: 'network-offline-symbolic'}),
            this._volumeIcon,
            shown(this._powerIcons) ?? new Gio.ThemedIcon({name: 'system-shutdown-symbolic'})];
        const picture = new LookPicture(size, look, {
            ink,
            width,
            clock,
            icons: look.places.map((place, i) => ({place, make: px => new St.Icon({gicon: icons[i], icon_size: px})})),
        });
        if (look.colour)
            picture.style = `color: ${look.colour};`;
        return picture;
    }

    repaint() {
        this.refresh();
    }

    // ---- Volume ----

    _followSink() {
        this._sink?.disconnectObject(this);
        this._sink = this._control.get_default_sink();
        this._sink?.connectObject('notify::volume', () => this._queueRefresh(), 'notify::is-muted',
            () => this._queueRefresh(), this);
        this._queueRefresh();
    }

    /** 0 to 1 (or more, if made louder than that), or null without a sound device. */
    get volume() {
        return this._sink ? this._sink.volume / this._control.get_vol_max_norm() : null;
    }

    _onScroll(event) {
        if (!this._sink || event.get_flags() & Clutter.EventFlags.FLAG_POINTER_EMULATED)
            return Clutter.EVENT_PROPAGATE;
        let steps = {[Clutter.ScrollDirection.UP]: 1,
            [Clutter.ScrollDirection.DOWN]: -1}[event.get_scroll_direction()] ?? 0;
        if (event.get_scroll_direction() === Clutter.ScrollDirection.SMOOTH) {
            steps = -event.get_scroll_delta()[1];
            if (event.get_scroll_flags() & Clutter.ScrollFlags.INVERTED)
                steps = -steps; // up is up, whichever way the page would go
        }
        if (steps)
            this.changeVolume(steps * STEP);
        return Clutter.EVENT_STOP;
    }

    /** by: a part of full volume, up or down */
    changeVolume(by) {
        const full = this._control.get_vol_max_norm(), {volume} = this;
        const wanted = Math.max(0, by > 0 ? Math.max(volume, Math.min(1, volume + by)) : volume + by);
        this._sink.volume = wanted * full;
        this._sink.push_volume();
        if (this._sink.is_muted === wanted > 0)
            this._sink.change_is_muted(!wanted);
        Main.osdWindowManager.showAll(this._volumeIcon, null, wanted, 1);
    }

    // ---- Its menu ----

    get isOpen() {
        return Boolean(this._borrowed) && !this._borrowed.isLeaving;
    }

    activate() {
        const {menu} = this._quick;
        if (menu.isOpen) {
            menu.close();
            return;
        }
        this._borrowed?.giveBack(); // it may still be fading away
        const box = menu._boxPointer;
        const own = {source: menu.sourceActor, alignment: menu._arrowAlignment, side: box._userArrowSide};
        const standOff = new StandOff(box);
        this._borrowed = {
            menu,
            standOff,
            isLeaving: false,
            giveBack: () => {
                menu.disconnectObject(this);
                standOff.destroy();
                menu.sourceActor = own.source;
                menu._arrowAlignment = own.alignment;
                box._userArrowSide = own.side;
                this._borrowed = null;
            },
        };
        menu.sourceActor = this.dock.menuSource ?? this;
        menu._arrowAlignment = 0.5;
        box._userArrowSide = this.dock.sideFor(this);
        menu.connectObject('open-state-changed', (_m, open) => {
            if (!open) {
                // Until it has faded away it stays where it is; the top bar can have it already.
                this._borrowed.isLeaving = true;
                menu.sourceActor = own.source;
                menu._arrowAlignment = own.alignment;
            } else if (this._borrowed.isLeaving) { // by the top bar
                this._borrowed.giveBack();
                box.setPosition(own.source, own.alignment);
            }
            this.dock.autohide.queueCheck();
        }, 'menu-closed', () => {
            this._borrowed.giveBack();
            this.dock.autohide.queueCheck();
        }, this);
        menu.open();
        this.keepPlace();
    }

    /** As far from the dock as all else that opens from it. */
    keepPlace() {
        if (this.isOpen)
            this._borrowed.standOff.sync(this.dock, this._borrowed.menu.sourceActor, this.dock.sideFor(this));
    }

    stop() {
        if (this._borrowed) {
            const {menu, giveBack} = this._borrowed;
            giveBack();
            menu.close(false);
        }
        for (const object of [this._control, this._sink, this._quick._indicators, ...this._followed])
            object?.disconnectObject(this);
        if (this._refreshId) {
            GLib.Source.remove(this._refreshId);
            this._refreshId = 0;
        }
    }
});
