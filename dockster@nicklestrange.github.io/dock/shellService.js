// SPDX-License-Identifier: GPL-2.0-or-later
//
// What Dockster's own windows can ask for, over D-Bus: a new sticky note, or to show one (shared/shellLink.js).

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {INTERFACE, PATH, XML} from '../shared/shellLink.js';

const LONGEST = 200; // letters of a title

export class ShellService {
    constructor(docks) {
        this._docks = docks;
        this._object = Gio.DBusExportedObject.wrapJSObject(XML, this);
        this._object.export(Gio.DBus.session, PATH);
    }

    async NewAsync([title], call) {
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

    OpenAsync([id], call) {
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
