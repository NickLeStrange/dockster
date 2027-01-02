// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a dock's background looks, from the settings, the windows near it (solid.js) and Blur my Shell; backdrop.js draws
// it.

import {isLight, parseColour} from '../shared/colours.js';
import {average} from '../shared/gradients.js';
import {accentColour} from './accent.js';
import {DockBackdrop} from './backdrop.js';
import {PLAIN, PLAIN_BORDER} from './contrast.js';

const CLEAR = {colour: [0, 0, 0], gradient: null, opacity: 0, tint: 0, edge: null};

/** A setting's list of colours: at least two, whatever it says. */
export function coloursOf(settings, key) {
    const colours = settings.get_strv(key).map(parseColour).filter(Boolean);
    return colours.length > 1 ? colours : settings.get_default_value(key).deepUnpack().map(parseColour);
}

export class DockLook {
    /** lightChanged(): the background has turned light or dark, and what is on it has to show on it */
    constructor(dock, lightChanged) {
        this._dock = dock;
        this._settings = dock.settings;
        this._lightChanged = lightChanged;
        this.isLight = false;
    }

    /** In black and white (contrast.js). */
    get isPlain() {
        return this._dock.docks.contrast.on;
    }

    /** The background's gradient, as gradients.js has them, or null: it is one colour. */
    get _gradient() {
        const style = this._settings.get_string('dock-fill');
        if (style === 'solid')
            return null;
        return {
            style,
            angle: this._settings.get_int('gradient-angle'),
            colours: coloursOf(this._settings, 'gradient-colours'),
        };
    }

    /** The background's opacity, 0..1, as set. */
    get _opacity() {
        return this._settings.get_boolean('transparent') ? 1 - this._settings.get_int('transparency') / 100 : 1;
    }

    /**
     * How it looks as set, away from windows (solid.js); the radial dock looks like it too. chosen: the user picked
     * that
     */
    get background() {
        if (this.isPlain)
            return PLAIN;
        const gradient = this._gradient, isAccent = this._settings.get_boolean('dock-accent');
        const colour = isAccent ? accentColour()
            : parseColour(this._settings.get_string('dock-colour')) ??
                parseColour(this._settings.get_default_value('dock-colour').unpack());
        const chosen = Boolean(gradient) || isAccent || this._settings.get_user_value('dock-colour') !== null;
        return {colour, gradient, opacity: this._opacity, chosen};
    }

    /** {width, colour}, or null. */
    get border() {
        if (this.isPlain)
            return PLAIN_BORDER;
        const width = this._settings.get_int('border-width');
        return width
            ? {width, colour: parseColour(this._settings.get_string('border-colour')) ?? [255, 255, 255]}
            : null;
    }

    makeBackdrop() {
        this.backdrop?.destroy();
        this.backdrop = new DockBackdrop(this._dock, {
            blurrable: this._settings.get_boolean('blur-my-shell') && !this.isPlain,
        });
        this.backdrop.connectObject('blurred-changed', () => this.sync(), this);
        this.sync();
    }

    /** Blur my Shell is blurring behind the dock. */
    get blurred() {
        return this.backdrop.blurred;
    }

    sync() {
        // Nothing of ours over a blur that is the background itself, unless the user has chosen it.
        const {blurred, _dock: {placement, skin, solid: {progress}}} = this;
        const {colour, gradient, opacity, chosen} = this.isPlain ? PLAIN : this._dock.solid.blend(this.background);
        this._glass = skin?.on ? skin.glass : null;
        this.backdrop.setLook(this._glass !== null ? {...CLEAR, radius: this._glass} : {
            colour,
            gradient: blurred && !chosen && !progress ? null : gradient,
            opacity: blurred ? 0 : opacity,
            // (without a colour of its own, only as far as it turns solid)
            tint: !blurred ? 0 : chosen ? opacity : this._settings.get_int('solid-opacity') / 100 * progress,
            radius: placement.cornerRadius,
            edge: placement.stuckEdge,
            border: this.border && {...this.border, sides: placement.borderSides},
        });
        const light = isLight(gradient ? average(gradient.colours) : colour) && (chosen || !blurred || progress > 0.5);
        if (light === this.isLight)
            return;
        this.isLight = light;
        this._lightChanged();
    }

    /** A super theme's bar may be of another size now. */
    syncGlass() {
        if (this._dock.skin.glass !== this._glass)
            this.sync();
    }

    /** How far the background reaches past the dock at its start and end, px. */
    setSpread(start, end) {
        // Edge to edge as a taskbar: nowhere to go.
        const room = 1 - this._dock.placement.taskbarProgress;
        const spread = [start, end].map(px => Math.max(0, px) * room);
        this.backdrop.setSpread(...spread);
        this._dock.skin?.setSpread(...spread);
    }

    destroy() {
        this.backdrop.disconnectObject(this);
        this.backdrop.destroy();
    }
}
