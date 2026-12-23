// SPDX-License-Identifier: GPL-2.0-or-later
//
// The dock's widgets, in the order they are on it: the workspace switcher (workspaces.js), the meters (meters.js), the
// system tray (tray.js), and those in here: the clocks, the calendar and the trash. All are off until switched on.

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GnomeDesktop from 'gi://GnomeDesktop';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {fullDate, pageText, timeText} from './dates.js';
import {DIGITAL, drawAnalog, drawCalendar} from './faces.js';
import {mover} from './fileDrops.js';
import {launcher} from './folders.js';
import {METERS} from './meters.js';
import {measure} from './progress.js';
import {TrayWidget} from './tray.js';
import {DockWidget, openApp} from './widget.js';
import {WorkspacesWidget} from './workspaces.js';

/** Drawn again each minute, or each second. */
const TimeWidget = GObject.registerClass(
class TimeWidget extends DockWidget {
    _init(dock, key) {
        super._init(dock, key);
        this._clock = new GnomeDesktop.WallClock({time_only: true});
        // (it also follows the clock being set, the time zone and waking up)
        this._clock.connectObject('notify::clock', () => this.tick(), 'notify::timezone', () => this.tick(), this);
        this.refresh();
    }

    get now() {
        return new Date();
    }

    get withSeconds() {
        return false;
    }

    refresh() {
        this._clock.force_seconds = this.withSeconds;
        super.refresh();
    }

    tick() {
        this.repaint();
    }

    get labelText() {
        return fullDate(this.now, this.settings.get_string('calendar-region'));
    }

    activate() {
        if (!openApp('org.gnome.clocks.desktop'))
            Main.panel.toggleCalendar();
    }

    stop() {
        super.stop();
        this._clock?.disconnectObject(this);
        this._clock?.run_dispose();
        this._clock = null;
    }
});

const DigitalClock = GObject.registerClass(
class DigitalClock extends TimeWidget {
    _init(dock, key) {
        this._desktop = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        super._init(dock, key); // (its clock ticks when GNOME's setting changes)
    }

    get _look() {
        return DIGITAL[this.settings.get_string('digital-clock-look')] ?? DIGITAL.plain;
    }

    get aspect() {
        return this._look.aspect;
    }

    get time() {
        const format = this.settings.get_string('digital-clock-format');
        if (format !== 'system')
            return timeText(this.now, format);
        return timeText(this.now, this._desktop.get_string('clock-format') === '12h' ? '12-ampm' : '24');
    }

    draw(cr, w, h) {
        this._look.draw(cr, w, h, this.time, this.dock.ink);
    }
});

const AnalogClock = GObject.registerClass(
class AnalogClock extends TimeWidget {
    get withSeconds() {
        return this.settings.get_boolean('analog-clock-seconds');
    }

    draw(cr, w, h) {
        drawAnalog(cr, w, h, this.settings.get_string('analog-clock-look'), this.now, this.withSeconds, this.dock.ink);
    }
});

const Calendar = GObject.registerClass(
class Calendar extends TimeWidget {
    tick() {
        const today = this.now.toDateString();
        if (today !== this._today)
            this.repaint();
        this._today = today;
    }

    draw(cr, w, h) {
        drawCalendar(cr, w, h, pageText(this.now, this.settings.get_string('calendar-shows'), this.settings.get_string('calendar-region')));
    }

    /** The user's app, or else the PC's default one, or else GNOME's own calendar in the top bar. */
    activate() {
        const usual = Gio.AppInfo.get_default_for_type('text/calendar', false)?.get_id();
        if (!openApp(this.settings.get_string('calendar-app'), usual))
            Main.panel.toggleCalendar();
    }
});

// ---- Trash ----

const TRASH_WAIT_MS = 400; // many changes often come together
const TRASH_ATTRIBUTES = 'standard::name,standard::target-uri';
const GB = 1e9;

