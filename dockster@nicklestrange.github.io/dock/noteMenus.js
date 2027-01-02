// SPDX-License-Identifier: GPL-2.0-or-later
//
// The menus of sticky notes: copy and paste on a right-click, and the fonts installed on this PC.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as BoxPointer from 'resource:///org/gnome/shell/ui/boxpointer.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_} from '../shared/language.js';
import {column, scrolling, symbolic} from './controls.js';
import {setReading} from './reading.js';
import {toggleStyleClass} from './util.js';

/** Menus of the note `owner`, which go with it. */
class NoteMenu extends PopupMenu.PopupMenu {
    constructor(owner, source, alignment) {
        super(source, alignment, St.Side.TOP);
        this.actor.add_style_class_name('dockster-note-menu');
        this.actor.hide();
        Main.uiGroup.add_child(this.actor);
        setReading(this.actor);
        this._manager = new PopupMenu.PopupMenuManager(owner);
        this._manager.addMenu(this);
        owner.connect('destroy', () => this.destroy());
    }

    open(animate = BoxPointer.PopupAnimation.FULL) {
        super.open(animate);
    }
}

/** On a right-click on the text of `editor`. source: a parent of it that isn't reactive, so that no key opens it */
export class TextMenu extends NoteMenu {
    constructor(owner, source, editor) {
        super(owner, source, 0);
        const needSelection = [this.addAction(_('Cut'), () => editor.cut()),
            this.addAction(_('Copy'), () => editor.copy())];
        this.addAction(_('Paste'), () => editor.paste());
        this.addAction(_('Select All'), () => editor.selectAll());
        const click = new Clutter.ClickGesture({recognize_on_press: true, required_button: Clutter.BUTTON_SECONDARY});
        click.connect('recognize', () => {
            const {x: stageX, y: stageY} = click.get_coords_abs();
            const [, x] = source.transform_stage_point(stageX, 0);
            if (!editor.hasSelection)
                editor.pressedAt(stageX, stageY);
            needSelection.forEach(item => item.setSensitive(editor.hasSelection));
            this.setSourceAlignment(x / source.width);
            this.open();
        });
        editor.add_action_full('dockster-menu', Clutter.EventPhase.CAPTURE, click);
    }
}

let families = null;

/** Their names, from A to Z. */
function fontNames(actor) {
    families ??= actor.get_pango_context().get_font_map().list_families().map(family => family.get_name())
        .filter(name => !name.startsWith('.')).sort((a, b) => a.localeCompare(b));
    return families;
}

export const forgetFonts = () => (families = null);

/** Each with a sample, and a search; the first is the usual one. */
export class FontMenu extends NoteMenu {
    /** chosen(name): undefined for the usual one */
    constructor(owner, source, chosen) {
        super(owner, source, 0.5);
        this._search = new St.Entry({
            hint_text: _('Search fonts'),
            can_focus: true,
            x_expand: true,
            primary_icon: symbolic('edit-find'),
            style_class: 'dockster-note-font-search',
        });
        this._later = 0;
        this._list = column('dockster-note-fonts');
        this._rows = [undefined, ...fontNames(source)].map(name => {
            const text = name ?? _('Usual font');
            const label = new St.Label({text, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            const sample = new St.Label({text: name ? 'Abc' : '', y_align: Clutter.ActorAlign.CENTER});
            const child = new St.BoxLayout({x_expand: true});
            child.add_child(label);
            child.add_child(sample);
            const row = new St.Button({
                style_class: 'dockster-start-row',
                child,
                can_focus: true,
                accessible_name: text,
            });
            row.connect('clicked', () => {
                this.close();
                chosen(name);
            });
            this._list.add_child(row);
            return {name, row, sample};
        });
        this._scroll = scrolling(this._list, {style_class: 'dockster-note-font-list'});
        this.box.add_child(this._search);
        this.box.add_child(this._scroll);
        this._search.clutter_text.connect('text-changed', () => this._filter());
        this._search.clutter_text.connect('activate',
            () => this._rows.find(({row}) => row.visible)?.row.emit('clicked', 0));
        for (const signal of ['notify::value', 'changed'])
            this._scroll.vadjustment.connect(signal, () => this._queueShow());
        this.actor.connect('destroy', () => this._laters.remove(this._later));
    }

    get _laters() {
        return global.compositor.get_laters();
    }

    /** Not while it is being laid out. */
    _queueShow() {
        this._later ||= this._laters.add(Meta.LaterType.BEFORE_REDRAW, () => {
            this._later = 0;
            this._show();
            return GLib.SOURCE_REMOVE;
        });
    }

    // GNOME opens a menu only if it has menu items.
    isEmpty() {
        return false;
    }

    openAt(name) {
        this._search.text = '';
        for (const {name: other, row} of this._rows)
            toggleStyleClass(row, 'dockster-start-chosen', other === name);
        this.open();
        this._search.grab_key_focus();
    }

    _filter() {
        const wanted = this._search.text.trim().toLowerCase();
        this._rows.forEach(({name, row}) => (row.visible = !wanted || Boolean(name?.toLowerCase().includes(wanted))));
        this._scroll.vadjustment.value = 0;
    }

    /** Only those in view, or nearly: loading hundreds of fonts at once would hold up the desktop. */
    _show() {
        const {value, page_size: page} = this._scroll.vadjustment;
        for (const font of this._rows) {
            if (font.shown || !font.name || !font.row.visible || font.row.y > value + 1.5 * page ||
                font.row.y + font.row.height < value)
                continue;
            font.shown = true;
            font.sample.set_style(`font-family: "${font.name.replaceAll('"', '')}"; font-size: 1.2em;`);
        }
    }
}
