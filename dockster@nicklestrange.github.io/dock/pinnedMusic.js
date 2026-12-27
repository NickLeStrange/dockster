// SPDX-License-Identifier: GPL-2.0-or-later
//
// What is playing, over all windows and on every workspace, until the user closes it. It can be moved anywhere, and is
// there again after the next login. While something fills the screen it is out of the way, unless the user wants it
// there too.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {displayAt, placeFor} from './keptPlace.js';
import {MusicPanel} from './musicPanel.js';
import {panelLook, PanelSkin, setInk, setUnblurred} from './panelSkin.js';
import {onDrag} from './pointerDrag.js';
import {setReading} from './reading.js';
import {scaleFactor} from './util.js';

const GAP = 24; // px from the corner, at first
const CLEAR = 'background-color: transparent; border-color: transparent; box-shadow: none;';

export class PinnedMusic {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._settings.connectObject('changed', (_settings, key) => {
            if (key === 'music-pinned')
                this._sync();
            else if (key === 'music-over-fullscreen')
                this._remake();
            else if (/^(panels-|transparen)/.test(key))
                this.match();
        }, this);
        Main.layoutManager.connectObject('monitors-changed', () => this._place(), this);
        Main.overview.connectObject('showing', () => this._syncSeen(), 'hidden', () => this._syncSeen(), this);
        this._sync();
    }

    get isOpen() {
        return this._settings.get_boolean('music-pinned');
    }

    open() {
        this._settings.set_boolean('music-pinned', true);
    }

    close() {
        this._settings.set_boolean('music-pinned', false);
    }

    /** Something else plays, or nothing. */
    sync() {
        this.panel?.sync();
    }

    _sync() {
        if (this.isOpen && !this.actor)
            this._make();
        else if (!this.isOpen)
            this._remove();
    }

    _remake() {
        this._remove();
        this._sync();
    }

    _make() {
        const isOver = this._settings.get_boolean('music-over-fullscreen');
        this.panel = new MusicPanel(this._docks, {pin: () => this.close(), isPinned: true});
        this._frame = new St.Bin({style_class: 'popup-menu-content dockster-pinned', child: this.panel});
        this.actor = new St.Widget({
            style_class: 'dockster-stack',
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            accessible_name: _('Music'),
        });
        this.actor.add_child(this._frame);
        Main.layoutManager.addTopChrome(this.actor, {trackFullscreen: !isOver});
        setReading(this.actor);
        if (isOver) // GNOME would leave a full screen to draw straight on the display
            global.compositor.disable_unredirect();
        this._isOver = isOver;
        Main.ctrlAltTabManager.addGroup(this.actor, _('Music'), 'audio-x-generic-symbolic');
        this.match();
        let start = null;
        onDrag(this.actor, {
            begun: () => (start = [this.actor.x, this.actor.y]),
            moved: (dx, dy, x, y) => this._put(start[0] + dx, start[1] + dy, this._displayWith(x, y)),
            ended: () => {
                start = null;
                const {x, y, width, height} = this.actor;
                this._settings.set_value('music-place',
                    new GLib.Variant('(sii)', placeFor(this._docks, {x, y, width, height})));
            },
        });
        this.actor.connect('notify::size', () => start || this._queuePlace()); // (not under the user's hand)
        this._place();
        this._syncSeen();
    }

    /** In the colours of the other panels. */
    match() {
        if (!this.actor)
            return;
        const node = this._frame.get_theme_node(), {red, green, blue} = node.get_background_color();
        this._theme ??= {colour: [red, green, blue],
            radius: Math.round(node.get_border_radius(St.Corner.TOPLEFT) / scaleFactor())};
        const look = panelLook(this._docks, this._theme);
        setInk(this.actor, look, this._theme);
        this._skin?.destroy();
        this._skin = look ? new PanelSkin() : null;
        if (look) {
            this.actor.insert_child_at_index(this._skin, 0);
            this._skin.setLook(look);
        }
        setUnblurred(this._frame, Boolean(look));
        this._frame.set_style(look ? CLEAR : null);
    }

    _displayWith(x, y) {
        const m = Main.layoutManager.monitors.find(({x: left, y: top, width, height}) =>
            x >= left && x < left + width && y >= top && y < top + height);
        return m ?? Main.layoutManager.primaryMonitor;
    }

    /** There, or as near as all of it can be seen. */
    _put(x, y, m, gap = 0) {
        const [, , width, height] = this.actor.get_preferred_size();
        const within = (value, low, room) => Math.round(Math.max(low, Math.min(value, low + room)));
        this.actor.set_position(within(x, m.x, m.width - width - gap),
            within(y, m.y, m.height - height));
    }

    _queuePlace() {
        this._placeId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._placeId = 0;
            this._place();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Where the user left it; at first in the corner at the top, below the top bar. */
    _place() {
        if (!this.actor)
            return;
        const [connector, x, y] = this._settings.get_value('music-place').deepUnpack();
        const known = displayAt(this._docks, connector);
        const m = known ?? Main.layoutManager.primaryMonitor;
        const gap = GAP * scaleFactor();
        if (known)
            this._put(m.x + x, m.y + y, m);
        else if (m)
            this._put(m.x + m.width, m.y + Main.layoutManager.panelBox.height + gap, m, gap);
    }

    /** The overview has its own things to show. */
    _syncSeen() {
        if (this.actor)
            this._frame.visible = !Main.overview.visible;
        if (this._skin)
            this._skin.visible = !Main.overview.visible;
    }

    _remove() {
        if (this._placeId)
            GLib.Source.remove(this._placeId);
        this._placeId = 0;
        if (!this.actor)
            return;
        if (this._isOver)
            global.compositor.enable_unredirect();
        this.actor.destroy();
        this.actor = this.panel = this._frame = this._skin = this._theme = null;
    }

    stop() {
        this._remove();
        this._settings.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        Main.overview.disconnectObject(this);
    }
}
