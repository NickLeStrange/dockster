// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock by keyboard: a hotkey puts a number or a letter on each thing on the dock, and pressing that uses it.
//
//   Held down, the keys are there for as long as the hotkey is; pressed shortly, until one is chosen, Escape is
//   pressed, or a while has passed.
//   A number acts when it is let go: with another key pressed meanwhile, that says what to do instead (mute, hide). The
//   other way round works too: first M, then the number.
//
// What is hidden (hiddenIcons.js) comes out faded, so that it can be brought back.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {isHidden, toggleHidden} from './hiddenIcons.js';
import {scaleFactor} from './util.js';

const TAP_MS = 500; // a hotkey let go sooner was pressed, not held
const IDLE_MS = 12000;
const HINT_GAP = 14;
const DIGITS = '1234567890', LETTERS = 'abcdefghijklmnopqrstuvwxyz';
// Where they are on the keyboard, for those that have something else there: French digits, Greek letters…
const ROWS = [[10, DIGITS], [24, 'qwertyuiop'], [38, 'asdfghjkl'], [52, 'zxcvbnm']];

/** The digit or letter of a key, or null. */
function characterOf(event) {
    const symbol = event.get_key_symbol();
    if (symbol >= Clutter.KEY_KP_0 && symbol <= Clutter.KEY_KP_9)
        return String(symbol - Clutter.KEY_KP_0);
    const typed = symbol < 128 ? String.fromCharCode(symbol).toLowerCase() : '';
    if (typed && (DIGITS + LETTERS).includes(typed))
        return typed;
    const code = event.get_key_code();
    const [first, keys] = ROWS.find(([start, row]) => code >= start && code < start + row.length) ?? [];
    return keys?.[code - first] ?? null;
}

/** Which keys there are, in order. style: as in the settings; taken: those that do something else */
function keysInOrder(style, taken) {
    const letters = [...LETTERS].filter(letter => !taken.includes(letter));
    return {letters, numbers: [...DIGITS], both: [...DIGITS, ...letters]}[style] ?? [...DIGITS, ...letters];
}

/** What hiding goes by; a single window's icon goes with its app. */
const hiddenBy = item => item.placeKey ?? item.app.get_id();

