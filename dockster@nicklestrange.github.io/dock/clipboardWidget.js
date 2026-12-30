// SPDX-License-Identifier: GPL-2.0-or-later
//
// The clipboard on the dock: what was copied, to copy again, look through and remove (clipboardHistory.js has it).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_, N_, n_, dateText} from '../shared/language.js';
import {nameOf} from '../shared/storage.js';
import {button, column, paragraph, PasswordPane, scrolling, symbolic, tool} from './controls.js';
import {putBack} from './copyWatcher.js';
import {DockBubble} from './popup.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {DockWidget} from './widget.js';

const [WIDTH, HEIGHT] = [420, 560];
const AT_ONCE = 50; // rows
const THUMBNAIL = 96;
const KINDS = [['', N_('All')], ['text', N_('Text')], ['image', N_('Images')], ['files', N_('Files')]];

/** How long ago, in a few words. clock: timekeeper.js */
function ago(time, clock) {
    const then = GLib.DateTime.new_from_unix_local(time), today = GLib.DateTime.new_now_local();
    const minutes = Math.floor(today.difference(then) / GLib.TIME_SPAN_MINUTE);
    if (minutes < 1)
        return _('Just now');
    if (minutes < 60)
        return _('{minutes} min ago', {minutes});
    const day = d => d.format('%x'), at = clock.clockText(new Date(time * 1000));
    if (day(then) === day(today))
        return _('Today, {time}', {time: at});
    return day(then) === day(today.add_days(-1)) ? _('Yesterday, {time}', {time: at})
        : `${dateText(time * 1000, {dateStyle: 'long'})}, ${at}`;
}

/** A folder, short: ~/Documents. */
function placeOf(uri) {
    const folder = Gio.File.new_for_uri(uri), path = folder.get_path();
    const home = GLib.get_home_dir();
    if (!path)
        return folder.get_parse_name();
    return path === home ? _('Home') : path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}

function describe(item) {
    if (item.kind !== 'files')
        return item.kind === 'image' ? _('Image, {size}', {size: GLib.format_size(item.size ?? 0)}) : item.text.trim();
    const names = item.uris.map(nameOf);
    return names.length > 3
        ? _('{names} and {count} more', {names: names.slice(0, 3).join(', '), count: names.length - 3})
        : names.join(', ');
}

/** From where to where. */
function journey(item) {
    const from = [...new Set(item.uris.map(uri => Gio.File.new_for_uri(uri).get_parent()?.get_uri())
        .filter(Boolean))].map(placeOf);
    const moved = item.action === 'move';
    const values = {from: from.join(', '), to: item.to?.map(placeOf).join(', ')};
    if (values.to)
        return moved ? _('Moved from {from} to {to}', values) : _('Copied from {from} to {to}', values);
    return moved ? _('Moved from {from}', values) : _('Copied from {from}', values);
}

const searchable = item => (item.kind === 'files'
    ? `${describe(item)} ${journey(item)}`
    : describe(item)).toLowerCase();

