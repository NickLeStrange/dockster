// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dragging icons on the dock: pinning apps from the app grid, putting pinned icons in another order, and putting apps
// together in folders. dragPreview.js shows where it will go. Files from other apps are another matter (fileDrops.js).

import GLib from 'gi://GLib';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {DragPreview} from './dragPreview.js';
import * as Pinned from './pinned.js';

const HOLD_MS = 200; // before a press becomes a drag on a touch screen

export class IconDrops {
    constructor(dock) {
        this._dock = dock;
        this._favourites = AppFavorites.getAppFavorites();
        this.preview = new DragPreview(dock);
        this.dragging = false;
        /** What takes drops, for GNOME: the dock, and its background where that reaches past it. */
        this.delegate = {
            // (both are at the same place, so x and y are the dock's either way)
            handleDragOver: (source, _actor, x, y) => this._dragOver(source, x, y),
            acceptDrop: (source, _actor, x, y) => this._drop(source, x, y),
        };
        this._monitor = {dragMotion: motion => this._onDragMotion(motion)};
        DND.addDragMonitor(this._monitor);
        Main.overview.connectObject( // drags from the app grid
            'item-drag-end', () => this._ended(),
            'item-drag-cancelled', () => this._ended(), this);
    }

    /** Lets an icon (on the dock, or in an app folder) be dragged. It is its own DND delegate, with its app or group. */
    makeDraggable(icon, begun = () => {}) {
        const draggable = DND.makeDraggable(icon, {timeoutThreshold: HOLD_MS});
        draggable.connect('drag-begin', () => {
            this._dock.previews.close();
            this.dragging = true;
            begun();
        });
        draggable.connect('drag-end', () => this._ended());
        draggable.connect('drag-cancelled', () => this._ended());
    }

    _takes(source) {
        return Boolean(source?.group || source?.app && !source.app.is_window_backed());
    }

    /** Whether dropping it would pin an app that isn't. */
    _wouldPin(source) {
        return Boolean(source.app) && !this._favourites.isFavorite(source.app.get_id());
    }

    /** Whether the app dragged can go together with what this icon is: an app, or an app folder. */
    canCombine(source, icon) {
        if (!source.app)
            return false; // a folder doesn't go into another
        return Boolean(icon.group || icon.app && !icon.app.is_window_backed() && icon.key !== source.app.get_id());
    }

    /** What dropping it between two icons does, where that isn't plain to see. */
    describePlacing(source) {
        if (this._wouldPin(source))
            return 'Pin to the dock';
        const folder = source.app && this._dock.groupWith(source.app.get_id());
        return folder ? `Take out of “${folder.group.name}”` : null;
    }

    describeCombining(source, icon) {
        const name = source.app.get_name();
        return icon.group ? `Put ${name} in “${icon.group.name}”` : `New folder with ${icon.app.get_name()} and ${name}`;
    }

    _onDragMotion({source, targetActor}) {
        if (this._takes(source) && !this.dragging) {
            this.dragging = true;
            this._dock.autohide.queueCheck();
        }
        if (!this._dock.contains(targetActor) && !this._dock.backdrop.contains(targetActor))
            this.preview.leave();
        return DND.DragMotionResult.CONTINUE;
    }

    _ended() {
        this.dragging = false;
        if (!this._dropId)
            this.preview.end();
        this._dock.autohide.queueCheck();
    }

    _dragOver(source, x, y) {
        if (!this._takes(source))
            return DND.DragMotionResult.NO_DROP;
        this.preview.motion(source, this._dock.vertical ? y : x);
        return this._wouldPin(source) ? DND.DragMotionResult.COPY_DROP : DND.DragMotionResult.MOVE_DROP;
    }

    _drop(source, x, y) {
        if (!this._takes(source))
            return false;
        this._dragOver(source, x, y); // it may have moved since
        const {target} = this.preview;
        const [group, app] = [source.group && source.key, source.app];
        // Later: changing what is pinned rebuilds the dock, which must not happen mid-drop.
        if (this._dropId)
            GLib.Source.remove(this._dropId);
        this._dropId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._dropId = 0;
            const made = target ? this._put(group, app, target) : null;
            this.preview.end({animate: false});
            this._dock.redisplay();
            if (made)
                this._nameFolder(this._dock.groupIcons.find(icon => icon.key === made));
            return GLib.SOURCE_REMOVE;
        });
        this._ended();
        return true;
    }

    /** What was dropped goes where the preview showed it. Returns the key of the folder made with it, if one was. */
    _put(group, app, {onto, before}) {
        const dock = this._dock, entries = dock.pinned;
        if (group) {
            dock.pinned = Pinned.placeGroup(entries, group, before);
            return null;
        }
        const id = app.get_id();
        if (!onto) {
            dock.pinned = Pinned.placeApp(entries, id, before);
            return null;
        }
        const other = dock.icons.find(icon => icon.key === onto)?.app;
        const made = {
            id: GLib.uuid_string_random(),
            name: Pinned.nameFor(...[app, other].map(a => a?.get_app_info()?.get_categories())),
        };
        dock.pinned = Pinned.combine(entries, id, onto, made);
        return other ? Pinned.groupKey(made.id) : null;
    }

    _nameFolder(icon) {
        this._dock.placement.update();
        icon.get_allocation_box(); // lays it out, so there is a place for the stack to point at
        icon.toggleStack({naming: true});
    }

    /** Stop, without touching the dock: GNOME may be destroying it. */
    stop() {
        DND.removeDragMonitor(this._monitor);
        Main.overview.disconnectObject(this);
        if (this._dropId) {
            GLib.Source.remove(this._dropId);
            this._dropId = 0;
        }
    }

    destroy() {
        this.preview.end({animate: false});
        this.stop();
    }
}
