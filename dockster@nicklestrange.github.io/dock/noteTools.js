// SPDX-License-Identifier: GPL-2.0-or-later
//
// The buttons under a sticky note that is being written in: how the text looks, checkboxes, lists, tables, and the
// colour of the note. What there is to choose from, such as colours, shows above them.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {NOTE_COLOURS} from '../shared/noteColours.js';
import {TEXT_COLOURS, TEXT_SIZES} from '../shared/noteText.js';
import {button, column, symbolic} from './controls.js';
import {FontMenu} from './noteMenus.js';
import {TICK_LOOKS, tickPicture} from './noteTick.js';
import {scaleFactor, toggleStyleClass} from './util.js';

const LOOK_SIZE = 20; // px, of a checkbox's picture to choose
const LABEL_GAP = 6;
const IN_ROW = 8; // for the text in the first row, for its lines and the note in the second

/** Its name shows over it while the pointer is on it. */
function named(made, name) {
    let label = null;
    const hide = () => {
        label?.destroy();
        label = null;
    };
    made.accessible_name = name;
    made.connect('notify::hover', () => {
        hide();
        if (!made.hover || !made.mapped)
            return;
        label = new St.Label({style_class: 'dockster-label', text: name});
        Main.uiGroup.add_child(label);
        Shell.util_set_hidden_from_pick(label, true);
        const [x, y] = made.get_transformed_position();
        const [, width] = label.get_preferred_width(-1);
        const [, height] = label.get_preferred_height(-1);
        const left = Math.max(0, Math.min(x + made.width / 2 - width / 2, global.stage.width - width));
        label.set({translation_x: Math.round(left), translation_y: Math.round(y - height - LABEL_GAP * scaleFactor())});
    });
    made.connect('notify::mapped', hide);
    made.connect('destroy', hide);
    return made;
}

function toolButton(child, name, clicked) {
    const made = new St.Button({
        style_class: 'dockster-note-tool',
        can_focus: true,
        track_hover: true,
        y_align: Clutter.ActorAlign.CENTER,
        child: typeof child === 'string' ? symbolic(child) : child,
    });
    made.connect('clicked', clicked);
    return named(made, name);
}

const letter = (text, style = '') => new St.Label({
    text,
    style_class: 'dockster-note-letter',
    style,
    y_align: Clutter.ActorAlign.CENTER,
});

/** Shows these, some to a row; at most `most`. */
function fill(box, children, most) {
    box.destroy_all_children();
    for (let i = 0; i < children.length; i += most) {
        const row = new St.BoxLayout({style_class: 'dockster-note-row'});
        children.slice(i, i + most).forEach(child => row.add_child(child));
        box.add_child(row);
    }
}

