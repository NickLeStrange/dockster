// SPDX-License-Identifier: GPL-2.0-or-later
//
// The sticky notes' widget. On the dock they are together under one icon, as the apps of an app folder are, with the
// first four showing. A click opens the board with them (stickyNotes.js).

import GObject from 'gi://GObject';
import St from 'gi://St';

import {_, n_} from '../shared/language.js';
import {colourNamed} from '../shared/noteColours.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';

export const NotesWidget = GObject.registerClass(
class NotesWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this._unlisten = dock.docks.notes.listen(() => this.refresh());
        this.refresh();
    }

    get labelText() {
        const count = this.dock.docks.notes.items.length;
        return `${_('Sticky Notes')}${count ? ` (${count})` : ''}`;
    }

    get lookKeys() {
        return {dock: 'notes-look', desktop: 'desktop-card-look'};
    }

    get cardText() {
        const count = this.dock.docks.notes.items.length;
        return {name: _('Sticky Notes'), detail: count ? n_('1 note', '{count} notes', count) : _('No notes')};
    }

    /** The classic look: a tile with the first four, as an app folder's; one yellow note while there are none. */
    makeFace(size, width) {
        if (this.look.name !== 'classic')
            return super.makeFace(size, width);
        const scale = scaleFactor(), notes = this.dock.docks.notes.items.slice(0, 4);
        const picture = new St.Widget({width: size * scale, height: size * scale});
        const paper = (colour, x, y, side) => {
            const [, back, ink] = colourNamed(colour);
            const note = new St.Widget({
                style: `background-color: ${back}; border-radius: ${Math.round(side * 0.14)}px;`,
                x: Math.round(x * scale),
                y: Math.round(y * scale),
                width: Math.round(side * scale),
                height: Math.round(side * scale),
            });
            [0.28, 0.5, 0.72].forEach((at, i) => note.add_child(new St.Widget({
                style: `background-color: ${ink}; border-radius: 1px;`,
                opacity: 130,
                x: Math.round(side * 0.2 * scale),
                y: Math.round(side * at * scale),
                width: Math.round(side * (i === 2 ? 0.35 : 0.6) * scale),
                height: Math.max(1, Math.round(side * 0.07 * scale)),
            })));
            picture.add_child(note);
        };
        if (notes.length < 2) {
            paper(notes[0]?.colour ?? 'yellow', size * 0.08, size * 0.08, size * 0.84);
            return picture;
        }
        picture.set({style_class: 'dockster-group-tile', style: `border-radius: ${Math.round(size * 0.22)}px;`});
        const small = size * 0.36, gap = (size - 2 * small) / 3;
        notes.forEach(({colour}, i) => paper(colour, gap + i % 2 * (small + gap),
            gap + Math.floor(i / 2) * (small + gap), small));
        return picture;
    }

    repaint() {
        this.refresh();
    }

    get _stickies() {
        return this.dock.docks.stickyNotes;
    }

    /** On the display of the dock that was clicked; a second click closes it. */
    activate() {
        return this._stickies.toggleBoard(this.dock.monitorIndex);
    }

    addMenuItems(menu) {
        const {monitorIndex} = this.dock;
        menu.addAction(_('New Note'), () => {
            this._stickies.openBoard(monitorIndex);
            this._stickies.add();
        });
        menu.addAction(_('New Note on the Desktop'), () => this._stickies.add({desktop: {index: monitorIndex}}));
        menu.addAction(_('Show Notes'), () => this._stickies.openBoard(monitorIndex));
    }

    stop() {
        this._unlisten?.();
        this._unlisten = null;
    }
});