const Trash = GObject.registerClass(
class Trash extends DockWidget {
    _init(dock, key) {
        super._init(dock, key);
        // All drives' trash, if GNOME's file system service is there; else the one in the home folder.
        const all = Gio.Vfs.get_default().get_supported_uri_schemes().includes('trash');
        this.file = all ? Gio.File.new_for_uri('trash:///')
            : Gio.File.new_for_path(GLib.build_filenamev([GLib.get_user_data_dir(), 'Trash', 'files']));
        this._items = this._bytes = 0;
        try {
            this._monitor = this.file.monitor_directory(Gio.FileMonitorFlags.NONE, null);
            this._monitor.connectObject('changed', () => this._queueLook(), this);
        } catch (e) {
            console.warn(`dockster: can't watch the trash: ${e.message}`);
        }
        this.refresh();
        this._look();
    }

    /** 'empty', 'items' or 'full'. */
    get state() {
        if (!this._items)
            return 'empty';
        return this._bytes >= this.settings.get_int('trash-full-size') * GB ? 'full' : 'items';
    }

    get labelText() {
        if (this.state === 'empty')
            return 'Trash: empty';
        const what = `${this._items} ${this._items === 1 ? 'item' : 'items'}, ${GLib.format_size(this._bytes)}`;
        return this.state === 'full' ? `Trash is full: ${what}` : `Trash: ${what}`;
    }

    makePicture(size) {
        const icon = new St.Icon({icon_name: this.state === 'empty' ? 'user-trash' : 'user-trash-full', icon_size: size});
        if (this.state !== 'full')
            return icon;
        const picture = new St.Widget({layout_manager: new Clutter.BinLayout()});
        picture.add_child(icon);
        picture.add_child(new St.Label({text: '!', style_class: 'dockster-trash-full', x_expand: true, y_expand: true,
            x_align: Clutter.ActorAlign.END, y_align: Clutter.ActorAlign.START,
            style: `font-size: ${Math.round(size * 0.26)}px; width: ${Math.round(size * 0.36)}px; ` +
                `height: ${Math.round(size * 0.36)}px; border-radius: ${size}px;`}));
        return picture;
    }

    repaint() {
        this.refresh();
    }

    _queueLook() {
        if (this._lookId || this._destroyed)
            return;
        this._lookId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, TRASH_WAIT_MS, () => {
            this._lookId = 0;
            this._look();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** How many things are in it, and how large they are. */
    async _look() {
        this._cancellable?.cancel();
        const cancellable = this._cancellable = new Gio.Cancellable();
        try {
            const files = await this._list(cancellable);
            this._items = files.length;
            if (!files.length)
                this._bytes = 0;
            this.refresh();
            const {bytes} = await measure(files, cancellable);
            if (cancellable.is_cancelled())
                return;
            this._bytes = bytes;
            this.refresh();
        } catch (e) {
            if (!cancellable.is_cancelled())
                console.warn(`dockster: can't look in the trash: ${e.message}`);
        }
    }

    async _list(cancellable) {
        const files = [];
        let children;
        try {
            children = await this.file.enumerate_children_async(TRASH_ATTRIBUTES, Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS,
                GLib.PRIORITY_LOW, cancellable);
        } catch (e) {
            if (e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                return files; // nothing was ever thrown away
            throw e;
        }
        for (;;) {
            const infos = await children.next_files_async(200, GLib.PRIORITY_LOW, cancellable);
            if (!infos.length)
                break;
            files.push(...infos.map(info => {
                const target = info.get_attribute_string('standard::target-uri');
                return target ? Gio.File.new_for_uri(target) : this.file.get_child(info.get_name());
            }));
        }
        children.close_async(GLib.PRIORITY_LOW, null).catch(() => {});
        return files;
    }

    activate() {
        launcher.open(this.file);
    }

    addMenuItems(menu) {
        menu.addAction('Open Trash', () => this.activate());
        menu.addAction('Empty Trash…', () => mover.emptyTrash()).setSensitive(this._items > 0);
    }

    // Files dropped on it (fileDrops.js).
    get isTrash() {
        return true;
    }

    stop() {
        super.stop();
        this._cancellable?.cancel();
        this._monitor?.disconnectObject(this);
        this._monitor?.cancel();
        this._monitor = null;
        if (this._lookId)
            GLib.source_remove(this._lookId);
        this._lookId = 0;
    }
});

/** [the setting that switches it on, what it is] */
export const WIDGETS = [
    ['show-workspaces', WorkspacesWidget],
    ...METERS,
    ['show-tray', TrayWidget],
    ['show-digital-clock', DigitalClock],
    ['show-analog-clock', AnalogClock],
    ['show-calendar', Calendar],
    ['show-trash', Trash],
];
