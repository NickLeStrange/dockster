// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's background near windows: as one is maximised or comes near (setting solid-when), it fades to a more solid
// look, in the dock's own colours or another, and back. It works whatever the dock's way of hiding, and in the overview
// the dock looks as it always does. AutoHide.update() asks sync() whenever a window moved; the dock draws it
// (DockLook.sync).

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {mix, parseColour} from '../shared/colours.js';

export class SolidBackground {
    /** changed(): it looks otherwise now */
    constructor(dock, changed) {
        this._dock = dock;
        this._wanted = false;
        this._progress = new St.Adjustment({actor: dock, lower: 0, upper: 1, value: 0});
        this._progress.connect('notify::value', changed);
    }

    /** 0: as always, 1: as near a window. */
    get progress() {
        return this._progress.value;
    }

    /** watch: the windows (windowWatch.js) */
    sync(watch) {
        const wanted = this._isWanted(watch);
        if (wanted === this._wanted)
            return;
        this._wanted = wanted;
        this._progress.ease(wanted ? 1 : 0, {
            duration: this._dock.settings.get_int('solid-time'),
            mode: Clutter.AnimationMode.EASE_IN_OUT_QUAD,
        });
    }

    _isWanted(watch) {
        const {settings, monitorIndex, placement} = this._dock;
        const when = settings.get_string('solid-when');
        if (when === 'never' || Main.overview.visible || Main.overview.animationInProgress)
            return false;
        const rect = placement.shownRect();
        return watch.on(monitorIndex).some(window => window.is_maximized()) ||
            when === 'near' && Boolean(rect) && watch.overlaps(monitorIndex, rect, settings.get_int('solid-distance'));
    }

    /** What the background is now. look: as always (DockLook.background) */
    blend(look) {
        const {settings} = this._dock, p = this.progress;
        if (!p)
            return look;
        const opacity = look.opacity + (settings.get_int('solid-opacity') / 100 - look.opacity) * p;
        const to = {
            same: null,
            usual: parseColour(settings.get_default_value('dock-colour').unpack()),
            other: parseColour(settings.get_string('solid-colour')),
        }[settings.get_string('solid-fill')];
        if (!to)
            return {...look, opacity};
        const {gradient} = look;
        return {
            ...look,
            colour: mix(look.colour, to, p),
            // (each of its colours turns into the new one)
            gradient: gradient && p < 1
                ? {...gradient, colours: gradient.colours.map(colour => mix(colour, to, p))}
                : null,
            opacity,
        };
    }

    stop() {
        this._progress.remove_transition('value');
    }
}
