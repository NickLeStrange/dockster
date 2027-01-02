// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a panel has behind it, if the user wants more than the theme's colour: one of their own or a gradient,
// see-through, and with Blur my Shell a blur. For what opens from the dock (popup.js), the notes' board, and widgets on
// the desktop.
//
// Blur my Shell blurs behind what has a certain style class, with the round corners that has, and gives it another
// class once it does. It looks for them in what is added to the stage's own group, and among the windows.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {cssColour, isLight, parseColour} from '../shared/colours.js';
import {average} from '../shared/gradients.js';
import {GradientFill} from './backdrop.js';
import {PLAIN_PANEL} from './contrast.js';
import {coloursOf} from './look.js';
import {PanelFrame} from './superFrame.js';
import {scaleFactor, toggleStyleClass} from './util.js';

const WANTED = 'bms-popup-blur-target';
const NOT_WANTED = 'bms-popup-blur-skip';
const BLURRED = 'bms-popup-blurred';
/** The blur goes along at once when its panel changes, instead of once that has come to rest. */
export const AT_ONCE = 'bms-redraw-blur-instant';

/**
 * How panels look: {colour, gradient, opacity, radius, blur, isChosen, isPlain, dress: a super theme's
 * (superPanels.js)}, or null: as the theme has them. theme: {colour, radius} of that
 */
export function panelLook(docks, theme) {
    const {settings} = docks;
    if (docks.contrast.on)
        return {...theme, ...PLAIN_PANEL};
    const {look: superLook} = docks.superPanels;
    if (superLook)
        return {...superLook, blur: settings.get_boolean('panels-blur')};
    const style = settings.get_string('panels-style');
    const opacity = 1 - settings.get_int('panels-transparency') / 100;
    const own = {
        ...theme,
        gradient: null,
        opacity,
        blur: settings.get_boolean('panels-blur'),
        isChosen: style === 'own',
    };
    if (style === 'dock' && docks.all.length) {
        const {colour, gradient, opacity: dockOpacity, chosen} = docks.all[0].look.background;
        return {...own, colour, gradient, opacity: dockOpacity, isChosen: chosen};
    }
    if (style === 'own') {
        const fill = settings.get_string('panels-fill');
        const gradient = {
            style: fill,
            angle: settings.get_int('panels-gradient-angle'),
            colours: coloursOf(settings, 'panels-gradient-colours'),
        };
        return {
            ...own,
            colour: parseColour(settings.get_string('panels-colour')) ?? theme.colour,
            gradient: fill === 'solid' ? null : gradient,
        };
    }
    return opacity < 1 ? own : null;
}

/** The one colour that says most about it. */
export const mainColour = ({colour, gradient}) => gradient ? average(gradient.colours) : colour;

/** What is on a panel shows on it, also where the theme is dark and the panel light, or the other way round. */
export function setInk(actor, look, theme) {
    const light = look && isLight(mainColour(look));
    toggleStyleClass(actor, 'dockster-super-panel', look?.dress);
    const differs = Boolean(look) && !look.dress && light !== isLight(theme.colour); // (a super theme says it all)
    toggleStyleClass(actor, 'dockster-panel-light', differs && light);
    toggleStyleClass(actor, 'dockster-panel-dark', differs && !light);
}

/** This is never blurred itself: what it stands on is. */
export const setUnblurred = (actor, on) => toggleStyleClass(actor, NOT_WANTED, on);

const CLEAR = 'background-color: transparent; border-color: transparent; box-shadow: none;';

/** Has a panel that isn't opened from the dock look as those that are. */
export class PanelDress {
    /** frame: in actor, with GNOME's class for what is in a menu */
    constructor(docks, actor, frame) {
        Object.assign(this, {_docks: docks, _actor: actor, _frame: frame});
    }

    /** What is behind it, or null: only the theme's colour. */
    get skin() {
        return this._skin ?? null;
    }

    /** {colour, radius} of the theme */
    get theme() {
        return this._theme;
    }

    /** Once it is on the stage, and whenever the settings change. Returns the look (panelLook()). */
    match() {
        const node = this._frame.get_theme_node(), {red, green, blue} = node.get_background_color();
        this._theme ??= {colour: [red, green, blue],
            radius: Math.round(node.get_border_radius(St.Corner.TOPLEFT) / scaleFactor())};
        const look = panelLook(this._docks, this._theme);
        setInk(this._actor, look, this._theme);
        this._skin?.destroy();
        this._skin = look ? new PanelSkin() : null;
        if (look) {
            this._actor.insert_child_at_index(this._skin, 0);
            this._skin.setLook(look);
        }
        setUnblurred(this._frame, Boolean(look));
        this._frame.set_style(look ? `${CLEAR}${look.dress ? ` padding: ${look.dress.padding}px;` : ''}` : null);
        return look;
    }
}

export const PanelSkin = GObject.registerClass({
    Signals: {'blurred-changed': {}},
}, class PanelSkin extends St.Widget {
    constructor() {
        super({
            name: 'docksterPanel',
            style_class: AT_ONCE,
            reactive: false,
            layout_manager: new Clutter.BinLayout(),
            x_expand: true,
            y_expand: true,
        });
        this.connect('notify::style-class', () => {
            if (this.blurred === this._wasBlurred)
                return;
            this._wasBlurred = this.blurred;
            if (this._look)
                this.setLook(this._look);
            this.emit('blurred-changed');
        });
        this._wasBlurred = false;
    }

    /** Its frame reaches over its edges. */
    vfunc_allocate(box) {
        super.vfunc_allocate(box);
        this._frame?.place(box.get_width(), box.get_height());
    }

    get wantsBlur() {
        return this.has_style_class_name(WANTED);
    }

    get blurred() {
        return this.has_style_class_name(BLURRED);
    }

    /** look: from panelLook(), or as it. The blur is the background, unless a colour was chosen: that goes over it. */
    setLook(look) {
        this._look = look;
        const {colour, gradient, opacity, glass = 0.35, radius, blur} = look;
        const alpha = this.blurred && !look.isChosen ? Math.min(opacity, glass) : opacity;
        toggleStyleClass(this, WANTED, blur && opacity < 1);
        const edge = look.isPlain || !isLight(mainColour(look)) ? [255, 255, 255] : [0, 0, 0];
        this.set_style(`background-color: ${cssColour(colour, gradient ? 0 : alpha)}; border-radius: ${radius}px; ` +
            `border: ${look.isPlain ? '2px' : look.dress ? '0' : '1px'} solid ` +
            `${cssColour(edge, look.isPlain ? 1 : 0.14 * Math.min(1, opacity * 2))};`);
        if (!look.dress || !this._frame?.isFor(look.dress)) { // (drawing one takes long)
            this._frame?.destroy();
            this._frame = look.dress ? new PanelFrame(look.dress) : null;
            if (this._frame)
                this.add_child(this._frame);
        }
        if (gradient) {
            if (!this._fill) {
                this._fill = new GradientFill({x_expand: true, y_expand: true});
                this.add_child(this._fill);
            }
            this._fill.setLook({gradient, alpha, radii: [radius, radius, radius, radius]});
        } else {
            this._fill?.destroy();
            this._fill = null;
        }
    }
});
