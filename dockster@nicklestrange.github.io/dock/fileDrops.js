// SPDX-License-Identifier: GPL-2.0-or-later
//
// Files dragged from another app (Files, the desktop) onto a folder on the dock: moved or copied there. Or onto the
// trash (widgets.js), or an app, which opens them. AppImages can go anywhere on the dock: they are pinned
// (appImages.js).
//
// The apps' own drags never reach the shell's actors as events. GNOME says that one is on and where the pointer is
// (Meta.Dnd), and what is dragged can be read like the clipboard. The drag ends for its app as if it was dropped
// nowhere, and Files is asked to move or copy, as if done there: with its progress, its questions about files with the
// same name, and its Undo.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {nameFrom} from '../shared/appImage.js';
import {_, N_, n_} from '../shared/language.js';
import {addAppImage, isAppImage} from './appImages.js';
import {labelBeside, markTarget} from './dragPreview.js';
import {launcher} from './launcher.js';
import {DockPopup} from './popup.js';

const TYPE = 'text/uri-list';
const MAX_BYTES = 4 * 1024 * 1024;
const APP_WAIT_MS = 10000; // for GNOME to notice a new app
const [ONTO, STILL_ONTO] = [0.25, 0.8]; // of a folder's length from its middle, for what can also go beside it
const EDGE = 2; // px: this near its edge of the screen, a hidden dock comes out
const {SELECTION_DND} = Meta.SelectionType;

/** What is dragged at the moment from another app, as text. */
export function readDragged(type, cancellable) {
    const out = Gio.MemoryOutputStream.new_resizable();
    return new Promise((resolve, reject) => {
        global.display.get_selection().transfer_async(SELECTION_DND, type, MAX_BYTES, out, cancellable,
            (selection, res) => {
                try {
                    selection.transfer_finish(res);
                    out.close(null);
                    resolve(new TextDecoder().decode(out.steal_as_bytes().toArray()));
                } catch (e) {
                    reject(e);
                }
            });
    });
}

export function isInside(actor, x, y) {
    const [ax, ay] = actor.get_transformed_position(), [w, h] = actor.get_transformed_size();
    return x >= ax && x < ax + w && y >= ay && y < ay + h;
}

/** As a drag ends: let go, or cancelled with Escape. Then the button is still down. */
export function wasDropped() {
    const [, , held] = global.get_pointer();
    return !(held & Clutter.ModifierType.BUTTON1_MASK);
}

/** A text/uri-list's files. Not links and pictures from web pages, which are no files to move. */
export function parseUris(text) {
    return text.split(/\r?\n/)
        .filter(line => /^[a-z][\w+.-]*:/i.test(line) && !/^(https?|data|blob|about):/i.test(line))
        .map(uri => Gio.File.new_for_uri(uri));
}

/** Those that can go into the folder: not there already, nor the folder itself or one it is in. */
export function comingInto(folder, files) {
    return files.filter(f => !f.get_parent()?.equal(folder) && !f.equal(folder) && !folder.has_prefix(f));
}

function askFiles(method, args, failure) {
    Gio.DBus.session.call('org.gnome.Nautilus', '/org/gnome/Nautilus/FileOperations2',
        'org.gnome.Nautilus.FileOperations2',
        method, args, null, Gio.DBusCallFlags.NONE, GLib.MAXINT32, null, (bus, res) => {
            try {
                bus.call_finish(res);
            } catch (e) {
                const missing = e instanceof GLib.Error && e.matches(Gio.DBusError, Gio.DBusError.SERVICE_UNKNOWN);
                Main.notifyError(failure,
                    missing ? _('This needs GNOME’s Files app, which isn’t installed.') : e.message);
            }
        });
}

const platformData = () => ({timestamp: new GLib.Variant('u', global.get_current_time())});

