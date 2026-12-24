// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a running app is marked on its icon, in the style, place and colour of the settings. Most styles put small marks
// beside the icon, on any side of it, one per window (up to 4); the last three are drawn around it. The app in use has
// longer and stronger marks. While an app is busy with a task (progress.js), a bar under the icon shows it, in place of
// marks that are there. Over the icon are its badges (badges.js).

import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import {cssColour, cssFill} from '../shared/colours.js';
import {average, colourAt, drawGradient} from '../shared/gradients.js';
import {roundedBox} from '../shared/shapes.js';
import {Badges} from './badges.js';
import {ProgressBar, THICKNESS} from './progressBar.js';
import {scaleFactor, toggleStyleClass} from './util.js';

const MAX_MARKS = 4;
const UNFOCUSED_OPACITY = 170;
const GAP = 3; // px between marks, as in the stylesheet
const OUTLINE = 2; // px

/** So long that all of them together are as long as the icon. */
const share = (size, count) => (size - (count - 1) * GAP) / count;

/**
 * Beside the icon: how long a mark is (of an icon this size, with this many windows) and longer for the app in use, how
 * thick, and its look. `one`: a single mark however many windows. Around it: the look, and how far past the icon.
 * A look gets the colours along the mark, one or more, and which way they run.
 */
export const STYLES = {
    dots: {length: () => 5, focused: () => 12, thickness: 5, look: (c, way) => `${cssFill(c, 1, way)} border-radius: 3px;`},
    squares: {length: () => 5, focused: () => 12, thickness: 5, look: (c, way) => `${cssFill(c, 1, way)} border-radius: 1px;`},
    diamonds: {length: () => 4, focused: () => 5, thickness: 4, turned: true, look: (c, way) => cssFill(c, 1, way)},
    rings: {length: () => 5, focused: () => 12, thickness: 5, border: 1,
        look: c => `border: 1px solid ${cssColour(c[0])}; border-radius: 3px;`},
    dashes: {length: () => 8, focused: () => 14, thickness: 3, look: (c, way) => `${cssFill(c, 1, way)} border-radius: 2px;`},
    line: {one: true, length: size => size * 0.35, focused: size => size * 0.7, thickness: 3,
        look: (c, way) => `${cssFill(c, 1, way)} border-radius: 2px;`},
    segments: {length: share, focused: share, thickness: 3, look: (c, way) => `${cssFill(c, 1, way)} border-radius: 1px;`},
    outline: {around: 3, look: c => c.length > 1 ? '' : `border: ${OUTLINE}px solid ${cssColour(c[0])};`},
    highlight: {around: 3, look: (c, focused) => cssFill(c, focused ? 0.6 : 0.4)},
    glow: {around: 0, look: (c, focused) => `${cssFill(c, 0.35)} ` +
        `box-shadow: 0 0 ${focused ? 12 : 9}px ${focused ? 4 : 2}px ${cssColour(average(c), focused ? 0.95 : 0.75)};`},
};

/** An outline in several colours, which CSS has no border for. */
const GradientOutline = GObject.registerClass(
class GradientOutline extends St.DrawingArea {
    constructor(colours, radius) {
        super({x_expand: true, y_expand: true});
        this._colours = colours;
        this._radius = radius;
    }

    vfunc_repaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const line = OUTLINE * scaleFactor(), inner = this._radius * scaleFactor() - line;
        cr.setFillRule(Cairo.FillRule.EVEN_ODD);
        roundedBox(cr, 0, 0, w, h, inner + line);
        roundedBox(cr, line, line, w - 2 * line, h - 2 * line, inner);
        cr.clip();
        drawGradient(cr, w, h, {style: 'linear', angle: 0, colours: this._colours});
        cr.$dispose();
    }
});

