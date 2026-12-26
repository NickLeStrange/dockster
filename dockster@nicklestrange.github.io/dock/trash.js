// SPDX-License-Identifier: GPL-2.0-or-later
//
// The trash: empty, with something in it, or full. Files can be dropped on it (fileDrops.js).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_, n_} from '../shared/language.js';
import {mover} from './fileDrops.js';
import {childrenOf, measure} from './files.js';
import {launcher} from './launcher.js';
import {DockWidget} from './widget.js';

const WAIT_MS = 400; // many changes often come together
const ATTRIBUTES = 'standard::name,standard::target-uri';
const GB = 1e9;

export const Trash = GObject.registerClass(
class Trash extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        // All drives' trash, if GNOME's file system service is there; else the one in the home folder.
        const all = Gio.Vfs.get_default().get_supported_uri_schemes().includes('trash');
        this.file = all ? Gio.File.new_for_uri('trash:///')
            : Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'Trash', 'files']));
        this._items = this._bytes = 0;
        try {
            this._monitor = this.file.monitor_directory(Gio.FileMonitorFlags.NONE, null);
            this._monitor.connectObject('changed', () => this._queueCount(), this);
        } catch (e) {
            console.warn(`dockster: can't watch the trash: ${e.message}`);
        }
        this.refresh();
        this._count();
    }

    get isTrash() {
        return true;
    }

    /** 'empty', 'items' or 'full'. */
    get state() {
        if (!this._items)
            return 'empty';
        return this._bytes >= this.settings.get_int('trash-full-size') * GB ? 'full' : 'items';
    }

    get labelText() {
        if (this.state === 'empty')
            return _('Trash: empty');
        const what = `${n_('1 item', '{count} items', this._items)}, ${GLib.format_size(this._bytes)}`;
        return this.state === 'full' ? _('Trash is full: {what}', {what}) : _('Trash: {what}', {what});
    }

    /** The bin of the system's icon theme, as Files shows it. */
    get _picture() {
        const names = this.state === 'empty' ? ['user-trash'] : ['user-trash-full', 'user-trash'];
        return new Gio.ThemedIcon({names});
    }

    get lookKeys() {
        return {dock: 'trash-look', desktop: 'desktop-card-look'};
    }

    lookData() {
        return this.state;
    }

    makeFace(size, width) {
        if (this.look.name !== 'system')
            return super.makeFace(size, width);
        const icon = new St.Icon({gicon: this._picture, icon_size: size});
        if (this.state !== 'full')
            return icon;
        const picture = new St.Widget({layout_manager: new Clutter.BinLayout()});
        const badge = Math.round(size * 0.36);
        picture.add_child(icon);
        picture.add_child(new St.Label({
            text: '!',
            style_class: 'dockster-trash-full',
            style: `font-size: ${Math.round(size * 0.26)}px; width: ${badge}px; height: ${badge}px; border-radius: ${size}px;`,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.START,
        }));
        return picture;
    }

    repaint() {
        this.refresh();
    }

    _queueCount() {
        if (this._countId)
            return;
        this._countId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, WAIT_MS, () => {
            this._countId = 0;
            this._count();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** How many things are in it, and how large they are. */
    async _count() {
        this._cancellable?.cancel();
        const cancellable = this._cancellable = new Gio.Cancellable();
        try {
            const files = await this._list(cancellable);
            this._items = files.length;
            if (!files.length)
                this._bytes = 0;
            this.refresh();
            this._bytes = (await measure(files, cancellable)).bytes;
            if (!cancellable.is_cancelled())
                this.refresh();
        } catch (e) {
            if (!cancellable.is_cancelled())
                console.warn(`dockster: can't look in the trash: ${e.message}`);
        }
    }

    async _list(cancellable) {
        const files = [];
        try {
            for await (const infos of childrenOf(this.file, ATTRIBUTES, cancellable)) {
                files.push(...infos.map(info => {
                    const target = info.get_attribute_string('standard::target-uri');
                    return target ? Gio.File.new_for_uri(target) : this.file.get_child(info.get_name());
                }));
            }
        } catch (e) {
            if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) // nothing was ever thrown away
                throw e;
        }
        return files;
    }

    activate() {
        launcher.open(this.file);
    }

    addMenuItems(menu) {
        menu.addAction(_('Open Trash'), () => this.activate());
        menu.addAction(_('Empty Trash…'), () => mover.emptyTrash()).setSensitive(this._items > 0);
    }

    stop() {
        this._cancellable?.cancel();
        this._monitor?.disconnectObject(this);
        this._monitor?.cancel();
        this._monitor = null;
        if (this._countId) {
            GLib.Source.remove(this._countId);
            this._countId = 0;
        }
    }
});
