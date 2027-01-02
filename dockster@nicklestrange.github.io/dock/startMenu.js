// SPDX-License-Identifier: GPL-2.0-or-later
//
// The start menu: all apps by name, by category or by what is typed, which finds files too (fileSearch.js); the user's
// picture and name; the user's folders; and lock, log out, suspend, restart and shut down. Apps installed since
// Dockster was are marked until they have been opened. An app can be dragged from it to the dock, and right-clicked for
// its menu.
//
// It is as large as the user made it (resizeGrips.js; the start-menu-size setting). Wide, the apps go in several
// columns.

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
import {_} from '../shared/language.js';
import {startIcon} from '../shared/startIcons.js';
import {appPicture} from './appPictures.js';
import {activateApp, openNewWindow} from './apps.js';
import {column, scrolling} from './controls.js';
import {commonFolders} from './folders.js';
import {launcher} from './launcher.js';
import {LookPicture} from './lookPicture.js';
import {AppMenu} from './menu.js';
import {ownPicture} from './ownPictures.js';
import {besidePointer, DockBubble} from './popup.js';
import {followPower, powerActions} from './power.js';
import {ResizeGrips} from './resizeGrips.js';
import {FoundFiles} from './startMenuFiles.js';
import {moveFocus} from './startMenuKeys.js';
import {Row} from './startMenuRow.js';
import {Entry} from './superEntry.js';
import {scaleFactor, toggleStyleClass} from './util.js';
import {DockWidget, openApp} from './widget.js';

const [APP_ICON, LARGE_APP_ICON] = [32, 44];
const [ROW_EXTRA, SEARCH_ROOM] = [16, 60]; // px of a row beside its icon; above the apps
const [PICTURE, LARGE_PICTURE] = [72, 104];
const TALL = 760; // from this height, the larger picture
const HEIGHT = 560;
const GAP = 8; // between the panes, as in the stylesheet
// how wide the panes beside the apps are: at least, at most, of the whole
const [SIDE, SIDE_MOST, SIDE_PART] = [190, 260, 0.2];
const APPS = 330, APPS_LEAST = 240; // the apps' pane
const COLUMN = 250; // the least width of a column of apps
const LEAST_HEIGHT = 320;
const COLUMN_GAP = 6;
const [ALL, NEW] = ['all', 'new'];
const SIZE_KEY = 'start-menu-size';
// the settings that say what is in it
const CONTENTS = /^(app-icons|start-known-apps|start-menu-(picture|name|categories|files|hidden-categories|new))$/;

const collator = new Intl.Collator(undefined, {sensitivity: 'base', numeric: true});

/** All apps that show, by name. */
function installedApps() {
    const system = Shell.AppSystem.get_default();
    return system.get_installed().filter(info => info.should_show())
        .map(info => system.lookup_app(info.get_id())).filter(Boolean)
        .sort((a, b) => collator.compare(a.get_name(), b.get_name()));
}

/**
 * Those installed since the start menu was first there, and not opened yet: the `start-known-apps` setting has the
 * rest.
 */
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

