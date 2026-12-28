// SPDX-License-Identifier: GPL-2.0-or-later
//
// What a click on the mind maps' widget opens: a picture of each map, to open it, pin it to the desktop or delete it.

import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {button, column, paragraph, scrolling, tool} from './controls.js';
import {Face} from './face.js';
import {DockBubble} from './popup.js';
import {scaleFactor} from './util.js';

const {CENTER} = Clutter.ActorAlign;
const COLUMNS = 2;
const PICTURE = [250, 150]; // px of CSS
const GAP = 12;
const AROUND = 110; // px of CSS above the pictures and below them

export class MindMapsBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-bubble'});
        this._maps = widget.maps;
    }

    open(animate) {
        if (!this.isOpen) {
            this.prepare();
            this._undo = null;
            this._build();
        }
        super.open(animate);
    }

    /** The maps have changed. */
    sync() {
        if (this.isOpen)
            this._build();
    }

    _build() {
        const at = this._scroll?.vadjustment.value ?? 0, focus = global.stage.key_focus;
        const hadFocus = Boolean(focus && this.box.contains(focus));
        this.empty();
        this._scroll = null;
        const width = COLUMNS * PICTURE[0] + (COLUMNS - 1) * GAP + 16;
        const frame = column('dockster-bubble-frame', {width: width * scaleFactor()});
        const top = new St.BoxLayout({style: 'spacing: 10px;'});
        top.add_child(new St.Label({text: _('Mind Maps'), style_class: 'dockster-bubble-title', x_expand: true,
            y_align: CENTER}));
        this.newButton = button(_('New Mind Map'), 'list-add', () => this._open('new'));
        top.add_child(this.newButton);
        frame.add_child(top);
        this.cards = this._maps.items.map(map => this._makeCard(map));
        if (this.cards.length) {
            const rows = column('dockster-mind-rows');
            for (let i = 0; i < this.cards.length; i += COLUMNS) {
                const row = new St.BoxLayout({style: `spacing: ${GAP}px;`});
                this.cards.slice(i, i + COLUMNS).forEach(card => row.add_child(card));
                rows.add_child(row);
            }
            this._scroll = scrolling(rows);
            this._scroll.style = `max-height: ${this.room[1] - AROUND}px;`;
            frame.add_child(this._scroll);
        } else {
            frame.add_child(paragraph(_('Start with one idea, and add to it whatever comes to mind.')));
        }
        if (this._undo)
            frame.add_child(this._makeUndo());
        this.box.add_child(frame);
        if (this._scroll?.mapped) {
            this._scroll.get_allocation_box(); // (has it laid out now)
            this._scroll.vadjustment.value = at;
        }
        if (hadFocus)
            this.newButton.grab_key_focus();
    }

    _open(what) {
        this.close();
        this._maps.open(what);
    }

    _makeCard(map) {
        const paper = this.colour, ink = this.box.get_theme_node().get_foreground_color();
        const painter = this._maps.painter([ink.red, ink.green, ink.blue], paper), name = painter.titleOf(map);
        const card = column('dockster-mind-card');
        card.picture = new St.Button({
            child: new Face(...PICTURE, (cr, w, h) =>
                painter.drawFitted(cr, map, w, h, {margin: 10 * scaleFactor(), most: scaleFactor()})),
            style_class: 'dockster-mind-picture',
            can_focus: true,
            accessible_name: name,
        });
        card.picture.connect('clicked', () => this._open(map));
        const line = new St.BoxLayout({style: 'spacing: 2px;'}), isPinned = this._maps.isPinned(map);
        const label = new St.Label({text: name, x_expand: true, y_align: CENTER, style: 'padding: 0 6px;'});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        label.width = (PICTURE[0] - 78) * scaleFactor();
        card.pin = tool('view-pin', isPinned ? _('Take it off the desktop') : _('Pin it to the desktop'), () => {
            this._maps.pin(map, !isPinned);
            this.sync();
        });
        card.pin.checked = isPinned;
        card.remove = tool('user-trash', _('Delete it'), () => {
            this._undo = {name, bringBack: this._maps.remove(map)};
            this.sync();
        });
        [label, card.pin, card.remove].forEach(child => line.add_child(child));
        card.add_child(card.picture);
        card.add_child(line);
        return card;
    }

    _makeUndo() {
        const {name, bringBack} = this._undo, line = new St.BoxLayout({style: 'spacing: 10px;'});
        const label = new St.Label({text: _('“{name}” was deleted', {name}), x_expand: true, y_align: CENTER});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this.undoButton = button(_('Undo'), null, () => {
            this._undo = null;
            bringBack();
            this.sync();
        });
        line.add_child(label);
        line.add_child(this.undoButton);
        return line;
    }
}
