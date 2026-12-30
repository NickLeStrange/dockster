// SPDX-License-Identifier: GPL-2.0-or-later
//
// The board: the sticky notes that aren't on the desktop, side by side in something like a window. It can be moved and
// made larger, and goes behind the windows when one of them is used (stickyNotes.js).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_, n_} from '../shared/language.js';
import {button, column, scrolling, symbolic, tool} from './controls.js';
import {Floating} from './floating.js';
import {NoteCard} from './noteCard.js';
import {hidePanel, showPanel} from './panelMotion.js';
import {panelLook, PanelSkin, setInk, setUnblurred} from './panelSkin.js';
import {holdsFocus, scaleFactor} from './util.js';

const GAP = 16; // px, between two notes
const PADDING = 19; // of the board, with its edge, as in the stylesheet
const FADE_MS = 180;
const SMALLEST = [420, 320];

/** Of a note: also its size on the desktop at first. */
export const NOTE_SIZE = [270, 320];

export const NoteBoard = GObject.registerClass({
    Signals: {'closed': {}},
}, class NoteBoard extends Floating {
    constructor(stickies, room) {
        const panel = column('popup-menu-content dockster-notes');
        super(panel, {room, smallest: SMALLEST});
        this.set({accessible_name: _('Sticky Notes'), opacity: 0});
        this.panel = panel;
        this._skin = null;
        this._stickies = stickies;
        this._notes = stickies.notes;

        this._header = new St.BoxLayout({style_class: 'dockster-notes-header', reactive: true});
        this._header.set_cursor_type(Clutter.CursorType.GRAB);
        this.moveBy(this._header);
        this._title = new St.Label({
            style_class: 'dockster-notes-title',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._back = button('', 'go-up', () => stickies.bringBack(this._notes.items.filter(note => note.desktop)));
        this._add = button(_('New Note'), 'list-add', () => stickies.add(), 'dockster-suggested');
        this._select = button(_('Select'), 'object-select', () => this._setSelecting(!this._selecting));
        this._all = button(_('Select All'), null, () => this.cards.forEach(card => (card.selected = true)));
        this._delete = button(_('Delete'), 'user-trash',
            () => stickies.remove(this.cards.filter(c => c.selected).map(c => c.note)), 'dockster-destructive');
        for (const child of [this._title, this._back, this._all, this._delete, this._select, this._add,
            tool('window-close', _('Close'), () => this.close())])
            this._header.add_child(child);

        this._grid = new St.Widget({layout_manager: new Clutter.FixedLayout()});
        this._empty = column('dockster-notes-empty', {
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._emptyTitle = new St.Label({style_class: 'dockster-notes-title', x_align: Clutter.ActorAlign.CENTER});
        this._empty.add_child(symbolic('document-edit', 64));
        this._empty.add_child(this._emptyTitle);
        this._empty.add_child(new St.Label({text: _('Choose “New Note” to write one.'),
            x_align: Clutter.ActorAlign.CENTER}));
        const list = column('', {x_expand: true});
        list.add_child(this._grid);
        this._scroll = scrolling(list, {x_expand: true});
        for (const child of [this._header, this._scroll, this._empty])
            panel.add_child(child);
        this._setSelecting(false);
        this.connect('notify::width', () => this._arrange());

        this.connect('key-press-event', (_a, event) => {
            if (event.get_key_symbol() !== Clutter.KEY_Escape)
                return Clutter.EVENT_PROPAGATE;
            this.close();
            return Clutter.EVENT_STOP;
        });
    }

    get cards() {
        return this._grid.get_children();
    }

    cardOf(note) {
        return this.cards.find(card => card.note === note) ?? null;
    }

    /** The notes have changed: a card for each that is here. */
    sync() {
        const all = this._notes.items;
        const here = all.filter(note => !note.desktop);
        const away = all.length - here.length;
        const gone = this.cards.filter(card => !here.includes(card.note));
        if (gone.some(card => holdsFocus(card)))
            this.grab_key_focus(); // a card that goes while it is being typed in confuses GNOME's input method
        gone.forEach(card => card.destroy());
        here.forEach((note, i) => {
            const card = this.cardOf(note);
            if (card)
                this._grid.set_child_at_index(card, i);
            else
                this._grid.insert_child_at_index(this._makeCard(note), i);
        });
        this._arrange();
        this._title.text = all.length ? `${_('Sticky Notes')} (${all.length})` : _('Sticky Notes');
        this._back.setLabel(_('Bring Back {count}', {count: away}));
        this._emptyTitle.text = away ? _('All your notes are on the desktop') : _('No notes yet');
        this._empty.visible = !here.length;
        this._scroll.visible = here.length > 0;
        if (!here.length)
            this._selecting = false;
        this._syncButtons();
    }

    /** Side by side, as many to a row as there is room for, and those as wide as that leaves them. */
    _arrange() {
        if (!this.get_stage())
            return;
        const scale = scaleFactor();
        const [least, height] = NOTE_SIZE.map(size => size * scale);
        const gap = GAP * scale;
        const room = this.width - 2 * PADDING * scale;
        const inRow = Math.max(1, Math.floor((room + gap) / (least + gap)));
        const width = Math.floor((room + gap) / inRow) - gap, {cards} = this;
        cards.forEach((card, i) => {
            card.set_position(i % inRow * (width + gap), Math.floor(i / inRow) * (height + gap));
            card.set_size(width, height);
        });
        this._grid.set_size(room, Math.ceil(cards.length / inRow) * (height + gap));
    }

    _makeCard(note) {
        const card = new NoteCard(this._stickies, note);
        card.carry();
        card.connect('selected', () => this._syncButtons());
        card.selecting = this._selecting;
        return card;
    }

    _syncButtons() {
        const selecting = this._selecting;
        const count = selecting ? this.cards.filter(card => card.selected).length : 0;
        this._add.visible = !selecting;
        this._back.visible = !selecting && this._notes.items.some(note => note.desktop);
        this._select.visible = this.cards.length > 0;
        this._select.setLabel(selecting ? _('Done') : _('Select'));
        this._delete.visible = count > 0;
        this._delete.setLabel(n_('Delete 1 Note', 'Delete {count} Notes', count));
        this._all.visible = selecting && count < this.cards.length;
    }

    _setSelecting(on) {
        this._selecting = on;
        this.cards.forEach(card => (card.selecting = on));
        this.sync();
    }

    stopSelecting() {
        this._setSelecting(false);
    }

    /** Brings a new note in view; returns where its title is typed. */
    showCard(note) {
        this._scroll.vadjustment.value = 0;
        return this.cardOf(note)?.title;
    }

    /** In the same colours as what opens from the dock. */
    _matchPanels() {
        const node = this.panel.get_theme_node(), {red, green, blue} = node.get_background_color();
        const theme = {colour: [red, green, blue],
            radius: Math.round(node.get_border_radius(St.Corner.TOPLEFT) / scaleFactor())};
        const look = panelLook(this._stickies.docks, theme);
        setInk(this, look, theme);
        if (!look)
            return;
        this._skin = new PanelSkin();
        this.insert_child_at_index(this._skin, 0);
        this._skin.setLook(look);
        setUnblurred(this.panel, true);
        this.panel.set_style('background-color: transparent; border-color: transparent; box-shadow: none;' +
            `${look.dress ? ` padding: ${look.dress.padding}px;` : ''}`);
    }

    /** Where it comes from. */
    get _side() {
        return this._stickies.docks.all[0]?.side ?? St.Side.BOTTOM;
    }

    open() {
        this._matchPanels();
        if (!showPanel(this, this._side, this._stickies.docks.settings))
            this.ease({opacity: 255, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
    }

    close() {
        if (!this.reactive)
            return;
        this.reactive = false;
        this.grab_key_focus(); // before anything typed in goes
        global.stage.set_key_focus(null);
        this.emit('closed');
        const gone = {onStopped: () => this.destroy()};
        if (!hidePanel(this, this._side, this._stickies.docks.settings, gone))
            this.ease({opacity: 0, duration: FADE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD, ...gone});
    }
});
