// SPDX-License-Identifier: GPL-2.0-or-later
//
// A dock that isn't at an edge of the screen: the user drags it by its handle, or any other empty part of it, and it
// stays there. What opens from it, and where it hides, goes by the edge it is nearest to. In the overview it is at that
// edge.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {freePlace, isFree} from '../shared/dockPlace.js';
import {onDrag} from './pointerDrag.js';

const MOVE_MS = 250;
const HANDLE = 10; // px, along the dock
const DOT = 1.5, STEP = 5; // px

/** Six dots, to hold it by. */
const Handle = GObject.registerClass(
class DocksterHandle extends St.DrawingArea {
    constructor(dock) {
        super({style_class: 'dockster-handle'});
        this._dock = dock;
    }

    sync() {
        this.set_style(`${this._dock.vertical ? 'height' : 'width'}: ${HANDLE}px;`);
        this.queue_repaint();
    }

    vfunc_repaint() {
        const cr = this.get_context();
        const [w, h] = this.get_surface_size();
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const ink = this._dock.isLight ? 0 : 1, {vertical} = this._dock;
        cr.setSourceRGBA(ink, ink, ink, 0.5);
        for (const along of [-0.5, 0.5]) {
            for (const across of [-1, 0, 1]) {
                const [x, y] = vertical ? [across, along] : [along, across];
                cr.arc(w / 2 + x * STEP * scale, h / 2 + y * STEP * scale, DOT * scale, 0, 2 * Math.PI);
                cr.fill();
            }
        }
        cr.$dispose();
    }
});

export class FreeDock {
    constructor(dock) {
        this._dock = dock;
        this._settings = dock.settings;
        this.handle = new Handle(dock);
        this.moving = false;
        this._at = null; // [across, down] while it is dragged
        this._offEdge = new St.Adjustment({actor: dock, lower: 0, upper: 1, value: Main.overview.visible ? 0 : 1});
        this._offEdge.connect('notify::value', () => this.on && dock.placement.update());
        Main.overview.connectObject('showing', () => this._goTo(0), 'hiding', () => this._goTo(1), this);
        let from = null;
        onDrag(dock, {
            when: () => this.canMove,
            begun: () => {
                from = dock.placement.shownRect();
                this.moving = true;
                dock.previews.close();
            },
            moved: (dx, dy) => {
                this._at = this._partsOf(from.x + dx, from.y + dy);
                dock.placement.update();
            },
            ended: () => this._keep(),
        });
    }

    get on() {
        return isFree(this._settings);
    }

    get canMove() {
        return this.on && !this._settings.get_boolean('locked') && !Main.overview.visible;
    }

    get vertical() {
        return this._settings.get_boolean('dock-upright');
    }

    /** The edge it is nearest to, of the two it lies along. It stays the same while it is dragged. */
    get edge() {
        const [across, down] = freePlace(this._settings, this._dock.connector);
        return this.vertical ? across < 0.5 ? 'left' : 'right' : down < 0.5 ? 'top' : 'bottom';
    }

    /** What it can move about in: the display, below GNOME's top bar. */
    _room(width, height) {
        const {monitor: m, placement} = this._dock, top = placement.topEdge;
        return {x: m.x, y: top, across: Math.max(0, m.width - width), down: Math.max(0, m.y + m.height - top - height)};
    }

    _partsOf(x, y) {
        const {width, height} = this._dock.placement.shownRect(), room = this._room(width, height);
        const part = (at, all) => all ? Math.max(0, Math.min(1, at / all)) : 0.5;
        return [part(x - room.x, room.across), part(y - room.y, room.down)];
    }

    /** atEdge: where it is at that edge */
    rect(atEdge) {
        const {width, height} = atEdge, room = this._room(width, height), off = this._offEdge.value;
        const [across, down] = this._at ?? freePlace(this._settings, this._dock.connector);
        const x = Math.round(room.x + room.across * across);
        const y = Math.round(room.y + room.down * down);
        const mix = (from, to) => Math.round(from + (to - from) * off);
        return {...atEdge, x: this.vertical ? mix(atEdge.x, x) : x, y: this.vertical ? y : mix(atEdge.y, y)};
    }

    _goTo(value) {
        this._offEdge.ease(value, {
            duration: this.on ? MOVE_MS : 0,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
            onStopped: () => this.on && this._dock.placement.update({settled: true}),
        });
    }

    _keep() {
        const {connector} = this._dock, at = this._at;
        this.moving = false;
        this._at = null;
        if (at && connector)
            this._settings.set_value('dock-places',
                new GLib.Variant('a{s(dd)}',
                    {...this._settings.get_value('dock-places').deepUnpack(), [connector]: at}));
        this._dock.placement.queueUpdate();
        this._dock.autohide.queueCheck();
    }

    /** Without touching the dock: GNOME may be destroying it. */
    stop() {
        this._offEdge.remove_transition('value');
        Main.overview.disconnectObject(this);
    }

    destroy() {
        this.stop();
        this.handle.destroy(); // (it may not be on the dock)
    }
}
