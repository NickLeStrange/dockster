// SPDX-License-Identifier: GPL-2.0-or-later
//
// App folders on the dock: several pinned apps under one icon, which shows the first four of them. Made by dragging an
// app onto another (dragPreview.js); which apps are together is in pinned.js. Click one and its apps fan out above it
// (stack.js): click an app to use it, right-click it for its menu, drag it onto the dock to take it out. The folder's
// name is at the top; type there to change it. Resting the pointer on the folder shows its apps' windows (previews.js).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {activateApp, openNewWindow} from './appIcon.js';
import {ALL_BUTTONS, PRIMARY_AND_SECONDARY} from './buttons.js';
import {IconImage, zoomIcon} from './iconImage.js';
import {IconFrame} from './indicators.js';
import {AppMenu} from './menu.js';
import {combine} from './progress.js';
import {ITEM_ICON, Stack, itemLabel} from './stack.js';

/** The folder's picture: a rounded tile with its first four apps. */
function tile(apps, size) {
    const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
    const picture = new St.Widget({
        style_class: 'dockster-group-tile',
        style: `border-radius: ${Math.round(size * 0.22)}px;`,
        width: size * scale,
        height: size * scale,
    });
    const small = Math.round(size * 0.36), gap = (size - 2 * small) / 3;
    apps.slice(0, 4).forEach((app, i) => {
        const icon = app.create_icon_texture(small);
        icon.set_position(Math.round((gap + i % 2 * (small + gap)) * scale),
            Math.round((gap + Math.floor(i / 2) * (small + gap)) * scale));
        picture.add_child(icon);
    });
    return picture;
}

export const AppGroupIcon = GObject.registerClass(
class AppGroupIcon extends St.Button {
    /** entry: from pinned.js; apps: those of its apps that are installed (Shell.App) */
    _init(dock, entry, apps) {
        super._init({
            style_class: 'dockster-item dockster-group',
            reactive: true,
            can_focus: true,
            track_hover: true,
            button_mask: PRIMARY_AND_SECONDARY,
        });
        this._delegate = this; // DND source
        this.dock = dock;
        this.key = entry.key;
        this.apps = [];
        this._icon = new IconImage(size => tile(this.apps, size));
        this._layout = new IconFrame(dock, this._icon);
        this.set_child(this._layout);
        this.update(entry, apps);

        this.connect('clicked', (_b, button) => {
            this.dock.previews.close();
            if (button === Clutter.BUTTON_SECONDARY)
                this.openMenu();
            else
                this.toggleStack();
        });
        this.connect('popup-menu', () => this.openMenu());
        this.connect('notify::hover', () => this.dock.previews.hoverChanged(this));
        dock.makeDraggable(this);
    }

    /** The folder may have another name or other apps now. */
    update({group}, apps) {
        this.group = group;
        this.labelText = this.accessible_name = group.name;
        if (apps.length === this.apps.length && apps.every((app, i) => app === this.apps[i]))
            return;
        for (const app of this.apps)
            app.disconnectObject(this);
        this.apps = apps;
        for (const app of apps)
            app.connectObject('windows-changed', () => this.sync(), 'notify::busy', () => this.dock.progress.queueChanged(), this);
        this.setIconSize(this.dock.iconSize);
        this.sync();
        if (this._stack?.isOpen)
            this._stack.load();
    }

    getDragActor() {
        return tile(this.apps, this.dock.iconSize);
    }

    getDragActorSource() {
        return this._icon;
    }

    setIconSize(size) {
        this._icon.setSize(size, this.dock.iconZoomMax);
    }

    setZoomPivot(x, y) {
        this.set_pivot_point(x, y);
        this._layout.marks.set_pivot_point(x, y);
    }

    setZoom(scale) {
        zoomIcon(this, this._icon, this._layout.marks, scale);
    }

    /** Marks: for the windows of all its apps. */
    sync() {
        this._layout.show(this.apps.flatMap(app => this.dock.windowsFor(app).map(window => ({app, window}))));
        // The tasks of all of them, in the colour of the first that says how far it is, or is busy.
        const states = this.apps.map(app => this.dock.progressOf(app));
        const working = this.apps[states.findIndex(s => typeof s === 'number')] ?? this.apps[states.indexOf('busy')] ?? this.apps[0];
        this._layout.showProgress(combine(states), this.dock.indicatorColour(working));
        for (const item of this._stack?.items ?? [])
            item.sync();
    }

    // The menus hang from what is in the button, not from the button: GNOME opens the menu of any button the pointer
    // comes past while another is open, and this one has several.
    toggleStack({naming = false} = {}) {
        if (!this._stack) {
            this._stack = new AppGroupStack(this, this._layout);
            this._stack.connect('open-state-changed', () => this.dock.autohide.queueCheck());
            this.dock.menuManager.addMenu(this._stack);
        }
        if (this._stack.isOpen && !naming) {
            this._stack.close();
            return this._stack;
        }
        this._stack.open();
        if (naming)
            this._stack.editName();
        return this._stack;
    }

    get stack() {
        return this._stack ?? null;
    }

    openMenu() {
        if (!this._menu) {
            this._menu = new PopupMenu.PopupMenu(this._layout, 0.5, this.dock.side);
            this._menu.actor.add_style_class_name('app-menu');
            Main.uiGroup.add_child(this._menu.actor);
            this._menu.actor.hide();
            this._menu.addAction('Rename…', () => this.toggleStack({naming: true}));
            this._menu.addAction('Separate the Apps', () => this.dock.separateGroup(this.key));
            this._menu.connect('open-state-changed', () => this.dock.autohide.queueCheck());
            this.dock.menuManager.addMenu(this._menu);
        }
        this._menu.open();
        return this._menu;
    }

    /** The menu of one of its apps, in place of the stack. */
    openAppMenu(item) {
        this._appMenu?.destroy();
        this._appMenu = new AppMenu(item, this._layout);
        this._appMenu.connect('open-state-changed', () => this.dock.autohide.queueCheck());
        this.dock.menuManager.addMenu(this._appMenu);
        this._appMenu.rebuild();
        this._appMenu.open();
        return this._appMenu;
    }

    destroy() {
        for (const app of this.apps)
            app.disconnectObject(this);
        for (const menu of [this._stack, this._menu, this._appMenu])
            menu?.destroy();
        this._stack = this._menu = this._appMenu = null;
        super.destroy();
    }
});

