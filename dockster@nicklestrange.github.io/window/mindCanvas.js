// SPDX-License-Identifier: GPL-2.0-or-later
//
// The mind map in its window (mindWindow.js), to change with the mouse or the keyboard: click a topic to choose it,
// click it twice to write in it, and drag it to where it belongs. Each change can be undone.

import Cairo from 'cairo';
import Gdk from 'gi://Gdk';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk';

import {parseColour} from '../shared/colours.js';
import {_, isRightToLeft} from '../shared/language.js';
import {MindPainter} from '../shared/mindDraw.js';
import {addTopic, findTopic, hasRoom, isUnder, LONGEST, moveTopic, newTopic, removeTopic,
    toggleLink} from '../shared/mindMap.js';
import {drawingColours} from './style.js';

const [LEAST, MOST] = [0.15, 3]; // zoom
const STEP = 1.2; // of the zoom
const MARGIN = 48; // px around the map when it all shows
const START = 6; // px before a press is a drag
const EDGE = 0.28; // of a topic: dropped there, it goes before or after it
const MOST_UNDO = 200;

const RULER = new Cairo.Context(new Cairo.ImageSurface(Cairo.Format.A8, 1, 1)); // to measure texts with

const rgb = ({red, green, blue}) => [red, green, blue].map(v => Math.round(v * 255));
const within = (value, low, high) => Math.min(Math.max(value, low), high);

