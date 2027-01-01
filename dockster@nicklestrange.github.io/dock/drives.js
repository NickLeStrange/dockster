// SPDX-License-Identifier: GPL-2.0-or-later
//
// USB sticks and other drives, on the dock for as long as they are connected. One works as a folder there does
// (folders.js): a click shows what is on it, and files can be dropped on it. Its menu has Eject.

import Gio from 'gi://Gio';
import GObject from 'gi://GObject';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {ShellMountOperation} from 'resource:///org/gnome/shell/ui/shellMountOperation.js';

import {_} from '../shared/language.js';
import {driveKey} from '../shared/layout.js';
import {DockFolderIcon} from './folders.js';
import {launcher} from './launcher.js';
import {addPlaces} from './places.js';
import {DockPopup} from './popup.js';

Gio._promisify(Gio.Mount.prototype, 'eject_with_operation');
Gio._promisify(Gio.Mount.prototype, 'unmount_with_operation');

const uriOf = mount => mount.get_default_location().get_uri();

function isRemovable(mount) {
    const drive = mount.get_drive();
    return mount.can_eject() || Boolean(drive?.is_removable() || drive?.is_media_removable());
}

/** The drives there are. */
export class Drives {
    /** changed(): one came or went, or the settings want others */
    constructor(settings, changed) {
        this._settings = settings;
        this._monitor = Gio.VolumeMonitor.get();
        this._monitor.connectObject('mount-added', changed, 'mount-removed', changed, 'mount-changed', changed, this);
    }

    /** Those the settings want on the dock: uri -> Gio.Mount */
    get mounts() {
        const which = this._settings.get_string('show-drives');
        if (which === 'none')
            return new Map();
        const mounts = this._monitor.get_mounts()
            .filter(mount => !mount.is_shadowed() && (which === 'all' || isRemovable(mount)));
        return new Map(mounts.map(mount => [uriOf(mount), mount]));
    }

    stop() {
        this._monitor.disconnectObject(this);
    }
}

/** Takes a drive out of use, so that it can be unplugged. GNOME asks what to do if something still uses it. */
async function eject(mount) {
    const name = mount.get_name();
    const operation = new ShellMountOperation(mount);
    const {NONE} = Gio.MountUnmountFlags;
    try {
        if (mount.can_eject())
            await mount.eject_with_operation(NONE, operation.mountOp, null);
        else
            await mount.unmount_with_operation(NONE, operation.mountOp, null);
        Main.notify(_('{name} can be unplugged now', {name}), '');
    } catch (e) {
        if (!e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.FAILED_HANDLED)) // (GNOME has said so already)
            Main.notifyError(_('Couldn’t eject {name}', {name}), e.message);
    } finally {
        operation.close();
    }
}

export const DriveIcon = GObject.registerClass(
class DriveIcon extends DockFolderIcon {
    constructor(dock, mount) {
        super(dock, uriOf(mount));
        this.mount = mount;
        this.showAs(mount.get_name(), mount.get_icon());
    }

    get placeKey() {
        return driveKey(this.uri);
    }

    _hideAll() {
        this.dock.settings.set_string('show-drives', 'none');
        Main.notify(_('Drives are off your dock'),
            _('To bring them back, open Dockster’s settings and go to Menus and folders, then “USB sticks and drives”.'));
    }

    /** What its folder is called doesn't matter. */
    async look() {}

    makeMenu() {
        const menu = new DockPopup(this.dock, this.menuSource);
        menu.addAction(_('Open in Files'), () => launcher.open(this.file));
        if (this.mount.can_eject() || this.mount.can_unmount())
            menu.addAction(_('Eject'), () => eject(this.mount));
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        addPlaces(menu, this.dock, this.placeKey);
        if (!this.dock.settings.get_boolean('locked'))
            menu.addAction(_('Don’t Show Drives'), () => this._hideAll());
        menu.addAction(_('Dockster Settings…'), () => this.dock.openSettings('menus'));
        return menu;
    }
});