/** An icon's picture with its marks. */
export const IconFrame = GObject.registerClass(
class IconFrame extends St.BoxLayout {
    /** size: () => the icon's size; zoom: () => how large it gets; side: where the marks go, if not where the settings say */
    constructor(dock, picture, {size = () => dock.iconSize, zoom = () => dock.iconZoomMax, side = null} = {}) {
        super();
        this._dock = dock;
        this._size = size;
        this._zoom = zoom;
        this._side = side;
        this._halo = new St.Widget({visible: false, layout_manager: new Clutter.BinLayout()});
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
        this.badges = new Badges(dock.settings, picture);
        middle.add_child(this.badges);
        this._key = new St.Label({visible: false, x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        middle.add_child(this._key);
        this.marks = new St.BoxLayout({style_class: 'dockster-marks',
            x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this.add_child(middle);
        this.add_child(this.marks);
    }

    /** The key that uses it (dockKeys.js), or null; chosen: it is held down */
    showKey(key, chosen = false) {
        this._key.visible = key !== null;
        this._key.text = key ?? '';
        this._key.style_class = `dockster-key${chosen ? ' dockster-key-chosen' : ''}`;
        this._key.set_style(`font-size: ${Math.max(11, Math.round(this._size() * 0.34))}px;`);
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
        const button = this.get_parent(); // lit on a taskbar (dock.js)
        if (button) {
            toggleStyleClass(button, 'dockster-open', windows.length > 0);
            toggleStyleClass(button, 'dockster-in-use', Boolean(focused));
            button.setOpen?.(focused ?? windows[0]?.app ?? null, Boolean(focused));
        }
        if (!windows.length)
            return;
        if ('around' in style)
            this._showAround(style, focused ?? windows[0].app, Boolean(focused));
        else
            this._showBeside(style, windows, focused, upright);
    }

    /** After show(). state: as in progress.js; colours: [r, g, b], several for a gradient */
    showProgress(state, colours) {
        const scale = scaleFactor();
        this.progress.translation_y = (THICKNESS + (this._under ? GAP : 0)) * scale;
        // Dark over a glow or highlight, which has the bar's own colour.
        const track = this._halo.visible ? 'rgba(0, 0, 0, 0.6)' : this._dock.trackColour;
        this.progress.setState(state, {width: this._size() * scale, colours, track});
        this.marks.opacity = this._under && state !== null ? 0 : 255;
    }

    /** The notifications, sounds and media of these apps, under this name. */
    showBadges(apps, name) {
        const {docks} = this._dock;
        this.badges.setState({...docks.badgesOf(apps), name,
            toggles: {sound: () => docks.sounds.toggle(apps), media: () => docks.players.toggle(apps)}}, this._size(), this._zoom());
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
        const long = marks.map((_mark, i) => Math.max(2, Math.round(lengths[i] * fit)));
        // A gradient runs along the icon: each mark has the part of it that it is on.
        // On its own glowing tile the icon's colour would be lost.
        const ink = this._dock.settings.get_string('indicator-colour') === 'app' ? this.get_parent()?.tile?.ink : null;
        let start = (size - long.reduce((a, b) => a + b) - (marks.length - 1) * GAP) / 2;
        marks.forEach(({app}, i) => {
            const length = long[i], all = ink && app === focused ? [ink] : this._dock.markColours(app);
            const colours = all.length > 1 ? [start, start + length].map(at => colourAt(all, at / size)) : all;
            start += length + GAP;
            // (a border comes on top of the size in a style)
            const [width, height] = (upright ? [style.thickness, length] : [length, style.thickness])
                .map(v => Math.max(1, v - 2 * (style.border ?? 0)));
            this.marks.add_child(new St.Widget({
                style: `width: ${width}px; height: ${height}px; ${style.look(colours, upright ? 'vertical' : 'horizontal')}`,
                opacity: app === focused ? 255 : UNFOCUSED_OPACITY,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                pivot_point: new Graphene.Point({x: 0.5, y: 0.5}),
                rotation_angle_z: style.turned ? 45 : 0,
            }));
        });
    }

    _showAround(style, app, focused) {
        const scale = scaleFactor();
        this._bind[0].offset = -style.around * scale;
        this._bind[1].offset = 2 * style.around * scale;
        const radius = Math.round(this._size() * 0.22) + style.around;
        const colours = this._dock.markColours(app);
        this._halo.set_style(`border-radius: ${radius}px; ${style.look(colours, focused)}`);
        this._halo.destroy_all_children();
        if (style === STYLES.outline && colours.length > 1)
            this._halo.add_child(new GradientOutline(colours, radius));
        this._halo.opacity = focused || style !== STYLES.outline ? 255 : UNFOCUSED_OPACITY;
        this._halo.show();
    }
});
