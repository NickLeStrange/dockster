// SPDX-License-Identifier: GPL-2.0-or-later
//
// The start menu: all apps by name, by category or by what is typed; the user's picture and name; the user's folders; and
// lock, log out, suspend, restart and shut down. Apps installed since Dockster was are marked until they have been
// opened. An app can be dragged from it to the dock, and right-clicked for its menu.

import AccountsService from 'gi://AccountsService';
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Avatar} from 'resource:///org/gnome/shell/ui/userWidget.js';

import {CATEGORIES, categoriesOf} from '../shared/categories.js';
import {startIcon} from '../shared/startIcons.js';
import {appPicture} from './appPictures.js';
import {activateApp, openNewWindow} from './apps.js';
import {ALL_BUTTONS} from './buttons.js';
import {column, scrolling} from './controls.js';
import {commonFolders} from './folders.js';
import {launcher} from './launcher.js';
import {moveFocus} from './startMenuKeys.js';
import {AppMenu} from './menu.js';
import {DockBubble} from './popup.js';
import {followPower, powerActions} from './power.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {DockWidget, openApp} from './widget.js';

const APP_ICON = 32;
const PICTURE = 72;
const HEIGHT = 560;
const [ALL, NEW] = ['all', 'new'];

const collator = new Intl.Collator(undefined, {sensitivity: 'base', numeric: true});

/** All apps that show, by name. */
function installedApps() {
    const system = Shell.AppSystem.get_default();
    return system.get_installed().filter(info => info.should_show()).map(info => system.lookup_app(info.get_id())).filter(Boolean)
        .sort((a, b) => collator.compare(a.get_name(), b.get_name()));
}

/** Those installed since the start menu was first there, and not opened yet: the `start-known-apps` setting has the rest. */
class NewApps {
    constructor(settings) {
        this._settings = settings;
        this._appSystem = Shell.AppSystem.get_default();
        this._appSystem.connectObject(
            'installed-changed', () => this._dropGone(),
            'app-state-changed', (_system, app) => this.opened(app.get_id()), this);
        if (!this._known.length)
            this._remember(installedApps().map(app => app.get_id()));
    }

    get _known() {
        return this._settings.get_strv('start-known-apps');
    }

    _remember(ids) {
        this._settings.set_strv('start-known-apps', ids);
    }

    has(id) {
        return this._settings.get_boolean('start-menu-new') && !this._known.includes(id);
    }

    opened(id) {
        const known = this._known;
        if (!known.includes(id) && this._appSystem.lookup_app(id))
            this._remember([...known, id]);
    }

    /** One that is removed and comes back is new again. */
    _dropGone() {
        const known = this._known, there = known.filter(id => this._appSystem.lookup_app(id));
        if (there.length !== known.length && there.length)
            this._remember(there);
    }

    stop() {
        this._appSystem.disconnectObject(this);
    }
}

