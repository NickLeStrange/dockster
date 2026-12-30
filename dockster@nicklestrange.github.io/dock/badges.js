// SPDX-License-Identifier: GPL-2.0-or-later
//
// The badges on an app's icon (shared/badges.js): its notifications, a loudspeaker that mutes it with a click, and a
// button that pauses what it plays. In the slot of a super theme they are on the corners of that, over its
// frame and larger, and look as the theme says.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {badgeAspect, badgeHeight, badgesFor, badgeSpot, drawBadge} from '../shared/badges.js';
import {ALL_BUTTONS} from './buttons.js';
import {Face} from './face.js';
import {IconImage} from './iconImage.js';
import {Overlay} from './overlay.js';
import {scaleFactor} from './util.js';

/** How wide it is for its height. */
const aspectOf = ({shape, what}) => badgeAspect(shape, typeof what === 'string' ? what : '');
const LEAST_IN_SLOT = 18; // px, so that they can be read and clicked

export const Badges = GObject.registerClass(
class Badges extends St.Widget {
    /** Over the picture of an icon. */
    constructor(settings, picture) {
        super({layout_manager: new Clutter.FixedLayout()});
        this._settings = settings;
        this._skin = null; // of the slot it is in
        this._images = [];
        this._overPicture = new Overlay(picture);
        this.add_constraint(this._overPicture);
    }

    /**
     * state: {count, sound, media, name, toggles: {sound(), media()}}, the last for clicks on those; size of the icon,
     * and how large it gets
     */
    setState(state, size, zoom) {
        this._last = [state, size, zoom];
        const places = badgesFor(this._settings, state), skin = this._skin;
        if (skin)
            size = skin.slotSize;
        const heights = places.map(([, badges]) =>
            badgeHeight(this._settings, size, badges, skin ? LEAST_IN_SLOT : undefined));
        // (they are asked for each time, as they may be there now)
        const drawn = places.map(([, badges], i) => badges.map(badge => skin?.makeBadge(badge.kind, heights[i],
            aspectOf(badge)) ?? null));
        const look = JSON.stringify([places, heights, size, zoom, scaleFactor(),
            drawn.map(all => all.map(one => one?._folder))]);
        this._toggles = state.toggles;
        if (look === this._look) { // one that is being clicked stays
            drawn.flat().forEach(one => one?.destroy());
            return;
        }
        this._look = look;
        this.destroy_all_children();
        this._images = [];
        for (const [at, [place, badges]] of places.entries()) {
            const height = heights[at];
            let width = 0;
            const actors = badges.map((badge, i) => {
                const actor = this._make(badge, height, zoom, state.name, drawn[at][i]);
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

    /** They take no room from what they are on. */
    vfunc_get_preferred_width() {
        return [0, 0];
    }

    vfunc_get_preferred_height() {
        return [0, 0];
    }

    /** There may be new pictures for them. */
    refresh() {
        if (this._last)
            this.setState(...this._last);
    }

    /** In a slot (superSlot.js), over all of that: frame is what its layers are in, and skin says how it looks. */
    lift(frame, skin) {
        this._home ??= this.get_parent();
        this._skin = skin;
        this._overPicture.enabled = false; // the slot says where they are
        this._moveTo(frame);
        this.refresh();
    }

    /** Over the picture again. */
    drop() {
        if (!this._home)
            return;
        this._skin = null;
        this._overPicture.enabled = true;
        this._moveTo(this._home);
        this._home = null;
        this.refresh();
    }

    _moveTo(parent) {
        this.get_parent().remove_child(this);
        parent.add_child(this);
    }

    /** What the badges are on, as a button. */
    get _icon() {
        let actor = this.get_parent();
        while (!(actor instanceof St.Button))
            actor = actor.get_parent();
        return actor;
    }

    /** drawn: how the theme has it, or null */
    _make(badge, height, zoom, name, drawn) {
        badge.aspect = aspectOf(badge);
        const image = drawn ? this._dress(badge, height, drawn) : new IconImage(size =>
            new Face(size * badge.aspect, size, (cr, w, h) => drawBadge(cr, w, h, badge)));
        if (!drawn) {
            image.setSize(height, zoom, badge.aspect);
            this._images.push(image);
        }
        if (badge.kind === 'badge')
            return image;
        const button = new St.Button({
            style_class: 'dockster-sound',
            child: image,
            button_mask: ALL_BUTTONS,
            accessible_name: `${badge.does} ${name}`,
        });
        if (drawn)
            button.connect('notify::hover', () => drawn.setState('hover', button.hover));
        button.connect('clicked', (_b, which) => {
            if (which === Clutter.BUTTON_PRIMARY)
                this._toggles[badge.kind]();
            else
                this._icon.emit('clicked', which); // its menu, or a new window
        });
        return button;
    }

    _dress({kind, what, aspect}, height, drawn) {
        const holder = new St.Widget({layout_manager: new Clutter.FixedLayout(),
            width: height * aspect * scaleFactor(), height: height * scaleFactor()});
        holder.add_child(drawn);
        if (kind === 'badge')
            drawn.setFields({count: what});
        else
            drawn.setState(kind === 'sound' ? what.silent ? 'silent' : 'sound' : what.paused ? 'paused' : 'playing', true);
        return holder;
    }

    /** As the icon's picture (iconImage.js). */
    set zoomed(value) {
        this._zoomed = value;
        this._images.forEach(image => (image.zoomed = value));
    }
});
