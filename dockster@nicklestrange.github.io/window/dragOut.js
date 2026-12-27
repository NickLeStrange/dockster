// SPDX-License-Identifier: GPL-2.0-or-later
//
// Dragging a widget, or one of its looks, onto the dock (dock/widgetDrops.js) or its picture in this window
// (dockPicture.js).

import Gdk from 'gi://Gdk';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk';

import {WIDGET_TYPE, writeWidget} from '../shared/draggedWidget.js';
import {drawFitting, lookAspect} from '../shared/lookPictures.js';
import {lookName} from '../shared/ownLooks.js';
import {roundedBox} from '../shared/shapes.js';
import {lookKeyOf} from '../shared/widgetNames.js';

const ROOM = 8, ROUND = 12; // px round what is dragged, and of its corners
const BEHIND = [0.11, 0.09, 0.2, 0.75]; // many looks are white

/** The widget as it will be on the dock. */
function pictureOf(settings, {key, look}) {
    const lookKey = lookKeyOf(key), name = look?.name ?? lookName(settings, lookKey);
    const high = settings.get_int('icon-size'), wide = high * lookAspect(settings, lookKey, name);
    const [w, h] = [wide + 2 * ROOM, high + 2 * ROOM], snapshot = new Gtk.Snapshot();
    const cr = snapshot.append_cairo(new Graphene.Rect().init(0, 0, w, h));
    roundedBox(cr, 0, 0, w, h, ROUND);
    cr.setSourceRGBA(...BEHIND);
    cr.fill();
    cr.translate(ROOM, ROOM);
    drawFitting(cr, wide, high, settings, lookKey, name, 0);
    cr.$dispose();
    return {picture: snapshot.to_paintable(null), middle: [w / 2, h / 2]};
}

/** widget: as for writeWidget(). target: a DockPicture, which shows where it can go meanwhile */
export function letDrag(actor, settings, widget, target) {
    const source = new Gtk.DragSource({actions: Gdk.DragAction.COPY, propagation_phase: Gtk.PropagationPhase.CAPTURE});
    const content = new GLib.Bytes(new TextEncoder().encode(writeWidget(widget)));
    source.connect('prepare', () =>
        settings.get_boolean('locked') ? null : Gdk.ContentProvider.new_for_bytes(WIDGET_TYPE, content));
    source.connect('drag-begin', () => {
        const {picture, middle} = pictureOf(settings, widget);
        source.set_icon(picture, ...middle);
        target.expect(widget);
    });
    source.connect('drag-end', () => target.expect(null));
    actor.add_controller(source);
}
