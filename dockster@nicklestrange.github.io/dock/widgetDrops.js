// SPDX-License-Identifier: GPL-2.0-or-later
//
// Widgets dragged here from Dockster's own settings window, which is another app to the desktop (as for files, see
// fileDrops.js). They go where they are dropped, the same way as an icon that is dragged on the dock (iconDrops.js),
// and with the look that was dragged, if it was one.

import Gio from 'gi://Gio';
import Meta from 'gi://Meta';

import {readWidget, WIDGET_TYPE} from '../shared/draggedWidget.js';
import {widgetKey} from '../shared/layout.js';
import {drawFitting, lookAspect} from '../shared/lookPictures.js';
import {chooseLook} from '../shared/moving.js';
import {lookName} from '../shared/ownLooks.js';
import {lookKeyOf} from '../shared/widgetNames.js';
import {Face} from './face.js';
import {isInside, readDragged, wasDropped} from './fileDrops.js';

const {SELECTION_DND} = Meta.SelectionType;

export class WidgetDrops {
    constructor(dock) {
        this._dock = dock;
        this._source = null; // as dragPreview.js has it, while a widget is dragged
        this._over = false;
        this._dnd = global.backend.get_dnd();
        this._dnd.connectObject('dnd-enter', () => this._begin(),
            'dnd-position-change', (_dnd, x, y) => this._motion(x, y),
            'dnd-leave', () => this._end(), this);
    }

    async _begin() {
        this._reading?.cancel();
        this._source = null;
        if (this._dock.settings.get_boolean('locked') ||
            !global.display.get_selection().get_mimetypes(SELECTION_DND).includes(WIDGET_TYPE))
            return;
        const reading = this._reading = new Gio.Cancellable();
        try {
            const widget = readWidget(await readDragged(WIDGET_TYPE, reading), this._dock.settings);
            if (!widget || reading.is_cancelled())
                return;
            this._source = this._sourceOf(widget);
            this._setDragging(true);
        } catch (e) {
            if (!reading.is_cancelled())
                console.debug(`dockster: can't read what is dragged: ${e.message}`);
        }
    }

    /** As dragPreview.js has it, with a picture of the widget as it will be. */
    _sourceOf({key, look}) {
        const {settings, vertical} = this._dock, lookKey = lookKeyOf(key);
        const name = look?.name ?? lookName(settings, lookKey);
        const aspect = vertical ? 1 : lookAspect(settings, lookKey, name);
        return {
            look,
            lookKey,
            placeKey: widgetKey(key),
            isNew: !settings.get_boolean(key),
            aspect,
            makePicture: size => new Face(size * aspect, size,
                (cr, w, h) => drawFitting(cr, w, h, settings, lookKey, name, 0)),
        };
    }

    /** A hidden dock comes out meanwhile. */
    _setDragging(on) {
        this._dock.iconDrops.dragging = on;
        this._dock.autohide.queueCheck();
    }

    _motion(x, y) {
        if (!this._source)
            return;
        const dock = this._dock, {delegate, preview} = dock.iconDrops;
        this._over = dock.visible && isInside(dock, x, y);
        [this._x, this._y] = dock.get_transformed_position().map((from, i) => [x, y][i] - from);
        if (this._over)
            delegate.handleDragOver(this._source, null, this._x, this._y);
        else
            preview.leave();
    }

    /** Let go, or cancelled. */
    _end() {
        this._reading?.cancel();
        const source = this._source, {settings, iconDrops} = this._dock;
        if (!source)
            return;
        this._source = null;
        const dropped = this._over && wasDropped() &&
            iconDrops.delegate.acceptDrop(source, null, this._x, this._y);
        this._over = false;
        if (dropped && source.look)
            chooseLook(settings, source.lookKey, source.look.name, source.look.isMoving);
        iconDrops.ended();
    }

    /** Stop, without touching the dock: GNOME may be destroying it. */
    stop() {
        this._dnd.disconnectObject(this);
        this._reading?.cancel();
        this._source = null;
    }
}