/** A row that can be clicked: an icon (a name, or an actor) and a text. */
const Row = GObject.registerClass(
class Row extends St.Button {
    constructor(icon, text, {styleClass = '', buttons = ALL_BUTTONS} = {}) {
        super({style_class: `dockster-start-row ${styleClass}`, can_focus: true, track_hover: true, x_expand: true,
            button_mask: buttons, accessible_name: text});
        this.box = new St.BoxLayout({style_class: 'dockster-start-row-box', x_expand: true});
        this.box.add_child(typeof icon === 'string' ? new St.Icon({icon_name: `${icon}-symbolic`, icon_size: 16}) : icon);
        const label = new St.Label({text, x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this.box.add_child(label);
        this.set_child(this.box);
    }
});

const AppRow = GObject.registerClass(
class AppRow extends Row {
    constructor(bubble, app) {
        super(appPicture(bubble.dock.settings, app, APP_ICON), app.get_name());
        this._delegate = this; // drag source
        this.app = app;
        this.dock = bubble.dock;
        if (bubble.newApps.has(app.get_id()))
            this.box.add_child(new St.Label({text: 'New', style_class: 'dockster-start-new', y_align: Clutter.ActorAlign.CENTER}));
        this.connect('clicked', (_b, button) => {
            if (button === Clutter.BUTTON_SECONDARY)
                bubble.openAppMenu(this);
            else
                bubble.launch(app, button === Clutter.BUTTON_MIDDLE);
        });
        this.connect('popup-menu', () => bubble.openAppMenu(this));
        this.dock.iconDrops.makeDraggable(this, () => bubble.close());
    }

    get windows() {
        return this.dock.windowsFor(this.app);
    }

    getDragActor() {
        return appPicture(this.dock.settings, this.app, this.dock.iconSize);
    }

    getDragActorSource() {
        return this.box.get_first_child();
    }
});

class StartBubble extends DockBubble {
    constructor(widget) {
        super(widget.dock, widget.menuSource, {styleClass: 'dockster-start'});
        this._widget = widget;
        this.newApps = widget.newApps;
        this._category = ALL;
        this._row = new St.BoxLayout({style_class: 'dockster-start-panes', reactive: true}); // or it gets no events first
        this.box.add_child(this._row);
        this._row.connect('captured-event', (_a, event) => moveFocus(this, event));
    }

    open(animate) {
        if (!this.isOpen)
            this._build();
        super.open(animate);
        if (this.isOpen)
            this._search.grab_key_focus();
    }

    /** Made each time: apps, folders and settings may have changed. */
    _build() {
        const {settings} = this.dock;
        const hidden = settings.get_strv('start-menu-hidden-categories');
        this._categorised = settings.get_boolean('start-menu-categories');
        this._apps = installedApps().map(app => ({app, categories: categoriesOf(app.get_app_info()?.get_categories())}));
        if (this._categorised) // apps that are only in categories the user doesn't want aren't there, but can be found
            this._listed = this._apps.filter(({categories}) => categories.some(c => !hidden.includes(c || 'Other')));
        else
            this._listed = this._apps;

        this._categoryRows = null;
        this._appMenu?.destroy(); // it hangs from a row
        this._appMenu = null;
        this._row.destroy_all_children();
        this._row.set_height(Math.min(HEIGHT, this.room[1]) * scaleFactor());
        this._category = ALL;
        if (this._categorised)
            this._row.add_child(this._makeCategories(hidden));
        this._row.add_child(this._makeList());
        this._row.add_child(this._makeSide());
        this._fill();
    }

    // ---- Categories ----

    _makeCategories(hidden) {
        const box = column('dockster-start-categories');
        this._categoryRows = new Map();
        const add = (key, name, icon) => {
            const row = new Row(icon, name);
            row.connect('clicked', () => this._choose(key));
            this._categoryRows.set(key, row);
            box.add_child(row);
        };
        add(ALL, 'All Apps', 'view-app-grid');
        if (this._listed.some(({app}) => this.newApps.has(app.get_id())))
            add(NEW, 'New', 'starred');
        for (const [id, name, icon] of CATEGORIES) {
            if (!hidden.includes(id || 'Other') && this._apps.some(({categories}) => categories.includes(id)))
                add(id, name, icon);
        }
        return scrolling(box, {style_class: 'dockster-start-pane'});
    }

    /** The three columns, for the keyboard: [{rows, scroll}], and which one has the apps. */
    get columns() {
        const rows = box => box.get_children().filter(child => child.visible && child.can_focus);
        const lists = this._row.get_children().map(pane => pane instanceof St.ScrollView ? pane : this._scroll);
        return lists.map(scroll => ({scroll, rows: rows(scroll.child), apps: scroll === this._scroll}));
    }

    get search() {
        return this._search;
    }

    /** The keyboard came to a category: its apps show. */
    showCategory(row) {
        for (const [key, category] of this._categoryRows ?? []) {
            if (category === row && key !== this._category)
                this._choose(key);
        }
    }

    _choose(key) {
        this._category = key;
        this._search.text = '';
        this._fill();
    }

    // ---- The apps ----

    _makeList() {
        const pane = column('dockster-start-apps');
        this._search = new St.Entry({hint_text: 'Search apps', can_focus: true, x_expand: true, style_class: 'dockster-start-search',
            primary_icon: new St.Icon({icon_name: 'edit-find-symbolic', icon_size: 16})});
        this._search.clutter_text.connect('text-changed', () => this._fill());
        this._search.clutter_text.connect('activate', () => {
            const [first] = this._list.get_children();
            if (first?.app)
                this.launch(first.app);
        });
        this._list = column('dockster-start-list');
        this._scroll = scrolling(this._list);
        pane.add_child(this._search);
        pane.add_child(this._scroll);
        return pane;
    }

    _found() {
        const text = this._search.text.trim();
        if (text) {
            const byId = new Map(this._apps.map(({app}) => [app.get_id(), app]));
            return Shell.AppSystem.search(text).flat().map(id => byId.get(id)).filter(Boolean); // best first
        }
        const belongs = {
            [ALL]: () => true,
            [NEW]: ({app}) => this.newApps.has(app.get_id()),
        }[this._category] ?? (({categories}) => categories.includes(this._category));
        return this._listed.filter(belongs).map(({app}) => app);
    }

    _fill() {
        this._list.destroy_all_children();
        const apps = this._found();
        for (const app of apps)
            this._list.add_child(new AppRow(this, app));
        if (!apps.length)
            this._list.add_child(new St.Label({text: 'No apps found', style_class: 'dockster-stack-note'}));
        this._scroll.vadjustment.value = 0;
        for (const [key, row] of this._categoryRows ?? [])
            toggleStyleClass(row, 'dockster-start-chosen', key === this._category && !this._search.text);
    }

    close(animate) {
        this._appMenu?.close();
        super.close(animate);
    }

    launch(app, newWindow = false) {
        this.close();
        this.newApps.opened(app.get_id());
        if (newWindow)
            openNewWindow(this.dock.settings, app);
        else if (this.dock.windowsFor(app).length)
            Main.activateWindow(this.dock.windowsFor(app)[0]);
        else
            activateApp(this.dock, app);
    }

    /** The app's menu, beside its row: this one stays, unless something is done that opens or closes a window. */
    openAppMenu(row) {
        this._appMenu?.destroy();
        this._appMenu = new AppMenu({app: row.app, dock: this.dock, windows: row.windows}, row,
            {within: this.actor, chosen: () => this.close()});
        this._appMenu.open();
    }

    get appMenu() {
        return this._appMenu ?? null;
    }

    // ---- The user, their folders, and power ----

    _makeSide() {
        const side = column('dockster-start-side');
        this._addUser(side);
        const add = (icon, label, action) => {
            const row = new Row(icon, label);
            row.connect('clicked', () => {
                this.close();
                action();
            });
            side.add_child(row);
            return row;
        };
        const icons = {Home: 'user-home', Desktop: 'user-desktop', Documents: 'folder-documents', Downloads: 'folder-download',
            Music: 'folder-music', Pictures: 'folder-pictures', Videos: 'folder-videos'};
        for (const [label, path] of commonFolders())
            add(icons[label] ?? 'folder', label, () => launcher.open(Gio.File.new_for_path(path)));
        add('preferences-system', 'Settings', () => openApp('org.gnome.Settings.desktop'));
        side.add_child(new St.Widget({y_expand: true}));
        side.add_child(new St.Widget({style_class: 'dockster-start-line', x_expand: true}));
        const syncs = powerActions().map(({label, icon, allowed, run}) => {
            const row = add(icon, label, () => {
                Main.overview.hide();
                run();
            });
            return () => (row.visible = allowed());
        });
        const sync = () => syncs.forEach(s => s());
        followPower(side, sync);
        sync();
        return scrolling(side, {style_class: 'dockster-start-pane'});
    }

    _addUser(side) {
        const {settings} = this.dock;
        const user = AccountsService.UserManager.get_default().get_user(GLib.get_user_name());
        const [picture, name] = ['start-menu-picture', 'start-menu-name'].map(key => settings.get_boolean(key));
        if (!picture && !name)
            return;
        const box = column('dockster-start-user');
        const button = new St.Button({child: box, style_class: 'dockster-start-row', can_focus: true, x_expand: true,
            accessible_name: 'Your account'});
        button.connect('clicked', () => {
            this.close();
            Gio.Subprocess.new(['gnome-control-center', 'system', 'users'], Gio.SubprocessFlags.NONE);
        });
        const avatar = picture ? new Avatar(user, {iconSize: PICTURE}) : null;
        const label = name ? new St.Label({style_class: 'dockster-start-name', x_align: Clutter.ActorAlign.CENTER}) : null;
        if (avatar) {
            avatar.x_align = Clutter.ActorAlign.CENTER;
            box.add_child(avatar);
        }
        if (label) {
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            box.add_child(label);
        }
        const sync = () => {
            avatar?.update();
            if (label)
                label.text = [user.is_loaded && user.get_real_name(), GLib.get_real_name(), GLib.get_user_name()].find(n => n && n !== 'Unknown');
        };
        user.connectObject('notify::is-loaded', sync, 'changed', sync, box);
        sync();
        side.add_child(button);
    }

    destroy() {
        this._appMenu?.destroy();
        super.destroy();
    }
}

export const StartMenu = GObject.registerClass(
class StartMenu extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.newApps = new NewApps(this.settings);
        this.refresh();
    }

    get labelText() {
        return 'Start Menu';
    }

    /** The icon the user chose, or the image Show Apps has, or GNOME's own. */
    makePicture(size) {
        const file = this.dock.showApps.customImage;
        const gicon = startIcon(this.settings) ?? (file ? new Gio.FileIcon({file}) : null);
        const icon = new St.Icon(gicon ? {gicon, icon_size: size}
            : {icon_name: 'start-here-symbolic', icon_size: Math.round(size * 0.8)});
        icon.set_size(size * scaleFactor(), size * scaleFactor());
        return icon;
    }

    get bubble() {
        return this._bubble ?? null;
    }

    activate() {
        this._bubble ??= new StartBubble(this);
        this._bubble.toggle();
    }

    addMenuItems(menu) {
        powerActions().filter(({allowed}) => allowed()).forEach(({label, run}, i) => {
            if (i === 2)
                menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
            menu.addAction(label, () => {
                Main.overview.hide();
                run();
            });
        });
    }

    stop() {
        this.newApps?.stop();
        this.newApps = null;
    }

    destroy() {
        this._bubble?.destroy();
        this._bubble = null;
        super.destroy();
    }
});
