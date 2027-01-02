// SPDX-License-Identifier: GPL-2.0-or-later
//
// The apps that run in the background: those with an icon to show for it (StatusNotifierItem), which are asked
// themselves (statusSeeker.js), and the others that GNOME knows of (gnomeBackground.js). Apps report such an icon to
// whoever collects them on the session bus, another extension or Dockster itself (statusWatcher.js): what is said there
// is only a hint of where to look. Followed only while a widget shows them.

import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {_} from '../shared/language.js';
import {readText} from './files.js';
import {GnomeBackground} from './gnomeBackground.js';
import {ask, ITEM, processOf, PROPERTIES, StatusSeeker} from './statusSeeker.js';
import {ITEM_PATH, StatusWatcher, WATCHER, WATCHER_PATH} from './statusWatcher.js';

const SETTLE_MS = 60; // an app often says several things are new
const MOST_PX = 512; // of a picture's side: a larger one would hold up the desktop
const FALLBACK = 'application-x-executable-symbolic';

/** [width, height, bytes]: alpha, red, green, blue */
function iconOf([width, height, bytes]) {
    const pixels = new Uint8Array(width * height * 4);
    for (let i = 0; i < pixels.length; i += 4)
        [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]] = [bytes[i + 1], bytes[i + 2], bytes[i + 3], bytes[i]];
    const pixbuf = GdkPixbuf.Pixbuf.new_from_bytes(new GLib.Bytes(pixels), GdkPixbuf.Colorspace.RGB, true, 8, width,
        height, width * 4);
    const [, png] = pixbuf.save_to_bufferv('png', [], []);
    return new Gio.BytesIcon({bytes: new GLib.Bytes(png)});
}

/** The smallest picture that is large enough, else the largest. */
function pictureFor(pictures, size) {
    const usable = (pictures ??
        []).filter(([w, h, bytes]) => w > 0 && h > 0 && w <= MOST_PX && h <= MOST_PX && bytes.length >= w * h * 4)
        .sort((a, b) => a[0] - b[0]);
    const best = usable.find(([w]) => w >= size) ?? usable.at(-1);
    return best ? iconOf(best) : null;
}

/** Where an app says it is, {name, path}, or null: that can't be. The name may be missing: some extensions drop it. */
function placeOf(id) {
    const at = id.search(/[@/]/);
    const [name, path] = at < 0 ? [id, ITEM_PATH] : [id.slice(0, at), id.slice(id.indexOf('/'))];
    return (!name || Gio.dbus_is_name(name)) && GLib.Variant.is_object_path(path) ? {name, path} : null;
}

/** What the system calls the group of processes this one is in, which has the app's id in it; '' if it can't say. */
async function groupOf(name, cancellable) {
    try {
        const pid = await processOf(name, cancellable);
        return (await readText(`/proc/${pid}/cgroup`, cancellable)).replace(/\\x2d/g, '-');
    } catch {
        return '';
    }
}

class StatusItem {
    /** changed(): it says something new; lost(): it isn't there any more */
    constructor(id, {name, path}, changed, lost) {
        Object.assign(this, {id, name, path});
        this._changed = changed;
        this._lost = lost;
        this._now = {};
        this._cancellable = new Gio.Cancellable();
        const bus = Gio.DBus.session;
        this._signalIds = [[ITEM, null], [PROPERTIES, 'PropertiesChanged']].map(([iface, signal]) =>
            bus.signal_subscribe(this.name, iface, signal, this.path, null, Gio.DBusSignalFlags.NONE,
                () => this.refresh()));
        this.refresh();
    }

