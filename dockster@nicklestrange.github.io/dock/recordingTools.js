// SPDX-License-Identifier: GPL-2.0-or-later
//
// The bar while the screen is recorded: how long it goes on, the tools to draw with, and the button to stop. It is
// beside what is recorded if there is room. If not it is in the video too, but folds up to something small.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Slider from 'resource:///org/gnome/shell/ui/slider.js';

import {isIn} from '../shared/drawings.js';
import {ARROWS, COLOURS, DASHES, FILLS, KINDS, THICKEST, drawIcon, partsOfColour} from '../shared/drawingTools.js';
import {_} from '../shared/language.js';
import {has} from '../shared/layers.js';
import {column, symbolic} from './controls.js';
import {Face} from './face.js';
import {scaleFactor} from './util.js';

const ICON = 20;
const GAP = 12; // px, from the edges
const ROOM = 150; // px that it needs beside what is recorded
const IN_A_ROW = 16;
const ONE_ROW = 1000; // px: on a narrower display the colours have a row of their own
const WHITE = [1, 1, 1];
const EMOJI = [...('😀😂😊😍😎🤔😮😢😡🥳😴🤯🙈👀💩🤖👍👎👏🙏💪👋👉👈👆👇✋✌🤞👌🤝✍' +
    '❤💔🔥⭐✨💡💯🎉🎁🏆🎯🚀✅❌❓❗⚠🚫🐞🔒🔑📌📎📷🎵⏰☕🍕🌈☀🌙⚡')];
const same = (a, b) => a.every((part, i) => Math.abs(part - b[i]) < 0.002);
const row = () => new St.BoxLayout({style_class: 'dockster-record-row', x_align: Clutter.ActorAlign.CENTER});
const sample = drawing => new Face(ICON, ICON, (cr, size) => drawIcon(cr, size, drawing, WHITE));

const dot = hex => new Face(ICON, ICON, (cr, size) => {
    cr.arc(size / 2, size / 2, size * 0.4, 0, 2 * Math.PI);
    cr.setSourceRGB(...partsOfColour(hex));
    cr.fillPreserve();
    cr.setSourceRGBA(0.6, 0.6, 0.6, 1);
    cr.setLineWidth(size / ICON);
    cr.stroke();
});

