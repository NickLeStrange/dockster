// SPDX-License-Identifier: GPL-2.0-or-later
//
// The bar for a state of progress.js: filled as far as the task is; for an app that is busy without saying how far, a
// throbber: a light gliding back and forth.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {cssFill} from '../shared/colours.js';
import {scaleFactor} from './util.js';

export const THICKNESS = 4; // px
const GLIDE = 0.35; // of the bar
const GLIDE_MS = 900;
const FILL_MS = 200;

export const ProgressBar = GObject.registerClass(
class ProgressBar extends St.Widget {
    /** At the bottom of its parent. */
    constructor() {
        super({
            visible: false,
            clip_to_allocation: true,
            layout_manager: new Clutter.FixedLayout(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.END,
            y_expand: true,
        });
        this._fill = new St.Widget();
        this.add_child(this._fill);
        this._state = null;
        this._isSeen = true;
        this.connect('notify::mapped', () => {
            if (this.mapped && this._state === 'busy')
                this._throb(); // what isn't on the screen can't move
        });
    }

    /** The throbber waits while the dock is out of sight. */
    syncSeen(isSeen) {
        this._isSeen = isSeen;
        const glide = this._fill.get_transition('glide');
        if (isSeen)
            glide?.start();
        else
            glide?.pause();
    }

    get state() {
        return this._state;
    }

    /**
     * width: in pixels of the screen; colours: [r, g, b], several for a gradient; track: of what isn't filled yet, in
     * CSS
     */
    setState(state, {width, colours, track}) {
        const look = `${width} ${colours.join()} ${track}`;
        if (state === this._state && look === this._look)
            return; // (a throbber goes on where it is)
        const before = this._state;
        this._state = state;
        this._look = look;
        this.visible = state !== null;
        if (state === null) {
            this._fill.remove_all_transitions();
            return;
        }
        const height = THICKNESS * scaleFactor();
        this.set_size(width, height);
        this.set_style(`border-radius: 2px; background-color: ${track};`);
        this._fill.set_style(`border-radius: 2px; ${cssFill(colours)}`);
        this._fill.height = height;
        if (state === 'busy') {
            this._throb();
            return;
        }
        const filled = Math.max(height, Math.round(width * state));
        if (typeof before === 'number') {
            this._fill.ease({width: filled, duration: FILL_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        } else {
            this._fill.remove_all_transitions();
            this._fill.set({width: filled, translation_x: 0});
        }
    }

    _throb() {
        const {width} = this;
        this._fill.remove_all_transitions();
        this._fill.width = Math.round(width * GLIDE);
        const way = width - this._fill.width;
        this._fill.translation_x = way / 2; // where it stays with animations off
        if (!this.mapped || !St.Settings.get().enable_animations)
            return;
        const glide = new Clutter.PropertyTransition({
            property_name: 'translation-x',
            duration: GLIDE_MS,
            progress_mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD,
            repeat_count: -1,
            auto_reverse: true,
        });
        glide.set_from(0);
        glide.set_to(way);
        this._fill.add_transition('glide', glide);
        if (!this._isSeen)
            glide.pause();
    }
});