export const NoteTools = GObject.registerClass(
class NoteTools extends St.BoxLayout {
    /** paper: {get, set}: the name of the note's colour */
    constructor(editor, paper) {
        super({style_class: 'dockster-note-tools', orientation: Clutter.Orientation.VERTICAL, x_expand: true});
        this._editor = editor;
        this._paper = paper;
        this._inTable = false;
        this._choosing = null; // what there is to choose from now: a name of _choices()
        this._look = 'tick'; // of the next checkbox
        this._choicesBox = column('dockster-note-choices', {visible: false});
        this.choices = [];
        this.buttons = {};
        const bar = column('dockster-note-bar');
        this.add_child(this._choicesBox);
        this.add_child(bar);

        const style = (key, icon, name) => this._add(key, icon, name, () => editor.toggle(key));
        const kind = (key, icon, name) => this._add(key, icon, name, () => {
            this._choose(null);
            editor.setKind(key);
        });
        const choice = (key, child, name) =>
            this._add(key, child, name, () => this._choose(this._choosing === key ? null : key));
        style('b', 'format-text-bold', _('Bold'));
        style('i', 'format-text-italic', _('Italic'));
        style('u', 'format-text-underline', _('Underline'));
        style('s', 'format-text-strikethrough', _('Strike through'));
        this._letter = letter('A', '');
        choice('colour', this._letter, _('Text colour'));
        choice('size', letter('aA'), _('Text size'));
        this._add('font', 'font-x-generic', _('Font'), () => this._openFonts());
        this._add('undo', 'edit-undo', _('Undo'), () => editor.undo());
        this._add('check', 'checkbox-checked', _('Checkbox'), () => this._addCheckbox());
        kind('bullet', 'view-list-bullet', _('List with dots'));
        kind('number', 'view-list-ordered', _('List with numbers'));
        this._add('table', 'view-grid', _('Table'), () => this._addTable());
        choice('paper', 'color-select', _('Colour of the note'));
        fill(bar, Object.values(this.buttons), IN_ROW);

        editor.connectObject('moved', () => this.sync(), this);
        this.sync();
    }

    _add(key, child, name, clicked) {
        const made = toolButton(child, name, () => {
            clicked();
            this.sync();
            if (!this.menuOpen)
                this._editor.focus();
        });
        this.buttons[key] = made;
    }

    get menuOpen() {
        return Boolean(this._fonts?.isOpen);
    }

    _openFonts() {
        this._choose(null);
        this._fonts ??= new FontMenu(this, this.buttons.font, name => this._editor.setStyle({f: name}));
        this._fonts.openAt(this._editor.now.style.f);
    }

    _addCheckbox() {
        const on = this._editor.now.kind !== 'check';
        this._editor.setKind('check', this._look);
        this._choose(on && this._editor.now.kind === 'check' ? 'look' : null);
    }

    _addTable() {
        if (this._editor.now.kind === 'table')
            this._choose(this._choosing === 'table' ? null : 'table');
        else
            this._editor.addTable();
    }

    /** Shows what there is to choose from, or nothing. */
    _choose(what) {
        this._choosing = what;
        this.choices = what ? this._choices(what) : [];
        fill(this._choicesBox, this.choices, what === 'table' ? 3 : this.choices.length);
        this._choicesBox.visible = Boolean(what);
        this.sync();
    }

    _choices(what) {
        const {_editor: editor} = this;
        const pick = (child, name, run, {styleClass = 'dockster-note-tool', style = '', on = () => false} = {}) => {
            const made = new St.Button({
                child,
                style_class: styleClass,
                style,
                can_focus: true,
                track_hover: true,
                y_align: Clutter.ActorAlign.CENTER,
            });
            made.connect('clicked', () => {
                run();
                this.sync();
                editor.focus();
            });
            made.isOn = on;
            return named(made, name);
        };
        const swatch = (name, colour, run, on) => pick(null, name, run, {
            styleClass: 'dockster-note-swatch',
            style: `background-color: ${colour};`,
            on,
        });
        switch (what) {
        case 'colour':
            return [
                pick(letter('A'), _('Usual colour'), () => editor.setStyle({c: undefined}),
                    {on: () => !editor.now.style.c}),
                ...TEXT_COLOURS.map(([name, colour]) =>
                    swatch(_(name), colour, () => editor.setStyle({c: colour}), () => editor.now.style.c === colour)),
            ];
        case 'size':
            return TEXT_SIZES.map(([name, size]) =>
                pick(letter(_(name), `font-size: ${Math.min(size, 1.5)}em;`), _(name),
                    () => editor.setStyle({z: size === 1 ? undefined : size}),
                    {on: () => (editor.now.style.z ?? 1) === size}));
        case 'look':
            return Object.entries(TICK_LOOKS)
                .map(([look, [name]]) => pick(tickPicture(look, LOOK_SIZE), _(name), () => {
                    this._look = look;
                    editor.setLook(look);
                }, {on: () => editor.now.look === look}));
        case 'paper':
            return NOTE_COLOURS.map(([name, colour]) => swatch(_(`${name[0].toUpperCase()}${name.slice(1)}`), colour,
                () => this._paper.set(name), () => this._paper.get() === name));
        default: {
            const change = (label, icon, run) => {
                const made = button(label, icon, () => {
                    run();
                    editor.focus();
                }, 'dockster-note-choice');
                made.isOn = () => false;
                return made;
            };
            return [
                change(_('Row'), 'list-add', () => editor.addToTable('row')),
                change(_('Column'), 'list-add', () => editor.addToTable('column')),
                change(_('Table'), 'user-trash', () => editor.removeFromTable('table')),
                change(_('Row'), 'list-remove', () => editor.removeFromTable('row')),
                change(_('Column'), 'list-remove', () => editor.removeFromTable('column')),
            ];
        }
        }
    }

    /** The buttons, for where the cursor is. In a table there are its rows and columns to choose. */
    sync() {
        const {style, kind} = this._editor.now, inTable = kind === 'table';
        if (inTable !== this._inTable) {
            this._inTable = inTable;
            this._choose(inTable ? 'table' : null);
            return;
        }
        for (const [key, made] of Object.entries(this.buttons)) {
            const on = {b: style.b, i: style.i, u: style.u, s: style.s, font: style.f}[key] ??
                (kind === key || this._choosing === key);
            toggleStyleClass(made, 'dockster-note-tool-on', Boolean(on));
        }
        for (const key of ['check', 'bullet', 'number'])
            this._usable(this.buttons[key], !inTable);
        this._usable(this.buttons.undo, this._editor.canUndo);
        this._letter.set_style(style.c ? `color: ${style.c};` : null);
        for (const choice of this.choices)
            toggleStyleClass(choice,
                choice.child instanceof St.Widget ? 'dockster-note-tool-on' : 'dockster-note-swatch-chosen',
                choice.isOn());
    }

    _usable(made, on) {
        made.reactive = on;
        made.opacity = on ? 255 : 90;
    }
});
