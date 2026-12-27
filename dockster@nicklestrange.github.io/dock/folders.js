// SPDX-License-Identifier: GPL-2.0-or-later
//
// Folders on the dock. Pinned folders (the `folders` setting: file URIs, in order) come after the apps, before Show
// Apps. Click one: its contents fan out above it (stack.js), with the system's icon for each file and folder, folders
// first and then by name. Click an item to open it (a folder opens in Files). Right-click a folder for Open in Files
// and Remove from Dock. Drop files on it to move or copy them there (fileDrops.js). Folders are added from the dock's
// own menu (common folders, or any folder through the dock's settings). Drives are on the dock the same way
// (drives.js).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_} from '../shared/language.js';
import {folderKey} from '../shared/layout.js';
import {childrenOf} from './files.js';
import {DockItem} from './item.js';
import {launcher} from './launcher.js';
import {addPlaces, addRemoval} from './places.js';
import {DockPopup} from './popup.js';
import {ITEM_ICON, Stack, itemLabel} from './stack.js';

const MAX_ITEMS = 1000; // listed in a stack; past that, Open in Files
const ATTRIBUTES = 'standard::name,standard::display-name,standard::icon,standard::is-hidden,standard::is-backup,' +
    'standard::type';

/** The common folders the dock's menu offers: [label, path], those that exist. */
export function commonFolders() {
    const dirs = [[_('Home'), GLib.get_home_dir()]];
    for (const [label, dir] of [[_('Desktop'), GLib.UserDirectory.DIRECTORY_DESKTOP],
        [_('Documents'), GLib.UserDirectory.DIRECTORY_DOCUMENTS],
        [_('Downloads'), GLib.UserDirectory.DIRECTORY_DOWNLOAD],
        [_('Music'), GLib.UserDirectory.DIRECTORY_MUSIC], [_('Pictures'), GLib.UserDirectory.DIRECTORY_PICTURES],
        [_('Videos'), GLib.UserDirectory.DIRECTORY_VIDEOS]]) {
        const path = GLib.get_user_special_dir(dir);
        if (path && path !== GLib.get_home_dir())
            dirs.push([label, path]);
    }
    return dirs.filter(([, path]) => GLib.file_test(path, GLib.FileTest.IS_DIR));
}

/** A folder's contents, folders first, then by name as people sort (2 before 10); no hidden or backup files. */
async function listFolder(file, cancellable) {
    const all = [];
    for await (const infos of childrenOf(file, ATTRIBUTES, cancellable, Gio.FileQueryInfoFlags.NONE)) {
        all.push(...infos.filter(info => !info.get_is_hidden() && !info.get_is_backup()));
        if (all.length >= MAX_ITEMS)
            break;
    }
    const isFolder = info => info.get_file_type() === Gio.FileType.DIRECTORY;
    all.sort((a, b) => isFolder(b) - isFolder(a) ||
        a.get_display_name().localeCompare(b.get_display_name(), undefined, {numeric: true, sensitivity: 'base'}));
    return all.slice(0, MAX_ITEMS).map(info => ({info, file: file.get_child(info.get_name())}));
}

