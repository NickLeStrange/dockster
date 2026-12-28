// SPDX-License-Identifier: GPL-2.0-or-later
//
// All mind maps there are, for the widget (mindWidget.js) and the desktop (mindDesktop.js): read while the widget is
// in use, and again whenever their window changes them.

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {widgetInUse} from '../shared/layout.js';
import {MindPainter} from '../shared/mindDraw.js';
import {readMapOf, readMaps, removeMap, watchMaps, writeMap} from '../shared/mindFiles.js';
import {isPinned, setPinned} from '../shared/mindPins.js';
import {openTool} from './ownWindow.js';
import {Turns} from './turns.js';

const READ_MS = 150; // for all that is written at the same time

export class MindMaps {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._listeners = new Set();
        this._turns = new Turns(); // for writing
        this.items = [];
        this._settings.connectObject('changed::show-mindmaps', () => this._sync(), 'changed::radial-widgets',
            () => this._sync(), 'changed::desktop-items', () => this._sync(), this);
        this._sync();
    }

    get inUse() {
        return widgetInUse(this._settings, 'show-mindmaps');
    }

    /** Calls it whenever a map changes; returns what stops that. */
    listen(callback) {
        this._listeners.add(callback);
        return () => this._listeners.delete(callback);
    }

    _tell() {
        this._listeners.forEach(callback => callback());
    }

    _sync() {
        if (this.inUse === Boolean(this._watch))
            return;
        if (this.inUse) {
            const watch = this._watch = {stop: null};
            watchMaps(() => this._changed()).then(stop => {
                if (this._watch === watch)
                    watch.stop = stop;
                else
                    stop(); // (switched off meanwhile)
            }).catch(e => console.error(`dockster: can't follow the mind maps: ${e.message}`));
            this._read();
        } else {
            this._leave();
            this.items = [];
            this._tell();
        }
    }

    _changed() {
        this._docks.backups.changed();
        this._readId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, READ_MS, () => {
            this._readId = 0;
            this._read();
            return GLib.SOURCE_REMOVE;
        });
    }

    _read() {
        const watch = this._watch;
        this._turns.over().then(readMaps).then(maps => {
            if (this._watch !== watch)
                return;
            this.items = maps;
            this._tell();
        }).catch(e => console.error(`dockster: can't read the mind maps: ${e.message}`));
    }

    // ---- What can be done with them ----

    /** ink, paper: [r, g, b] */
    painter(ink, paper) {
        return new MindPainter({notes: this._docks.notes.items, ink, paper});
    }

    /** what: one of them, or 'new' */
    open(what) {
        openTool('mindmaps', what.id ?? what);
    }

    isPinned(map) {
        return isPinned(this._settings, map.id);
    }

    pin(map, on) {
        setPinned(this._settings, map.id, on);
    }

    /** edit(map): what it changes is kept. Its window may have saved others since: it is done to those as well. */
    change(map, edit) {
        const now = changed => {
            edit(changed);
            changed.changed = Date.now();
        };
        now(map);
        this._tell();
        this._write(async () => {
            const there = await readMapOf(map.id);
            if (!there) // deleted
                return;
            now(there);
            await writeMap(there);
        });
    }

    /** Returns what brings it back. */
    remove(map) {
        const wasPinned = this.isPinned(map);
        this.pin(map, false);
        this.items = this.items.filter(item => item !== map);
        this._tell();
        this._write(() => removeMap(map.id));
        return () => {
            this.items = [map, ...this.items];
            this.pin(map, wasPinned);
            this._tell();
            this._write(() => writeMap(map));
        };
    }

    /** One at a time, in order. */
    _write(write) {
        this._turns.next(write).catch(e => {
            console.error(`dockster: can't save the mind map: ${e.message}`);
            Main.notifyError(_('Couldn’t save what you changed'), e.message);
        });
    }

    // ----

    _leave() {
        this._watch?.stop?.();
        this._watch = null;
        if (this._readId)
            GLib.Source.remove(this._readId);
        this._readId = 0;
    }

    /** Returns when all is written. */
    stop() {
        this._leave();
        this._settings.disconnectObject(this);
        this._listeners.clear();
        return this._turns.over();
    }
}
