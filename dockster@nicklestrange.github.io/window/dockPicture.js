// SPDX-License-Identifier: GPL-2.0-or-later
//
// The user's dock or taskbar as the settings make it, drawn over a landscape: across the top of every page, so that
// each change can be seen. It has the pinned apps and the widgets, in their order. Widgets can be dropped on it
// (dragOut.js): they go to that place on the dock itself.

import Adw from 'gi://Adw';
import Cairo from 'cairo';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GObject from 'gi://GObject';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk';

import {paintWorn, wornLook} from '../prefs/superLooks.js';
import {FALLBACK_ICON, pictureAt} from '../prefs/apps.js';
import {drawFitting, lookAspect, lookMoves} from '../shared/lookPictures.js';
import {pictureTime, whileShown} from '../prefs/preview.js';
import {drawArrow} from '../shared/arrowLooks.js';
import {parseColour} from '../shared/colours.js';
import {alignedAt, isFree, isUpright} from '../shared/dockPlace.js';
import {WIDGET_TYPE} from '../shared/draggedWidget.js';
import {drawGradient} from '../shared/gradients.js';
import {_} from '../shared/language.js';
import {areaOf, AREAS, arrange, FLY_OUT, flownOut, SHOW_APPS, taskbarKeys, widgetKey} from '../shared/layout.js';
import {lookName} from '../shared/ownLooks.js';
import {ownIcon} from '../shared/perApp.js';
import {putWidget} from '../shared/putWidget.js';
import {roundedBox} from '../shared/shapes.js';
import {inContrast} from '../shared/superWidgets.js';
import {lookKeyOf, WIDGET_NAMES} from '../shared/widgetNames.js';

const HEIGHT = 190; // px
const ROUND = 18; // px, of the picture's corners
const MOST_APPS = 7;
const EDGE = 12, MARK = 4; // px: between a floating dock and the edge; of the ring round what is being set
const SMALLEST = 0.5; // of its real size
const SKINNY = 2; // px round the icons then
const SHELL = 'org.gnome.shell';
const [SLIDE, NEAR] = [0.28, 0.5]; // of the way that is left, each frame; px, from which it is there
const FAINT = 0.6; // what isn't dropped yet
const HILLS = [[0.45, 0.13, '#6a4f9e'], [0.58, 0.12, '#4a3a86'], [0.72, 0.09, '#312560']]; // [how far down, how high, colour]

/** What is pinned, or a few apps where nothing is. */
function pinnedApps() {
    const schema = Gio.SettingsSchemaSource.get_default().lookup(SHELL, true);
    const ids = schema ? new Gio.Settings({schema_id: SHELL}).get_strv('favorite-apps') : [];
    const apps = Gio.AppInfo.get_all().filter(app => app.get_id());
    const pinned = ids.map(id => apps.find(app => app.get_id() === id)).filter(Boolean);
    return (pinned.length ? pinned : apps.filter(app => app.should_show())).slice(0, MOST_APPS);
}

function drawLandscape(cr, w, h) {
    const sky = new Cairo.LinearGradient(0, 0, 0, h);
    sky.addColorStopRGB(0, 0.36, 0.27, 0.62);
    sky.addColorStopRGB(1, 0.93, 0.62, 0.55);
    cr.setSource(sky);
    cr.paint();
    for (const [down, high, colour] of HILLS) {
        cr.moveTo(0, h);
        for (let x = 0; x <= w; x += 8)
            cr.lineTo(x, h * (down + high * Math.sin(x / w * 5 + down * 9) * Math.cos(x / w * 3)));
        cr.lineTo(w, h);
        cr.setSourceRGB(...parseColour(colour).map(c => c / 255));
        cr.fill();
    }
}