/** A pinned folder on the dock. */
export const DockFolderIcon = GObject.registerClass(
class DockFolderIcon extends DockItem {
    constructor(dock, uri) {
        super(dock, {styleClass: 'dockster-folder'});
        this.uri = uri;
        this.file = Gio.File.new_for_uri(uri);
        this.labelText = this.accessible_name = this.file.get_basename() ?? uri;
        this.missing = false;
        this.gicon = Gio.ThemedIcon.new('folder');
        this.sync();
        this.setIconSize(dock.iconSize);
        // Made now: while another menu is open, this one opens when the pointer comes to the folder (popup.js).
        this._stack = new FolderStack(this);
        this._cancellable = new Gio.Cancellable();
        this.look().catch(e => console.error(e));
    }

    get placeKey() {
        return folderKey(this.uri);
    }

    makePicture(size) {
        return new St.Icon({gicon: this.gicon, icon_size: size});
    }

    /** As the app icons, so they line up; it has no windows, but files may be on their way into it. */
    sync() {
        this._frame.show([]);
        this._frame.showProgress(this.dock.progressOfFolder(this.uri), this.dock.markColours(this.gicon));
    }

    /** The folder's own icon and name (Documents, Downloads, … have their own), or that it is gone. */
    async look() {
        const cancellable = this._cancellable;
        const info = await this.file.query_info_async('standard::icon,standard::display-name,standard::type',
            Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, cancellable).catch(() => null);
        if (cancellable.is_cancelled())
            return;
        this.missing = info?.get_file_type() !== Gio.FileType.DIRECTORY;
        this.opacity = this.missing ? 128 : 255;
        this.showAs(this.missing ? _('{name} (not found)', {name: this.file.get_basename()}) : info.get_display_name(),
            info?.get_icon());
    }

    showAs(name, gicon) {
        this.labelText = this.accessible_name = name;
        if (gicon) {
            this.gicon = gicon;
            for (const picture of this.image.pictures)
                picture.gicon = gicon;
        }
    }

    activate() {
        this.toggleStack();
    }

    /** Fans the contents out above the icon, or closes them again. */
    toggleStack() {
        this._stack.toggle();
        return this._stack;
    }

    get stack() {
        return this._stack;
    }

    makeMenu() {
        const menu = new DockPopup(this.dock, this.menuSource);
        menu.addAction(_('Open in Files'), () => launcher.open(this.file));
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        addPlaces(menu, this.dock, this.placeKey);
        addRemoval(menu, this);
        return menu;
    }

    destroy() {
        this._cancellable.cancel();
        this._stack.destroy();
        super.destroy();
    }
});

/** The folder's contents, fanned out. */
class FolderStack extends Stack {
    constructor(icon) {
        super(icon.dock, icon);
        this._icon = icon;
        this._title = new St.Label({
            style_class: 'dockster-stack-title',
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        const openButton = new St.Button({
            style_class: 'button dockster-stack-open',
            label: _('Open in Files'),
            can_focus: true,
        });
        openButton.connect('clicked', () => {
            this.close();
            launcher.open(icon.file);
        });
        this.header.add_child(this._title);
        this.header.add_child(openButton);
        this._note = new St.Label({style_class: 'dockster-stack-note', visible: false});
        this.box.add_child(this._note);
    }

    open(animate) {
        if (!this.isOpen)
            this.load();
        super.open(animate);
    }

    /** Lists the folder again (it may have changed since last time). */
    async load() {
        this._cancellable?.cancel();
        const cancellable = this._cancellable = new Gio.Cancellable();
        this._title.text = this._icon.labelText;
        this.clear();
        this._note.hide();
        this.loaded = false;
        let entries;
        try {
            entries = await listFolder(this._icon.file, cancellable);
        } catch (e) {
            if (cancellable.is_cancelled())
                return;
            entries = [];
            this._note.text = this._icon.missing
                ? _('This folder can’t be found.')
                : _('Can’t open this folder: {problem}', {problem: e.message});
            this._note.show();
        }
        if (cancellable.is_cancelled())
            return;
        if (!entries.length && !this._note.visible) {
            this._note.text = _('This folder is empty.');
            this._note.show();
        }
        if (entries.length >= MAX_ITEMS) {
            this._note.text = _('Showing the first {count}: Open in Files for all of it.', {count: MAX_ITEMS});
            this._note.show();
        }
        this.fill(entries.map(({info, file}) => this._item(info, file)));
        this.loaded = true;
    }

    _item(info, file) {
        const item = new St.Button({
            style_class: 'dockster-stack-item',
            can_focus: true,
            accessible_name: info.get_display_name(),
        });
        const box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
        const icon = new St.Icon({
            gicon: info.get_icon() ?? Gio.ThemedIcon.new('text-x-generic'),
            icon_size: ITEM_ICON,
            x_align: Clutter.ActorAlign.CENTER,
        });
        const label = itemLabel(info.get_display_name());
        box.add_child(icon);
        box.add_child(label);
        item.set_child(box);
        // (Not item.label: St.Button has a label property of its own, its text.)
        item.file = file;
        item.isFolder = info.get_file_type() === Gio.FileType.DIRECTORY;
        item.itemIcon = icon;
        item.itemLabel = label;
        item.connect('clicked', () => {
            this.close();
            launcher.open(file);
        });
        return item;
    }

    destroy() {
        this._cancellable?.cancel();
        super.destroy();
    }
}
