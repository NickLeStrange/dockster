// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a widget on the desktop is on, if the user wants that: a panel (panelSkin.js), a little larger than it.

import GLib from 'gi://GLib';

import {parseColour} from '../shared/colours.js';
import {PLAIN_PANEL} from './contrast.js';
import {PanelSkin} from './panelSkin.js';
import {scaleFactor} from './util.js';

const ROOM = 8; // px, around the widget
const RADIUS = 18; // px

export class DesktopPanel {
    /**
     * item: with its `icon`, in the DesktopArea it is on. The panel is behind all areas, where Blur my Shell finds it.
     */
    constructor(item) {
        this._item = item;
        this._area = item.get_parent();
        this.skin = new PanelSkin();
        this._layer = this._area.get_parent();
        this._layer.insert_child_at_index(this.skin, 0);
        item.connectObject('notify::allocation', () => this._queuePlace(), 'notify::opacity', () => this._fade(), this);
        item.icon.connectObject('notify::allocation', () => this._queuePlace(), this);
        this._queuePlace();
    }

    /** Not at once: what is told of is still being laid out. */
    _queuePlace() {
        this._placeId ||= GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._placeId = 0;
            this._place();
            return GLib.SOURCE_REMOVE;
        });
    }

    sync() {
        const {settings} = this._area;
        this.skin.setLook({
            colour: parseColour(settings.get_string('desktop-panel-colour')) ?? [30, 30, 30],
            gradient: null,
            radius: RADIUS,
            isChosen: true,
            opacity: 1 - settings.get_int('desktop-panel-transparency') / 100,
            blur: settings.get_boolean('desktop-blur'),
            ...this._area.docks.contrast.on ? PLAIN_PANEL : {},
        });
        const {wantsBlur} = this.skin;
        if (wantsBlur && this._wantedBlur === false) { // Blur my Shell looks at what is added
            this._layer.remove_child(this.skin);
            this._layer.insert_child_at_index(this.skin, 0);
        }
        this._wantedBlur = wantsBlur;
        this._place();
        this._fade();
    }

    _place() {
        const {_item: item, _area: area} = this, {icon} = item;
        this.skin.visible = item.has_allocation() && icon.has_allocation();
        if (!this.skin.visible)
            return; // it is told when it has a place
        const outer = item.get_allocation_box();
        const inner = icon.get_allocation_box();
        const room = ROOM * scaleFactor();
        this.skin.set({
            x: Math.round(area.x + outer.x1 + inner.x1 - room),
            y: Math.round(area.y + outer.y1 + inner.y1 - room),
            width: Math.round(inner.get_width() + 2 * room),
            height: Math.round(inner.get_height() + 2 * room),
        });
    }

    /** It goes along while its widget is dragged. */
    _fade() {
        this.skin.opacity = this._item.opacity;
    }

    destroy() {
        if (this._placeId)
            GLib.Source.remove(this._placeId);
        this._placeId = 0;
        this._item.disconnectObject(this);
        this._item.icon.disconnectObject(this);
        this.skin.destroy();
    }
}