/** Asking Files, as its own object so the tests can watch it. */
export const mover = {
    trash(files) {
        askFiles('TrashURIs', new GLib.Variant('(asa{sv})', [files.map(f => f.get_uri()), platformData()]),
            _('Couldn’t move to the trash'));
    },

    /** Files asks whether to, first. */
    emptyTrash() {
        askFiles('EmptyTrash', new GLib.Variant('(ba{sv})', [true, platformData()]), _('Couldn’t empty the trash'));
    },

    run(action, files, folder) {
        const method = action === 'move' ? 'MoveURIs' : 'CopyURIs';
        const to = {name: folder.get_basename()};
        const args = new GLib.Variant('(assa{sv})', [files.map(f => f.get_uri()), folder.get_uri(), platformData()]);
        askFiles(method, args, action === 'move' ? _('Couldn’t move to {name}', to) : _('Couldn’t copy to {name}', to));
    },
};

export class FileDrops {
    constructor(dock) {
        this._dock = dock;
        this._reading = null; // while files are dragged: a promise of them
        this._files = null; // and they, once read
        this._icon = null; // the folder they are over
        this._over = false;
        this._source = null; // AppImages, as dragPreview.js has it
        this._waiting = new Set(); // for an app to be there: what to call when it doesn't matter any more
        this._dnd = global.backend.get_dnd();
        this._dnd.connectObject(
            'dnd-enter', () => this._begin(),
            'dnd-position-change', (_dnd, x, y) => this._motion(x, y),
            'dnd-leave', () => this._end(), this);
    }

    /** Files are being dragged over the dock. */
    get over() {
        return this._over;
    }

    get icon() {
        return this._icon;
    }

    get label() {
        return this._label ?? null;
    }

    get menu() {
        return this._menu ?? null;
    }

    /** The icon is going from the dock. */
    forget(icon) {
        if (icon !== this._icon)
            return;
        this._label.destroy();
        this._label = this._icon = this._text = null;
    }

    _begin() {
        this._files = this._reading = null;
        if (!this._dock.dropTargets.length && !this._canPin ||
            !global.display.get_selection().get_mimetypes(SELECTION_DND).includes(TYPE))
            return;
        this._cancellable = new Gio.Cancellable();
        const reading = this._reading = readDragged(TYPE, this._cancellable).then(parseUris).catch(e => {
            console.debug(`dockster: can't read what is dragged: ${e.message}`);
            return [];
        });
        reading.then(files => {
            if (this._reading === reading)
                this._files = files;
        });
    }

    _motion(x, y) {
        if (!this._reading)
            return;
        const dock = this._dock;
        this._revealAtEdge(x, y);
        const over = dock.visible && isInside(dock, x, y);
        if (over !== this._over) {
            this._over = over; // the dock stays out meanwhile
            if (over)
                dock.previews.close();
            dock.autohide.queueCheck();
        }
        const along = dock.vertical ? y - dock.get_transformed_position()[1] : x - dock.get_transformed_position()[0];
        const pins = over && this._canPin && this._files?.length > 0 && this._files.every(isAppImage);
        // (they are to be pinned, not opened)
        const onto = pins ? icon => !icon.app && this._isOnto(icon, along) : icon => isInside(icon, x, y);
        const icon = over ? dock.dropTargets.find(onto) ?? null : null;
        this._setIcon(icon);
        if (pins && !icon)
            this._showPlace(along);
        else if (this._source)
            this._preview.leave();
    }

    // ---- AppImages ----

    get _canPin() {
        return !this._dock.isDesktop && !this._dock.settings.get_boolean('locked');
    }

    get _preview() {
        return this._dock.iconDrops.preview;
    }

    /** Whether that is the middle of the icon. It may have moved to make room, and goes back once this says so: then a
     * good deal more counts, or it would be off and on. */
    _isOnto(icon, along) {
        const {vertical} = this._dock, box = icon.get_allocation_box(), still = icon === this._icon;
        const [start, end, moved] = vertical
            ? [box.y1, box.y2, icon.translation_y]
            : [box.x1, box.x2, icon.translation_x];
        return Math.abs(along - (start + end) / 2 - (still ? 0 : moved)) < (end - start) * (still ? STILL_ONTO : ONTO);
    }

