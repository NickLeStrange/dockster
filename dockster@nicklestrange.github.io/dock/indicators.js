// SPDX-License-Identifier: GPL-2.0-or-later
//
// How a running app is marked on its icon, in the style, place and colour of the settings. Most styles put small marks
// beside the icon, on any side of it, one per window (up to 4); some are drawn around it. The simple ones are here, the
// others in shared/indicatorLooks.js. The app in use has longer and stronger marks. While an app is busy with a task
// (progress.js), a bar under the icon shows it, in place of marks that are there. Over the icon are its badges
// (badges.js).

import Cairo from 'cairo';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {cssColour, cssFill} from '../shared/colours.js';
import {average, colourAt, drawGradient} from '../shared/gradients.js';
import {drawnLook} from '../shared/indicatorLooks.js';
import {roundedBox} from '../shared/shapes.js';
import {Badges} from './badges.js';
import {DrawnMarks} from './drawnMarks.js';
import {Overlay} from './overlay.js';
import {IdleMotion} from './idleMotion.js';
import {ProgressBar, THICKNESS} from './progressBar.js';
import {scaleFactor, toggleStyleClass} from './util.js';

const MAX_MARKS = 4;
const UNFOCUSED_OPACITY = 170; // none in high contrast
const GAP = 3; // px between marks, as in the stylesheet
const WHITE = [255, 255, 255];
const OUTLINE = 2; // px
const AROUND = 4; // px past the icon, for those that are drawn around it

/** So long that all of them together are as long as the icon. */
const share = (size, count) => (size - (count - 1) * GAP) / count;

/**
 * Beside the icon: how long a mark is (of an icon this size, with this many windows) and longer for the app in use, how
 * thick, and its look. `one`: a single mark however many windows. Around it: the look, and how far past the icon.
 * A look gets the colours along the mark, one or more, and which way they run.
 */
const STYLES = {
    dots: {length: () => 5, focused: () => 12, thickness: 5,
        look: (c, way) => `${cssFill(c, 1, way)} border-radius: 3px;`},
    squares: {length: () => 5, focused: () => 12, thickness: 5,
        look: (c, way) => `${cssFill(c, 1, way)} border-radius: 1px;`},
    diamonds: {length: () => 4, focused: () => 5, thickness: 4, turned: true, look: (c, way) => cssFill(c, 1, way)},
    rings: {length: () => 5, focused: () => 12, thickness: 5, border: 1,
        look: c => `border: 1px solid ${cssColour(c[0])}; border-radius: 3px;`},
    dashes: {length: () => 8, focused: () => 14, thickness: 3,
        look: (c, way) => `${cssFill(c, 1, way)} border-radius: 2px;`},
    line: {one: true, length: size => size * 0.35, focused: size => size * 0.7, thickness: 3,
        look: (c, way) => `${cssFill(c, 1, way)} border-radius: 2px;`},
    segments: {length: share, focused: share, thickness: 3,
        look: (c, way) => `${cssFill(c, 1, way)} border-radius: 1px;`},
    outline: {around: 3, look: c => c.length > 1 ? '' : `border: ${OUTLINE}px solid ${cssColour(c[0])};`},
    highlight: {around: 3, look: (c, focused) => cssFill(c, focused ? 0.6 : 0.4)},
    glow: {around: 0, look: (c, focused) => `${cssFill(c, 0.35)} ` +
        `box-shadow: 0 0 ${focused ? 12 : 9}px ${focused ? 4 : 2}px ${cssColour(average(c), focused ? 0.95 : 0.75)};`},
};