export const RecordingTools = GObject.registerClass(
class DocksterRecordingTools extends St.BoxLayout {
    /** rect: what is recorded; stop() */
    constructor(canvas, rect, stop) {
        super({
            style_class: 'dockster-shot-bar dockster-record-bar',
            orientation: Clutter.Orientation.VERTICAL,
            reactive: true,
        });
        Object.assign(this, {_canvas: canvas, _rect: rect, _stop: stop, _began: GLib.get_monotonic_time()});
        this.buttons = new Map(); // by what they do
        this._first = row();
        this.add_child(this._first);
        this._makeTime();
        this._makeKinds();
        this._makeEnd();
        this._makeEmoji();
        this._makeLooks();
        this._hint = new St.Label({style_class: 'dockster-record-hint', x_align: Clutter.ActorAlign.CENTER});
        this.add_child(this._hint);
        this._parts = [this._kinds, this._colours, this._undo, this._looks, this._hint];
        canvas.connectObject('changed', () => this._sync(), this);
        this._timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, () => {
            this._tick();
            return GLib.SOURCE_CONTINUE;
        });
        this.connect('destroy', () => {
            GLib.Source.remove(this._timer);
            if (this._placing)
                global.compositor.get_laters().remove(this._placing);
            this._canvas.disconnectObject(this);
        });
        for (const change of ['notify::width', 'notify::height'])
            this.connect(change, () => this._placeSoon());
        this._tick();
        this._sync();
    }

    /** A button; its name is below the bar while the pointer is on it. */
    _button(box, key, name, child, clicked) {
        const button = new St.Button({
            child,
            style_class: 'dockster-record-tool',
            can_focus: true,
            track_hover: true,
            accessible_name: name,
        });
        button.connect('clicked', clicked);
        for (const change of ['notify::hover', 'key-focus-in', 'key-focus-out'])
            button.connect(change, () => this._showName(button));
        box.add_child(button);
        this.buttons.set(key, button);
        return button;
    }

    _showName(button) {
        this._pointed = button.hover || button.has_key_focus() ? button : null;
        this._syncHint();
    }

    _makeTime() {
        const box = new St.BoxLayout({style: 'spacing: 8px;'});
        box.add_child(new St.Widget({style_class: 'dockster-record-dot', y_align: Clutter.ActorAlign.CENTER}));
        this._time = new St.Label({style_class: 'dockster-record-time', y_align: Clutter.ActorAlign.CENTER});
        box.add_child(this._time);
        this._button(this._first, 'fold', _('Make this bar small, or large again'), box,
            () => (this.isFolded = !this.isFolded));
    }

    _tick() {
        const seconds = Math.floor((GLib.get_monotonic_time() - this._began) / GLib.USEC_PER_SEC);
        const two = n => `${n}`.padStart(2, '0'), minutes = Math.floor(seconds / 60);
        this._time.text = minutes < 60 ? `${minutes}:${two(seconds % 60)}`
            : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`;
    }

    _makeKinds() {
        this._kinds = new St.BoxLayout();
        this._first.add_child(this._kinds);
        const {layers} = this._canvas;
        this._button(this._kinds, 'desktop', _('Use your desktop as always (Esc)'), symbolic('input-mouse', ICON),
            () => (this._canvas.isDrawing = false));
        for (const [kind, name, , drawing] of KINDS) {
            const child = kind === 'emoji' ? new St.Label({text: '🙂', style: `font-size: ${ICON * 0.8}px;`})
                : kind === 'eraser' ? symbolic('edit-clear', ICON) : sample(drawing && {kind, ...drawing});
            this._button(this._kinds, kind, _(name), child, () => {
                if (kind === 'emoji') {
                    this._emoji.visible = !this._emoji.visible;
                    return;
                }
                this._emoji.hide();
                layers.setKind(kind);
                this._canvas.isDrawing = true;
            });
        }
        this._line(this._kinds);
        const isWide = this._own.width >= ONE_ROW * scaleFactor();
        this._colours = row();
        (isWide ? this._first : this).add_child(this._colours);
        for (const [name, hex] of COLOURS) {
            this._button(this._colours, hex, _(name), dot(hex), () => {
                layers.setLook({colour: partsOfColour(hex)});
            });
        }
        if (isWide)
            this._line(this._colours);
    }

    _line(box) {
        box.add_child(new St.Widget({style_class: 'dockster-record-line', y_expand: true}));
    }

    _makeEnd() {
        const {layers} = this._canvas;
        this._undo = new St.BoxLayout();
        this._first.add_child(this._undo);
        this._button(this._undo, 'undo', _('Undo (Ctrl+Z)'), symbolic('edit-undo', ICON), () => layers.undo());
        this._button(this._undo, 'clear', _('Remove all drawings'), symbolic('user-trash', ICON), () => layers.clear());
        this._button(this._first, 'stop', _('Stop recording'), symbolic('media-playback-stop', ICON),
            () => this._stop()).add_style_class_name('dockster-record-stop');
    }

    _makeEmoji() {
        this._emoji = column('dockster-record-emoji', {visible: false, x_align: Clutter.ActorAlign.CENTER});
        for (let i = 0; i < EMOJI.length; i += IN_A_ROW) {
            const line = row();
            this._emoji.add_child(line);
            for (const text of EMOJI.slice(i, i + IN_A_ROW)) {
                this._button(line, text, text, new St.Label({text: `${text}\ufe0f`}), () => {
                    this._emoji.hide();
                    this._canvas.addEmoji(`${text}\ufe0f`);
                });
            }
        }
        this.add_child(this._emoji);
    }

    _makeLooks() {
        const {layers} = this._canvas;
        this._looks = row();
        this.add_child(this._looks);
        this._boxes = {};
        for (const [look, choices] of [['style', ARROWS], ['dash', DASHES], ['fill', FILLS]]) {
            const box = new St.BoxLayout();
            for (const [value, name, drawing] of choices)
                this._button(box, `${look} ${value}`, _(name), sample(drawing), () => layers.setLook({[look]: value}));
            this._line(box);
            this._boxes[look] = [box, choices.map(([value]) => value)];
            this._looks.add_child(box);
        }
        this._width = new St.BoxLayout({style: 'spacing: 8px;'});
        this._width.add_child(new St.Label({text: _('Thickness'), y_align: Clutter.ActorAlign.CENTER}));
        this.thickness = new Slider.Slider(0);
        this.thickness.set({style: 'width: 150px;', accessible_name: _('Thickness')});
        this.thickness.connect('notify::value', () => !this._isShowing &&
            layers.setLook({width: Math.max(1, Math.round(this.thickness.value * THICKEST))}));
        this._width.add_child(this.thickness);
        this._looks.add_child(this._width);
    }

    /** Only the time and the button to stop. The tool chosen stays in use. */
    get isFolded() {
        return Boolean(this._isFolded);
    }

    set isFolded(isFolded) {
        this._isFolded = isFolded;
        this._emoji.hide();
        this._parts.forEach(part => (part.visible = !isFolded));
        this._sync();
    }

    /** Shows how the chosen drawing looks, or the next one will. */
    _sync() {
        const {isDrawing, layers} = this._canvas, {kind, look, kindToLook} = layers;
        const check = (key, isOn) => (this.buttons.get(key).checked = isOn);
        this._isShowing = true; // or the slider would think the user did it
        check('desktop', !isDrawing);
        KINDS.forEach(([name]) => check(name, isDrawing && name === kind));
        COLOURS.forEach(([, hex]) => check(hex, same(partsOfColour(hex), look.colour)));
        for (const [name, [box, values]] of Object.entries(this._boxes)) {
            box.visible = has(name, kindToLook);
            values.forEach(value => check(`${name} ${value}`, look[name] === value));
        }
        this._width.visible = has('width', kindToLook);
        this.thickness.value = look.width / THICKEST;
        this._looks.visible = !this.isFolded && isDrawing && this._width.visible;
        this.buttons.get('undo').reactive = layers.canUndo;
        this.buttons.get('clear').reactive = layers.items.length > 0;
        this._isShowing = false;
        this._syncHint();
    }

    _syncHint() {
        this._hint.text = this._pointed?.accessible_name ??
            (this._canvas.isDrawing ? _('Draw on the screen. Esc: use your desktop')
                : _('Choose a tool to draw on the screen'));
    }

    /** The display with what is recorded, or most of it. */
    get _own() {
        const {x, y, width, height} = this._rect;
        return Main.layoutManager.monitors.find(m =>
            isIn([m.x, m.y, m.x + m.width, m.y + m.height], [x + width / 2, y + height / 2])) ??
            Main.layoutManager.primaryMonitor;
    }

    /** Not while it is being laid out. */
    _placeSoon() {
        this._placing ||= global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._placing = 0;
            this.place();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** Below what is recorded, above it, on another display, or else over it. It stays there when it gets taller. */
    _chooseSide(area) {
        const {x, y, width, height} = this._rect, room = ROOM * scaleFactor();
        if (y + height + room <= area.y + area.height)
            return 'below';
        if (y - room >= area.y)
            return 'above';
        this._other = Main.layoutManager.monitors.find(m =>
            x >= m.x + m.width || x + width <= m.x || y >= m.y + m.height || y + height <= m.y);
        return this._other ? 'other' : 'over';
    }

    place() {
        const {x, y, width, height} = this._rect, gap = GAP * scaleFactor(), own = this._own;
        const area = Main.layoutManager.getWorkAreaForMonitor(own.index);
        const [, , wide, high] = this.get_preferred_size();
        this._side ??= this._chooseSide(area);
        const at = this._side === 'other' ? this._other : own, isBeside = ['below', 'above'].includes(this._side);
        const middle = isBeside ? x + width / 2 : at.x + at.width / 2;
        const top = {
            below: () => Math.min(y + height + gap, own.y + own.height - high),
            above: () => Math.max(y - gap - high, area.y),
            other: () => at.y + 4 * gap,
            over: () => area.y + gap,
        }[this._side]();
        this.set_position(Math.round(Math.max(at.x, Math.min(at.x + at.width - wide, middle - wide / 2))),
            Math.round(top));
    }
});
