// SPDX-License-Identifier: GPL-2.0-or-later
//
// A line of a sticky note, or a cell of a table in one: text to type in, each letter with a style (shared/noteText.js).

import Clutter from 'gi://Clutter';
import Cogl from 'gi://Cogl';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';

import {parseColour} from '../shared/colours.js';
import {changeBetween, letters, marksOf, restyled, stylesOf} from '../shared/noteText.js';

const bytes = text => new TextEncoder().encode(text).length;
const wide = colour => parseColour(colour).map(c => c * 257); // Pango's go to 65535
const colourOf = text => Cogl.Color.from_string(text)[1];

/** What Pango calls them. */
function attributes({b, i, u, s, c, f, z}) {
    return [
        b && Pango.attr_weight_new(Pango.Weight.BOLD),
        i && Pango.attr_style_new(Pango.Style.ITALIC),
        u && Pango.attr_underline_new(Pango.Underline.SINGLE),
        s && Pango.attr_strikethrough_new(true),
        parseColour(c ?? '') && Pango.attr_foreground_new(...wide(c)),
        f && Pango.attr_family_new(f),
        z && Pango.attr_scale_new(z),
    ].filter(Boolean);
}

export const NoteField = GObject.registerClass({
    Signals: {'edited': {}, 'moved': {}},
}, class NoteField extends Clutter.Text {
    constructor(content) {
        super({
            text: content.text,
            editable: true,
            selectable: true,
            reactive: true,
            activatable: false,
            x_expand: true,
            line_wrap: true,
            line_wrap_mode: Pango.WrapMode.WORD_CHAR,
            cursor_size: 2,
        });
        this.set_cursor_type(Clutter.CursorType.TEXT);
        this._letters = letters(content.text);
        this._styles = stylesOf(content);
        this._next = null; // the style of what is typed next, if it was chosen
        this._lit = null; // [from, to]: part of a selection over several lines
        this._ink = '#000000';
        this._done = false;
        this.connect('text-changed', () => this._typed());
        for (const signal of ['cursor-changed', 'notify::selection-bound'])
            this.connect(signal, () => !this._setting && this.emit('moved'));
        this._show();
    }

    get content() {
        return {text: this._letters.join(''), marks: marksOf(this._styles)};
    }

    get length() {
        return this._letters.length;
    }

    /** Where the cursor is. (Clutter has -1 for the end.) */
    get at() {
        return this.cursor_position < 0 ? this.buffer.get_length() : this.cursor_position;
    }

    /** [from, to]; the same when nothing is selected */
    get selected() {
        const bound = this.selection_bound < 0 ? this.length : this.selection_bound;
        return [Math.min(this.at, bound), Math.max(this.at, bound)];
    }

    select(from, to = from) {
        this.set_selection(from, to);
    }

    /** [from, to] of the word there. */
    wordAt(at) {
        const part = way => {
            let end = at;
            while (/[\p{L}\p{N}_'’]/u.test(this._letters[way < 0 ? end - 1 : end] ?? ' '))
                end += way;
            return end;
        };
        return [part(-1), part(1)];
    }

    /** What typing here would look like. */
    get style() {
        const [from, to] = this.selected;
        return this._next ?? this._styles[to > from ? from : Math.max(0, from - 1)] ?? {};
    }

    stylesIn(from, to) {
        return this._styles.slice(from, to);
    }

    /** The user typed, or an input method did for them. */
    _typed() {
        if (this._setting)
            return;
        const now = letters(this.text);
        const cursor = this.cursor_position < 0 ? now.length : this.cursor_position;
        const [from, gone, added] = changeBetween(this._letters, now, now.length - cursor);
        if (!gone && !added)
            return;
        const style = this._next ?? this._styles[gone ? from : from - 1] ?? this._styles[from] ?? {};
        this._styles.splice(from, gone, ...Array(added).fill(style));
        this._letters = now;
        if (added)
            this._next = null;
        this._show();
        this.emit('edited');
    }

    /** Puts something else in place of a part; the cursor goes behind it. */
    replace(from, to, {text, marks} = {text: '', marks: []}) {
        const added = letters(text);
        this._letters.splice(from, to - from, ...added);
        this._styles.splice(from, to - from, ...stylesOf({text, marks}));
        this._next = null;
        this._setting = true;
        this.text = this._letters.join('');
        this._setting = false;
        this._show();
        this.select(from + added.length);
    }

    /** A part of it, formatting and all. */
    part(from, to) {
        return {text: this._letters.slice(from, to).join(''), marks: marksOf(this._styles.slice(from, to))};
    }

    restyle(from, to, change) {
        for (let i = from; i < to; i++)
            this._styles[i] = restyled(this._styles[i], change);
        this._show();
    }

    styleNext(change) {
        this._next = restyled(this.style, change);
    }

    forgetNext() {
        this._next = null;
    }

    set lit(part) {
        if (String(this._lit) === String(part))
            return;
        this._lit = part;
        this._show();
    }

    /** A checkbox that is ticked. */
    set done(on) {
        this._done = on;
        this._show();
    }

    paint(ink, font) {
        this._ink = ink;
        this.font_description = font;
        this.color = colourOf(ink);
        this.cursor_color = colourOf(ink);
        this.selection_color = colourOf(`${ink}40`);
        this.selected_text_color = colourOf(ink);
        this._show();
    }

    _show() {
        const list = new Pango.AttrList(), at = [0];
        for (const letter of this._letters)
            at.push(at.at(-1) + bytes(letter));
        const add = (attribute, from, to) => {
            attribute.start_index = at[from];
            attribute.end_index = at[to];
            list.insert(attribute.copy()); // (the list keeps it)
        };
        for (const [from, to, style] of marksOf(this._styles))
            attributes(style).forEach(attribute => add(attribute, from, to));
        if (this._done) {
            add(Pango.attr_strikethrough_new(true), 0, this.length);
            add(Pango.attr_foreground_alpha_new(36000), 0, this.length);
        }
        if (this._lit) {
            add(Pango.attr_background_new(...wide(this._ink)), ...this._lit);
            add(Pango.attr_background_alpha_new(16000), ...this._lit);
        }
        this.attributes = list;
    }
});
