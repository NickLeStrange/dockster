// SPDX-License-Identifier: GPL-2.0-or-later
//
// The password manager on the dock. It asks for the login password each time it is opened, and locks when it closes
// (passwordStore.js has the passwords).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {button, column, paragraph, PasswordPane, scrolling, symbolic, tool} from './controls.js';
import {makePassword} from './passwordStore.js';
import {launcher} from './launcher.js';
import {DockBubble} from './popup.js';
import {arrow} from './reading.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';

const [WIDTH, HEIGHT] = [400, 520];
const SAVE_AFTER_MS = 1500; // without another click or letter

const address = text => /^[a-z][\w+.-]*:\/\//i.test(text) ? text : `https://${text}`;

class PasswordsBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-bubble'});
        this._store = widget.dock.docks.passwords;
        this._stopListening = this._store.onLeaving(() => this._leaveForm());
    }

    open(animate) {
        this._page(frame =>
            frame.add_child(new St.Label({text: _('One moment…'), style_class: 'dockster-stack-note'})));
        super.open(animate);
        this._begin().catch(e => {
            console.error(`dockster: the passwords: ${e.message}`);
            this._page(frame =>
                frame.add_child(paragraph(_('Your passwords can’t be read.'), {style_class: 'dockster-unlock-text'})));
        });
    }

    close(animate) {
        if (this.isOpen) {
            this._leaveForm();
            super.close(animate);
            this.empty(); // nothing of them stays, not even unseen
            this._store.lock();
        }
    }

    /** fill(frame) puts in what is there now. */
    _page(fill, tall = false) {
        this._leaveForm();
        this.pane = null;
        this.empty();
        const frame = column('dockster-bubble-frame', {width: Math.min(WIDTH, this.room[0]) * scaleFactor()});
        if (tall)
            frame.set_height(Math.min(HEIGHT, this.room[1]) * scaleFactor());
        this.box.add_child(frame);
        this._frame = frame;
        fill(frame);
    }

    _ask(params) {
        const pane = new PasswordPane({icon: 'dialog-password', ...params});
        this._page(frame => frame.add_child(pane));
        this.pane = pane;
        this.pane.entry.grab_key_focus();
    }

    async _begin() {
        const state = await this._store.look();
        if (!this.isOpen)
            return;
        if (state === 'missing') {
            this._page(frame =>
                frame.add_child(paragraph(_('Keeping passwords safe needs the program OpenSSL, which isn’t installed. ' +
                    'Install the package “openssl” first.'), {style_class: 'dockster-unlock-text'})));
        } else if (state === 'new') {
            this._askLogin({
                title: _('Keep Your Passwords Here'),
                action: _('Protect'),
                text: _('They stay here for as long as you want, encrypted. Only your login password opens them: type the password you log in with.'),
            });
        } else {
            this._askLogin({title: _('Passwords'), text: _('Type your login password to see your passwords.')});
        }
    }

    _askLogin(params, sure = false) {
        this._ask({
            hint: _('Login password'),
            ...params,
            done: async password => {
                const problem = await this._store.unlock(password, {sure});
                if (!problem) {
                    this._opened();
                } else if (this.isOpen && problem === 'changed') {
                    this._askOld(password);
                } else if (this.isOpen && problem === 'damaged') {
                    this._offerNew(_('It is damaged'), _('Nobody can open what’s in here any more, and that includes Dockster. If you have a backup, you can bring it back in the settings. Or start again, empty.'));
                } else if (this.isOpen && problem === 'unsure') {
                    this._askLogin({
                        title: _('Type It Twice'), action: _('Protect'), repeat: true,
                        text: _('Dockster can’t check your login password on this PC. Type it twice, ' +
                            'to be sure that it’s right: only that opens your passwords.'),
                    }, true);
                } else {
                    return problem;
                }
                return null;
            },
        });
    }

    _askOld(password) {
        this._ask({
            title: _('Your Login Password Has Changed'),
            hint: _('Previous login password'),
            text: _('Your passwords are still locked with the one you had before. Type that one once more. From then on, the new one opens them.'),
            done: async old => {
                const problem = await this._store.unlockWithOld(old, password);
                if (!problem)
                    this._opened();
                return problem;
            },
            other: {label: _('I Forgot It'), run: () => this._forgotten()},
        });
    }

    _forgotten() {
        this._offerNew(_('Forgot the Previous One?'),
            _('Without it, nobody can open what’s in here, and that includes Dockster. You can start again, but the passwords ' +
                'you kept here are then gone for good.'));
    }

    _offerNew(title, text) {
        this._page(frame => {
            frame.add_child(new St.Label({
                text: title,
                style_class: 'dockster-unlock-title',
                x_align: Clutter.ActorAlign.CENTER,
            }));
            frame.add_child(paragraph(text, {style_class: 'dockster-unlock-text'}));
            const begin = () => this._begin().catch(e => console.error(`dockster: the passwords: ${e.message}`));
            frame.add_child(button(_('Back'), null, begin, 'dockster-suggested'));
            frame.add_child(button(_('Delete Them and Start Again'), null, async () => {
                await this._store.startOver();
                begin();
            }, 'dockster-destructive'));
        });
    }

    /** Unless it was closed while it was unlocking. */
    _opened() {
        if (!this.isOpen)
            this._store.lock();
        else if (this._store.isOpen) // else it was closed meanwhile, and asks again
            this.showList();
    }

    // ---- All of them ----

    showList() {
        this._page(frame => {
            const header = new St.BoxLayout({style: 'spacing: 6px;'});
            header.add_child(new St.Label({
                text: _('Passwords'),
                style_class: 'dockster-bubble-title',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            }));
            header.add_child(button(_('Add'), 'list-add', () => this.edit(null), 'dockster-suggested'));
            this.search = new St.Entry({
                hint_text: _('Search'),
                can_focus: true,
                x_expand: true,
                primary_icon: symbolic('edit-find'),
            });
            this.search.clutter_text.connect('text-changed', () => this._fill());
            this.list = column('dockster-start-list', {x_expand: true});
            for (const child of [header, this.search, scrolling(this.list, {x_expand: true})])
                frame.add_child(child);
        }, true);
        this._fill();
        this.search.grab_key_focus();
    }

    _fill() {
        this.list.destroy_all_children();
        const words = this.search.text.trim().toLowerCase();
        const found = this._store.items.filter(({title, notes, user, website}) =>
            `${title} ${notes} ${user} ${website}`.toLowerCase().includes(words));
        for (const item of found) {
            const row = new St.BoxLayout({
                style_class: 'dockster-copy',
                x_expand: true,
                reactive: true,
                track_hover: true,
            });
            const texts = column('', {x_expand: true});
            for (const [text, style] of [[item.title, 'dockster-copy-text'], [item.notes, 'dockster-copy-note'],
                [item.user, 'dockster-copy-note']]) {
                const label = new St.Label({text, style_class: style, visible: Boolean(text)});
                label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
                texts.add_child(label);
            }
            const main = new St.Button({
                child: texts,
                x_expand: true,
                can_focus: true,
                accessible_name: _('Open {name}', {name: item.title}),
            });
            main.connect('clicked', () => this.edit(item));
            row.add_child(main);
            if (item.user)
                row.add_child(tool('avatar-default', _('Copy the user name'),
                    () => this._copy(item.user, _('User name'))));
            row.add_child(tool('edit-copy', _('Copy the password'), () => this._copy(item.password, _('Password'))));
            row.item = item;
            this.list.add_child(row);
        }
        if (!found.length) {
            this.list.add_child(paragraph(this._store.items.length
                ? _('Nothing found')
                : _('No passwords yet. Choose “Add” to put in your first one.'),
                {style_class: 'dockster-unlock-text'}));
        }
    }

    _copy(text, what) {
        if (!text)
            return;
        this._store.copy(text);
        this.close();
        Main.osdWindowManager.showOne(this.dock.monitorIndex, Gio.ThemedIcon.new('edit-copy-symbolic'),
            _('{what} copied', {what}));
    }

    // ---- One of them ----

    /** item: null for a new one */
    edit(item) {
        this._page(frame => {
            const header = new St.BoxLayout({style: 'spacing: 6px;'});
            header.add_child(tool(arrow('go-previous'), _('Back'), () => this.showList()));
            header.add_child(new St.Label({
                text: item ? _('Password') : _('New Password'),
                style_class: 'dockster-bubble-title',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            }));
            frame.add_child(header);
            const fields = {};
            const field = (key, label, hint, ...tools) => {
                frame.add_child(new St.Label({text: label, style_class: 'dockster-copy-note'}));
                const row = new St.BoxLayout({style: 'spacing: 6px;'});
                const Entry = key === 'password' ? St.PasswordEntry : St.Entry; // hidden until its eye is clicked
                const entry = new Entry({
                    text: item?.[key] ?? '',
                    hint_text: hint,
                    can_focus: true,
                    x_expand: true,
                    accessible_name: label,
                });
                entry.clutter_text.connect('text-changed', () => this._typed(key));
                entry.clutter_text.connect('activate', () => this.save());
                row.add_child(entry);
                tools.forEach(t => row.add_child(t));
                frame.add_child(row);
                fields[key] = entry;
            };
            field('title', _('What is it for?'), _('Such as a website or an app'));
            field('notes', _('Description'), _('Anything you want to remember about it'));
            field('user', _('User name or email'), '',
                tool('edit-copy', _('Copy the user name'), () => this._copy(fields.user.text, _('User name'))));
            const previous = tool('edit-undo', _('Copy the previous password'),
                () => this._copy(this._item.previous, _('Previous password')));
            field('password', _('Password'), '', previous,
                tool('edit-copy', _('Copy the password'), () => this._copy(fields.password.text, _('Password'))));
            this.generate = button(_('Generate a Strong Password'), 'view-refresh', () => this._generate());
            frame.add_child(this.generate);
            field('website', _('Website'), '', tool('web-browser', _('Open the website'), () => {
                const text = fields.website.text.trim();
                if (!text)
                    return;
                this.close();
                launcher.open(Gio.File.new_for_uri(address(text)));
            }));
            this.status = paragraph('', {style_class: 'dockster-copy-note'});
            frame.add_child(this.status);
            const footer = new St.BoxLayout({style: 'spacing: 6px;'});
            if (item) {
                let sure = false;
                const remove = button(_('Delete'), 'user-trash', () => {
                    if (sure) {
                        this._unsaved = false;
                        this._store.items.splice(this._store.items.indexOf(item), 1);
                        this._store.changed();
                        this.showList();
                        return;
                    }
                    sure = true;
                    remove.setLabel(_('Really delete it?'));
                });
                footer.add_child(remove);
            }
            footer.add_child(new St.Widget({x_expand: true}));
            footer.add_child(button(_('Save'), null, () => this.save(), 'dockster-suggested'));
            frame.add_child(footer);
            this.fields = fields;
            this._previous = previous;
            this._item = item;
            this._before = item && {password: item.password, previous: item.previous};
            this._byItself = this._unsaved = false;
            previous.visible = Boolean(item?.previous);
        });
        this.fields.title.grab_key_focus();
    }

    /** Another one with each click; once the user stops, it is saved by itself, as soon as it has a name. */
    _generate() {
        this.fields.password.text = makePassword();
        this.fields.password.password_visible = true;
        this.generate.setLabel(_('Generate Another One'));
        this._byItself = true;
        this._saveSoon();
    }

    _typed(key) {
        if (!this.fields)
            return;
        this._unsaved = true;
        if (key === 'password') // one of the user's own (_generate says otherwise after this)
            this._byItself = false;
        this._saveSoon();
    }

    _saveSoon() {
        this._stopSaving();
        this.status.text = '';
        if (!this._byItself)
            return;
        if (!this.fields.title.text.trim()) {
            this.status.text = _('Say what it’s for, and it’s saved by itself.');
            return;
        }
        this._saveId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, SAVE_AFTER_MS, () => {
            this._saveId = 0;
            const {status} = this;
            if (this._keep()) {
                this._store.save().then(isSaved => {
                    if (status === this.status && this.fields && !this._unsaved && !this._saveId)
                        status.text = isSaved ? _('Saved') : _('Couldn’t save your passwords');
                });
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopSaving() {
        if (this._saveId)
            GLib.Source.remove(this._saveId);
        this._saveId = 0;
    }

    /** What is in the fields goes into the list, if there is enough of it. */
    _keep() {
        const values = Object.fromEntries(Object.entries(this.fields)
            .map(([key, entry]) => [key, key === 'password' ? entry.text : entry.text.trim()]));
        if (!values.title || !values.password || !this._store.isOpen)
            return false;
        if (!this._item) {
            this._item = {id: GLib.uuid_string_random()};
            this._store.items.push(this._item);
        }
        // The one before this stays to be had: a website asks for it before it takes a new one.
        const before = this._before;
        const previous = before && before.password !== values.password ? before.password : before?.previous;
        Object.assign(this._item, values, {previous, changed: Date.now()});
        this._previous.visible = Boolean(previous);
        this._unsaved = false;
        this._store.changed();
        return true;
    }

    save() {
        if (this._keep())
            this.showList();
        else
            this.status.text = this.fields.title.text.trim() ? _('Type a password first, or generate one.')
                : _('Say what it’s for first, so that you can find it.');
    }

    /** Nothing typed is lost by going elsewhere. */
    _leaveForm() {
        this._stopSaving();
        if (this.fields && this._unsaved)
            this._keep();
        this.fields = this.status = this._item = this._before = null;
        this._unsaved = false;
    }

    destroy() {
        this.close(false);
        this._stopListening();
        super.destroy();
    }
}

export const PasswordsWidget = GObject.registerClass(
class PasswordsWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.refresh();
    }

    get labelText() {
        return _('Passwords');
    }

    get cardText() {
        return {name: _('Passwords'), detail: _('Locked away')};
    }

    get lookKeys() {
        return {dock: 'passwords-look', desktop: 'desktop-card-look'};
    }

    makeFace(size, width) {
        if (this.look.name !== 'classic')
            return super.makeFace(size, width);
        return new St.Bin({
            child: symbolic('dialog-password', Math.round(size * 0.56)),
            style_class: 'dockster-widget-tile dockster-passwords-tile',
            style: `border-radius: ${Math.round(size * 0.22)}px;`,
            width: size * scaleFactor(),
            height: size * scaleFactor(),
        });
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new PasswordsBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        menu.addAction(_('Show Passwords'), () => this.activate());
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
