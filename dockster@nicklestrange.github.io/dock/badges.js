// SPDX-License-Identifier: GPL-2.0-or-later
//
// The badges on an app's icon (shared/badges.js): its notifications, a loudspeaker that mutes it with a click, and a
// button that pauses what it plays.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {badgeAspect, badgeHeight, badgesFor, badgeSpot, drawBadge} from '../shared/badges.js';
import {ALL_BUTTONS} from './buttons.js';
import {Face} from './face.js';
import {IconImage} from './iconImage.js';
import {scaleFactor} from './util.js';

export const Badges = GObject.registerClass(
class Badges extends St.Widget {
    /** Over the picture of an icon. */
    constructor(settings, picture) {
        super({layout_manager: new Clutter.FixedLayout()});
        this._settings = settings;
        this._images = [];
        for (const coordinate of [Clutter.BindCoordinate.POSITION, Clutter.BindCoordinate.SIZE])
            this.add_constraint(new Clutter.BindConstraint({source: picture, coordinate}));
    }

    /** state: {count, sound, media, name, toggles: {sound(), media()}}, the last for clicks on those; size of the icon, and how large it gets */
    setState(state, size, zoom) {
        const places = badgesFor(this._settings, state);
        const look = JSON.stringify([places, this._settings.get_int('badge-size'), size, zoom, scaleFactor()]);
        this._toggles = state.toggles;
        if (look === this._look)
            return; // one that is being clicked stays
        this._look = look;
        this.destroy_all_children();
        this._images = [];
        for (const [place, badges] of places) {
            const height = badgeHeight(this._settings, size, badges);
            let width = 0;
            const actors = badges.map(badge => {
                const actor = this._make(badge, height, zoom, state.name);
                actor.x = width * scaleFactor();
                width += height * badge.aspect;
                return actor;
            });
            const [x, y] = badgeSpot(place, size, width, height).map(v => Math.round(v * scaleFactor()));
            for (const actor of actors) {
                actor.set_position(x + Math.round(actor.x), y);
                this.add_child(actor);
            }
        }
        this.zoomed = this._zoomed;
    }

    /** What the badges are on, as a button. */
    get _icon() {
        let actor = this.get_parent();
        while (!(actor instanceof St.Button))
            actor = actor.get_parent();
        return actor;
    }

    _make(badge, height, zoom, name) {
        badge.aspect = badgeAspect(badge.shape, typeof badge.what === 'string' ? badge.what : '');
        const image = new IconImage(size => new Face(size * badge.aspect, size, (cr, w, h) => drawBadge(cr, w, h, badge)));
        image.setSize(height, zoom, badge.aspect);
        this._images.push(image);
        if (badge.kind === 'badge')
            return image;
        const button = new St.Button({style_class: 'dockster-sound', child: image, button_mask: ALL_BUTTONS,
            accessible_name: `${badge.does} ${name}`});
        button.connect('clicked', (_b, which) => {
            if (which === Clutter.BUTTON_PRIMARY)
                this._toggles[badge.kind]();
            else
                this._icon.emit('clicked', which); // its menu, or a new window
        });
        return button;
    }

    /** As the icon's picture (iconImage.js). */
    set zoomed(value) {
        this._zoomed = value;
        this._images.forEach(image => (image.zoomed = value));
    }
});
