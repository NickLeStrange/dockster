// SPDX-License-Identifier: GPL-2.0-or-later
//
// The menu of an app that runs in the background, which it describes on the session bus (com.canonical.dbusmenu), as a
// part of one of the dock's menus.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {Ornament, PopupImageMenuItem, PopupMenuItem,
    PopupSeparatorMenuItem} from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_} from '../shared/language.js';
import {subMenu} from './reading.js';
import {ask} from './statusSeeker.js';

const MENU = 'com.canonical.dbusmenu';
const nothing = () => new GLib.Variant('i', 0);

/** {id, props, children}, of GetLayout's (ia{sv}av) */
function read(node) {
    const [id, props, children] = node instanceof GLib.Variant ? node.deepUnpack() : node;
    return {
        id,
        props: Object.fromEntries(Object.entries(props).map(([key, value]) => [key, value.recursiveUnpack()])),
        children: children.map(read),
    };
}

/** An underscore before a letter marks its key; two are one. */
const plain = label => `${label ?? ''}`.replace(/_(_?)/g, '$1');

export class StatusMenu {
    /** section: of a menu, which gets all of it; item: of statusItems.js */
    constructor(section, item) {
        this._section = section;
        this._item = item;
        this._cancellable = new Gio.Cancellable();
        this._signalId = Gio.DBus.session.signal_subscribe(item.name, MENU, null, item.menuPath, null,
            Gio.DBusSignalFlags.NONE, () => this._queue());
        section.connect('destroy', () => this.stop());
    }

    _ask(method, type, args) {
        return ask(this._item.name, this._item.menuPath, MENU, method, new GLib.Variant(type, args), this._cancellable);
    }

    /** It is about to be seen: the app may want to change it first. */
    async _tellShown(id) {
        await this._ask('AboutToShow', '(i)', [id]).catch(() => {}); // (many don't know that)
        this._event(id, 'opened');
    }

    _event(id, what) {
        this._ask('Event', '(isvu)', [id, what, nothing(), global.get_current_time()]).catch(e => {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.debug(`dockster: ${this._item.id} doesn't take a menu's ${what}: ${e.message}`);
        });
    }

    /** What is in it has changed: once more, when the app is done with that. */
    _queue() {
        if (this._queueId || !this._filled)
            return;
        this._queueId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => {
            this._queueId = 0;
            this._load();
            return GLib.SOURCE_REMOVE;
        });
    }

    async load() {
        await this._tellShown(0);
        await this._load();
        this._filled = true;
    }

    async _load() {
        try {
            const [, layout] = await this._ask('GetLayout', '(iias)', [0, -1, []]);
            const unfolded = this._unfolded;
            this._section.removeAll();
            this._add(this._section, read(layout).children, unfolded);
        } catch (e) {
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.debug(`dockster: no menu from ${this._item.id}: ${e.message}`);
        }
    }

    /** unfolded: the submenu that was open, by its id */
    _add(menu, nodes, unfolded = null) {
        for (const {id, props, children} of nodes) {
            if (props.visible === false)
                continue;
            if (props.type === 'separator') {
                menu.addMenuItem(new PopupSeparatorMenuItem());
                continue;
            }
            const label = plain(props.label), isMenu = props['children-display'] === 'submenu';
            const made = isMenu ? subMenu(label) : this._makeItem(label, props);
            made.setSensitive(props.enabled !== false);
            menu.addMenuItem(made);
            if (!isMenu) {
                made.connect('activate', () => this._event(id, 'clicked'));
                continue;
            }
            this._add(made.menu, children);
            if (id === unfolded) { // as it was, which the app needn't hear about
                made.menu.open(false);
                this._unfolded = id;
            }
            made.menu.connect('open-state-changed', (_m, open) => {
                this._unfolded = open ? id : null;
                if (open)
                    this._tellShown(id);
                else
                    this._event(id, 'closed');
            });
        }
    }

    _makeItem(label, props) {
        const data = props['icon-data'];
        const icon = data?.length ? new Gio.BytesIcon({bytes: new GLib.Bytes(data)}) : props['icon-name'];
        const made = icon ? new PopupImageMenuItem(label, icon) : new PopupMenuItem(label);
        const kind = props['toggle-type'];
        if (kind === 'checkmark' || kind === 'radio') {
            const on = props['toggle-state'] === 1;
            made.setOrnament(!on ? Ornament.NONE : kind === 'radio' ? Ornament.DOT : Ornament.CHECK);
        }
        return made;
    }

    stop() {
        if (!this._signalId)
            return;
        if (this._filled)
            Gio.DBus.session.call(this._item.name, this._item.menuPath, MENU, 'Event',
                new GLib.Variant('(isvu)', [0, 'closed', nothing(), 0]), null,
                Gio.DBusCallFlags.NO_AUTO_START, -1, null, null);
        this._cancellable.cancel();
        Gio.DBus.session.signal_unsubscribe(this._signalId);
        this._signalId = 0;
        if (this._queueId)
            GLib.Source.remove(this._queueId);
        this._queueId = 0;
    }
}
