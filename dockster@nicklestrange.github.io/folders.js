// SPDX-License-Identifier: GPL-2.0-or-later
//
// Folders on the dock. Pinned folders (the `folders` setting: file URIs, in order) come after the apps, before
// Show Apps. Click one: its contents fan out above it in a stack, GNOME's popup bubble with its arrow pointing at the
// icon: a grid of the system's icons for each file and folder, the name under each, folders first and then by name.
// `folder-items` of them show (10 by default: 2 rows of 5; rows of up to 5), the rest a scroll away. Click an item to open it (a
// folder opens in Files). Right-click a folder for Open in Files and Remove from Dock. Folders are added from the
// dock's own menu (common folders, or any folder through the dock's settings).

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {PRIMARY_AND_SECONDARY} from './buttons.js';
import {IconImage, zoomIcon} from './iconImage.js';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.File.prototype, 'query_info_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'close_async');

const COLUMNS = 5;
const ITEM_ICON = 48;
const MAX_ITEMS = 1000; // listed in a stack; past that, Open in Files
const ATTRIBUTES = 'standard::name,standard::display-name,standard::icon,standard::is-hidden,standard::is-backup,' +
    'standard::type';

/** Opening files, as its own object so the tests can watch it. */
export const launcher = {
    open(file) {
        const ctx = global.create_app_launch_context(global.get_current_time(), -1);
        Gio.AppInfo.launch_default_for_uri_async(file.get_uri(), ctx, null, (_o, res) => {
            try {
                Gio.AppInfo.launch_default_for_uri_finish(res);
            } catch (e) {
                Main.notifyError(`Couldn’t open ${file.get_basename()}`, e.message);
            }
        });
        Main.overview.hide();
    },
};

/** The common folders the dock's menu offers: [label, path], those that exist. */
export function commonFolders() {
    const dirs = [['Home', GLib.get_home_dir()]];
    for (const [label, dir] of [['Desktop', GLib.UserDirectory.DIRECTORY_DESKTOP],
        ['Documents', GLib.UserDirectory.DIRECTORY_DOCUMENTS], ['Downloads', GLib.UserDirectory.DIRECTORY_DOWNLOAD],
        ['Music', GLib.UserDirectory.DIRECTORY_MUSIC], ['Pictures', GLib.UserDirectory.DIRECTORY_PICTURES],
        ['Videos', GLib.UserDirectory.DIRECTORY_VIDEOS]]) {
        const path = GLib.get_user_special_dir(dir);
        if (path && path !== GLib.get_home_dir())
            dirs.push([label, path]);
    }
    return dirs.filter(([, path]) => GLib.file_test(path, GLib.FileTest.IS_DIR));
}

/** A folder's contents, folders first, then by name as people sort (2 before 10); no hidden or backup files. */
export async function listFolder(file, cancellable = null) {
    const enumerator = await file.enumerate_children_async(ATTRIBUTES, Gio.FileQueryInfoFlags.NONE,
        GLib.PRIORITY_DEFAULT, cancellable);
    const infos = [];
    try {
        for (;;) {
            // eslint-disable-next-line no-await-in-loop
            const batch = await enumerator.next_files_async(100, GLib.PRIORITY_DEFAULT, cancellable);
            if (!batch.length)
                break;
            infos.push(...batch.filter(i => !i.get_is_hidden() && !i.get_is_backup()));
            if (infos.length >= MAX_ITEMS)
                break;
        }
    } finally {
        enumerator.close_async(GLib.PRIORITY_DEFAULT, null).catch(() => {});
    }
    const isDir = i => i.get_file_type() === Gio.FileType.DIRECTORY;
    infos.sort((a, b) => (isDir(b) - isDir(a)) ||
        a.get_display_name().localeCompare(b.get_display_name(), undefined, {numeric: true, sensitivity: 'base'}));
    return infos.slice(0, MAX_ITEMS).map(info => ({info, file: file.get_child(info.get_name())}));
}

