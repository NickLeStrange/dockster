// SPDX-License-Identifier: GPL-2.0-or-later
//
// Small things the larger widgets are made of: buttons, scrolling lists, and asking for a password.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {_} from '../shared/language.js';

export const symbolic = (name, size = 16) => new St.Icon({icon_name: `${name}-symbolic`, icon_size: size});

export const column = (styleClass, params = {}) => new St.BoxLayout({
    orientation: Clutter.Orientation.VERTICAL,
    style_class: styleClass,
    ...params,
});

export function scrolling(child, params) {
    return new St.ScrollView({
        hscrollbar_policy: St.PolicyType.NEVER,
        vscrollbar_policy: St.PolicyType.AUTOMATIC,
        overlay_scrollbars: true,
        y_expand: true,
        child,
        ...params,
    });
}

/** A label that wraps. */
export function paragraph(text, params = {}) {
    const label = new St.Label({text, ...params});
    label.clutter_text.set({
        line_wrap: true,
        line_wrap_mode: Pango.WrapMode.WORD_CHAR,
        ellipsize: Pango.EllipsizeMode.NONE,
    });
    return label;
}

/** A button with a text, and maybe an icon before it. setLabel() changes the text. */
export function button(label, icon, clicked, styleClass = '') {
    const box = new St.BoxLayout({style: 'spacing: 8px;', x_align: Clutter.ActorAlign.CENTER});
    if (icon)
        box.add_child(symbolic(icon));
    const text = new St.Label({text: label, y_align: Clutter.ActorAlign.CENTER});
    box.add_child(text);
    const made = new St.Button({
        child: box,
        style_class: `button dockster-button ${styleClass}`,
        can_focus: true,
        accessible_name: label,
    });
    made.connect('clicked', clicked);
    made.setLabel = value => (made.accessible_name = text.text = value);
    return made;
}

/** A round button with only an icon; name says what it does. */
export function tool(icon, name, clicked) {
    const made = new St.Button({
        child: symbolic(icon),
        style_class: 'dockster-round-button',
        can_focus: true,
        accessible_name: name,
        y_align: Clutter.ActorAlign.CENTER,
    });
    made.connect('clicked', clicked);
    return made;
}

/** Asks for a password; or for a new one, twice. */
export const PasswordPane = GObject.registerClass(
class PasswordPane extends St.BoxLayout {
    /** done(password): async, returns what is wrong, or nothing if all is well */
    constructor({icon = 'dialog-password', title, text, hint = _('Password'), repeat = false, minimum = 1,
        action = _('Unlock'), done, other = null}) {
        super({style_class: 'dockster-unlock', orientation: Clutter.Orientation.VERTICAL, x_expand: true});
        this._done = done;
        this._minimum = minimum;
        this.add_child(new St.Bin({child: symbolic(icon, 48), x_align: Clutter.ActorAlign.CENTER}));
        this.add_child(new St.Label({
            text: title,
            style_class: 'dockster-unlock-title',
            x_align: Clutter.ActorAlign.CENTER,
        }));
        this.add_child(paragraph(text, {style_class: 'dockster-unlock-text'}));
        this.entry = this._makeEntry(hint);
        this.repeat = repeat ? this._makeEntry(_('{password} again', {password: hint})) : null;
        this._error = paragraph('', {style_class: 'dockster-unlock-error', visible: false});
        this.add_child(this._error);
        this._button = button(action, null, () => this.submit(), 'dockster-suggested');
        this.add_child(this._button);
        if (other)
            this.add_child(button(other.label, null, other.run));
        this._action = action;
    }

    _makeEntry(hint) {
        const entry = new St.PasswordEntry({hint_text: hint, can_focus: true, x_expand: true, show_peek_icon: true});
        entry.clutter_text.connect('activate', () => {
            if (this.repeat && entry === this.entry)
                this.repeat.grab_key_focus();
            else
                this.submit();
        });
        this.add_child(entry);
        return entry;
    }

    get error() {
        return this._error.visible ? this._error.text : '';
    }

    clear() {
        this.entry.text = '';
        if (this.repeat)
            this.repeat.text = '';
    }

    _say(problem) {
        this._error.text = problem ?? '';
        this._error.visible = Boolean(problem);
    }

    async submit() {
        if (this._busy)
            return;
        const password = this.entry.text;
        if ([...password].length < this._minimum) {
            this._say(this._minimum > 1
                ? _('Use at least {count} characters.', {count: this._minimum})
                : _('Type your password first.'));
            return;
        }
        if (this.repeat && this.repeat.text !== password) {
            this._say(_('The two aren’t the same.'));
            return;
        }
        this._busy = true;
        this._say(null);
        this._button.setLabel(_('One moment…'));
        let gone = false;
        const id = this.connect('destroy', () => (gone = true)); // when it is right, something else takes its place
        let problem;
        try {
            problem = await this._done(password);
        } catch (e) {
            console.error(`dockster: ${e.message}`);
            problem = _('That didn’t work. Please try again.');
        }
        if (gone)
            return;
        this.disconnect(id);
        this._busy = false;
        this._button.setLabel(this._action);
        this._say(problem);
        if (problem) {
            this.clear();
            this.entry.grab_key_focus();
        }
    }
});