export const MindCanvas = GObject.registerClass({
    Signals: {
        'changed': {}, // the map
        'chosen': {}, // another topic, or there is something else to undo
        'zoomed': {},
        'full': {}, // nothing more can go there
        'note-clicked': {param_types: [GObject.TYPE_STRING]},
    },
}, class DocksterMindCanvas extends Gtk.Overlay {
    constructor() {
        super({hexpand: true, vexpand: true, overflow: Gtk.Overflow.HIDDEN});
        this.painter = new MindPainter();
        this._view = {scale: 1, x: 0, y: 0};
        this._forget();
        this._area = new Gtk.DrawingArea({hexpand: true, vexpand: true, focusable: true});
        this._area.set_draw_func((_a, cr) => {
            this._draw(cr);
            cr.$dispose();
        });
        this._area.connect('resize', () => {
            if (this._fits)
                this.fit();
            this._placeEntry();
        });
        this.child = this._area;
        this._entry = new Gtk.Entry({visible: false, max_length: LONGEST, css_classes: ['topic-text'], halign: Gtk.Align.START,
            valign: Gtk.Align.START});
        this._entry.connect('activate', () => this.stopEditing(true));
        this._entry.connect('changed', () => this._placeEntry());
        this._entryKeys = new Gtk.EventControllerKey({propagation_phase: Gtk.PropagationPhase.CAPTURE});
        this._entryKeys.connect('key-pressed', (_c, key) => this._keyInEntry(key));
        this._entry.add_controller(this._entryKeys);
        const focus = new Gtk.EventControllerFocus();
        focus.connect('leave', () => this.stopEditing(true));
        this._entry.add_controller(focus);
        this.add_overlay(this._entry);
        this._hint = new Gtk.Label({halign: Gtk.Align.CENTER, valign: Gtk.Align.END, margin_bottom: 16, wrap: true,
            justify: Gtk.Justification.CENTER, can_target: false, css_classes: ['hint'],
            label: _('Tab adds a topic under the chosen one, Enter one next to it. Drag topics to where they belong.'),
        });
        this.add_overlay(this._hint);
        this._listen();
    }

    _forget() {
        this.map = this.chosen = this._placed = this._now = null;
        this._past = [];
        this._future = [];
        this._fits = true; // it all shows, until the user goes elsewhere
        this._linking = false;
        this._drag = null;
    }

    // ---- The map ----

    /** Another one, or none (null). */
    show(map) {
        this.stopEditing(true);
        this._forget();
        this.map = map;
        this.chosen = map?.root.id ?? null;
        this._sync();
        this.fit();
        this.emit('chosen');
    }

    get _place() {
        return this._placeOf(this.chosen);
    }

    _placeOf(id) {
        return this._placed?.places.find(({topic}) => topic.id === id) ?? null;
    }

    get topic() {
        return this._place?.topic ?? null;
    }

    /** Laid out and drawn again. The notes may have changed too. */
    refresh() {
        const at = this._place && [this._place.x, this._place.y];
        this._sync();
        const now = this._place; // the chosen one stays where it is in the window
        if (at && now && !this._fits) {
            this._view.x += (at[0] - now.x) * this._view.scale;
            this._view.y += (at[1] - now.y) * this._view.scale;
        }
        if (this._fits)
            this.fit();
        this._placeEntry();
    }

    _sync() {
        this._placed = null;
        if (this.map) {
            this._placed = this.painter.layOut(RULER, this.map);
            if (!this._placeOf(this.chosen))
                this.chosen = this.map.root.id;
        }
        this._hint.visible = this.map?.root.children.length < 2;
        const words = this.topic ? this.painter.textOf(this.topic) : '';
        this._area.update_property([Gtk.AccessibleProperty.LABEL], [words]);
        this._area.queue_draw();
    }

    // ---- Changing it ----

    /** edit(map): changes it, and may return the id of the topic to choose. */
    change(edit) {
        this.stopEditing(true);
        this._change(edit);
    }

    _change(edit) {
        this._past.push(this._keep());
        this._past.splice(0, this._past.length - MOST_UNDO);
        this._future = [];
        this.chosen = edit(this.map) ?? this.chosen;
        this._changed();
    }

    /** Something that isn't this window's, and that undoing leaves as it is. edit(map) changes it. */
    amend(edit) {
        edit(this.map);
        for (const kept of [...this._past, ...this._future]) {
            const map = JSON.parse(kept.map);
            edit(map);
            kept.map = JSON.stringify(map);
        }
        this.refresh();
    }

    _keep() {
        return {map: JSON.stringify(this.map), chosen: this.chosen};
    }

    _changed() {
        this.refresh();
        this._keepInView();
        this.emit('changed');
        this.emit('chosen');
    }

    _step(from, to) {
        this.stopEditing(true);
        if (!from.length)
            return;
        to.push(this._keep());
        const {map, chosen} = from.pop();
        this.map = JSON.parse(map);
        this.chosen = chosen;
        this._changed();
    }

    undo() {
        this._step(this._past, this._future);
    }

    redo() {
        this._step(this._future, this._past);
    }

    get canUndo() {
        return this._past.length > 0;
    }

    get canRedo() {
        return this._future.length > 0;
    }

    choose(id) {
        if (id === this.chosen)
            return;
        this.stopEditing(true);
        this.chosen = id;
        this.refresh();
        this._keepInView();
        this.emit('chosen');
    }

    /** A new one under it, to write in at once; beside: next to it instead */
    add({beside = false} = {}) {
        this.stopEditing(true);
        const {topic: chosen, parent, index} = findTopic(this.map, this.chosen);
        if (!hasRoom(this.map, (beside && parent ? parent : chosen).id)) {
            this.emit('full');
            return;
        }
        this.change(map => beside && parent ? addTopic(map, parent, newTopic(), index + 1).id
            : addTopic(map, chosen, newTopic()).id);
        this.edit({isNew: true});
    }

    /** topic: made elsewhere, such as from a sticky note */
    addMade(topic) {
        if (!hasRoom(this.map, this.chosen)) {
            this.emit('full');
            return;
        }
        this.change(map => addTopic(map, findTopic(map, this.chosen).topic, topic).id);
    }

    remove() {
        const id = this.chosen;
        this.stopEditing(true); // (a new one that is still empty goes with that)
        const {parent, index} = findTopic(this.map, id) ?? {};
        if (!parent)
            return;
        this._change(map => {
            removeTopic(map, id);
            return (parent.children[index] ?? parent.children[index - 1] ?? parent).id;
        });
    }

    /** key: of a topic; undefined takes it away */
    set(key, value, id = this.chosen) {
        this.stopEditing(true);
        if (!findTopic(this.map, id))
            return;
        this._change(map => {
            const {topic} = findTopic(map, id);
            if (value === undefined)
                delete topic[key];
            else
                topic[key] = value;
        });
    }

    get isLinking() {
        return this._linking;
    }

    /** The next click says what the chosen one is linked with. */
    setLinking(on) {
        this._linking = on;
        this._area.set_cursor_from_name(on ? 'crosshair' : null);
        this._area.grab_focus();
        this.emit('chosen');
    }

    _pick(id) {
        if (!this._linking) {
            this.choose(id);
            return;
        }
        const from = this.chosen;
        this.setLinking(false);
        if (id !== from)
            this.change(map => toggleLink(map, from, id));
    }

    // ---- Writing ----

    /** isNew: left empty, it goes again */
    edit({isNew = false, text = null} = {}) {
        const {topic} = this;
        if (!topic)
            return;
        this._writing = {id: topic.id, isNew};
        this._entry.text = text ?? topic.text;
        this._entry.placeholder_text = topic === this.map.root ? _('What is it about?') : _('New topic');
        this._entry.visible = true;
        this._placeEntry();
        this._entry.grab_focus();
        if (text === null)
            this._entry.select_region(0, -1);
        else
            this._entry.set_position(-1);
    }

    get isEditing() {
        return Boolean(this._writing);
    }

    stopEditing(keeps) {
        const {_writing: writing} = this, text = this._entry?.text.trim();
        if (!writing)
            return;
        this._writing = null;
        const hadFocus = this._entry.is_focus() || this._entry.has_focus || this._entry.get_focus_child();
        this._entry.visible = false;
        if (hadFocus)
            this._area.grab_focus();
        const {topic} = findTopic(this.map, writing.id);
        if (writing.isNew) { // adding it and writing in it are one change
            if (keeps && text) {
                topic.text = text;
                this._changed();
            } else {
                const {map, chosen} = this._past.pop();
                Object.assign(this, {map: JSON.parse(map), chosen});
                this._changed();
            }
        } else if (keeps && text !== topic.text && (text || topic.note)) {
            this.set('text', text, topic.id);
        }
    }

    /** Over the topic, and as wide as what is in it. */
    _placeEntry() {
        const place = this._writing && this._placeOf(this._writing.id);
        if (!place)
            return;
        const {scale, x, y} = this._view, layout = this._entry.create_pango_layout(this._entry.text);
        const width = within(layout.get_pixel_size()[0] + 40, Math.max(160, place.w * scale), 480);
        this._entry.width_request = width;
        const height = this._entry.measure(Gtk.Orientation.VERTICAL, -1)[1] - this._entry.margin_top; // (counted too)
        const [w, h] = [this._area.get_width(), this._area.get_height()];
        const left = this._mirror(x + place.x * scale - width / 2, width);
        this._entry.margin_start = within(left, 0, Math.max(0, w - width));
        this._entry.margin_top = within(y + place.y * scale - height / 2, 0, Math.max(0, h - height));
    }

    /** GTK counts from the right in languages that are written from there. */
    _mirror(x, width) {
        return this.get_direction() === Gtk.TextDirection.RTL ? this._area.get_width() - x - width : x;
    }

    _keyInEntry(key) {
        if (key === Gdk.KEY_Escape) {
            this.stopEditing(false);
        } else if (key === Gdk.KEY_Tab) {
            this.stopEditing(true);
            this.add();
        } else {
            return Gdk.EVENT_PROPAGATE;
        }
        return Gdk.EVENT_STOP;
    }

    // ---- Mouse and keyboard ----

    _listen() {
        const drag = new Gtk.GestureDrag();
        drag.connect('drag-begin', (_g, x, y) => this._begin(x, y));
        drag.connect('drag-update', (_g, dx, dy) => this._go(dx, dy));
        drag.connect('drag-end', () => this._end());
        this._area.add_controller(drag);
        const click = new Gtk.GestureClick();
        click.connect('released', (_g, count, x, y) => {
            if (count === 2 && !this._linking && this._hit(x, y)?.place.topic.id === this.chosen)
                this._open(this.topic);
        });
        this._area.add_controller(click);
        const pointer = new Gtk.EventControllerMotion();
        pointer.connect('motion', (_c, x, y) => (this._pointer = [x, y]));
        this._area.add_controller(pointer);
        const wheel = new Gtk.EventControllerScroll({flags: Gtk.EventControllerScrollFlags.BOTH_AXES});
        wheel.connect('scroll', (_c, dx, dy) => {
            if (wheel.get_current_event_state() & Gdk.ModifierType.CONTROL_MASK) {
                this.zoom(STEP ** -dy, this._pointer);
            } else {
                const speed = wheel.get_unit() === Gdk.ScrollUnit.WHEEL ? 60 : 1;
                this._pan(-dx * speed, -dy * speed);
            }
            return Gdk.EVENT_STOP;
        });
        this._area.add_controller(wheel);
        const pinch = new Gtk.GestureZoom();
        let before = 1;
        pinch.connect('begin', () => (before = 1));
        pinch.connect('scale-changed', (_g, scale) => {
            const [, x, y] = pinch.get_bounding_box_center();
            this.zoom(scale / before, [x, y]);
            before = scale;
        });
        this._area.add_controller(pinch);
        const keys = new Gtk.EventControllerKey();
        keys.connect('key-pressed', (_c, key, _code, state) => this._key(key, state));
        this._area.add_controller(keys);
    }

    /** A sticky note is read, all others are written in. */
    _open(topic) {
        if (topic.note && !topic.text)
            this.emit('note-clicked', topic.id);
        else
            this.edit();
    }

    _at(x, y) {
        return [(x - this._view.x) / this._view.scale, (y - this._view.y) / this._view.scale];
    }

    /** What is there: {place, part}, or null. */
    _hit(x, y) {
        return this._placed && this.painter.hit(this.map, this._placed.places, ...this._at(x, y), 2);
    }

    _begin(x, y) {
        if (!this.map)
            return;
        this.stopEditing(true);
        this._area.grab_focus();
        const hit = this._hit(x, y);
        this._drag = {x, y, last: [0, 0], topic: null};
        if (!hit) {
            if (this._linking)
                this.setLinking(false);
            return;
        }
        const {place: {topic, parent}, part} = hit;
        if (part && !this._linking) {
            this._drag = null;
            if (part === 'tick')
                this.set('done', !topic.done, topic.id);
            else if (part === 'fold')
                this.set('folded', topic.folded ? undefined : true, topic.id);
            else
                this.emit('note-clicked', topic.id);
            return;
        }
        this._drag.topic = parent && !this._linking ? topic : null;
        this._drag.isHeld = true; // (the middle one, which stays)
        this._pick(topic.id);
    }

    _go(dx, dy) {
        const {_drag: drag} = this;
        if (!drag || !drag.moves && Math.hypot(dx, dy) < START)
            return;
        drag.moves = true;
        if (drag.topic) {
            drag.at = [drag.x + dx, drag.y + dy];
            drag.target = this._targetAt(...drag.at);
            this._area.queue_draw();
        } else if (!drag.isHeld) {
            this._pan(dx - drag.last[0], dy - drag.last[1]);
        }
        drag.last = [dx, dy];
    }

    _end() {
        const {_drag: drag} = this;
        this._drag = null;
        if (drag?.target)
            this.change(map => void moveTopic(map, drag.topic.id, drag.target.parent, drag.target.index));
        this._area.queue_draw();
    }

    /**
     * Where what is dragged would go: {parent: its id, index, place, side}, of which side is -1 before the one that is
     * there, 1 after it, and 0 under it
     */
    _targetAt(x, y) {
        const place = this._hit(x, y)?.place;
        if (!place || isUnder(this._drag.topic, place.topic.id))
            return null;
        const [mx, my] = this._at(x, y), {topic, parent} = place, isAcross = this.map.layout === 'down';
        const part = isAcross ? (mx - place.x) / place.w * (isRightToLeft() ? -1 : 1) : (my - place.y) / place.h;
        if (!parent || Math.abs(part) < 0.5 - EDGE)
            return {parent: topic.id, index: undefined, place, side: 0};
        const {index} = findTopic(this.map, topic.id), side = Math.sign(part);
        return {parent: parent.topic.id, index: index + (side > 0 ? 1 : 0), place, side};
    }

    _key(key, state) {
        if (!this.map || state & (Gdk.ModifierType.CONTROL_MASK | Gdk.ModifierType.ALT_MASK))
            return Gdk.EVENT_PROPAGATE;
        const ways = {
            [Gdk.KEY_Left]: [-1, 0], [Gdk.KEY_Right]: [1, 0], [Gdk.KEY_Up]: [0, -1], [Gdk.KEY_Down]: [0, 1],
        };
        const letter = Gdk.keyval_to_unicode(key);
        if (ways[key])
            this._goTo(...ways[key]);
        else if (key === Gdk.KEY_Tab)
            this.add();
        else if (key === Gdk.KEY_Return || key === Gdk.KEY_KP_Enter)
            this._linking ? this.setLinking(false) : this.add({beside: true});
        else if (key === Gdk.KEY_Delete || key === Gdk.KEY_BackSpace)
            this.remove();
        else if (key === Gdk.KEY_F2)
            this.edit();
        else if (key === Gdk.KEY_space)
            this._open(this.topic);
        else if (key === Gdk.KEY_Escape && this._linking)
            this.setLinking(false);
        else if (letter > 32 && letter !== 127)
            this.edit({text: String.fromCodePoint(letter)});
        else
            return Gdk.EVENT_PROPAGATE;
        return Gdk.EVENT_STOP;
    }

    /** To the nearest topic that way: what is further aside counts for more. */
    _goTo(wayX, wayY) {
        const from = this._place;
        const far = ({x, y}) => {
            const [dx, dy] = [x - from.x, y - from.y];
            const ahead = dx * wayX + dy * wayY, aside = Math.abs(dx * wayY) + Math.abs(dy * wayX);
            return ahead > 1 && aside < 4 * ahead + 40 ? ahead + 2 * aside : Infinity;
        };
        const nearest = this._placed.places.reduce((best, place) => far(place) < far(best) ? place : best, from);
        if (nearest !== from)
            this.choose(nearest.topic.id);
    }

    // ---- What shows ----

    get scale() {
        return this._view.scale;
    }

    _pan(dx, dy) {
        this._fits = false;
        this._view.x += dx;
        this._view.y += dy;
        this._placeEntry();
        this._area.queue_draw();
    }

    /** by: times as large; at: what stays where it is, or the middle */
    zoom(by, at = [this._area.get_width() / 2, this._area.get_height() / 2]) {
        const {scale, x, y} = this._view, to = within(scale * by, LEAST, MOST);
        this._fits = false;
        this._view = {scale: to, x: at[0] - (at[0] - x) * to / scale, y: at[1] - (at[1] - y) * to / scale};
        this._placeEntry();
        this._area.queue_draw();
        this.emit('zoomed');
    }

    /** All of it, but no larger than it is. */
    fit() {
        const [w, h] = [this._area.get_width(), this._area.get_height()], box = this._placed?.box;
        this._fits = true;
        if (!box || !w || !h)
            return;
        const scale = within(Math.min((w - 2 * MARGIN) / box.w, (h - 2 * MARGIN) / box.h), LEAST, 1);
        this._view = {scale, x: w / 2 - (box.x + box.w / 2) * scale, y: h / 2 - (box.y + box.h / 2) * scale};
        this._area.queue_draw();
        this.emit('zoomed');
    }

    _keepInView() {
        const place = this._place, {scale, x, y} = this._view;
        if (!place)
            return;
        const move = (at, size, room) => {
            const [low, high] = [at - size / 2 - MARGIN / 2, at + size / 2 + MARGIN / 2];
            return low < 0 ? -low : high > room ? Math.max(room - high, -low) : 0;
        };
        const dx = move(x + place.x * scale, place.w * scale, this._area.get_width());
        const dy = move(y + place.y * scale, place.h * scale, this._area.get_height());
        if ((dx || dy) && !this._fits)
            this._pan(dx, dy);
    }

    _draw(cr) {
        if (!this._placed)
            return;
        const {scale, x, y} = this._view, drag = this._drag?.moves ? this._drag : null, target = drag?.target;
        this._colours();
        cr.translate(x, y);
        cr.scale(scale, scale);
        this.painter.draw(cr, this.map, this._placed, {
            chosen: this.isEditing ? null : this.chosen,
            over: target?.side === 0 ? target.place.topic.id : null,
            showsFolds: true,
            accent: this._accent,
        });
        if (target?.side)
            this._drawBetween(cr, target);
        if (drag?.at)
            this._drawDragged(cr, drag);
    }

    _colours() {
        const {back, accent} = drawingColours();
        this.painter.ink = rgb(this._area.get_color());
        this.painter.paper = parseColour(back);
        this._accent = parseColour(accent);
    }

    /** A line where it would go. */
    _drawBetween(cr, {place: {x, y, w, h}, side}) {
        cr.setSourceRGB(...this._accent.map(v => v / 255));
        cr.setLineWidth(4);
        cr.newPath();
        if (this.map.layout === 'down') {
            const at = x + side * (isRightToLeft() ? -1 : 1) * (w / 2 + 7);
            cr.moveTo(at, y - h / 2);
            cr.lineTo(at, y + h / 2);
        } else {
            cr.moveTo(x - w / 2, y + side * (h / 2 + 6));
            cr.lineTo(x + w / 2, y + side * (h / 2 + 6));
        }
        cr.stroke();
    }

    /** What is dragged goes along with the pointer. */
    _drawDragged(cr, {topic, at}) {
        const place = this._placeOf(topic.id), [x, y] = this._at(...at);
        const alone = {...place, x, y, parent: null, topic: {...topic, children: []}};
        cr.pushGroup();
        this.painter.draw(cr, {...this.map, links: []}, {places: [alone]});
        cr.popGroupToSource();
        cr.paintWithAlpha(0.8);
    }
});