/** A pinned folder on the dock. */
export const DockFolderIcon = GObject.registerClass(
class DockFolderIcon extends St.Button {
    _init(dock, uri) {
        const file = Gio.File.new_for_uri(uri);
        super._init({
            style_class: 'dockster-item dockster-folder',
            reactive: true,
            can_focus: true,
            track_hover: true,
            button_mask: PRIMARY_AND_SECONDARY,
            accessible_name: file.get_basename() ?? uri,
        });
        this.dock = dock;
        this.uri = uri;
        this.file = file;
        this.labelText = file.get_basename() ?? uri;
        this.missing = false;
        // As the app icons: the icon, with the (here empty) row for running dots under it, so the icons line up.
        this._gicon = Gio.ThemedIcon.new('folder');
        this._icon = new IconImage(size => new St.Icon({gicon: this._gicon, icon_size: size}));
        const layout = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
        layout.add_child(this._icon);
        layout.add_child(new St.Widget({style_class: 'dockster-dots'}));
        this.set_child(layout);
        this.setIconSize(dock.iconSize);
        this.connect('clicked', (_b, button) => this._onClicked(button));
        this.connect('notify::hover', () => this.dock.previews.hoverChanged(this));
        this.connect('popup-menu', () => this.openMenu());
        this.refresh();
    }

    setIconSize(size) {
        this._icon.setSize(size, this.dock.iconZoomMax);
    }

    setZoomPivot(x, y) {
        this.set_pivot_point(x, y);
    }

    setZoom(scale) {
        zoomIcon(this, this._icon, null, scale);
    }

    get gicon() {
        return this._gicon;
    }

    /** The folder's own icon and name (Documents, Downloads, … have their own), or that it is gone. */
    async refresh() {
        try {
            const info = await this.file.query_info_async('standard::icon,standard::display-name,standard::type',
                Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_DEFAULT, null);
            if (this._destroyed)
                return;
            this.missing = info.get_file_type() !== Gio.FileType.DIRECTORY;
            this.labelText = info.get_display_name();
            if (info.get_icon()) {
                this._gicon = info.get_icon();
                for (const picture of this._icon.pictures)
                    picture.gicon = this._gicon;
            }
        } catch {
            if (this._destroyed)
                return;
            this.missing = true;
        }
        this.opacity = this.missing ? 128 : 255;
        if (this.missing)
            this.labelText = `${this.file.get_basename()} (not found)`;
        this.accessible_name = this.labelText;
    }

    _onClicked(button) {
        this.dock.previews.close();
        if (button === Clutter.BUTTON_SECONDARY)
            this.openMenu();
        else
            this.toggleStack();
    }

    /** Fans the contents out above the icon, or closes them again. */
    toggleStack() {
        if (this._stack?.isOpen) {
            this._stack.close();
            return this._stack;
        }
        if (!this._stack) {
            this._stack = new FolderStack(this);
            this._stack.connect('open-state-changed', () => this.dock.autohide.queueCheck());
            this.dock.menuManager.addMenu(this._stack);
        }
        this._stack.load();
        this._stack.open();
        return this._stack;
    }

    get stack() {
        return this._stack ?? null;
    }

    openMenu() {
        if (!this._menu) {
            this._menu = new PopupMenu.PopupMenu(this, 0.5, this.dock.side);
            this._menu.actor.add_style_class_name('app-menu');
            Main.uiGroup.add_child(this._menu.actor);
            this._menu.actor.hide();
            this._menu.addAction('Open in Files', () => launcher.open(this.file));
            this._menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            this._menu.addAction('Remove from Dock', () => this.dock.unpinFolder(this.uri));
            this._menu.connect('open-state-changed', () => this.dock.autohide.queueCheck());
            this.dock.menuManager.addMenu(this._menu);
        }
        this._menu.open();
        return this._menu;
    }

    get menu() {
        return this._menu ?? null;
    }

    destroy() {
        this._destroyed = true;
        this._stack?.destroy();
        this._menu?.destroy();
        this._stack = this._menu = null;
        super.destroy();
    }
});