export class DockKeys {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._dock = null; // the dock they are on
    }

    get isOpen() {
        return Boolean(this._dock);
    }

    /** character -> item */
    get items() {
        return this._items;
    }

    /** mask: the hotkey's modifiers, which may still be down */
    open(dock, mask = 0) {
        dock.previews.close();
        dock.menuManager.activeMenu?.close();
        this._veil = new St.Widget({
            reactive: true,
            can_focus: true,
            width: global.stage.width,
            height: global.stage.height,
        });
        Main.uiGroup.add_child(this._veil);
        // Not the mode of menus: there GNOME's own Super+M and the like still work.
        this._grab = Main.pushModal(this._veil, {actionMode: Shell.ActionMode.SYSTEM_MODAL});
        if (this._grab.is_revoked()) { // something else has the keyboard
            this._release();
            return;
        }
        this._dock = dock;
        this._mask = mask;
        this._held = this._modifiersDown;
        this._since = GLib.get_monotonic_time();
        this._picked = this._action = null;
        this._actions = {
            [this._settings.get_string('dock-key-mute')]: 'mute',
            [this._settings.get_string('dock-key-hide')]: 'hide',
        };
        this._veil.connect('key-press-event', (_a, event) => this._pressed(event));
        this._veil.connect('key-release-event', (_a, event) => this._released(event));
        this._veil.connect('button-press-event', () => {
            this.close();
            return Clutter.EVENT_STOP;
        });
        dock.connectObject('destroy', () => this.close({gone: true}), this);
        dock.keysShown = true; // it comes out, with what is hidden
        dock.redisplay();
        dock.autohide.update();
        dock.skin?.syncKeys();
        this._label();
        this._showHint();
        this._wait();
    }

    /** Each thing its key, as many as there are keys. */
    _label() {
        this._keys = keysInOrder(this._settings.get_string('dock-keys-style'), Object.keys(this._actions));
        const items = this._dock.usableItems.slice(0, this._keys.length);
        this._items = new Map(items.map((item, i) => [this._keys[i], item]));
        for (const [key, item] of this._items) {
            this._placeOf(item).showKey(key.toUpperCase());
            this._fade(item);
        }
    }

    /** What is on this dock may have changed, such as when an app is installed: new things get a key too. */
    follow(dock) {
        if (dock !== this._dock || !this._items)
            return;
        const now = dock.usableItems, before = [...this._items.values()];
        const labelled = now.slice(0, this._keys.length);
        if (before.length === labelled.length && before.every((item, i) => item === labelled[i]))
            return;
        before.filter(item => now.includes(item)).forEach(item => this._placeOf(item).showKey(null));
        this._picked = null;
        this._label();
    }

    /** What shows its key: a meter may be at an end of a super theme. */
    _placeOf(item) {
        return this._dock.skin?.endOf(item) ?? item.frame;
    }

    _fade(item) {
        const actor = this._dock.skin?.endOf(item) ?? item;
        actor.opacity = isHidden(this._settings, hiddenBy(item)) ? 110 : 255;
    }

    _showHint() {
        const [mute, hide] = ['dock-key-mute',
            'dock-key-hide'].map(key => this._settings.get_string(key).toUpperCase());
        this._hint = new St.Label({style_class: 'dockster-label dockster-keys-hint',
            text: _('Number or letter: open it   ·   with {mute}: mute   ·   with {hide}: hide or show   ·   Esc: close',
                {mute, hide})});
        Main.uiGroup.add_child(this._hint);
        const {monitor: m, position} = this._dock, rect = this._dock.placement.shownRect();
        const [, , width, height] = this._hint.get_preferred_size(), gap = HINT_GAP * scaleFactor();
        const x = {left: rect.x + rect.width + gap, right: rect.x - width - gap}[position] ??
            m.x + (m.width - width) / 2;
        const y = {bottom: rect.y - height - gap, top: rect.y + rect.height + gap}[position] ??
            m.y + (m.height - height) / 2;
        this._hint.set_position(Math.round(x), Math.round(y));
    }

    get _modifiersDown() {
        return Boolean(this._mask && global.get_pointer()[2] & this._mask);
    }

    /** Nobody chooses anything: they go. */
    _wait() {
        if (this._idleId)
            GLib.Source.remove(this._idleId);
        this._idleId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, IDLE_MS, () => {
            this._idleId = 0;
            if (this._modifiersDown) {
                this._wait();
                return GLib.SOURCE_REMOVE;
            }
            this.close();
            return GLib.SOURCE_REMOVE;
        });
    }

    _pressed(event) {
        if (event.get_flags() & Clutter.EventFlags.FLAG_REPEATED)
            return Clutter.EVENT_STOP;
        this._wait();
        if (event.get_key_symbol() === Clutter.KEY_Escape) {
            this.close();
            return Clutter.EVENT_STOP;
        }
        const key = characterOf(event), action = this._actions[key], item = this._items.get(key);
        if (action && this._picked) {
            const {item: picked} = this._picked;
            this._pick(null);
            this._do(action, picked);
        } else if (action) {
            this._action = this._action === action ? null : action;
        } else if (item && this._action) {
            this._do(this._action, item);
        } else if (item) {
            this._pick({key, item});
        }
        return Clutter.EVENT_STOP;
    }

    _released(event) {
        if (this._picked && characterOf(event) === this._picked.key) {
            this._use(this._picked.item);
        } else if (this._held && !this._modifiersDown) {
            this._held = false;
            if (this._picked)
                this._use(this._picked.item);
            else if (this._acted || GLib.get_monotonic_time() - this._since > TAP_MS * 1000)
                this.close();
        }
        return Clutter.EVENT_STOP;
    }

    /** Shows which one it is. */
    _pick(picked) {
        if (this._picked)
            this._placeOf(this._picked.item).showKey(this._picked.key.toUpperCase());
        this._picked = picked;
        if (picked)
            this._placeOf(picked.item).showKey(picked.key.toUpperCase(), true);
    }

    _use(item) {
        this.close();
        item.activate();
    }

    _do(action, item) {
        this._acted = true;
        this._action = null;
        const apps = item.apps ?? (item.app ? [item.app] : []);
        if (action === 'mute' && apps.length) {
            this._docks.sounds.toggle(apps);
        } else if (action === 'hide') {
            toggleHidden(this._settings, hiddenBy(item), item.labelText, {quiet: true});
            this._fade(item);
        }
        if (!this._held)
            this.close();
    }

    _release() {
        Main.popModal(this._grab);
        this._grab = null;
        this._veil.destroy();
        this._veil = null;
    }

    /** gone: the dock is, with all that is on it */
    close({gone = false} = {}) {
        if (!this._dock)
            return;
        const dock = this._dock, ends = dock.skin?.endItems.map(item => dock.skin.endOf(item)) ?? [];
        this._dock = null;
        if (this._idleId)
            GLib.Source.remove(this._idleId);
        this._idleId = 0;
        this._release();
        this._hint.destroy();
        const items = [...this._items.values()];
        this._items = this._picked = this._action = null;
        this._acted = false;
        if (gone)
            return;
        dock.disconnectObject(this);
        for (const item of items) {
            item.frame.showKey(null);
            item.opacity = 255;
        }
        for (const end of ends) {
            end.showKey(null);
            end.opacity = 255;
        }
        dock.keysShown = false;
        dock.skin?.syncKeys();
        dock.queueRedisplay();
        dock.autohide.queueCheck();
    }
}
