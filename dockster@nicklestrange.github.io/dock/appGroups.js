// SPDX-License-Identifier: GPL-2.0-or-later
//
// App folders on the dock: several pinned apps under one icon, which shows the first four of them. Made by dragging an
// app onto another (dragPreview.js); which apps are together is in pinned.js. Click one and its apps fan out above it
// (stack.js): click an app to use it, right-click it for its menu, drag it onto the dock to take it out. The folder's
// name is at the top; type there to change it. Resting the pointer on the folder shows its apps' windows (previews.js).

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {appPicture} from './appPictures.js';
import {activateApp} from './apps.js';
import {ALL_BUTTONS} from './buttons.js';
import {specialClick} from './clicks.js';
import {IconFrame} from './indicators.js';
import {DockItem} from './item.js';
import {AppMenu} from './menu.js';
import {addPlaces, addRemoval} from './places.js';
import {DockPopup} from './popup.js';
import {combine} from './progress.js';
import {ITEM_ICON, Stack, itemLabel} from './stack.js';
import {scaleFactor} from './util.js';
import {AppWheel} from './wheel.js';

/** The folder's picture: a rounded tile with its first four apps. */
function tile(settings, apps, size) {
    const scale = scaleFactor();
    const picture = new St.Widget({
        style_class: 'dockster-group-tile',
        style: `border-radius: ${Math.round(size * 0.22)}px;`,
        width: size * scale,
        height: size * scale,
    });
    const small = Math.round(size * 0.36), gap = (size - 2 * small) / 3;
    apps.slice(0, 4).forEach((app, i) => {
        const icon = appPicture(settings, app, small);
        icon.set_position(Math.round((gap + i % 2 * (small + gap)) * scale),
            Math.round((gap + Math.floor(i / 2) * (small + gap)) * scale));
        picture.add_child(icon);
    });
    return picture;
}

export const AppGroupIcon = GObject.registerClass(
class AppGroupIcon extends DockItem {
    /** entry: from pinned.js; apps: those of its apps that are installed (Shell.App) */
    constructor(dock, entry, apps) {
        super(dock, {styleClass: 'dockster-group', draggable: Boolean(entry)});
        this.key = entry?.key ?? null;
        this.apps = [];
        this.update(entry ?? {}, apps);
    }

    get title() {
        return this.group.name;
    }

    get labelText() {
        return this.title;
    }

    makePicture(size) {
        return tile(this.dock.settings, this.apps, size);
    }

    /** The folder may have another name or other apps now. */
    update({group}, apps) {
        this.group = group;
        if (apps.length === this.apps.length && apps.every((app, i) => app === this.apps[i]))
            return;
        this._forgetApps();
        this.apps = apps;
        for (const app of apps) {
            app.connectObject(
                'windows-changed', () => this.sync(),
                'notify::busy', () => this.dock.progress.queueChanged(), this);
        }
        this.setIconSize(this.dock.iconSize);
        this.sync();
        if (this._stack?.isOpen)
            this._stack.load();
    }

    _forgetApps() {
        for (const app of this.apps)
            app.disconnectObject(this);
    }

    /** Marks: for the windows of all its apps. */
    sync() {
        this.setSpokenName(this.title, this.apps);
        this._frame.show(this.apps.flatMap(app => this.dock.windowsFor(app).map(window => ({app, window}))));
        // The tasks of all of them, in the colour of the first that says how far it is, or is busy.
        const states = this.apps.map(app => this.dock.progressOf(app));
        const working = this.apps[states.findIndex(s => typeof s === 'number')] ?? this.apps[states.indexOf('busy')] ??
            this.apps[0];
        this._frame.showProgress(combine(states), this.dock.markColours(working));
        this._frame.showBadges(this.dock.docks.windowGroups.withMembers(this.apps), this.title);
        for (const item of this._stack?.items ?? [])
            item.sync();
    }

    makeStack() {
        return new AppGroupStack(this, this.menuSource);
    }

    /** Fans the apps out above the folder, or closes them again. naming: ready to type its name */
    toggleStack({naming = false} = {}) {
        this._stack ??= this.makeStack();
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

    activate() {
        this.toggleStack();
    }

    get menuSource() {
        return this._frame;
    }

    makeMenu() {
        const menu = new DockPopup(this.dock, this.menuSource);
        menu.addAction(_('Rename…'), () => this.toggleStack({naming: true}));
        if (!this.dock.settings.get_boolean('locked'))
            menu.addAction(_('Separate the Apps'), () => this.dock.separateGroup(this.key));
        addPlaces(menu, this.dock, this.placeKey);
        if (this.dock.isDesktop)
            addRemoval(menu, this);
        return menu;
    }

    /** The menu of one of its apps, in place of the stack. */
    openAppMenu(item) {
        this._appMenu?.destroy();
        this._appMenu = new AppMenu(item, this.menuSource);
        this._appMenu.open();
        return this._appMenu;
    }

    destroy() {
        this._forgetApps();
        this._stack?.destroy();
        this._appMenu?.destroy();
        this._stack = this._appMenu = null;
        super.destroy();
    }
});

/** One app in the stack. */
export const AppGroupItem = GObject.registerClass(
class AppGroupItem extends St.Button {
    constructor(groupIcon, app) {
        super({
            style_class: 'dockster-stack-item',
            can_focus: true,
            button_mask: ALL_BUTTONS,
            accessible_name: app.get_name(),
        });
        this._delegate = this; // DND source
        this.inFolder = Boolean(groupIcon.group);
        this.dock = groupIcon.dock;
        this.app = app;
        const box = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL});
        this._icon = appPicture(this.dock.settings, app, ITEM_ICON);
        this._frame = new IconFrame(this.dock, this._icon, {size: () => ITEM_ICON, zoom: () => 1, side: 'bottom'});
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
            if (!specialClick(this, button))
                activateApp(this.dock, app);
        });
        this.connect('popup-menu', () => groupIcon.openAppMenu(this));
        this._wheel = new AppWheel(this);
        this.dock.iconDrops.makeDraggable(this, () => groupIcon.stack?.close());
    }

    get windows() {
        return this.dock.windowsFor(this.app);
    }

    sync() {
        this._frame.show(this.windows.map(window => ({app: this.app, window})));
        this._frame.showProgress(this.dock.progressOf(this.app), this.dock.markColours(this.app));
        this._frame.showBadges(this.dock.docks.windowGroups.withMembers([this.app]), this.app.get_name());
    }

    getDragActor() {
        return appPicture(this.dock.settings, this.app, this.dock.iconSize);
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
            hint_text: _('Folder name'),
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