/** One app in the stack. */
const AppGroupItem = GObject.registerClass(
class AppGroupItem extends St.Button {
    _init(groupIcon, app) {
        super._init({
            style_class: 'dockster-stack-item',
            can_focus: true,
            button_mask: ALL_BUTTONS,
            accessible_name: app.get_name(),
        });
        this._delegate = this; // DND source
        this.dock = groupIcon.dock;
        this.app = app;
        const box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
        this._icon = app.create_icon_texture(ITEM_ICON);
        this._frame = new IconFrame(this.dock, this._icon, {size: () => ITEM_ICON, side: 'bottom'});
        box.add_child(this._frame);
        box.add_child(itemLabel(app.get_name()));
        this.set_child(box);
        this.sync();
        this.connect('clicked', (_b, button) => {
            if (button === Clutter.BUTTON_SECONDARY) {
                groupIcon.openAppMenu(this);
                return;
            }
            groupIcon.stack.close();
            if (button === Clutter.BUTTON_MIDDLE)
                this.openNewWindow();
            else
                activateApp(this.dock, app);
        });
        this.connect('popup-menu', () => groupIcon.openAppMenu(this));
        this.dock.makeDraggable(this, () => groupIcon.stack?.close());
    }

    get windows() {
        return this.dock.windowsFor(this.app);
    }

    openNewWindow() {
        openNewWindow(this.app);
    }

    sync() {
        this._frame.show(this.windows.map(window => ({app: this.app, window})));
        this._frame.showProgress(this.dock.progressOf(this.app), this.dock.indicatorColour(this.app));
    }

    getDragActor() {
        return this.app.create_icon_texture(this.dock.iconSize);
    }

    getDragActorSource() {
        return this._icon;
    }
});

/** The folder's apps, fanned out, under its name. */
class AppGroupStack extends Stack {
    constructor(icon, source) {
        super(icon.dock, source);
        this._icon = icon;
        this.name = new St.Entry({
            style_class: 'dockster-stack-name',
            can_focus: true,
            x_expand: true,
            hint_text: 'Folder name',
            secondary_icon: new St.Icon({icon_name: 'document-edit-symbolic', style_class: 'dockster-stack-edit'}),
        });
        this.name.connect('secondary-icon-clicked', () => this.editName());
        this.name.clutter_text.connect('activate', () => this.close());
        this.name.clutter_text.connect('key-focus-out', () => this._saveName());
        this.header.add_child(this.name);
    }

    load() {
        this.name.text = this._icon.group.name;
        this.fill(this._icon.apps.map(app => new AppGroupItem(this._icon, app)));
    }

    open(animate) {
        const opening = !this.isOpen;
        super.open(animate);
        if (opening)
            this.load(); // (once it shows: its rows have no height before)
    }

    close(animate) {
        if (this.isOpen)
            this._saveName();
        super.close(animate);
    }

    /** Ready to type a new name. */
    editName() {
        this.name.grab_key_focus();
        this.name.clutter_text.set_selection(0, -1);
    }

    _saveName() {
        const name = this.name.text.trim();
        if (name && name !== this._icon.group.name)
            this._icon.dock.renameGroup(this._icon.key, name);
        else if (!name)
            this.name.text = this._icon.group.name;
    }
}