const AppRow = GObject.registerClass(
class AppRow extends Row {
    constructor(bubble, app) {
        super(bubble.dock.docks, appPicture(bubble.dock.settings, app, bubble.appIconSize), app.get_name());
        this._delegate = this; // drag source
        this.app = app;
        this.dock = bubble.dock;
        if (bubble.newApps.has(app.get_id()))
            this.box.add_child(new St.Label({
                text: _('New'),
                style_class: 'dockster-start-new',
                y_align: Clutter.ActorAlign.CENTER,
            }));
        this.connect('clicked', (_b, button) => {
            if (button === Clutter.BUTTON_SECONDARY)
                bubble.openAppMenu(this);
            else
                bubble.launch(app, button === Clutter.BUTTON_MIDDLE);
        });
        this.connect('popup-menu', () => bubble.openAppMenu(this));
        this.dock.iconDrops.makeDraggable(this, () => bubble.close());
    }

    setIconSize(size) {
        const picture = this.box.get_first_child();
        if (picture instanceof St.Icon) {
            picture.icon_size = size; // (the old picture stays until the new one is there)
            picture.set_size(size * scaleFactor(), size * scaleFactor());
        } else {
            this.box.replace_child(picture, appPicture(this.dock.settings, this.app, size));
        }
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
        this._rows = new Map(); // app -> AppRow, as they are needed
        this._built = null; // what it was made for; null: it has to be made again
        const outdated = () => (this._built = null);
        this._contentsId = this.dock.settings.connect('changed', (_s, key) => CONTENTS.test(key) && outdated());
        this._appsId = Shell.AppSystem.get_default().connect('installed-changed', outdated);
        // or it gets no events first
        this._row = new St.BoxLayout({style_class: 'dockster-start-panes', reactive: true});
        this._over = new St.Widget({layout_manager: new Clutter.BinLayout()});
        this._over.add_child(this._row);
        this.box.add_child(this._over);
        this._grips = new ResizeGrips(this, this._over, {
            resize: (...size) => this._setSize(size.map(v => v / scaleFactor())),
            done: () => this.dock.settings.set_value(SIZE_KEY, new GLib.Variant('(ii)', this._size)),
            reset: () => {
                this.dock.settings.reset(SIZE_KEY);
                this._setSize(this._savedSize);
            },
        });
        this._row.connect('captured-event', (_a, event) => moveFocus(this, event));
    }

    get motionKind() {
        return 'start-menu';
    }

    open(animate) {
        if (!this.isOpen)
            this._getReady();
        super.open(animate);
        if (this.isOpen)
            this._search.grab_key_focus();
    }

    /** The pointer comes to its button: what takes long is done before the click. */
    foresee() {
        if (!this.isOpen && !this.actor.visible)
            this._getReady();
    }

    /** As it is when it opens. It is only made again if something in it has changed: that would hold up the opening. */
    _getReady() {
        const madeFor = [scaleFactor(), ...commonFolders().flat()].join();
        if (this._built !== madeFor) {
            this._build();
            this._built = madeFor;
            return;
        }
        this._appMenu?.destroy();
        this._appMenu = null;
        this._grips.sync(this.dock.position);
        this._setSize(this._savedSize);
        this._choose(ALL);
    }

    _build() {
        const {settings} = this.dock;
        const hidden = settings.get_strv('start-menu-hidden-categories');
        this._categorised = settings.get_boolean('start-menu-categories');
        this._apps = installedApps()
            .map(app => ({app, categories: categoriesOf(app.get_app_info()?.get_categories())}));
        if (this._categorised) // apps that are only in categories the user doesn't want aren't there, but can be found
            this._listed = this._apps.filter(({categories}) => categories.some(c => !hidden.includes(c || 'Other')));
        else
            this._listed = this._apps;

        this._categoryRows = null;
        this._appMenu?.destroy(); // it hangs from a row
        this._appMenu = null;
        this._row.destroy_all_children();
        this._forgetRows();
        this._category = ALL;
        if (this._categorised)
            this._row.add_child(this._makeCategories(hidden));
        this._row.add_child(this._makeList());
        this._row.add_child(this._makeSide());
        this._across = 0; // columns of apps
        this._grips.sync(this.dock.position);
        this._setSize(this._savedSize);
        this._fill();
    }

    // ---- Its size, in px of CSS ----

    get grips() {
        return this._grips;
    }

    get appIconSize() {
        return this._appIcon;
    }

    /** How many panes there are beside the apps. */
    get _sides() {
        return this._row.get_n_children() - 1;
    }

    /** As the user made it, or the usual. */
    get _savedSize() {
        const [width, height] = this.dock.settings.get_value(SIZE_KEY).deepUnpack();
        return [width || APPS + this._sides * (SIDE + GAP), height || HEIGHT];
    }

    /** As near to this as there is room for. What is in it uses all of it. */
    _setSize([width, height]) {
        const least = [APPS_LEAST + this._sides * (SIDE + GAP), LEAST_HEIGHT];
        const scale = scaleFactor();
        const size = [width, height].map((v, i) => Math.round(Math.min(Math.max(v, least[i]), this.room[i])));
        if (size.join() === this._size?.join() && this._across)
            return;
        this._size = size;
        this._row.set_size(size[0] * scale, size[1] * scale);
        const side = Math.round(Math.min(SIDE_MOST,
            Math.max(SIDE, size[0] * SIDE_PART))), apps = size[0] - this._sides * (side + GAP);
        for (const pane of this._row.get_children())
            pane.set_style(`width: ${pane === this._appsPane ? apps : side}px;`);
        this._sizePicture?.(size[1] >= TALL ? LARGE_PICTURE : PICTURE);
        const across = Math.max(1, Math.floor(apps / COLUMN));
        const known = this._appIcon;
        const tall = Math.ceil(this._apps.length / across) * (LARGE_APP_ICON + ROW_EXTRA) + SEARCH_ROOM;
        this._appIcon = size[1] >= tall ? LARGE_APP_ICON : APP_ICON; // (the larger if all apps fit like that)
        this._columnWidth = Math.floor((apps - (across - 1) * COLUMN_GAP) / across) * scale;
        if (known !== this._appIcon)
            this._rows.forEach(row => row.setIconSize(this._appIcon));
        if (across !== this._across) {
            this._across = across;
            this._arrange(this._list.get_children());
        } else {
            this._list.get_children().forEach(row => row.set_width(row.app ? this._columnWidth : -1));
        }
    }

    /** The apps, in rows from the left. */
    _arrange(rows) {
        this._list.remove_all_children();
        rows.forEach((row, i) => {
            row.set_width(row.app ? this._columnWidth : -1);
            this._list.layout_manager.attach(row, i % this._across, Math.floor(i / this._across), 1, 1);
        });
    }

    // ---- Categories ----

    _makeCategories(hidden) {
        const box = column('dockster-start-categories');
        this._categoryRows = new Map();
        const add = (key, name, icon) => {
            const row = new Row(this.dock.docks, icon, name);
            row.connect('clicked', () => this._choose(key));
            this._categoryRows.set(key, row);
            box.add_child(row);
        };
        add(ALL, _('All Apps'), 'view-app-grid');
        if (this._listed.some(({app}) => this.newApps.has(app.get_id())))
            add(NEW, _('New'), 'starred');
        for (const [id, name, icon] of CATEGORIES) {
            if (!hidden.includes(id || 'Other') && this._apps.some(({categories}) => categories.includes(id)))
                add(id, _(name), icon);
        }
        return scrolling(box, {style_class: 'dockster-start-pane'});
    }

    /**
     * The three panes, for the keyboard: [{rows, scroll}], which one has the apps, and how many are beside each other.
     */
    get columns() {
        const rows = (...boxes) => boxes.flatMap(box => box.get_children())
            .filter(child => child.visible && child.can_focus);
        const lists = this._row.get_children().map(pane => pane instanceof St.ScrollView ? pane : this._scroll);
        return lists.map(scroll => ({
            scroll,
            rows: scroll === this._scroll ? rows(this._list, this._files) : rows(scroll.child),
            apps: scroll === this._scroll,
            across: scroll === this._scroll ? this._across : 1,
        }));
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
        this._findsFiles = this.dock.settings.get_boolean('start-menu-files');
        this._search = new St.Entry({
            hint_text: this._findsFiles ? _('Search apps and files') : _('Search apps'),
            primary_icon: new St.Icon({icon_name: 'edit-find-symbolic', icon_size: 16}),
            style_class: 'dockster-start-search',
            can_focus: true,
            x_expand: true,
        });
        this._search.clutter_text.connect('text-changed', () => this._fill());
        this._search.clutter_text.connect('activate', () => {
            const [first] = this._list.get_children();
            if (first?.app)
                this.launch(first.app);
            else
                this._files.rows[0]?.open();
        });
        const grid = new Clutter.GridLayout({
            column_homogeneous: true,
            column_spacing: COLUMN_GAP * scaleFactor(),
            row_spacing: 2 * scaleFactor(),
        });
        this._list = new St.Widget({
            style_class: 'dockster-start-list',
            layout_manager: grid,
            x_align: Clutter.ActorAlign.START,
        });
        const scrolled = column(''); // (a grid can't scroll by itself)
        scrolled.add_child(this._list);
        this._files = new FoundFiles(this);
        this._files.connect('found', () => {
            if (!this._list.get_first_child()?.app)
                this._list.destroy_all_children(); // “No apps found”
        });
        scrolled.add_child(this._files);
        this._scroll = scrolling(scrolled);
        pane.add_child(this._search);
        pane.add_child(this._scroll);
        this._appsPane = pane;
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
        const before = this._list.get_children(), rows = this._found().map(app => this._rowFor(app));
        before.filter(child => !child.app).forEach(note => note.destroy());
        if (!rows.length)
            rows.push(new St.Label({text: _('No apps found'), style_class: 'dockster-stack-note'}));
        if (rows.length !== before.length || rows.some((row, i) => row !== before[i]))
            this._arrange(rows);
        this._scroll.vadjustment.value = 0;
        for (const [key, row] of this._categoryRows ?? [])
            toggleStyleClass(row, 'dockster-start-chosen', key === this._category && !this._search.text);
        this._files.find(this._findsFiles ? this._search.text.trim() : '');
    }

    _rowFor(app) {
        if (!this._rows.has(app)) {
            const row = new AppRow(this, app);
            row.connect('destroy', () => this._rows.delete(app));
            this._rows.set(app, row);
        }
        return this._rows.get(app);
    }

    /** Also those that don't show now. */
    _forgetRows() {
        this._rows.forEach(row => row.destroy());
        this._rows.clear();
    }

    close(animate) {
        this._files?.forget();
        this._grips.stop();
        this._appMenu?.close();
        super.close(animate);
    }

    launch(app, newWindow = false) {
        this.close();
        this.newApps.opened(app.get_id());
        if (newWindow)
            openNewWindow(this.dock, app);
        else if (this.dock.windowsFor(app).length)
            Main.activateWindow(this.dock.windowsFor(app)[0]);
        else
            activateApp(this.dock, app);
    }

    /**
     * The app's menu, right where it was asked for: this one stays, unless something is done that opens or closes a
     * window.
     */
    openAppMenu(row) {
        this._appMenu?.destroy();
        this._appMenu = new AppMenu({app: row.app, dock: this.dock, windows: row.windows}, row,
            {within: this.actor, at: besidePointer(row), chosen: () => this.close()});
        this._appMenu.connect('open-state-changed', (_m, open) => toggleStyleClass(row, 'dockster-start-chosen', open));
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
            const row = new Row(this.dock.docks, icon, label);
            row.connect('clicked', () => {
                this.close();
                action();
            });
            side.add_child(row);
            return row;
        };
        const icons = {
            Home: 'user-home',
            Desktop: 'user-desktop',
            Documents: 'folder-documents',
            Downloads: 'folder-download',
            Music: 'folder-music',
            Pictures: 'folder-pictures',
            Videos: 'folder-videos',
        };
        for (const [label, path] of commonFolders())
            add(icons[label] ?? 'folder', label, () => launcher.open(Gio.File.new_for_path(path)));
        add('preferences-system', _('Settings'), () => openApp('org.gnome.Settings.desktop'));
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
        this._sizePicture = null;
        const user = AccountsService.UserManager.get_default().get_user(GLib.get_user_name());
        const [picture, name] = ['start-menu-picture', 'start-menu-name'].map(key => settings.get_boolean(key));
        if (!picture && !name)
            return;
        const box = column('dockster-start-user');
        const button = new Entry(this.dock.docks, box, {accessible_name: _('Your account')});
        button.connect('clicked', () => {
            this.close();
            Gio.Subprocess.new(['gnome-control-center', 'system', 'users'], Gio.SubprocessFlags.NONE);
        });
        const avatar = picture ? new St.Bin() : null;
        const label = name
            ? new St.Label({style_class: 'dockster-start-name', x_align: Clutter.ActorAlign.CENTER})
            : null;
        if (avatar) {
            avatar.x_align = Clutter.ActorAlign.CENTER;
            box.add_child(avatar);
            let shown = 0;
            this._sizePicture = size => {
                if (size !== shown)
                    avatar.child = new Avatar(user, {iconSize: size});
                shown = size;
            };
            this._sizePicture(PICTURE);
        }
        if (label) {
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            box.add_child(label);
        }
        const sync = () => {
            avatar?.child.update();
            if (label)
                label.text = [user.is_loaded && user.get_real_name(), GLib.get_real_name(),
                    GLib.get_user_name()].find(n => n && n !== 'Unknown');
        };
        user.connectObject('notify::is-loaded', sync, 'changed', sync, box);
        sync();
        side.add_child(button);
    }

    destroy() {
        this.dock.settings.disconnect(this._contentsId);
        Shell.AppSystem.get_default().disconnect(this._appsId);
        this._appMenu?.destroy();
        this._forgetRows();
        super.destroy();
    }
}

