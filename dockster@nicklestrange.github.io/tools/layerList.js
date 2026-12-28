// SPDX-License-Identifier: GPL-2.0-or-later
//
// The list of all drawings beside a screenshot (editor.js), the one in front at the top: to choose one, hide it, or
// have it before or behind another.

import GObject from 'gi://GObject';
import Gtk from 'gi://Gtk?version=4.0';
import Pango from 'gi://Pango';

import {KINDS} from '../shared/drawingTools.js';
import {_} from '../shared/language.js';
import {sample} from './editorTools.js';

const WIDTH = 310;

const nameOf = ({kind, text}) => kind === 'text' ? text : _(KINDS.find(([other]) => other === kind)[2]);

function pictureOf({kind, text, style, dash, fill}) {
    if (kind === 'emoji')
        return new Gtk.Label({label: text, width_request: 20});
    return sample({kind, style, dash, fill, ...KINDS.find(([other]) => other === kind)[3]});
}

export const LayerList = GObject.registerClass(
class DocksterLayerList extends Gtk.Box {
    constructor(layers) {
        super({orientation: Gtk.Orientation.VERTICAL, width_request: WIDTH, visible: false});
        this._layers = layers;
        this._list = new Gtk.ListBox({css_classes: ['navigation-sidebar']});
        this._list.set_placeholder(new Gtk.Label({label: _('What you draw is listed here, each drawing as a layer.'),
            wrap: true, justify: Gtk.Justification.CENTER, margin_top: 24, margin_start: 12, margin_end: 12,
            css_classes: ['dimmed']}));
        this._list.connect('row-selected', (_l, row) => {
            if (row && !this._isShowing && row.drawing !== layers.selected) {
                layers.setKind('select');
                layers.select(row.drawing.id);
            }
        });
        this.append(new Gtk.Label({label: _('Layers'), css_classes: ['heading'], margin_top: 12, margin_bottom: 6}));
        this.append(new Gtk.ScrolledWindow({child: this._list, vexpand: true,
            hscrollbar_policy: Gtk.PolicyType.NEVER}));
    }

    get rows() {
        return this._rows ?? [];
    }

    sync() {
        const {items, selected} = this._layers;
        this._isShowing = true;
        if (items !== this._items) { // (a list is never changed, but replaced)
            this._items = items;
            this._list.remove_all();
            this._rows = items.toReversed().map(drawing => this._makeRow(drawing));
            this._rows.forEach(row => this._list.append(row));
        }
        this._list.select_row(this.rows.find(({drawing}) => drawing === selected) ?? null);
        this._isShowing = false;
    }

    _makeRow(drawing) {
        const layers = this._layers, {items} = layers, place = items.indexOf(drawing), {isHidden} = drawing;
        const box = new Gtk.Box({spacing: 2}), picture = pictureOf(drawing);
        picture.margin_end = 6;
        box.append(picture);
        box.append(new Gtk.Label({label: nameOf(drawing), xalign: 0, hexpand: true, ellipsize: Pango.EllipsizeMode.END,
            css_classes: isHidden ? ['dimmed'] : []}));
        for (const [icon, name, can, clicked] of [
            [isHidden ? 'view-conceal-symbolic' : 'view-reveal-symbolic', isHidden ? _('Show it') : _('Hide it'), true,
                () => layers.setHidden(drawing, !isHidden)],
            ['go-up-symbolic', _('Further to the front'), place < items.length - 1, () => layers.raise(drawing, 1)],
            ['go-down-symbolic', _('Further to the back'), place > 0, () => layers.raise(drawing, -1)],
            ['user-trash-symbolic', _('Remove it'), true, () => layers.remove(drawing)],
        ]) {
            const button = new Gtk.Button({icon_name: icon, tooltip_text: name, sensitive: can,
                css_classes: ['flat', 'circular']});
            button.connect('clicked', clicked);
            box.append(button);
        }
        const row = new Gtk.ListBoxRow({child: box});
        row.drawing = drawing;
        return row;
    }
});