/** The folder's contents in GNOME's popup bubble, pointing at its icon. */
export class FolderStack extends PopupMenu.PopupMenu {
    constructor(icon) {
        super(icon, 0.5, icon.dock.side);
        this._icon = icon;
        this.actor.add_style_class_name('dockster-stack');
        Main.uiGroup.add_child(this.actor);
        this.actor.hide();
        // GNOME's theme paints menus on their content box and leaves the bubble's arrow without a colour, so it
        // doesn't show. The bubble is drawn whole instead (box and arrow, one shape) in the theme's own menu colours,
        // read from a hidden stand-in each time it opens (the theme can change, light or dark).
        this._themeProbe = new St.Widget({style_class: 'popup-menu-content', visible: false});
        this.actor.add_child(this._themeProbe);

        const header = new St.BoxLayout({style_class: 'dockster-stack-header'});
        this._title = new St.Label({style_class: 'dockster-stack-title', x_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
        const openButton = new St.Button({style_class: 'button dockster-stack-open', label: 'Open in Files',
            can_focus: true});
        openButton.connect('clicked', () => {
            this.close();
            launcher.open(icon.file);
        });
        header.add_child(this._title);
        header.add_child(openButton);
        this.box.add_child(header);

        this._grid = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL,
            style_class: 'dockster-stack-grid'});
        this.scroll = new St.ScrollView({
            style_class: 'dockster-stack-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: false,
            child: this._grid,
        });
        this.box.add_child(this.scroll);
        this._note = new St.Label({style_class: 'dockster-stack-note', visible: false});
        this.box.add_child(this._note);
        this.items = [];
    }

    open(animate) {
        this._matchTheme();
        super.open(animate);
    }

    _matchTheme() {
        const node = this._themeProbe.get_theme_node();
        const css = c => `rgba(${c.red}, ${c.green}, ${c.blue}, ${(c.alpha / 255).toFixed(3)})`;
        const radius = node.get_border_radius(St.Corner.TOPLEFT);
        const border = node.get_border_width(St.Side.TOP);
        this.actor.set_style(`-arrow-background-color: ${css(node.get_background_color())}; ` +
            `-arrow-border-color: ${css(node.get_border_color(St.Side.TOP))}; -arrow-border-width: ${border}px; ` +
            `-arrow-border-radius: ${radius}px;`);
        this.box.set_style('background-color: transparent; border-color: transparent; box-shadow: none;');
    }

    // GNOME opens a menu only if it has menu items; the stack's are its own (header, grid, note).
    isEmpty() {
        return false;
    }

    /** Lists the folder again (it may have changed since last time). */
    async load() {
        this._cancellable?.cancel();
        const cancellable = this._cancellable = new Gio.Cancellable();
        this._title.text = this._icon.labelText;
        this._grid.destroy_all_children();
        this.items = [];
        this._note.hide();
        this.loaded = false;
        let entries;
        try {
            entries = await listFolder(this._icon.file, cancellable);
        } catch (e) {
            if (cancellable.is_cancelled())
                return;
            entries = [];
            this._note.text = this._icon.missing ? 'This folder can’t be found.' : `Can’t open this folder: ${e.message}`;
            this._note.show();
        }
        if (cancellable.is_cancelled())
            return;
        if (!entries.length && !this._note.visible) {
            this._note.text = 'This folder is empty.';
            this._note.show();
        }
        if (entries.length >= MAX_ITEMS) {
            this._note.text = `Showing the first ${MAX_ITEMS}: Open in Files for all of it.`;
            this._note.show();
        }
        const shown = Math.max(1, this._icon.dock.settings.get_int('folder-items'));
        // As few rows as rows of up to five allow, each as wide as needed: 10 is 2 rows of 5, 6 is 2 of 3.
        const columns = Math.ceil(shown / Math.ceil(shown / COLUMNS));
        let row = null;
        entries.forEach(({info, file}, i) => {
            if (i % columns === 0) {
                row = new St.BoxLayout({style_class: 'dockster-stack-row'});
                this._grid.add_child(row);
            }
            const item = this._item(info, file);
            row.add_child(item);
            this.items.push(item);
        });
        this.columns = columns;
        this.rowsShown = Math.ceil(shown / columns);
        this._fitHeight();
        this.loaded = true;
    }

    /** Tall enough for `folder-items` of them (whole rows); the rest a scroll away. */
    _fitHeight() {
        const rows = this._grid.get_children();
        if (!rows.length) {
            this.scroll.set_height(-1);
            return;
        }
        const [, rowHeight] = rows[0].get_preferred_height(-1);
        const spacing = this._grid.get_theme_node().get_length('spacing');
        const n = Math.min(this.rowsShown, rows.length);
        this.scroll.set_height(Math.ceil(n * rowHeight + (n - 1) * spacing));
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
        const label = new St.Label({text: info.get_display_name(), style_class: 'dockster-stack-label',
            x_align: Clutter.ActorAlign.CENTER});
        label.clutter_text.ellipsize = 3; // Pango.EllipsizeMode.END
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
