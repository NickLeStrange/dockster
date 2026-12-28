// SPDX-License-Identifier: GPL-2.0-or-later
//
// The bars above a screenshot (editor.js): what to draw with, and below that how it looks. With a drawing chosen, they
// show how that one looks and change it.

import Gdk from 'gi://Gdk?version=4.0';
import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';

import {ARROWS, COLOURS, DASHES, FILLS, KINDS, THICKEST, drawIcon, partsOfColour} from '../shared/drawingTools.js';
import {_} from '../shared/language.js';
import {has} from '../shared/layers.js';

const {CENTER} = Gtk.Align;
const ICON = 20;
const same = (a, b) => a.every((part, i) => Math.abs(part - b[i]) < 0.002);

/** A drawing on a button, in the colour of its words; without one it is the pointer. */
export function sample(drawing) {
    const area = new Gtk.DrawingArea({content_width: ICON, content_height: ICON, valign: CENTER, halign: CENTER});
    area.set_draw_func((_a, cr) => {
        const {red, green, blue} = area.get_color();
        drawIcon(cr, ICON, drawing, [red, green, blue]);
        cr.$dispose();
    });
    return area;
}

function dot(hex) {
    const area = new Gtk.DrawingArea({content_width: 18, content_height: 18, valign: CENTER, halign: CENTER});
    area.set_draw_func((_a, cr, w, h) => {
        cr.arc(w / 2, h / 2, w / 2 - 1, 0, 2 * Math.PI);
        cr.setSourceRGB(...partsOfColour(hex));
        cr.fillPreserve();
        cr.setSourceRGBA(0.5, 0.5, 0.5, 0.8);
        cr.setLineWidth(1);
        cr.stroke();
        cr.$dispose();
    });
    return area;
}

export const EditorTools = GObject.registerClass(
class DocksterEditorTools extends Gtk.Box {
    /** emoji(text): one was chosen */
    constructor(layers, emoji) {
        super({orientation: Gtk.Orientation.VERTICAL, spacing: 6, margin_bottom: 6, margin_start: 6, margin_end: 6});
        this._layers = layers;
        this._makeKinds(emoji);
        this._makeLooks();
        this.sync();
    }

    _line() {
        const line = new Gtk.Box({spacing: 4, halign: CENTER});
        this.append(line);
        return line;
    }

    /** Buttons of which one is down. choices: [[value, name, child]] Returns a Map of them. */
    _choices(box, choices, chosen) {
        const buttons = new Map();
        let group = null;
        for (const [value, name, child] of choices) {
            const button = new Gtk.ToggleButton({child, group, tooltip_text: _(name), css_classes: ['flat']});
            group ??= button;
            button.connect('toggled', () => button.active && !this._isShowing && chosen(value));
            buttons.set(value, button);
            box.append(button);
        }
        return buttons;
    }

    _makeKinds(emoji) {
        const line = this._line(), layers = this._layers, kinds = KINDS.filter(([kind]) => kind !== 'emoji');
        this.kinds = this._choices(line, kinds.map(([kind, name, , drawing]) => [kind, name,
            kind === 'eraser' ? new Gtk.Image({icon_name: 'edit-clear-symbolic'})
                : sample(drawing && {kind, ...drawing})]),
        kind => layers.setKind(kind));
        const chooser = new Gtk.EmojiChooser();
        chooser.connect('emoji-picked', (_c, text) => emoji(text));
        const button = new Gtk.MenuButton({child: new Gtk.Label({label: '🙂'}), popover: chooser,
            tooltip_text: _('Emoji: choose one, then put it where you want it'), css_classes: ['flat']});
        line.insert_child_after(button, this.kinds.get('text'));
        line.append(new Gtk.Separator({margin_start: 4, margin_end: 4}));
        this.colours = this._choices(line, COLOURS.map(([name, hex]) => [hex, name, dot(hex)]), hex =>
            layers.setLook({colour: partsOfColour(hex)}));
        this.colours.forEach(swatch => swatch.add_css_class('circular'));
        this._own = new Gtk.ColorDialogButton({
            dialog: new Gtk.ColorDialog({title: _('Colour'), with_alpha: false}),
            tooltip_text: _('Another colour'),
            valign: CENTER,
        });
        this._own.connect('notify::rgba', ({rgba: {red, green, blue}}) =>
            !this._isShowing && layers.setLook({colour: [red, green, blue]}));
        line.append(this._own);
    }

    _makeLooks() {
        const line = this._line(), layers = this._layers;
        line.height_request = 36; // whatever is in it
        this.looks = {};
        this._boxes = {};
        for (const [look, choices] of [['style', ARROWS], ['dash', DASHES], ['fill', FILLS]]) {
            const box = new Gtk.Box({spacing: 2});
            this.looks[look] = this._choices(box, choices.map(([value, name, drawing]) =>
                [value, name, sample(drawing)]), value => layers.setLook({[look]: value}));
            box.append(new Gtk.Separator({margin_start: 4, margin_end: 4}));
            this._boxes[look] = box;
            line.append(box);
        }
        this.thickness = new Gtk.Scale({
            adjustment: new Gtk.Adjustment({lower: 1, upper: THICKEST, step_increment: 1, value: 5}),
            width_request: 150,
            tooltip_text: _('Thickness'),
            valign: CENTER,
        });
        this.thickness.connect('value-changed', () =>
            !this._isShowing && layers.setLook({width: this.thickness.get_value()}));
        this._boxes.width = new Gtk.Box({spacing: 4});
        this._boxes.width.append(new Gtk.Label({label: _('Thickness')}));
        this._boxes.width.append(this.thickness);
        line.append(this._boxes.width);
        this._chosen = new Gtk.Box({spacing: 2});
        for (const [icon, name, action] of [
            ['edit-copy-symbolic', _('Make another one like it (Ctrl+D)'), 'win.duplicate'],
            ['user-trash-symbolic', _('Remove it (Delete)'), 'win.remove'],
        ]) {
            this._chosen.append(new Gtk.Button({icon_name: icon, tooltip_text: name, action_name: action,
                css_classes: ['flat']}));
        }
        line.append(this._chosen);
        this._hint = new Gtk.Label({css_classes: ['dimmed']});
        line.append(this._hint);
    }

    /** Shows how the chosen drawing looks, or the next one will. */
    sync() {
        const {kind, look, selected, kindToLook} = this._layers;
        this._isShowing = true; // or the buttons would think the user did it
        this.kinds.get(kind).active = true;
        for (const name of ['style', 'dash', 'fill']) {
            this._boxes[name].visible = has(name, kindToLook);
            this.looks[name].get(look[name]).active = true;
        }
        this._boxes.width.visible = has('width', kindToLook);
        this.thickness.set_value(look.width);
        this.colours.forEach((swatch, hex) => (swatch.active = same(partsOfColour(hex), look.colour)));
        const [red, green, blue] = look.colour;
        this._own.rgba = new Gdk.RGBA({red, green, blue, alpha: 1});
        this._chosen.visible = Boolean(selected);
        this._hint.visible = !selected && ['select', 'eraser'].includes(kind);
        this._hint.label = kind === 'select' ? _('Click a drawing to move, resize or change it.')
            : _('Drag over a drawing to remove it.');
        this._isShowing = false;
    }
});