export const StartMenu = GObject.registerClass(
class StartMenu extends DockWidget {
    constructor(dock, key) {
        super(dock, key);
        this.newApps = new NewApps(this.settings);
        this.connect('notify::hover', () => this.hover && this.foresee());
        this.refresh();
    }

    get labelText() {
        return _('Start Menu');
    }

    get lookKeys() {
        return {dock: 'start-menu-look', desktop: 'desktop-card-look'};
    }

    get cardText() {
        return {name: _('Start Menu'), detail: _('All your apps')};
    }

    makeFace(size) {
        const {look: {looks, name, clock}, ink} = this, look = looks.get(name);
        const picture = new LookPicture(size, look, {
            ink,
            clock,
            icons: [{place: look.icon, make: px => this._makeIcon(px)}],
        });
        if (look.colour)
            picture.style = `color: ${look.colour};`;
        return picture;
    }

    /** The icon the user chose, or the image Show Apps has; null: neither */
    get logo() {
        return startIcon(this.settings, ownPicture) ?? this.dock.showApps.customPicture ?? null;
    }

    /** That, or GNOME's own. */
    _makeIcon(size) {
        const gicon = this.logo;
        const icon = new St.Icon(gicon ? {gicon, icon_size: size}
            : {icon_name: 'start-here-symbolic', icon_size: Math.round(size * 0.8)});
        icon.set_size(size * scaleFactor(), size * scaleFactor());
        return icon;
    }

    get bubble() {
        return this._bubble ?? null;
    }

    foresee() {
        this._ready.foresee();
    }

    get _ready() {
        this._bubble ??= new StartBubble(this);
        return this._bubble;
    }

    activate() {
        this._ready.toggle();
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