    /** As for an icon that is dragged there (dragPreview.js). */
    _showPlace(along) {
        const [file] = this._files, {length} = this._files;
        this._source ??= {
            text: n_('Pin “{name}” to the dock', 'Pin {count} apps to the dock', length,
                {name: nameFrom(file.get_basename())}),
            makePicture: size => new St.Icon({icon_name: 'application-x-executable', icon_size: size}),
        };
        this._preview.motion(this._source, along);
    }

    /** Reading a file takes a while: until then something else is in its place. */
    async _pin(files, {before, area}) {
        const cancellable = this._pinning ??= new Gio.Cancellable();
        const coming = files.map(file => {
            const name = nameFrom(file.get_basename());
            return {file, name, pending: this._dock.addPending(name, {before, area})};
        });
        for (const {file, name, pending} of coming) {
            try {
                const id = await addAppImage(file, cancellable);
                cancellable.set_error_if_cancelled();
                await this._appIsThere(id);
                if (cancellable.is_cancelled())
                    return;
                this._dock.arrangement.place(id, before, area);
            } catch (e) {
                if (cancellable.is_cancelled())
                    return;
                Main.notifyError(_('Couldn’t pin {name}', {name}), e.message);
            }
            this._dock.finishPending(pending);
        }
    }

    /** GNOME takes a moment to see that there is a new app. */
    _appIsThere(id) {
        const system = Shell.AppSystem.get_default(), cancellable = {};
        if (system.lookup_app(id))
            return Promise.resolve();
        return new Promise((resolve, reject) => {
            const done = answer => {
                system.disconnectObject(cancellable);
                this._waiting.delete(cancelled);
                GLib.Source.remove(timeoutId);
                answer();
            };
            const cancelled = () => done(resolve);
            const timeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, APP_WAIT_MS, () => {
                done(() => reject(new Error(_('GNOME doesn’t see it as an app.'))));
                return GLib.SOURCE_REMOVE;
            });
            this._waiting.add(cancelled);
            system.connectObject('installed-changed', () => system.lookup_app(id) && done(resolve), cancellable);
        });
    }

    /** A drag doesn't push against the edge of the screen as the pointer otherwise does. */
    _revealAtEdge(x, y) {
        const {position, monitor: m, autohide} = this._dock;
        const rect = this._dock.placement.shownRect();
        if (autohide.shown || !rect)
            return;
        const at = {
            bottom: y >= m.y + m.height - EDGE && x >= rect.x && x < rect.x + rect.width,
            top: y < rect.y + EDGE && x >= rect.x && x < rect.x + rect.width,
            left: x < m.x + EDGE && y >= rect.y && y < rect.y + rect.height,
            right: x >= m.x + m.width - EDGE && y >= rect.y && y < rect.y + rect.height,
        }[position];
        if (at)
            autohide.reveal();
    }

    /** What letting go does: 'move', 'copy' or 'ask'. Ctrl copies and Shift moves, as in Files. */
    _action() {
        const [, , held] = global.get_pointer();
        if (held & Clutter.ModifierType.CONTROL_MASK)
            return 'copy';
        if (held & Clutter.ModifierType.SHIFT_MASK)
            return 'move';
        return this._dock.settings.get_string('drop-action');
    }

    /** What letting go over the icon does, in words, and whether it does anything. */
    _describe(icon) {
        const name = `“${icon.app?.get_name() ?? icon.labelText}”`;
        if (icon.app)
            return this._describeOpening(icon.app, name);
        if (icon.missing)
            return [name, false];
        const files = this._files && comingInto(icon.file, this._files);
        if (files && !files.length)
            return [!this._files.length
                ? _('Only files and folders can go here')
                : icon.isTrash ? _('Already in the trash') : _('Already in {name}', {name}),
                false];
        const what = this._whatIsDragged(files);
        if (icon.isTrash)
            return [_('Move {what} to the trash', {what}), true];
        const does = {move: N_('Move {what} to {name}'), copy: N_('Copy {what} to {name}'),
            ask: N_('Move or copy {what} to {name}')}[this._action()];
        return [_(does, {what, name}), true];
    }

    _describeOpening(app, name) {
        const info = app.get_app_info();
        if (!info?.supports_files() && !info?.supports_uris())
            return [_('{name} can’t open files', {name}), false];
        return [_('Open {what} with {name}', {what: this._whatIsDragged(this._files), name}), true];
    }

    /** files: null while they aren't known yet */
    _whatIsDragged(files) {
        if (!files?.length)
            return _('files');
        return files.length > 1 ? n_('1 item', '{count} items', files.length) : `“${files[0].get_basename()}”`;
    }

    _setIcon(icon) {
        const [text, takes] = icon ? this._describe(icon) : [null, false];
        if (icon === this._icon && text === this._text)
            return;
        if (this._icon)
            markTarget(this._icon, false);
        this._label?.destroy();
        this._label = null;
        this._icon = icon;
        this._text = text;
        if (!icon)
            return;
        if (takes)
            markTarget(icon, true);
        const box = icon.get_allocation_box();
        this._label = labelBeside(this._dock, text,
            this._dock.vertical ? (box.y1 + box.y2) / 2 : (box.x1 + box.x2) / 2);
    }

    /** Let go, or cancelled. */
    _end() {
        const [icon, reading, action] = [this._icon, this._reading, this._action()];
        const files = this._files, dropped = wasDropped();
        const place = this._source && this._preview.active ? this._preview.target : null;
        if (this._source)
            this._preview.end({animate: !place});
        this._source = null;
        this._setIcon(null);
        this._reading = this._files = null;
        if (this._over) {
            this._over = false;
            this._dock.autohide.queueCheck();
        }
        if (icon && !icon.missing && dropped)
            this._drop(icon, reading, action).catch(e => console.error(e));
        else if (!icon && place && place.before !== undefined && dropped)
            this._pin(files, place);
    }

    async _drop(icon, reading, action) {
        if (icon.app) {
            await this._open(icon.app, reading);
            return;
        }
        const cancellable = this._cancellable;
        const files = comingInto(icon.file, await reading);
        if (!files.length || cancellable.is_cancelled() || !this._dock.dropTargets.includes(icon))
            return;
        if (icon.isTrash)
            mover.trash(files);
        else if (action === 'ask')
            this._ask(icon, files);
        else
            this._run(action, files, icon.file);
    }

    async _open(app, reading) {
        const cancellable = this._cancellable, files = await reading;
        if (!files.length || cancellable.is_cancelled() || !this._describeOpening(app, '')[1])
            return;
        this._dock.docks.launchMotion.begin(app);
        launcher.openWith(app, files);
    }

    /** Its icon shows how far it is. */
    _run(action, files, folder) {
        this._dock.progress.followFiles(files, folder, () => {
            mover.run(action, files, folder);
            this._dock.docks.clipboard.record(files, action, folder);
        });
    }

    _ask(icon, files) {
        this._menu?.destroy();
        const menu = this._menu = new DockPopup(this._dock, icon.menuSource);
        const what = files.length > 1 ? n_('1 item', '{count} items', files.length) : files[0].get_basename();
        menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('{what} to {name}', {what, name: icon.labelText})));
        menu.addAction(_('Move Here'), () => this._run('move', files, icon.file));
        menu.addAction(_('Copy Here'), () => this._run('copy', files, icon.file));
        menu.addAction(_('Cancel'), () => {});
        menu.open();
    }

    /** Stop, without touching the dock: GNOME may be destroying it. */
    stop() {
        this._dnd.disconnectObject(this);
        this._cancellable?.cancel();
        this._pinning?.cancel();
        this._waiting.forEach(cancelled => cancelled());
        this._reading = this._files = null;
        this._over = false;
    }

    destroy() {
        this.stop();
        this._setIcon(null);
        this._menu?.destroy();
        this._menu = null;
    }
}