export const DockPicture = GObject.registerClass({
    Signals: {expecting: {param_types: [GObject.TYPE_BOOLEAN]}},
}, class DockPicture extends Gtk.Widget {
    constructor(settings) {
        super({height_request: HEIGHT, overflow: Gtk.Overflow.HIDDEN, css_classes: ['scene'],
            accessible_role: Gtk.AccessibleRole.IMG});
        this.update_property([Gtk.AccessibleProperty.LABEL], [_('A picture of your dock')]);
        this._settings = settings;
        this._apps = pinnedApps();
        this._marked = [];
        this._coming = null; // the widget that is dragged, as in shared/draggedWidget.js
        this._spot = null; // where it would go: {before: key or null, area}
        this._at = new Map(); // key -> where it is seen, while things move aside
        this._takeDrops();
        settings.connect('changed', () => this.queue_draw());
        whileShown(this, () => this._moves && this.queue_draw());
    }

    /** Points out the widgets that are being set. keys: their settings */
    mark(keys) {
        this._marked = keys.map(widgetKey);
        this.queue_draw();
    }

    // ---- Widgets dropped on it ----

    get isAtTop() {
        return !isFree(this._settings) && this._settings.get_string('position') === 'top';
    }

    /** A widget is being dragged, or not any more (null). */
    expect(widget) {
        this._coming = widget;
        this._spot = null;
        this.emit('expecting', Boolean(widget));
        this._slide();
    }

    _takeDrops() {
        const target = new Gtk.DropTargetAsync({actions: Gdk.DragAction.COPY,
            formats: Gdk.ContentFormats.new([WIDGET_TYPE])});
        const over = (_t, _drop, x, y) => {
            this._moveTo(x, y);
            return Gdk.DragAction.COPY;
        };
        target.connect('accept', () => Boolean(this._coming));
        target.connect('drag-enter', over);
        target.connect('drag-motion', over);
        target.connect('drag-leave', () => {
            this._spot = null;
            this._slide();
        });
        target.connect('drop', (_t, drop, x, y) => {
            const widget = this._coming;
            if (!widget)
                return false;
            this._moveTo(x, y);
            const spot = this._spot, shown = this._areas().flat();
            this._coming = this._spot = null;
            putWidget(this._settings, widget, spot, shown);
            drop.finish(Gdk.DragAction.COPY);
            return true;
        });
        this.add_controller(target);
    }

    /** The place is found by where all is without the widget, so that what moves aside doesn't change it. */
    _moveTo(x, y) {
        const {areas, middleOf, along, ends} = this._layOut(this.get_width(), this.get_height(), this._others());
        const at = along(x, y);
        const away = ends.map(([start, end]) => Math.max(start - at, at - end, 0));
        const i = away.indexOf(Math.min(...away)), keys = areas[i];
        const next = keys.find(key => middleOf(key) > at) ?? areas.slice(i + 1).flat()[0] ?? null;
        const isLast = !keys.some(key => middleOf(key) > at);
        const spot = {before: next, area: i, index: isLast ? keys.length : keys.indexOf(next)};
        if (JSON.stringify(spot) === JSON.stringify(this._spot))
            return;
        this._spot = spot;
        this._slide();
    }

    /** What is on it but for the widget that is dragged. */
    _others() {
        const own = this._coming && widgetKey(this._coming.key);
        return this._areas().map(keys => keys.filter(key => key !== own));
    }

    /** All in the place it would have if the widget was dropped now. */
    _areasNow() {
        if (!this._spot)
            return this._areas();
        const {area, index} = this._spot;
        const own = widgetKey(this._coming.key);
        return this._others().map((keys, i) => i === area ? keys.toSpliced(index, 0, own) : keys);
    }

    /** Everything goes to its new place, bit by bit unless the desktop is to hold still. */
    _slide() {
        this.queue_draw();
        if (this._tickId || !this.get_settings().gtk_enable_animations)
            return;
        this._tickId = this.add_tick_callback(() => {
            this.queue_draw();
            if (this._coming || this._isSliding)
                return true;
            this._at.clear();
            this._tickId = 0;
            return false;
        });
    }

    /** The boxes as they are seen at the moment, on their way to where they belong. */
    _onTheirWay(boxes) {
        this._isSliding = false;
        if (!this._tickId)
            return boxes;
        return boxes.map(box => {
            const old = this._at.get(box.key);
            const now = {...box};
            for (const side of old ? ['x', 'y', 'w', 'h'] : []) {
                const left = box[side] - old[side];
                now[side] = Math.abs(left) < NEAR ? box[side] : old[side] + left * SLIDE;
                this._isSliding ||= now[side] !== box[side];
            }
            this._at.set(box.key, now);
            return now;
        });
    }

    // ---- What is on it ----

    /** Everything on it, as [keys] for each area; a dock only has one. */
    _areas() {
        const settings = this._settings, bar = settings.get_boolean('taskbar'), hidden = flownOut(settings, bar);
        const apps = this._apps.map(app => app.get_id());
        const widgets = Object.keys(WIDGET_NAMES).filter(key => settings.get_boolean(key)).map(widgetKey)
            .filter(key => !hidden.includes(key));
        const showApps = settings.get_boolean('show-apps') &&
            !(settings.get_boolean('show-start-menu') && settings.get_boolean('start-menu-replaces')) ? [SHOW_APPS] : [];
        const arrow = hidden.length ? [FLY_OUT] : [];
        if (!bar) {
            const ends = settings.get_boolean('show-apps-first') ? [showApps, []] : [[], showApps];
            return [arrange([...ends[0], ...apps, ...arrow, ...widgets, ...ends[1]], settings.get_strv('dock-order'))];
        }
        const keys = arrange(taskbarKeys([...showApps, ...apps, ...widgets]), settings.get_strv('taskbar-order'))
            .filter(key => key !== FLY_OUT || arrow.length);
        const places = settings.get_value('taskbar-places').deepUnpack();
        const usual = {apps: settings.get_string('taskbar-apps'), start: settings.get_string('taskbar-start')};
        return AREAS.map(area => keys.filter(key => areaOf(key, places, usual) === area));
    }

    _lookOf(key) {
        return key.startsWith('widget:') ? lookKeyOf(key.replace('widget:', '')) : null;
    }

    /** Also the one that is dragged there. */
    _lookNameOf(key) {
        const {key: coming, look} = this._coming ?? {};
        return this._spot && look && key === widgetKey(coming)
            ? look.name
            : lookName(this._settings, this._lookOf(key));
    }

    /** How wide something is for its height. */
    _aspect(key) {
        const look = this._lookOf(key);
        return look ? lookAspect(this._settings, look, this._lookNameOf(key)) : 1;
    }

    // ---- Where it all goes ----

    /**
     * The dock's box and those of what is on it, in px: {box, items: [{key, x, y, w, h}], round}; and for finding a
     * place: along(x, y): how far along the dock that is, middleOf(key), and the ends of each area. areas: as _areas()
     */
    _layOut(width, height, areas) {
        const settings = this._settings, get = key => settings.get_int(key);
        const bar = settings.get_boolean('taskbar'), free = isFree(settings);
        const upright = free ? settings.get_boolean('dock-upright') : isUpright(settings.get_string('position'));
        const [long, high] = upright ? [height, width] : [width, height];
        const skinny = settings.get_boolean(bar ? 'skinny-taskbar' : 'skinny-dock');
        const [before, after] = (upright ? ['left', 'right'] : ['top', 'bottom'])
            .map(side => skinny ? SKINNY : get(`padding-${side}`));
        const [start, end] = (upright ? ['top', 'bottom'] : ['left', 'right']).map(side => get(`padding-${side}`));
        const icon = get('icon-size'), gap = get('item-spacing');
        const longOf = key => upright ? icon / Math.max(1, this._aspect(key)) : icon * this._aspect(key);
        const lengthOf = keys => keys.reduce((sum, key) => sum + longOf(key) + gap, 0);
        const all = lengthOf(areas.flat()) - gap + start + end;
        const scale = Math.max(SMALLEST, Math.min(1, (long - 2 * EDGE) / all, high * 0.6 / (icon + before + after)));
        const thick = (icon + before + after) * scale, whole = bar ? Math.max(long, all * scale) : all * scale;
        const away = !bar && (free || settings.get_boolean('floating')) ? EDGE : 0;
        const position = settings.get_string('position');
        const across = position === 'top' || position === 'left' ? away : high - thick - away;
        const from = bar || whole > long ? 0 : alignedAt(free ? 'centre' : settings.get_string('dock-alignment'), long - whole, EDGE);
        // (From left to right in any language, as the real one.)
        const place = (at, length, down, thickness) =>
            upright ? {x: down, y: at, w: thickness, h: length} : {x: at, y: down, w: length, h: thickness};
        const ends = [], items = areas.flatMap((keys, i) => {
            const room = keys.length ? (lengthOf(keys) - gap) * scale : 0;
            let at = !bar || i === 0 ? from + start * scale : i === 1 ? (whole - room) / 2 : whole - room - end * scale;
            ends.push([at, at + room]);
            return keys.map(key => {
                const length = longOf(key) * scale, box = place(at, length, across + before * scale, icon * scale);
                at += length + gap * scale;
                return {key, ...box};
            });
        });
        const roundness = bar ? 0 : settings.get_int('corner-roundness') / 100, box = place(from, whole, across, thick);
        let shift = 0;
        const marked = items.find(({key}) => this._marked.includes(key));
        if (whole > long && marked) { // it's longer than the picture: what is being set is in it
            const [at, size] = upright ? ['y', 'h'] : ['x', 'w'];
            shift = Math.max(long - whole, Math.min(0, long / 2 - marked[at] - marked[size] / 2));
            [box, ...items].forEach(thing => (thing[at] += shift));
        }
        const along = (x, y) => (upright ? y : x) - shift;
        const middleOf = key => {
            const {x, y, w, h} = items.find(item => item.key === key);
            return along(x + w / 2, y + h / 2);
        };
        return {box, items, round: thick / 2 * roundness, areas, ends, along, middleOf};
    }

    // ---- How it looks ----

    /** In high contrast; there are no super themes then. */
    get _isPlain() {
        return inContrast(this._settings, Adw.StyleManager.get_default().high_contrast);
    }

    _drawBackground(cr, {x, y, w, h}, round) {
        const settings = this._settings, plain = this._isPlain;
        const see = settings.get_boolean('transparent') ? 1 - settings.get_int('transparency') / 100 : 1;
        const {red, green, blue} = Adw.StyleManager.get_default().get_accent_color_rgba();
        const own = parseColour(settings.get_string('dock-colour')) ?? [30, 30, 30];
        const colour = plain ? [0, 0, 0] : settings.get_boolean('dock-accent') ? [red, green, blue].map(c => c * 255) : own;
        const colours = settings.get_strv('gradient-colours').map(parseColour).filter(Boolean);
        const style = settings.get_string('dock-fill');
        cr.save();
        roundedBox(cr, x, y, w, h, round);
        cr.clip();
        cr.translate(x, y);
        if (!plain && style !== 'solid' && colours.length > 1) {
            drawGradient(cr, w, h, {style, angle: settings.get_int('gradient-angle'), colours}, see);
        } else {
            cr.setSourceRGBA(...colour.map(c => c / 255), plain ? 1 : see);
            cr.paint();
        }
        cr.restore();
        const line = plain ? 2 : settings.get_int('border-width');
        if (!line)
            return;
        roundedBox(cr, x + line / 2, y + line / 2, w - line, h - line, Math.max(0, round - line / 2));
        const edge = plain ? [255, 255, 255] : parseColour(settings.get_string('border-colour')) ?? [255, 255, 255];
        cr.setSourceRGB(...edge.map(c => c / 255));
        cr.setLineWidth(line);
        cr.stroke();
    }

    _drawWidget(cr, {key, x, y, w, h}) {
        const settings = this._settings, look = this._lookOf(key);
        cr.save();
        cr.translate(x, y);
        if (key === FLY_OUT) {
            const arrow = settings.get_string('fly-out-look');
            drawArrow(cr, w, h, arrow === 'arrow' ? 'chevron' : arrow, [255, 255, 255], settings.get_string('position'));
        } else if (look && !this._isPlain && wornLook(settings, look)) {
            paintWorn(cr, w, h, settings, look, () => this.queue_draw());
        } else if (look) {
            const name = this._lookNameOf(key), moves = lookMoves(settings, look, name);
            this._moves ||= moves;
            drawFitting(cr, w, h, settings, look, name, moves ? pictureTime() : 0);
        }
        cr.restore();
        if (this._marked.includes(key)) {
            const {red, green, blue} = this.get_color();
            roundedBox(cr, x - MARK, y - MARK, w + 2 * MARK, h + 2 * MARK, 10);
            cr.setSourceRGB(red, green, blue);
            cr.setLineWidth(2);
            cr.stroke();
        }
    }

    /** What is about to be dropped: faint, in a frame. */
    _drawComing(cr, item) {
        const {x, y, w, h} = item, {red, green, blue} = Adw.StyleManager.get_default().get_accent_color_rgba();
        roundedBox(cr, x - MARK, y - MARK, w + 2 * MARK, h + 2 * MARK, 10);
        cr.setSourceRGBA(1, 1, 1, 0.15);
        cr.fillPreserve();
        cr.setSourceRGB(red, green, blue);
        cr.setLineWidth(2);
        cr.stroke();
        cr.pushGroup();
        this._drawWidget(cr, item);
        cr.popGroupToSource();
        cr.paintWithAlpha(FAINT);
    }

    _iconOf(key) {
        if (key === SHOW_APPS)
            return pictureAt(this._settings.get_string('show-apps-image')) ?? Gio.ThemedIcon.new('view-app-grid-symbolic');
        const app = this._apps.find(one => one.get_id() === key);
        return app && (ownIcon(this._settings, key, pictureAt) ?? app.get_icon() ?? FALLBACK_ICON);
    }

    vfunc_snapshot(snapshot) {
        const [width, height] = [this.get_width(), this.get_height()];
        if (!width || !height)
            return;
        this._moves = false;
        const wanted = this._layOut(width, height, this._areasNow()), {round} = wanted;
        const [box, ...items] = this._onTheirWay([{key: '', ...wanted.box}, ...wanted.items]);
        const cr = snapshot.append_cairo(new Graphene.Rect().init(0, 0, width, height));
        roundedBox(cr, 0, 0, width, height, ROUND);
        cr.clip();
        drawLandscape(cr, width, height);
        this._drawBackground(cr, box, round);
        const own = this._spot && widgetKey(this._coming.key);
        for (const item of items) {
            if (item.key === own)
                this._drawComing(cr, item);
            else
                this._drawWidget(cr, item);
        }
        cr.$dispose();
        const theme = Gtk.IconTheme.get_for_display(this.get_display());
        for (const {key, x, y, w, h} of items) {
            const icon = this._iconOf(key);
            if (!icon)
                continue;
            const picture = theme.lookup_by_gicon(icon, Math.max(1, Math.round(h)), this.scale_factor,
                this.get_direction(), 0);
            snapshot.save();
            snapshot.translate(new Graphene.Point({x, y}));
            picture.snapshot_symbolic(snapshot, w, h, [this.get_color()]); // (others keep their own colours)
            snapshot.restore();
        }
    }
});

/** The picture, with a few words on it while a widget can be dropped there. */
export function withHint(picture) {
    const hint = new Gtk.Revealer({transition_type: Gtk.RevealerTransitionType.CROSSFADE, halign: Gtk.Align.CENTER,
        margin_top: 14, margin_bottom: 14, can_target: false, child: new Gtk.Label({css_classes: ['hint'], wrap: true,
            label: _('Drop it on this dock, or on your real one')})});
    picture.connect('expecting', (_p, on) => {
        hint.valign = picture.isAtTop ? Gtk.Align.END : Gtk.Align.START; // not over the dock
        hint.reveal_child = on;
    });
    const both = new Gtk.Overlay({child: picture});
    both.add_overlay(hint);
    return both;
}
