// SPDX-License-Identifier: GPL-2.0-or-later
//
// The files in the start menu, under the apps, that go by what is typed (fileSearch.js).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {findFiles} from './fileSearch.js';
import {launcher} from './launcher.js';
import {Row} from './startMenuRow.js';

const ICON = 24;
const WAIT_MS = 250; // without typing

/** A file that was found, and the folder it is in. */
const FileRow = GObject.registerClass(
class FileRow extends Row {
    constructor(menu, file, name, gicon) {
        super(menu.dock.docks, new St.Icon({gicon, icon_size: ICON}), name);
        this.file = file;
        this._menu = menu;
        const folder = file.get_parent()?.get_basename();
        if (folder)
            this.box.add_child(new St.Label({
                text: folder,
                style_class: 'dockster-start-where',
                y_align: Clutter.ActorAlign.CENTER,
            }));
        this.connect('clicked', () => this.open());
    }

    open() {
        this._menu.close();
        launcher.open(this.file);
    }
});

export const FoundFiles = GObject.registerClass({
    Signals: {found: {}},
}, class FoundFiles extends St.BoxLayout {
    /** menu: what closes when one is opened */
    constructor(menu) {
        super({style_class: 'dockster-start-files', orientation: Clutter.Orientation.VERTICAL});
        this._menu = menu;
        this._timeoutId = 0;
        this._cancellable = null;
        this.connect('destroy', () => this.forget());
    }

    get rows() {
        return this.get_children().filter(child => child instanceof FileRow);
    }

    /** Once nothing has been typed for a moment. */
    find(text) {
        this.forget();
        this.destroy_all_children();
        if (!text)
            return;
        this._timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, WAIT_MS, () => {
            this._timeoutId = 0;
            this._show(text);
            return GLib.SOURCE_REMOVE;
        });
    }

    async _show(text) {
        const cancellable = new Gio.Cancellable();
        this._cancellable = cancellable;
        const files = await findFiles(text, cancellable);
        if (!files.length || cancellable.is_cancelled())
            return;
        this.add_child(new St.Label({text: _('Files'), style_class: 'dockster-start-heading'}));
        files.forEach(({file, name, gicon}) => this.add_child(new FileRow(this._menu, file, name, gicon)));
        this.emit('found');
    }

    /** Whatever is being looked for. */
    forget() {
        if (this._timeoutId)
            GLib.Source.remove(this._timeoutId);
        this._timeoutId = 0;
        this._cancellable?.cancel();
        this._cancellable = null;
    }
});
