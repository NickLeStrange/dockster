// SPDX-License-Identifier: GPL-2.0-or-later
//
// The password manager on the dock. It asks for its password each time it is opened, and locks when it closes
// (passwordStore.js has the passwords).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {button, column, paragraph, PasswordPane, scrolling, symbolic, tool} from './controls.js';
import {makePassword} from './passwordStore.js';
import {DockBubble} from './popup.js';
import {scaleFactor} from './util.js';
import {DockWidget} from './widget.js';

const [WIDTH, HEIGHT] = [400, 520];
const SHORTEST = 8;

const address = text => /^[a-z][\w+.-]*:\/\//i.test(text) ? text : `https://${text}`;

class PasswordsBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-bubble'});
        this._store = widget.dock.docks.passwords;
    }

    open(animate) {
        this._page(frame => frame.add_child(new St.Label({text: 'One moment…', style_class: 'dockster-stack-note'})));
        super.open(animate);
        this._begin().catch(e => {
            console.error(`dockster: the passwords: ${e.message}`);
            this._page(frame => frame.add_child(paragraph('Your passwords can’t be read.', {style_class: 'dockster-unlock-text'})));
        });
    }

    close(animate) {
        if (this.isOpen) {
            super.close(animate);
            this.empty(); // nothing of them stays, not even unseen
            this._store.lock().catch(e => Main.notifyError('Couldn’t save your passwords', e.message));
        }
    }

    /** fill(frame) puts in what is there now. */
    _page(fill, tall = false) {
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
            this._page(frame => frame.add_child(paragraph('Keeping passwords safe needs the program OpenSSL, which isn’t installed. ' +
                'Install the package “openssl” first.', {style_class: 'dockster-unlock-text'})));
        } else if (state === 'new') {
            this._ask({
                title: 'Keep Your Passwords Here', action: 'Create',
                text: 'Think of one password that opens all the others. It’s asked for every time. Nobody can recover it, so if you forget it, ' +
                    'the passwords in here are lost.',
                hint: 'New password', repeat: true, minimum: SHORTEST,
                done: async password => {
                    await this._store.create(password);
                    this._opened();
                },
            });
        } else {
            this._ask({
                title: 'Passwords', text: 'Type the password that opens them.',
                done: async password => {
                    const problem = await this._store.unlock(password);
                    if (!problem)
                        this._opened();
                    return problem;
                },
                other: {label: 'I Forgot It', run: () => this._forgotten()},
            });
        }
    }

    _forgotten() {
        this._page(frame => {
            frame.add_child(new St.Label({text: 'Forgot the Password?', style_class: 'dockster-unlock-title', x_align: Clutter.ActorAlign.CENTER}));
            frame.add_child(paragraph('Without it, nobody can open what’s in here, and that includes Dockster. You can start again, but the passwords ' +
                'you kept here are then gone for good.', {style_class: 'dockster-unlock-text'}));
            const begin = () => this._begin().catch(e => console.error(`dockster: the passwords: ${e.message}`));
            frame.add_child(button('Back', null, begin, 'dockster-suggested'));
            frame.add_child(button('Delete Them and Start Again', null, async () => {
                await this._store.startOver();
                begin();
            }, 'dockster-destructive'));
        });
    }

    /** Unless it was closed while it was unlocking. */
    _opened() {
        if (this.isOpen)
            this.showList();
        else
            this._store.lock();
    }

    // ---- All of them ----

    showList() {
        this._page(frame => {
            const header = new St.BoxLayout({style: 'spacing: 6px;'});
            header.add_child(new St.Label({text: 'Passwords', style_class: 'dockster-bubble-title', x_expand: true, y_align: Clutter.ActorAlign.CENTER}));
            header.add_child(tool('changes-prevent', 'Change the password that opens them', () => this._change()));
            header.add_child(button('Add', 'list-add', () => this.edit(null), 'dockster-suggested'));
            this.search = new St.Entry({hint_text: 'Search', can_focus: true, x_expand: true, primary_icon: symbolic('edit-find')});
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
        const found = this._store.items.filter(({title, user, website}) => `${title} ${user} ${website}`.toLowerCase().includes(words));
        for (const item of found) {
            const row = new St.BoxLayout({style_class: 'dockster-copy', x_expand: true, reactive: true, track_hover: true});
            const texts = column('', {x_expand: true});
            for (const [text, style] of [[item.title, 'dockster-copy-text'], [item.user, 'dockster-copy-note']]) {
                const label = new St.Label({text, style_class: style, visible: Boolean(text)});
                label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
                texts.add_child(label);
            }
            const main = new St.Button({child: texts, x_expand: true, can_focus: true, accessible_name: `Open ${item.title}`});
            main.connect('clicked', () => this.edit(item));
            row.add_child(main);
            if (item.user)
                row.add_child(tool('avatar-default', 'Copy the user name', () => this._copy(item.user, 'User name')));
            row.add_child(tool('edit-copy', 'Copy the password', () => this._copy(item.password, 'Password')));
            row.item = item;
            this.list.add_child(row);
        }
        if (!found.length) {
            this.list.add_child(paragraph(this._store.items.length ? 'Nothing found' : 'No passwords yet. Choose “Add” to put in your first one.',
                {style_class: 'dockster-unlock-text'}));
        }
    }

    _copy(text, what) {
        const seconds = this.dock.settings.get_int('passwords-clear-seconds');
        this._store.copy(text);
        this.close();
        Main.osdWindowManager.showOne(this.dock.monitorIndex, Gio.ThemedIcon.new('edit-copy-symbolic'), `${what} copied for ${seconds} seconds`);
    }

    _change() {
        this._ask({
            title: 'Change the Password', action: 'Change', text: 'From now on, this new password opens all the others.',
            hint: 'New password', repeat: true, minimum: SHORTEST,
            done: async password => {
                await this._store.changePassword(password);
                this._opened();
            },
            other: {label: 'Cancel', run: () => this.showList()},
        });
    }

    // ---- One of them ----

    /** item: null for a new one */
    edit(item) {
        const now = item ?? {title: '', user: '', password: makePassword(), website: '', notes: ''};
        this.fields = {};
        this._page(frame => {
            const header = new St.BoxLayout({style: 'spacing: 6px;'});
            header.add_child(tool('go-previous', 'Back', () => this.showList()));
            header.add_child(new St.Label({text: item ? 'Password' : 'New Password', style_class: 'dockster-bubble-title', x_expand: true,
                y_align: Clutter.ActorAlign.CENTER}));
            frame.add_child(header);
            const field = (key, label, ...tools) => {
                frame.add_child(new St.Label({text: label, style_class: 'dockster-copy-note'}));
                const row = new St.BoxLayout({style: 'spacing: 6px;'});
                const Entry = key === 'password' ? St.PasswordEntry : St.Entry; // hidden until its eye is clicked
                const entry = new Entry({text: now[key] ?? '', can_focus: true, x_expand: true, accessible_name: label});
                entry.clutter_text.connect('activate', () => this.save(item));
                row.add_child(entry);
                tools.forEach(t => row.add_child(t));
                frame.add_child(row);
                this.fields[key] = entry;
            };
            field('title', 'Name, such as the website or app');
            field('user', 'User name or email', tool('edit-copy', 'Copy the user name', () => this._copy(this.fields.user.text, 'User name')));
            field('password', 'Password',
                tool('view-refresh', 'Make up a strong password', () => {
                    this.fields.password.text = makePassword();
                    this.fields.password.password_visible = true;
                }),
                tool('edit-copy', 'Copy the password', () => this._copy(this.fields.password.text, 'Password')));
            field('website', 'Website', tool('web-browser', 'Open the website', () => {
                const {text} = this.fields.website;
                if (!text.trim())
                    return;
                this.close();
                Gio.AppInfo.launch_default_for_uri(address(text.trim()), global.create_app_launch_context(0, -1));
            }));
            field('notes', 'Notes');
            this.problem = paragraph('', {style_class: 'dockster-unlock-error', visible: false});
            frame.add_child(this.problem);
            const footer = new St.BoxLayout({style: 'spacing: 6px;'});
            if (item) {
                let sure = false;
                const remove = button('Delete', 'user-trash', () => {
                    if (sure) {
                        this._store.items.splice(this._store.items.indexOf(item), 1);
                        this._store.changed();
                        this.showList();
                        return;
                    }
                    sure = true;
                    remove.setLabel('Really delete it?');
                });
                footer.add_child(remove);
            }
            footer.add_child(new St.Widget({x_expand: true}));
            footer.add_child(button('Save', null, () => this.save(item), 'dockster-suggested'));
            frame.add_child(footer);
        });
        this.fields.password.password_visible = !item;
        this.fields.title.grab_key_focus();
    }

    save(item) {
        const values = Object.fromEntries(Object.entries(this.fields).map(([key, entry]) => [key, key === 'password' ? entry.text : entry.text.trim()]));
        if (!values.title || !values.password) {
            this.problem.text = values.title ? 'Type a password first.' : 'Give it a name first, so that you can find it.';
            this.problem.show();
            return;
        }
        if (item)
            Object.assign(item, values, {changed: Date.now()});
        else
            this._store.items.push({id: GLib.uuid_string_random(), ...values, changed: Date.now()});
        this._store.changed();
        this.showList();
    }

    destroy() {
        this.close(false);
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
        return 'Passwords';
    }

    makePicture(size) {
        return new St.Bin({child: symbolic('dialog-password', Math.round(size * 0.56)), style_class: 'dockster-widget-tile dockster-passwords-tile',
            style: `border-radius: ${Math.round(size * 0.22)}px;`, width: size * scaleFactor(), height: size * scaleFactor()});
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new PasswordsBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        menu.addAction('Show Passwords', () => this.activate());
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