const CopyRow = GObject.registerClass(
class CopyRow extends St.BoxLayout {
    constructor(bubble, item) {
        super({style_class: 'dockster-copy', x_expand: true, reactive: true, track_hover: true});
        this.item = item;
        const words = column('', {x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const text = new St.Label({text: describe(item).slice(0, 300), style_class: 'dockster-copy-text'});
        text.clutter_text.set({
            line_wrap: true,
            line_wrap_mode: Pango.WrapMode.WORD_CHAR,
            ellipsize: Pango.EllipsizeMode.END,
        });
        text.set_style('max-height: 4.2em;');
        words.add_child(text);
        if (item.kind === 'files')
            words.add_child(paragraph(journey(item), {style_class: 'dockster-copy-note'}));
        words.add_child(new St.Label({text: ago(item.time, bubble.clock), style_class: 'dockster-copy-note'}));
        const content = new St.BoxLayout({style: 'spacing: 12px;', x_expand: true});
        this._picture = new St.Bin({child: symbolic({text: 'edit-paste', image: 'image-x-generic',
            files: 'folder'}[item.kind], 20),
            y_align: Clutter.ActorAlign.CENTER});
        content.add_child(this._picture);
        content.add_child(words);
        this.main = new St.Button({
            child: content,
            x_expand: true,
            can_focus: true,
            accessible_name: _('Copy again: {what}',
                {what: describe(item).slice(0, 80)}),
        });
        this.main.connect('clicked', () => bubble.copy(item));
        this.add_child(this.main);
        this.add_child(tool('window-close', _('Remove from the history'), () => bubble.history.remove([item])));
        if (item.kind === 'image')
            this._load(bubble.history);
    }

    async _load(history) {
        let there = true;
        this.connect('destroy', () => (there = false));
        try {
            const bytes = await history.image(this.item);
            if (there && bytes)
                this._picture.child = new St.Icon({gicon: Gio.BytesIcon.new(new GLib.Bytes(bytes)),
                    icon_size: THUMBNAIL});
        } catch (e) {
            console.warn(`dockster: can't show a copied image: ${e.message}`);
        }
    }
});

class ClipboardBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-bubble'});
        this.history = widget.dock.docks.clipboard;
        this.clock = widget.dock.docks.time;
        this._kind = '';
        this._unlisten = this.history.listen(() => this._changed());
    }

    open(animate) {
        this._stopWaiting();
        this._shown = AT_ONCE;
        this._build();
        super.open(animate);
        this._focus();
    }

    close(animate) {
        if (this.isOpen && this.history.state === 'open' && this.dock.settings.get_boolean('clipboard-secure'))
            this._lockLater();
        this._pane?.clear?.(); // a password that was only begun
        super.close(animate);
    }

    /** In as many minutes as the user wants; at once if none. */
    _lockLater() {
        this._stopWaiting();
        const minutes = this.dock.settings.get_int('clipboard-ask-again');
        if (!minutes) {
            this.history.lock();
            return;
        }
        this._lockId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, minutes * 60, () => {
            this._lockId = 0;
            this.history.lock();
            return GLib.SOURCE_REMOVE;
        });
    }

    _stopWaiting() {
        if (this._lockId)
            GLib.Source.remove(this._lockId);
        this._lockId = 0;
    }

    _focus() {
        (this._pane?.entry ?? this._search)?.grab_key_focus();
    }

    _changed() {
        if (!this.isOpen) {
            if (this.history.state !== 'open')
                this._clearOut(); // nothing of it stays, not even unseen
            return;
        }
        if (this._list && this.history.state === 'open') {
            this._fill();
            return;
        }
        this._build();
        this._focus();
    }

    // ---- Locked ----

    _clearOut() {
        this.empty();
        this._pane = this._list = this._search = null;
    }

    _build(pane = null) {
        this._clearOut();
        const {state} = this.history;
        const frame = column('dockster-bubble-frame', {width: Math.min(WIDTH, this.room[0]) * scaleFactor()});
        this.box.add_child(frame);
        this._frame = frame;
        if (state === 'open')
            this._buildList(frame);
        else if (state === 'loading')
            frame.add_child(new St.Label({text: _('One moment…'), style_class: 'dockster-stack-note'}));
        else if (state === 'missing')
            frame.add_child(paragraph(_('A protected clipboard needs the program OpenSSL, which isn’t installed. Install the package “openssl”, or ' +
                'choose an unprotected clipboard in the settings.'), {style_class: 'dockster-unlock-text'}));
        else
            frame.add_child(this._pane = pane ?? this._askPassword(state));
    }

    _askPassword(state) {
        const fresh = state === 'new';
        return new PasswordPane({
            icon: 'edit-paste',
            title: fresh ? _('Protect Your Clipboard') : _('Clipboard'),
            text: fresh
                ? _('What you copy will be encrypted, and only your login password opens it. Type the password you log in with.')
                : _('Type your login password to see what you copied.'),
            hint: _('Login password'),
            action: fresh ? _('Protect') : _('Unlock'),
            done: async password => {
                const problem = await this._unlocking(this.history.unlock(password));
                const next = {changed: () => this._askOld(password), unsure: () => this._askTwice(),
                    damaged: () => this._sayDamaged()}[problem];
                if (!next)
                    return problem;
                this._askNext(next());
                return null;
            },
        });
    }

    _askNext(pane) {
        if (this._isGone || !this.isOpen)
            return;
        this._build(pane);
        this._focus();
    }

    /** Closed meanwhile, it isn't to stay open. */
    async _unlocking(promise) {
        try {
            return await promise;
        } finally {
            if (this.history.state === 'open') {
                if (this._isGone)
                    this.history.lock();
                else if (!this.isOpen)
                    this._lockLater();
            }
        }
    }

    /** Where the login password can't be checked: a slip would lock it for good. */
    _askTwice() {
        return new PasswordPane({
            icon: 'edit-paste',
            title: _('Type It Twice'),
            text: _('Dockster can’t check your login password on this PC. Type it twice, to be sure that it’s right: only that opens your clipboard.'),
            hint: _('Login password'),
            action: _('Protect'),
            repeat: true,
            done: password => this._unlocking(this.history.unlock(password, {sure: true})),
        });
    }

    _askOld(password) {
        return new PasswordPane({
            icon: 'edit-paste',
            title: _('Your Login Password Has Changed'),
            text: _('Your clipboard is still protected with the one you had before. Type that one once more. If you don’t know it, ' +
                'you can start again with an empty clipboard.'),
            hint: _('Previous login password'),
            done: old => this._unlocking(this.history.unlockWithOld(old, password)),
            other: {label: _('Start Again, Empty'), run: () => this._startOver()},
        });
    }

    _startOver() {
        this.history.startOver().catch(e => Main.notifyError(_('Couldn’t empty the clipboard'), e.message));
    }

    /** No password opens it any more. */
    _sayDamaged() {
        const page = column('dockster-unlock', {x_expand: true});
        page.add_child(new St.Label({text: _('It is damaged'), style_class: 'dockster-unlock-title',
            x_align: Clutter.ActorAlign.CENTER}));
        page.add_child(paragraph(_('Nobody can open what’s in here any more, and that includes Dockster. If you have a backup, you can bring it back in the settings. Or start again, empty.'),
            {style_class: 'dockster-unlock-text'}));
        page.add_child(button(_('Start Again, Empty'), null, () => this._startOver(), 'dockster-destructive'));
        return page;
    }

    // ---- What was copied ----

    _buildList(frame) {
        frame.set_height(Math.min(HEIGHT, this.room[1]) * scaleFactor());
        const secure = this.dock.settings.get_boolean('clipboard-secure');
        const header = new St.BoxLayout({style: 'spacing: 6px;'});
        header.add_child(new St.Label({
            text: _('Clipboard'),
            style_class: 'dockster-bubble-title',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        this._clear = button(_('Clear'), 'user-trash', () => this._clearAll());
        header.add_child(this._clear);
        if (secure) {
            header.add_child(tool('system-lock-screen', _('Lock'), () => {
                this.close();
                this._stopWaiting();
                this.history.lock();
            }));
        }
        this._search = new St.Entry({
            hint_text: _('Search what you copied'),
            can_focus: true,
            x_expand: true,
            primary_icon: symbolic('edit-find'),
        });
        this._search.clutter_text.connect('text-changed', () => {
            this._shown = AT_ONCE;
            this._fill();
        });
        this._kinds = new St.BoxLayout({style: 'spacing: 6px;', x_expand: true, x_align: Clutter.ActorAlign.CENTER});
        for (const [kind, label] of KINDS) {
            const chip = button(_(label), null, () => {
                this._kind = kind;
                this._shown = AT_ONCE;
                this._fill();
            }, 'dockster-chip');
            chip.kind = kind;
            this._kinds.add_child(chip);
        }
        this._list = column('dockster-start-list', {x_expand: true});
        for (const child of [header, this._search, this._kinds, scrolling(this._list, {x_expand: true})])
            frame.add_child(child);
        this._fill();
    }

    _found() {
        const words = this._search.text.trim().toLowerCase();
        return this.history.items.filter(item => (!this._kind || item.kind === this._kind) &&
            (!words || searchable(item).includes(words)));
    }

    _fill() {
        this._list.destroy_all_children();
        this._kinds.get_children()
            .forEach(chip => toggleStyleClass(chip, 'dockster-suggested', chip.kind === this._kind));
        const found = this._found();
        this._sure = false;
        this._clear.setLabel(_('Clear'));
        this._clear.visible = found.length > 0;
        for (const item of found.slice(0, this._shown))
            this._list.add_child(new CopyRow(this, item));
        if (found.length > this._shown) {
            this._list.add_child(button(_('Show More ({count})', {count: found.length - this._shown}), null, () => {
                this._shown += AT_ONCE;
                this._fill();
            }));
        }
        if (!found.length) {
            this._list.add_child(paragraph(this.history.items.length
                ? _('Nothing found')
                : _('Nothing here yet. What you copy from now on shows up here.'),
                {style_class: 'dockster-unlock-text'}));
        }
    }

    /** All that is listed; asks once more first. */
    _clearAll() {
        const found = this._found();
        if (this._sure) {
            this.history.remove(found);
            return;
        }
        this._sure = true;
        this._clear.setLabel(n_('Really remove it?', 'Really remove all {count}?', found.length));
    }

    async copy(item) {
        try {
            const bytes = item.kind === 'image' ? await this.history.image(item) : null;
            putBack(item, bytes);
            this.close();
        } catch (e) {
            Main.notifyError(_('Couldn’t copy it again'), e.message);
        }
    }

    destroy() {
        this._isGone = true;
        this._unlisten();
        if (this._lockId) {
            this._stopWaiting();
            this.history.lock();
        }
        super.destroy();
    }
}

export const ClipboardWidget = GObject.registerClass(
class ClipboardWidget extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.refresh();
    }

    get labelText() {
        return _('Clipboard');
    }

    get cardText() {
        return {name: _('Clipboard'), detail: _('What you copied')};
    }

    get lookKeys() {
        return {dock: 'clipboard-look', desktop: 'desktop-card-look'};
    }

    makeFace(size, width) {
        if (this.look.name !== 'classic')
            return super.makeFace(size, width);
        const icon = symbolic('edit-paste', Math.round(size * 0.56));
        return new St.Bin({
            child: icon,
            style_class: 'dockster-widget-tile dockster-clipboard-tile',
            style: `border-radius: ${Math.round(size * 0.22)}px;`,
            width: size * scaleFactor(),
            height: size * scaleFactor(),
        });
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new ClipboardBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        menu.addAction(_('Show Clipboard'), () => this.activate());
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
