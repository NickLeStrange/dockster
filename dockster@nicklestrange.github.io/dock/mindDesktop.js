// SPDX-License-Identifier: GPL-2.0-or-later
//
// The mind maps on the desktop, behind the windows and among the sticky notes there. They can be moved and made larger;
// what has a checkbox can be ticked there, and a click elsewhere opens the map.

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {findTopic} from '../shared/mindMap.js';
import {pinsOf, setPinned} from '../shared/mindPins.js';
import {column, tool} from './controls.js';
import {Floating} from './floating.js';
import {displayAt, placeFor} from './keptPlace.js';
import {mainColour, PanelDress} from './panelSkin.js';
import {onDrag} from './pointerDrag.js';
import {scaleFactor} from './util.js';

const SIZE = [480, 320], SMALLEST = [220, 150]; // px of CSS
const GAP = 24, MARGIN = 8;

/** One of them: its name with two buttons, and the map. */
const MindCard = GObject.registerClass(
class MindCard extends St.Widget {
    constructor(maps, docks, map) {
        super({layout_manager: new Clutter.BinLayout(), style_class: 'dockster-stack'});
        this._maps = maps;
        this._frame = column('popup-menu-content dockster-mind-pinned', {x_expand: true, y_expand: true});
        this.header = new St.BoxLayout({style_class: 'dockster-mind-header', reactive: true});
        this._title = new St.Label({x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this._title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        this.openButton = tool('document-edit', _('Open it'), () => maps.open(this.map));
        this.unpinButton = tool('window-close', _('Take it off the desktop'), () => maps.pin(this.map, false));
        [this._title, this.openButton, this.unpinButton].forEach(child => this.header.add_child(child));
        this.area = new St.DrawingArea({x_expand: true, y_expand: true, reactive: true});
        this.area.connect('repaint', () => {
            const cr = this.area.get_context(), scale = scaleFactor();
            this._drawn = this._painter?.drawFitted(cr, this.map, ...this.area.get_surface_size(),
                {margin: MARGIN * scale, most: 1.4 * scale});
            cr.$dispose();
        });
        this._frame.add_child(this.header);
        this._frame.add_child(this.area);
        this.add_child(this._frame);
        this._dress = new PanelDress(docks, this, this._frame);
        this.connect('notify::mapped', () => this.mapped && this.match());
        this.setMap(map);
    }

    /** It may have changed. */
    setMap(map) {
        this.map = map;
        this._title.text = this._maps.painter().titleOf(map);
        this.accessible_name = this._title.text;
        this.match();
    }

    /** In the colours of the other panels. */
    match() {
        if (!this.mapped)
            return;
        const look = this._dress.match(), ink = this._frame.get_theme_node().get_foreground_color();
        this._painter = this._maps.painter([ink.red, ink.green, ink.blue],
            look ? mainColour(look) : this._dress.theme.colour);
        this.area.queue_repaint();
    }

    /** What is at that place of the stage: {place, part}, or null. */
    hit(x, y) {
        const [, left, top] = this.area.transform_stage_point(x, y);
        if (!this._drawn)
            return null;
        const {places, scale, x: fromX, y: fromY} = this._drawn;
        return this._painter.hit(this.map, places, (left - fromX) / scale, (top - fromY) / scale, 2);
    }
});

export class MindDesktop {
    constructor(docks) {
        this._docks = docks;
        this._settings = docks.settings;
        this._shown = new Map(); // id of the map: its Floating
        this._unlisten = [docks.mindMaps.listen(() => this._sync()), docks.notes.listen(() => this.match())];
        this._settings.connectObject('changed', (_settings, key) => {
            if (key === 'mindmaps-pinned')
                this._sync();
            else if (/^(panels-|transparen|super-)/.test(key))
                this.match();
        }, this);
        global.display.connectObject('workareas-changed', () => this.place(), this);
        this._sync();
    }

    /** The one of that map. */
    of(id) {
        return this._shown.get(id) ?? null;
    }

    /** In the colours of the other panels. */
    match() {
        this._shown.forEach(floating => floating.card.match());
    }

    _sync() {
        const {items} = this._docks.mindMaps, pins = pinsOf(this._settings);
        for (const [id, floating] of this._shown) {
            if (!pins.some(pin => pin.id === id) || !items.some(map => map.id === id))
                floating.destroy();
        }
        for (const map of items.filter(({id}) => pins.some(pin => pin.id === id))) {
            const floating = this._shown.get(map.id);
            if (floating)
                floating.card.setMap(map);
            else
                this._shown.set(map.id, this._make(map));
        }
        this.place();
    }

    _make(map) {
        const {mindMaps, stickyNotes} = this._docks, card = new MindCard(mindMaps, this._docks, map);
        const floating = new Floating(card, {
            room: (x, y) => this._roomAt(x, y),
            smallest: SMALLEST,
            allowed: () => !this._settings.get_boolean('locked'),
        });
        floating.card = card;
        floating.moveBy(card.header);
        floating.connect('placed', () => this._keep(map.id, floating.box));
        floating.connect('captured-event', (_a, event) => { // the one in use is on top of the others
            if (event.type() === Clutter.EventType.BUTTON_PRESS && floating !== floating.get_parent().get_last_child())
                floating.get_parent().set_child_above_sibling(floating, null);
            return Clutter.EVENT_PROPAGATE;
        });
        this._listen(card, floating);
        floating.connect('destroy', () => this._shown.delete(map.id)); // (also at logout, with all that is there)
        stickyNotes.layer.add_child(floating);
        return floating;
    }

    /** The map moves it as well; a click without moving opens it, or what is there. */
    _listen(card, floating) {
        let pressed = null;
        card.area.connect('button-press-event', (_a, event) => {
            pressed = event.get_button() === Clutter.BUTTON_PRIMARY ? event.get_coords() : null;
            return Clutter.EVENT_PROPAGATE;
        });
        card.area.connect('button-release-event', () => {
            if (pressed)
                this._clicked(card, ...pressed);
            pressed = null;
            return Clutter.EVENT_PROPAGATE;
        });
        let start;
        onDrag(card.area, {
            begun: () => {
                pressed = null;
                start = floating.box;
            },
            moved: (dx, dy, x, y) => !this._settings.get_boolean('locked') &&
                floating.put({...start, x: start.x + dx, y: start.y + dy}, this._roomAt(x, y)),
            ended: () => floating.emit('placed', true),
        });
    }

    _clicked(card, x, y) {
        const {mindMaps, stickyNotes} = this._docks, hit = card.hit(x, y), topic = hit?.place.topic;
        if (hit?.part === 'tick') {
            const {id, done} = topic;
            mindMaps.change(card.map, map => {
                const found = findTopic(map, id);
                if (found)
                    found.topic.done = !done;
            });
        } else if (topic?.note && (hit.part === 'note' || !topic.text) && stickyNotes.show(topic.note)) {
            return;
        } else {
            mindMaps.open(card.map);
        }
    }

    // ---- Where they are ----

    _roomAt(x, y) {
        const {monitors, primaryIndex} = Main.layoutManager;
        const at = monitors.findIndex(m => x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height);
        return Main.layoutManager.getWorkAreaForMonitor(at < 0 ? primaryIndex : at);
    }

    _keep(id, box) {
        const place = placeFor(this._docks, box), scale = scaleFactor();
        if (!place)
            return;
        const [connector, x, y] = place;
        setPinned(this._settings, id, true, {connector, x: x / scale, y: y / scale, width: box.width / scale,
            height: box.height / scale});
    }

    /** Each where the user left it, but always where it can be reached; a new one where there is room. */
    place() {
        const {primaryMonitor} = Main.layoutManager, scale = scaleFactor();
        if (!primaryMonitor)
            return;
        for (const {id, connector, x, y, width, height} of pinsOf(this._settings)) {
            const floating = this._shown.get(id);
            if (!floating)
                continue;
            if (!width) {
                floating.put(this._freePlace(floating));
                this._keep(id, floating.box);
                continue;
            }
            const m = displayAt(this._docks, connector) ?? primaryMonitor;
            floating.put({x: m.x + x * scale, y: m.y + y * scale, width: width * scale, height: height * scale},
                this._roomAt(m.x + m.width / 2, m.y + m.height / 2));
        }
    }

    /** From the top left, the first place that isn't on anything else there. */
    _freePlace(floating) {
        const {x: left, y: top, width: w, height: h} = Main.layoutManager.getWorkAreaForMonitor(
            Main.layoutManager.primaryIndex);
        const scale = scaleFactor(), gap = GAP * scale, [width, height] = SIZE.map(size => size * scale);
        const others = floating.get_parent().get_children().filter(other => other !== floating);
        const isFree = box => !others.some(o => box.x < o.x + o.width && o.x < box.x + box.width &&
            box.y < o.y + o.height && o.y < box.y + box.height);
        for (let x = left + gap; x + width <= left + w; x += width + gap) {
            for (let y = top + gap; y + height <= top + h; y += height + gap) {
                if (isFree({x, y, width, height}))
                    return {x, y, width, height};
            }
        }
        const step = gap * (1 + this._shown.size % 6);
        return {x: left + step, y: top + step, width, height};
    }

    stop() {
        this._unlisten.forEach(stop => stop());
        this._settings.disconnectObject(this);
        global.display.disconnectObject(this);
        [...this._shown.values()].forEach(floating => floating.destroy());
    }
}
