// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dragging something off the dock: let go well away from it, it is removed or goes on the desktop (desktop.js), as the
// `drag-off` setting says or the user chooses. What is on the desktop already is moved about in the same way.
//
// During such a drag there is an invisible actor right above the windows, which takes what is dropped on none of the
// shell's own. Not in the overview: there GNOME has uses of its own for icons.

import GLib from 'gi://GLib';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as DND from 'resource:///org/gnome/shell/ui/dnd.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {canTakeOff, takeOff, undoable} from './contents.js';
import {DockPopup} from './popup.js';
import {_} from '../shared/language.js';
import {isDriveKey, isSeparatorKey, SHOW_DESKTOP} from '../shared/layout.js';
import {WIDGET_NAMES} from '../shared/widgetNames.js';

const LABEL_OFFSET = 24; // px from the pointer

export class DragOff {
    constructor(docks) {
        this._docks = docks;
        this._catcher = this._label = this._menu = null;
        this._laterId = 0;
        this._monitor = {dragMotion: ({targetActor}) => {
            if (targetActor !== this._catcher)
                this._say(null);
            return DND.DragMotionResult.CONTINUE;
        }};
    }

    /** For the tests. */
    get label() {
        return this._label;
    }

    get menu() {
        return this._menu;
    }

    /** A drag begins. */
    begin(source) {
        this.end();
        const thing = this._describe(source);
        if (!thing || Main.overview.visible)
            return;
        this._catcher = new St.Widget({width: global.stage.width, height: global.stage.height});
        this._catcher._delegate = {
            handleDragOver: (_source, _actor, x, y) => {
                const [text, what] = this._outcome(thing, x, y);
                this._say(text, x, y);
                return what ? DND.DragMotionResult.MOVE_DROP : DND.DragMotionResult.NO_DROP;
            },
            acceptDrop: (_source, actor, x, y) => this._drop(thing, actor, x, y),
        };
        Main.uiGroup.insert_child_above(this._catcher, global.window_group);
        DND.addDragMonitor(this._monitor);
    }

    end() {
        if (!this._catcher)
            return;
        DND.removeDragMonitor(this._monitor);
        this._say(null);
        this._catcher.destroy();
        this._catcher = null;
    }

    /**
     * What is dragged, or null if it can't leave: what comes from the start menu, apps GNOME only knows by a window,
     * and drives.
     */
    _describe(source) {
        const {app, dock} = source, key = source.placeKey ?? (source.inFolder ? app.get_id() : null);
        if (!key || app?.is_window_backed() || isDriveKey(key))
            return null;
        return {key, dock, name: app?.get_name() ?? (_(WIDGET_NAMES[source.key] ?? '') || source.labelText),
            shape: source.desktopShape,
            removable: canTakeOff(this._docks.settings, key)};
    }

    /** What letting go there does: [in words, unless that is plain to see; what], or nothing. */
    _outcome({key, dock, name, removable}, x, y) {
        if (dock.isDesktop)
            return [null, 'move'];
        if (this._docks.all.some(d => this._isNear(d, x, y)))
            return [];
        const setting = this._docks.settings.get_string('drag-off');
        // (these are of no use on the desktop)
        const chosen = (key === SHOW_DESKTOP || isSeparatorKey(key)) && setting !== 'nothing' ? 'remove' : setting;
        if (chosen === 'desktop' || chosen === 'ask' && !removable)
            return [_('Put {name} on the desktop', {name}), 'desktop'];
        if (chosen === 'ask')
            return [_('Remove {name}, or put it on the desktop', {name}), 'ask'];
        return chosen === 'remove' && removable ? [_('Remove {name} from the dock', {name}), 'remove'] : [];
    }

    /** So near the dock that it may have been meant to go on it, or to stay. */
    _isNear(dock, x, y) {
        const rect = dock.placement.shownRect(), room = dock.itemLength;
        return Boolean(rect) && x > rect.x - room && x < rect.x + rect.width + room &&
            y > rect.y - room && y < rect.y + rect.height + room;
    }

    _say(text, x = 0, y = 0) {
        if (!text) {
            this._label?.destroy();
            this._label = null;
            return;
        }
        if (!this._label) {
            this._label = new St.Label({style_class: 'dockster-label'});
            Main.uiGroup.add_child(this._label);
            Shell.util_set_hidden_from_pick(this._label, true);
        }
        this._label.text = text;
        const [, width] = this._label.get_preferred_width(-1);
        const m = Main.layoutManager.currentMonitor;
        // Not its position: see labelBeside (dragPreview.js).
        this._label.set({translation_x: Math.round(Math.max(m.x, Math.min(x + LABEL_OFFSET, m.x + m.width - width))),
            translation_y: Math.round(y + LABEL_OFFSET)});
    }

    _drop(thing, actor, x, y) {
        const [, what] = this._outcome(thing, x, y);
        if (!what)
            return false;
        const [left, top] = actor.get_transformed_position();
        const [width, height] = actor.get_transformed_size();
        const spot = {x: left + width / 2, y: top + height / 2};
        // Later: it changes what is on the dock, and what was dragged may go with that.
        this._forget();
        this._laterId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._laterId = 0;
            if (what === 'ask')
                this._ask(thing, spot, x, y);
            else
                this._do(what, thing, spot);
            return GLib.SOURCE_REMOVE;
        });
        return true;
    }

    _do(what, {key, name, shape}, spot) {
        const {settings, desktop} = this._docks;
        if (what === 'remove')
            undoable(settings, key, _('{name} is off the dock', {name}), () => takeOff(settings, key));
        else if (what === 'desktop')
            desktop.bring(key, spot, shape);
        else
            desktop.moveTo(key, spot);
    }

    /** At the pointer. Closed without choosing, nothing changes. */
    _ask(thing, spot, x, y) {
        // The dock it came from may have gone in the meantime.
        const dock = this._docks.all.includes(thing.dock) ? thing.dock : this._docks.main;
        this._menu?.destroy();
        Main.layoutManager.setDummyCursorGeometry(x, y, 0, 0);
        const menu = this._menu = new DockPopup(dock, Main.layoutManager.dummyCursor, {alignment: 0});
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(thing.name));
        menu.addAction(_('Remove from Dock'), () => this._do('remove', thing, spot));
        menu.addAction(_('Put on the Desktop'), () => this._do('desktop', thing, spot));
        menu.addAction(_('Cancel'), () => {});
        menu.open();
    }

    _forget() {
        if (this._laterId)
            GLib.Source.remove(this._laterId);
        this._laterId = 0;
    }

    destroy() {
        this._forget();
        this.end();
        this._menu?.destroy();
        this._menu = null;
    }
}
