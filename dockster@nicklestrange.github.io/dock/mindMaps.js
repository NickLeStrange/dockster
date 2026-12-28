// SPDX-License-Identifier: GPL-2.0-or-later
//
// All mind maps there are, for the widget (mindWidget.js) and the desktop (mindDesktop.js): read while the widget is
// in use, and again whenever their window changes them.

import GLib from 'gi://GLib';

import {widgetInUse} from '../shared/layout.js';
import {MindPainter} from '../shared/mindDraw.js';
import {readMaps, removeMap, watchMaps, writeMap} from '../shared/mindFiles.js';
import {isPinned, setPinned} from '../shared/mindPins.js';
import {openTool} from './ownWindow.js';

const READ_MS = 150; // for all that is written at the same time

export class MindMaps {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._listeners = new Set();
        this.items = [];
        this._settings.connectObject('changed::show-mindmaps', () => this._sync(), 'changed::radial-widgets',
            () => this._sync(), this);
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
        readMaps().then(maps => {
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

    /** edit(map): what it changes is kept */
    change(map, edit) {
        edit(map);
        map.changed = Date.now();
        this._tell();
        this._write(writeMap(map));
    }

    /** Returns what brings it back. */
    remove(map) {
        const wasPinned = this.isPinned(map);
        this.pin(map, false);
        this.items = this.items.filter(item => item !== map);
        this._tell();
        this._write(removeMap(map.id));
        return () => {
            this.items = [map, ...this.items];
            this.pin(map, wasPinned);
            this._tell();
            this._write(writeMap(map));
        };
    }

    _write(writing) {
        writing.catch(e => console.error(`dockster: can't save the mind map: ${e.message}`));
    }

    // ----

    _leave() {
        this._watch?.stop?.();
        this._watch = null;
        if (this._readId)
            GLib.Source.remove(this._readId);
        this._readId = 0;
    }

    stop() {
        this._leave();
        this._settings.disconnectObject(this);
        this._listeners.clear();
    }
}
