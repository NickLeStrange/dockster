// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a running app is marked on its icon, in the style, place and colour of the settings. Most styles put small marks
// beside the icon, on any side of it, one per window (up to 4); the last three are drawn around it. The app in use has
// longer and stronger marks. While an app is busy with a task (progress.js), a bar under the icon shows it, in place of
// marks that are there.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import {cssColour} from './iconColour.js';
import {ProgressBar, THICKNESS} from './progressBar.js';

const MAX_MARKS = 4;
const UNFOCUSED_OPACITY = 170;
const GAP = 3; // px between marks, as in the stylesheet

/**
 * Beside the icon: how long a mark is (of an icon this size, with this many windows) and longer for the app in use, how
 * thick, and its look. `one`: a single mark however many windows. Around it: the look, and how far past the icon.
 */
export const STYLES = {
    dots: {length: () => 5, focused: () => 12, thickness: 5, look: c => `background-color: ${cssColour(c)}; border-radius: 3px;`},
    squares: {length: () => 5, focused: () => 12, thickness: 5, look: c => `background-color: ${cssColour(c)}; border-radius: 1px;`},
    diamonds: {length: () => 4, focused: () => 5, thickness: 4, turned: true, look: c => `background-color: ${cssColour(c)};`},
    rings: {length: () => 5, focused: () => 12, thickness: 5, border: 1, look: c => `border: 1px solid ${cssColour(c)}; border-radius: 3px;`},
    dashes: {length: () => 8, focused: () => 14, thickness: 3, look: c => `background-color: ${cssColour(c)}; border-radius: 2px;`},
    line: {one: true, length: size => size * 0.35, focused: size => size * 0.7, thickness: 3,
        look: c => `background-color: ${cssColour(c)}; border-radius: 2px;`},
    segments: {length: (size, n) => (size - (n - 1) * GAP) / n, focused: (size, n) => (size - (n - 1) * GAP) / n, thickness: 3,
        look: c => `background-color: ${cssColour(c)}; border-radius: 1px;`},
    outline: {around: 3, look: c => `border: 2px solid ${cssColour(c)};`},
    highlight: {around: 3, look: (c, focused) => `background-color: ${cssColour(c, focused ? 0.6 : 0.4)};`},
    glow: {around: 0, look: (c, focused) => `background-color: ${cssColour(c, 0.35)}; ` +
        `box-shadow: 0 0 ${focused ? 12 : 9}px ${focused ? 4 : 2}px ${cssColour(c, focused ? 0.95 : 0.75)};`},
};

/** An icon's picture with its marks. */
export const IconFrame = GObject.registerClass(
class IconFrame extends St.BoxLayout {
    /** size: () => the icon's size; side: where the marks go, if not where the settings say */
    _init(dock, picture, {size = () => dock.iconSize, side = null} = {}) {
        super._init();
        this._dock = dock;
        this._size = size;
        this._side = side;
        this._halo = new St.Widget({visible: false});
        this._bind = [Clutter.BindCoordinate.POSITION, Clutter.BindCoordinate.SIZE].map(coordinate => {
            const constraint = new Clutter.BindConstraint({source: picture, coordinate});
            this._halo.add_constraint(constraint);
            return constraint;
        });
        const middle = new St.Widget({layout_manager: new Clutter.BinLayout(),
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER, y_expand: false});
        middle.add_child(this._halo);
        middle.add_child(picture);
        this.progress = new ProgressBar();
        middle.add_child(this.progress);
        this.marks = new St.BoxLayout({style_class: 'dockster-marks',
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this.add_child(middle);
        this.add_child(this.marks);
    }

    /** windows: [{app, window}], or none, for a folder: it has the same room for marks, so the icons line up. */
    show(windows) {
        const {settings} = this._dock;
        const style = STYLES[settings.get_string('indicator-style')];
        const side = this._side ?? settings.get_string('indicator-side');
        const upright = side === 'left' || side === 'right';
        this.orientation = upright ? Clutter.Orientation.HORIZONTAL : Clutter.Orientation.VERTICAL;
        this.marks.orientation = upright ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        this.set_child_at_index(this.marks, side === 'top' || side === 'left' ? 0 : 1);
        this.marks.visible = !('around' in style);
        this._under = side === 'bottom' && this.marks.visible;
        this.marks.destroy_all_children();
        this._halo.hide();

        const focus = global.display.focus_window;
        const focused = windows.find(w => w.window === focus)?.app;
        if (!windows.length)
            return;
        if ('around' in style)
            this._showAround(style, focused ?? windows[0].app, Boolean(focused));
        else
            this._showBeside(style, windows, focused, upright);
    }

    /** After show(). state: as in progress.js; colour: [r, g, b] */
    showProgress(state, colour) {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this.progress.translation_y = (THICKNESS + (this._under ? GAP : 0)) * scale;
        // Dark over a glow or highlight, which has the bar's own colour.
        const track = this._halo.visible ? 'rgba(0, 0, 0, 0.6)' : this._dock.trackColour;
        this.progress.setState(state, {width: this._size() * scale, colour, track});
        this.marks.opacity = this._under && state !== null ? 0 : 255;
    }

    _showBeside(style, windows, focused, upright) {
        const size = this._size();
        // The focused app's first: with more than fit, they are among those shown.
        const shown = [...windows].sort((a, b) => (b.app === focused) - (a.app === focused)).slice(0, style.one ? 1 : MAX_MARKS);
        // In their own order, as long as all of them fit.
        const marks = windows.length <= shown.length ? windows : shown;
        const lengths = marks.map(({app}) => (app === focused ? style.focused : style.length)(size, marks.length));
        // On small icons, shorter ones, to stay within the icon.
        const fit = Math.min(1, (size - (marks.length - 1) * GAP) / lengths.reduce((a, b) => a + b));
        marks.forEach(({app}, i) => {
            const length = Math.max(2, Math.round(lengths[i] * fit));
            // (a border comes on top of the size in a style)
            const [width, height] = (upright ? [style.thickness, length] : [length, style.thickness])
                .map(v => Math.max(1, v - 2 * (style.border ?? 0)));
            this.marks.add_child(new St.Widget({
                style: `width: ${width}px; height: ${height}px; ${style.look(this._dock.indicatorColour(app))}`,
                opacity: app === focused ? 255 : UNFOCUSED_OPACITY,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                pivot_point: new Graphene.Point({x: 0.5, y: 0.5}),
                rotation_angle_z: style.turned ? 45 : 0,
            }));
        });
    }

    _showAround(style, app, focused) {
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._bind[0].offset = -style.around * scale;
        this._bind[1].offset = 2 * style.around * scale;
        const radius = Math.round(this._size() * 0.22) + style.around;
        this._halo.set_style(`border-radius: ${radius}px; ${style.look(this._dock.indicatorColour(app), focused)}`);
        this._halo.opacity = focused || style !== STYLES.outline ? 255 : UNFOCUSED_OPACITY;
        this._halo.show();
    }
});