/** Whether the marks of this style have no side. */
export const isAround = style => 'around' in (STYLES[style] ?? drawnLook(style));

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
    /**
     * size: () => the icon's size; zoom: () => how large it gets; side: where the marks go, if not where the settings
     * say
     */
    constructor(dock, picture, {size = () => dock.iconSize, zoom = () => dock.iconZoomMax, side = null} = {}) {
        super();
        this._dock = dock;
        this._size = size;
        this._zoom = zoom;
        this._side = side;
        this._halo = new St.Widget({visible: false, layout_manager: new Clutter.BinLayout()});
        this._haloPlace = new Overlay(picture);
        this._halo.add_constraint(this._haloPlace);
        const middle = this._middle = new St.Widget({
            layout_manager: new Clutter.BinLayout(),
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            y_expand: false,
        });
        this._picture = picture;
        this._windows = [];
        middle.add_child(this._halo);
        middle.add_child(picture);
        this.progress = new ProgressBar();
        middle.add_child(this.progress);
        this.badges = new Badges(dock.settings, picture);
        middle.add_child(this.badges);
        this._key = new St.Label({
            visible: false,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        middle.add_child(this._key);
        this.marks = new St.BoxLayout({
            style_class: 'dockster-marks',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        // with the title
        this._row = new St.BoxLayout({x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        this._row.add_child(middle);
        this.add_child(this._row);
        this.add_child(this.marks);
        this._idle = new IdleMotion(dock, this, middle);
    }

    /** The icon's image, or what a widget has there. */
    get picture() {
        return this._picture;
    }

    /** The title of its window, beside it and `width` px wide; '': none. */
    setTitle(text, width) {
        if (!text) {
            this._title?.destroy();
            this._title = null;
            return;
        }
        if (!this._title) {
            this._title = new St.Label({style_class: 'dockster-title', y_align: Clutter.ActorAlign.CENTER});
            this._title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            this._row.add_child(this._title);
        }
        this._title.text = text;
        this._title.width = width * scaleFactor();
    }

    get hasTitle() {
        return Boolean(this._title);
    }

    /** Something as large as the picture, and `room` px more on each side, right over it or under it. */
    addLayer(actor, {over, room = 0}) {
        actor.add_constraint(new Overlay(this._picture, room));
        if (over)
            this._middle.insert_child_above(actor, this._picture);
        else
            this._middle.insert_child_below(actor, this._picture);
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
        this._windows = windows;
        const {isAround: around, side} = this._showMarks(windows);
        const drawn = this._drawn ? [this._drawn] : around ? [this._halo] : this.marks.get_children();
        this._idle.sync({
            marks: windows.length ? drawn : [],
            around,
            side,
            movesIcon: this.get_parent()?.isLauncher ?? false,
            openedAt: this._dock.docks.launchMotion.openedAt(windows.map(({app}) => app)),
        });
    }

    /** Whether the marks are also for this one. */
    showsWindow(window) {
        return this._windows.some(shown => shown.window === window);
    }

    /** Returns where they are. */
    _showMarks(windows) {
        const {settings} = this._dock;
        const name = settings.get_string('indicator-style'), style = STYLES[name] ??
            drawnLook(name), isDrawn = !(name in STYLES);
        const side = this._side ?? settings.get_string('indicator-side');
        const upright = side === 'left' || side === 'right';
        this.orientation = upright ? Clutter.Orientation.HORIZONTAL : Clutter.Orientation.VERTICAL;
        this.marks.orientation = upright ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL;
        if (side === 'top' || side === 'left')
            this.set_child_below_sibling(this.marks, this._row);
        else
            this.set_child_above_sibling(this.marks, this._row);
        // (all have the same room)
        this.marks.set_style(style.high ? `${upright ? 'width' : 'height'}: ${style.high}px;` : null);
        this.marks.visible = !('around' in style);
        this._under = side === 'bottom' && this.marks.visible;
        if (this._drawn && !(isDrawn && this._drawn.look === style && this._drawnSide === side && windows.length)) {
            this._drawn.destroy();
            this._drawn = null;
        }
        if (!this._drawn)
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
        const place = {isAround: 'around' in style, side}, {skin} = this._dock;
        if (skin?.on) { // the slot shows it
            this.marks.hide();
            skin.syncItem(button);
            return place;
        }
        if (!windows.length)
            return place;
        if (isDrawn)
            this._showDrawn(style, side, windows, focused);
        else if ('around' in style)
            this._showAround(style, focused ?? windows[0].app, Boolean(focused));
        else
            this._showBeside(style, windows, focused, upright);
        return place;
    }

    _showDrawn(look, side, windows, focused) {
        const {docks, ink} = this._dock, size = this._size();
        if (!this._drawn) {
            this._drawn = new DrawnMarks(look, docks.lookClock, side);
            this._drawn.fullOpacity = 255;
            this._drawnSide = side;
            if (look.around)
                this.addLayer(this._drawn, {over: look.over, room: AROUND * scaleFactor()});
            else
                this.marks.add_child(this._drawn);
        }
        if (!look.around)
            this._drawn.setLength(size);
        const onTile = this._inkOnTile(focused);
        const colours = (onTile && look.glows ? [WHITE] : onTile) ?? this._dock.markColours(focused ?? windows[0].app);
        this._drawn.setState({count: windows.length, on: windows.findIndex(({app}) => app === focused), colours, ink});
    }

    /** On its own glowing tile the icon's colour would be lost: what to use instead, or null. */
    _inkOnTile(focused) {
        const ink = focused && this._dock.settings.get_string('indicator-colour') === 'app'
            ? this.get_parent()?.tile?.ink
            : null;
        return ink ? [ink] : null;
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
            toggles: {sound: () => docks.sounds.toggle(apps), media: () => docks.players.toggle(apps)}}, this._size(),
            this._zoom());
    }

    get _unfocused() {
        return this._dock.docks.contrast.on ? 255 : UNFOCUSED_OPACITY;
    }

    _showBeside(style, windows, focused, upright) {
        const size = this._size();
        // The focused app's first: with more than fit, they are among those shown.
        const shown = [...windows].sort((a, b) => (b.app === focused) - (a.app === focused)).slice(0,
            style.one ? 1 : MAX_MARKS);
        // In their own order, as long as all of them fit.
        const marks = windows.length <= shown.length ? windows : shown;
        const lengths = marks.map(({app}) => (app === focused ? style.focused : style.length)(size, marks.length));
        // On small icons, shorter ones, to stay within the icon.
        const fit = Math.min(1, (size - (marks.length - 1) * GAP) / lengths.reduce((a, b) => a + b));
        const long = marks.map((_mark, i) => Math.max(2, Math.round(lengths[i] * fit)));
        // A gradient runs along the icon: each mark has the part of it that it is on.
        const onTile = this._inkOnTile(focused);
        let start = (size - long.reduce((a, b) => a + b) - (marks.length - 1) * GAP) / 2;
        marks.forEach(({app}, i) => {
            const length = long[i], all = app === focused && onTile || this._dock.markColours(app);
            const colours = all.length > 1 ? [start, start + length].map(at => colourAt(all, at / size)) : all;
            start += length + GAP;
            // (a border comes on top of the size in a style)
            const [width, height] = (upright ? [style.thickness, length] : [length, style.thickness])
                .map(v => Math.max(1, v - 2 * (style.border ?? 0)));
            this.marks.add_child(new St.Widget({
                style: `width: ${width}px; height: ${height}px; ${style.look(colours, upright ? 'vertical' : 'horizontal')}`,
                opacity: app === focused ? 255 : this._unfocused,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
                pivot_point: new Graphene.Point({x: 0.5, y: 0.5}),
                rotation_angle_z: style.turned ? 45 : 0,
            }));
        });
    }

    _showAround(style, app, focused) {
        this._haloPlace.room = style.around * scaleFactor();
        this._halo.queue_relayout();
        const radius = Math.round(this._size() * 0.22) + style.around;
        const colours = this._dock.markColours(app);
        this._halo.set_style(`border-radius: ${radius}px; ${style.look(colours, focused)}`);
        this._halo.destroy_all_children();
        if (style === STYLES.outline && colours.length > 1)
            this._halo.add_child(new GradientOutline(colours, radius));
        this._halo.opacity = this._halo.fullOpacity = focused || style !== STYLES.outline ? 255 : this._unfocused;
        this._halo.show();
    }
});
