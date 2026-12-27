// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dragging icons on the dock: pinning apps from the app grid, putting whatever is on the dock in another order, putting
// apps together in folders and widgets in the fly-out, and apps on the workspace switcher. dragPreview.js shows where
// it will go. What comes from other apps is another matter: files (fileDrops.js), and widgets from the settings
// (widgetDrops.js).

import GLib from 'gi://GLib';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';
import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {canFlyOut} from '../shared/layout.js';
import {putOn} from './contents.js';
import {makeDraggable} from './dragging.js';
import {DragPreview} from './dragPreview.js';
import * as Pinned from './pinned.js';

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
            'item-drag-end', () => this.ended(),
            'item-drag-cancelled', () => this.ended(), this);
    }

    /** Lets an icon (on the dock, or in an app folder) be dragged. */
    makeDraggable(icon, begun = () => {}) {
        makeDraggable(icon, () => {
            this._dock.previews.close();
            this._dock.hoverMotion?.stop();
            this.dragging = true;
            begun();
        });
    }

    _takes(source) {
        return !this._dock.settings.get_boolean('locked') && Boolean(source?.app || source?.placeKey);
    }

    /** Not an app that GNOME knows only by its window: that can't be pinned, so it can only go onto something. */
    canPlace(source) {
        return !source.app?.is_window_backed();
    }

    /** Whether dropping it would pin an app that isn't. */
    _wouldPin(source) {
        return Boolean(source.app) && this.canPlace(source) && !this._favourites.isFavorite(source.app.get_id());
    }

    /**
     * Whether what is dragged can go onto this icon: an app onto an app or an app folder, and what some take
     * themselves.
     */
    canCombine(source, icon) {
        if (icon.window || !icon.describeDrop)
            return false; // nothing goes onto a single window, or onto a line
        if (icon.describeDrop(source))
            return true;
        if (!source.app)
            return this._makesFlyOut(source, icon); // a folder doesn't go into another
        return this.canPlace(source) &&
            Boolean(icon.group || icon.app && !icon.app.is_window_backed() && icon.key !== source.app.get_id());
    }

    /** One widget onto another, while there is no arrow to drop them on. */
    _makesFlyOut({placeKey}, icon) {
        return !this._dock.flyOut.widgets.length && icon.placeKey !== placeKey &&
            [placeKey, icon.placeKey].every(key => key && canFlyOut(key));
    }

    /** What dropping it between two icons does, where that isn't plain to see. */
    describePlacing(source) {
        if (source.text)
            return source.text; // from another app (fileDrops.js)
        if (source.dock?.isDesktop || source.isNew)
            return _('Put it on the dock');
        if (source.dock === this._dock.flyOut.host)
            return _('Take it out of the fly-out');
        if (this._wouldPin(source))
            return _('Pin to the dock');
        const folder = source.app && this._dock.groupWith(source.app.get_id());
        return folder ? _('Take out of “{folder}”', {folder: folder.group.name}) : null;
    }

    describeCombining(source, icon) {
        const own = icon.describeDrop(source);
        if (own)
            return own;
        if (!source.app)
            return _('Keep both in a fly-out');
        const name = source.app.get_name();
        return icon.group
            ? _('Put {name} in “{folder}”', {name, folder: icon.group.name})
            : _('New folder with {first} and {second}',
                {first: icon.app.get_name(), second: name});
    }

    _onDragMotion({source, targetActor}) {
        if (this._takes(source) && !this.dragging) {
            this.dragging = true;
            this._dock.autohide.queueCheck();
        }
        if (!this._dock.contains(targetActor) && !this._dock.look.backdrop.contains(targetActor))
            this.preview.leave();
        return DND.DragMotionResult.CONTINUE;
    }

    ended() {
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
        const {target} = this.preview, {app} = source, key = source.placeKey ?? app.get_id();
        const {settings, docks: {desktop}} = this._dock;
        const fromDesktop = Boolean(source.dock?.isDesktop);
        // Later: changing what is pinned rebuilds the dock, which must not happen mid-drop.
        if (this._dropId)
            GLib.Source.remove(this._dropId);
        this._dropId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._dropId = 0;
            const goesOn = target && (!target.taker || target.taker === this._dock.flyOut);
            if (goesOn && (fromDesktop || source.isNew))
                putOn(settings, key, fromDesktop ? desktop.groupFor(key) : null);
            if (goesOn && fromDesktop)
                desktop.remove(key);
            const made = target && !target.taker ? this._put(key, app, target) : null;
            target?.taker?.takeDrop({app, key});
            this.preview.end({animate: false});
            this._dock.redisplay();
            if (made)
                this._nameFolder(this._dock.groupIcons.find(icon => icon.key === made));
            return GLib.SOURCE_REMOVE;
        });
        this.ended();
        return true;
    }

    /** What was dropped goes where the preview showed it. Returns the key of the folder made with it, if one was. */
    _put(key, app, {onto, before, area}) {
        const dock = this._dock;
        if (!onto) {
            dock.arrangement.place(key, before, area);
            return null;
        }
        if (!app) {
            dock.arrangement.makeFlyOut(onto, key);
            return null;
        }
        const other = dock.icons.find(icon => icon.key === onto)?.app;
        const made = {
            id: GLib.uuid_string_random(),
            name: Pinned.nameFor(...[app, other].map(a => a?.get_app_info()?.get_categories())),
        };
        dock.arrangement.pinned = Pinned.combine(dock.arrangement.pinned, app.get_id(), onto, made);
        if (!other)
            return null;
        const folder = Pinned.groupKey(made.id);
        const order = dock.settings.get_strv(dock.arrangement.orderKey);
        // it is where that app was
        dock.settings.set_strv(dock.arrangement.orderKey, order.map(k => k === onto ? folder : k));
        if (dock.isTaskbar)
            dock.arrangement.setArea(folder, dock.arrangement.areaOf(onto));
        return folder;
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
