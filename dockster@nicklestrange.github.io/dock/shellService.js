// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the window of the mind maps can ask for, over D-Bus: a new sticky note, or to show one (shared/shellLink.js).
// Any program can call this, so it is looked at who does, and how often.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {INTERFACE, MIND_MAPS, PATH, XML} from '../shared/shellLink.js';

Gio._promisify(Gio.DBusConnection.prototype, 'call');

const LONGEST = 200; // letters of a title
const MOST = 20, WITHIN = 60e6; // times it can be asked for something, in so many µs
const BUS = ['org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus'];

export class ShellService {
    constructor(docks) {
        this._docks = docks;
        this._asked = []; // when
        this._object = Gio.DBusExportedObject.wrapJSObject(XML, this);
        this._object.export(Gio.DBus.session, PATH);
    }

    /** Whether that window asks, and not too often; if not, the caller is told. */
    async _allows(call) {
        let owner = null;
        try {
            const reply = await Gio.DBus.session.call(...BUS, 'GetNameOwner', new GLib.Variant('(s)', [MIND_MAPS]), null,
                Gio.DBusCallFlags.NONE, -1, null);
            [owner] = reply.deepUnpack();
        } catch {} // it isn't open
        const now = GLib.get_monotonic_time();
        this._asked = this._asked.filter(at => now - at < WITHIN);
        const isAllowed = !this._isStopped && owner === call.get_sender() && this._asked.length < MOST;
        if (isAllowed)
            this._asked.push(now);
        else
            call.return_dbus_error(`${INTERFACE}.NotAllowed`, 'only for the mind maps of Dockster, and not that often');
        return isAllowed;
    }

    async NewAsync([title], call) {
        if (!await this._allows(call))
            return;
        const {stickyNotes} = this._docks;
        await this._docks.notesRead; // (just after logging in)
        if (this._isStopped || !stickyNotes.inUse || !this._docks.notes.ready) {
            call.return_dbus_error(`${INTERFACE}.Off`, 'the sticky notes are off');
            return;
        }
        stickyNotes.openBoard(Main.layoutManager.primaryIndex);
        const {id} = stickyNotes.add({title: title.slice(0, LONGEST)});
        call.return_value(new GLib.Variant('(s)', [id]));
    }

    async OpenAsync([id], call) {
        if (!await this._allows(call))
            return;
        if (this._docks.stickyNotes.show(id))
            call.return_value(null);
        else
            call.return_dbus_error(`${INTERFACE}.NotThere`, 'there is no such note, or they are off');
    }

    stop() {
        this._isStopped = true;
        this._object.unexport();
    }
}