    /** Asks it again. */
    refresh() {
        this._queueId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, SETTLE_MS, () => {
            this._queueId = 0;
            this._read();
            return GLib.SOURCE_REMOVE;
        });
    }

    async _read() {
        try {
            this._group ??= await groupOf(this.name, this._cancellable);
            const [values] = await ask(this.name, this.path, PROPERTIES, 'GetAll', new GLib.Variant('(s)', [ITEM]),
                this._cancellable);
            this._now = Object.fromEntries(Object.entries(values)
                .map(([key, value]) => [key, value.recursiveUnpack()]));
            this._icons = new Map();
            this.isKnown = true;
            this._changed();
        } catch (e) {
            if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                return;
            console.debug(`dockster: nothing from the background app ${this.id}: ${e.message}`);
            if (!e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.TIMED_OUT)) // (then it is only busy)
                this._lost();
        }
    }

    /** Whether it is this Flatpak app's. */
    isOf(appId) {
        return Boolean(this._group?.includes(`app-flatpak-${appId}-`));
    }

    /** The app would like to be seen. */
    get isShown() {
        return Boolean(this.isKnown) && this._now.Status !== 'Passive';
    }

    get isUrgent() {
        return this._now.Status === 'NeedsAttention';
    }

    get title() {
        const {Title, ToolTip, Id} = this._now;
        return [Title, ToolTip?.[2], Id].map(text => `${text ?? ''}`.trim()).find(Boolean) ?? _('Background app');
    }

    /** What more there is to say, such as “2 new messages”. */
    get hint() {
        const text = `${this._now.ToolTip?.[2] ?? ''}`.replace(/<[^>]*>/g, '').trim();
        return text === this.title ? '' : text;
    }

    get menuPath() {
        const path = this._now.Menu;
        return path && path !== '/' && path !== '/NO_DBUSMENU' && GLib.Variant.is_object_path(path) ? path : null;
    }

    /** Its icon, for so many px of the screen. */
    icon(size) {
        if (!this._icons?.has(size))
            this._icons?.set(size, this._makeIcon(size));
        return this._icons?.get(size) ?? new Gio.ThemedIcon({name: FALLBACK});
    }

    _makeIcon(size) {
        const now = this._now, urgent = this.isUrgent && (now.AttentionIconName || now.AttentionIconPixmap?.length);
        const [name, pictures] = urgent
            ? [now.AttentionIconName, now.AttentionIconPixmap]
            : [now.IconName, now.IconPixmap];
        try {
            return this._named(name, size) ?? pictureFor(pictures, size) ??
                new Gio.ThemedIcon({name: name || FALLBACK});
        } catch (e) {
            console.debug(`dockster: no icon for ${this.id}: ${e.message}`);
            return new Gio.ThemedIcon({name: FALLBACK});
        }
    }

    /** An icon of the theme, of a folder of the app's own, or a file. */
    _named(name, size) {
        if (!name)
            return null;
        if (name.startsWith('/'))
            return GLib.file_test(name, GLib.FileTest.EXISTS)
                ? new Gio.FileIcon({file: Gio.File.new_for_path(name)})
                : null;
        const own = this._now.IconThemePath, theme = new St.IconTheme();
        if (own) {
            theme.prepend_search_path(own);
            const file = theme.lookup_icon(name, size, 0)?.get_filename();
            if (file?.startsWith(own))
                return new Gio.FileIcon({file: Gio.File.new_for_path(file)});
        }
        return theme.has_icon(name) ? new Gio.ThemedIcon({name}) : null;
    }

    // ---- Using it ----

    /** Has the app do what a click does there; false if it has nothing for that, only a menu. */
    async activate(x, y) {
        if (this._now.ItemIsMenu && this.menuPath)
            return false;
        return this._do('Activate', '(ii)', [x, y]);
    }

    secondary(x, y) {
        return this._do('SecondaryActivate', '(ii)', [x, y]);
    }

    /** The app shows a menu of its own. */
    ownMenu(x, y) {
        return this._do('ContextMenu', '(ii)', [x, y]);
    }

    scroll(delta) {
        return this._do('Scroll', '(is)', [delta, 'vertical']);
    }

    async _do(method, type, args) {
        try {
            await ask(this.name, this.path, ITEM, method, new GLib.Variant(type, args), this._cancellable);
            return true;
        } catch {
            return false;
        }
    }

    stop() {
        this._cancellable.cancel();
        this._signalIds.forEach(id => Gio.DBus.session.signal_unsubscribe(id));
        if (this._queueId)
            GLib.Source.remove(this._queueId);
        this._queueId = 0;
    }
}

export class StatusItems {
    constructor() {
        this._listeners = new Set();
        this._items = new Map(); // id -> StatusItem
    }

    /** Those to show: with an icon of their own, in the order the apps were started, and the others GNOME knows of. */
    get items() {
        const shown = [...this._items.values()].filter(item => item.isShown)
            .sort((a, b) => a.id.localeCompare(b.id, 'en', {numeric: true}));
        const others = this._gnome?.items.filter(({appId}) => !shown.some(item => item.isOf(appId))) ?? [];
        return [...shown, ...others];
    }

    /** Calls this when anything changes, until what it returns is called. */
    follow(changed) {
        this._listeners.add(changed);
        if (this._listeners.size === 1)
            this._start();
        return () => {
            if (this._listeners.delete(changed) && !this._listeners.size)
                this.stop();
        };
    }

    _start() {
        const bus = Gio.DBus.session;
        this._watcher = new StatusWatcher();
        this._seeker = new StatusSeeker((name, path) => this._found(name, path), name => this._gone(name));
        this._gnome = new GnomeBackground(() => this._tell());
        this._signalIds = [['StatusNotifierItemRegistered', id => this._hear(id)],
            ['StatusNotifierItemUnregistered', () => this._items.forEach(item => item.refresh())]]
            .map(([signal, then]) => bus.signal_subscribe(WATCHER, WATCHER, signal, WATCHER_PATH, null,
                Gio.DBusSignalFlags.NONE,
                (_bus, _sender, _path, _iface, _signal, args) => then(args.deepUnpack()[0])));
        this._watchId = bus.watch_name(WATCHER, Gio.BusNameWatcherFlags.NONE, () => this._readList(), null);
    }

    /** Where apps have reported: for any that is at an unusual place. */
    async _readList() {
        try {
            const args = new GLib.Variant('(ss)', [WATCHER, 'RegisteredStatusNotifierItems']);
            const [value] = await ask(WATCHER, WATCHER_PATH, PROPERTIES, 'Get', args);
            value.deepUnpack().forEach(id => this._hear(id));
        } catch (e) {
            console.debug(`dockster: can't read which apps have reported an icon: ${e.message}`);
        }
    }

    /** id: as an app, or another extension, puts it */
    _hear(id) {
        const place = placeOf(id);
        if (place)
            this._seeker?.find(place.name, place.path);
    }

    _found(name, path) {
        const id = `${name}@${path}`;
        if (!this._items.has(id))
            this._items.set(id, new StatusItem(id, {name, path}, () => this._tell(), () => this._remove(id)));
    }

    _gone(name) {
        [...this._items.values()].filter(item => item.name === name).forEach(item => this._remove(item.id));
    }

    _remove(id) {
        const item = this._items.get(id);
        if (!item)
            return;
        item.stop();
        this._items.delete(id);
        this._tell();
    }

    _tell() {
        this._listeners.forEach(changed => changed());
    }

    stop() {
        if (!this._watcher)
            return;
        this._signalIds.forEach(id => Gio.DBus.session.signal_unsubscribe(id));
        Gio.DBus.session.unwatch_name(this._watchId);
        for (const part of [this._watcher, this._seeker, this._gnome])
            part.stop();
        this._watcher = this._seeker = this._gnome = null;
        this._listeners.clear();
        this._items.forEach(item => item.stop());
        this._items.clear();
    }
}
