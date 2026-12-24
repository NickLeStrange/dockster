// SPDX-License-Identifier: GPL-2.0-or-later
//
// Shows where an icon dragged over the dock will go, while it is dragged:
//   between two icons: they move apart, and a frame with a faint picture of it stands in the gap;
//   onto the middle of an app or app folder: that one swells in a frame, and a label says what letting go does.
//
// Nothing is laid out while dragging: icons are only shifted (translation), so where they are laid out stays put to
// count from. What the pointer is on is decided from where the icons are going, not from where they are at the moment,
// and an icon that moves aside leaves the pointer over the gap it has made, so nothing flickers.

import Clutter from 'gi://Clutter';
import Shell from 'gi://Shell';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const MOVE_MS = 160;
const EDGE = 0.25; // of an icon, on either side: next to it; the middle is on it
const TAKER_EDGE = 0.06; // of one that does something with what is put on it (the workspace switcher)
const SWELL = 1.14;
const LABEL_GAP = 10; // px

/** The pointer is at `along`: what is under it, {item, part: 0..1 of the way across it}, or null. */
export function under(along, boxes) {
    const box = boxes.find(b => along >= b.start && along < b.end);
    return box ? {item: box.item, part: (along - box.start) / (box.end - box.start)} : null;
}

/** Marks the icon that what is dragged would go onto. */
export function markTarget(icon, on) {
    if (on)
        icon.add_style_class_name('dockster-drop-onto');
    else
        icon.remove_style_class_name('dockster-drop-onto');
    const scale = on ? SWELL : 1;
    icon.ease({scale_x: scale, scale_y: scale, duration: MOVE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
}

/** A label next to the dock, `middle` px along it. */
export function labelBeside(dock, text, middle) {
    const label = new St.Label({style_class: 'dockster-label', text});
    Main.uiGroup.add_child(label);
    Shell.util_set_hidden_from_pick(label, true); // the drag goes by what is under the pointer
    const [, width] = label.get_preferred_width(-1);
    const [, height] = label.get_preferred_height(-1);
    const m = dock.monitor;
    const [x, y] = {
        bottom: [dock.x + middle - width / 2, dock.y - height - LABEL_GAP * 2],
        left: [dock.x + dock.width + LABEL_GAP * 2, dock.y + middle - height / 2],
        right: [dock.x - width - LABEL_GAP * 2, dock.y + middle - height / 2],
    }[dock.position];
    label.set_position(Math.round(Math.max(m.x, Math.min(x, m.x + m.width - width))), Math.round(y));
    return label;
}

export class DragPreview {
    constructor(dock) {
        this._dock = dock;
        this._source = null;
        this._index = null; // where it goes among the others; null: nowhere yet (it stays where it is)
        this._after = false; // the gap is right after the one before it, not before the next (there may be a line between)
        this._onto = null; // the icon it goes onto
        this._frame = null;
        this._label = null;
    }

    get active() {
        return this._source !== null;
    }

    /** Where it would go now: {onto: key, taker: the icon if it does something of its own with it}, {before: key or null
     * for the end}, or null: nowhere. */
    get target() {
        if (this._onto)
            return {onto: this._onto.placeKey, taker: this._onto.describeApp(this._source.app) ? this._onto : null};
        if (this._index === null)
            return null;
        return {before: this._others()[this._index]?.placeKey ?? null};
    }

    /** What is dragged, as it is on this dock: it may come from another display's. */
    _isOwn(item) {
        return Boolean(this._source?.placeKey) && item.placeKey === this._source.placeKey;
    }

    /** All it can go between, in order. */
    _others() {
        return this._dock.placedItems.filter(item => !this._isOwn(item));
    }

    _measure() {
        const dock = this._dock;
        const items = dock.zoomItems;
        const boxes = items.map(item => {
            const b = item.get_allocation_box();
            return dock.vertical ? {item, start: b.y1, end: b.y2} : {item, start: b.x1, end: b.x2};
        });
        const spacing = dock.get_theme_node().get_length('spacing');
        const own = items.findIndex(item => this._isOwn(item));
        const length = own < 0 ? dock.itemLength : boxes[own].end - boxes[own].start;
        return {items, boxes, spacing, step: length + spacing, own};
    }

    /** How far each item on the dock moves to make the gap, and where the gap is. */
    _arrange() {
        const {items, boxes, spacing, step, own} = this._measure();
        const others = this._others();
        const shifts = items.map(() => 0);
        const stays = this._index === null || !this._source;
        if (stays && own < 0)
            return {boxes, shifts, gap: null, grown: 0, step, spacing};
        // Before which item the gap comes.
        let at;
        if (stays)
            at = own;
        else if (this._after && this._index > 0)
            at = items.indexOf(others[this._index - 1]) + 1;
        else if (this._index < others.length)
            at = items.indexOf(others[this._index]);
        else
            at = others.length ? items.indexOf(others.at(-1)) + 1 : 0;
        if (!stays && !(this._index < others.length && !this._after)) {
            while (items[at]?.window && !this._isOwn(items[at - 1]))
                at++; // past the icons of that app's windows (windowIcons.js)
        }
        items.forEach((_item, i) => {
            if (own < 0)
                shifts[i] = i < at ? -step / 2 : step / 2;
            else if (i >= at && i < own)
                shifts[i] = step;
            else if (i > own && i < at)
                shifts[i] = -step;
        });
        let start;
        const previous = boxes.findLastIndex((_b, i) => i < at && i !== own);
        if (at === own || at === own + 1 && own >= 0)
            start = boxes[own].start;
        else if (previous >= 0)
            start = boxes[previous].end + shifts[previous] + spacing;
        else
            start = boxes[at].start + shifts[at] - step;
        return {boxes, shifts, gap: start, grown: own < 0 ? step / 2 : 0, step, spacing};
    }

    /** The icon dragged is over the dock, `along` px from its start. */
    motion(source, along) {
        if (this._source !== source)
            this._begin(source);
        const {boxes, shifts, spacing} = this._arrange();
        const hit = under(along, boxes.flatMap(({item, start, end}, i) => this._isOwn(item) ? []
            : [{item, start: start + shifts[i] - spacing / 2, end: end + shifts[i] + spacing / 2}]));
        const others = this._others();
        this._keys = others.map(i => i.placeKey).join();
        let [index, after, onto] = [this._index, this._after, null];
        if (hit) {
            const at = others.indexOf(hit.item);
            const takes = this._dock.iconDrops.canCombine(source, hit.item);
            const edge = takes && hit.item.describeApp(source.app) ? TAKER_EDGE : EDGE;
            if (takes && hit.part > edge && hit.part < 1 - edge) {
                onto = hit.item;
            } else if (at >= 0) {
                after = hit.part >= 0.5;
                index = after ? at + 1 : at;
            } else { // a line between two sections, or a single window, which goes with its app
                const items = this._dock.zoomItems;
                after = Boolean(hit.item.window) || hit.part < 0.5;
                index = others.filter(item => items.indexOf(item) < items.indexOf(hit.item)).length;
            }
        } else if (index === null && !this._dock.zoomItems.some(item => this._isOwn(item))) {
            index = others.findLastIndex(item => item.app || item.group) + 1; // next to the other apps
            after = true;
        }
        if (!this._dock.iconDrops.canPlace(source))
            index = null;
        const text = onto ? this._dock.iconDrops.describeCombining(source, onto) : this.text;
        if (index !== this._index || after !== this._after || onto !== this._onto || text !== this.text || !this._shown) {
            this._index = index;
            this._after = after;
            this._setOnto(onto);
            this._show();
        }
    }

    /** It has left the dock: back to how it was, the frame where the icon came from. */
    leave() {
        if (!this.active || this._index === null && !this._onto)
            return;
        this._index = null;
        this._setOnto(null);
        this._show();
    }

    /** The dock has been put together again meanwhile (an app has opened or closed). */
    refresh() {
        if (!this.active)
            return;
        // With other icons than before, what is under the pointer is only known when it moves.
        if (this._others().map(i => i.placeKey).join() !== this._keys) {
            this._index = null;
            this._onto = null;
        }
        this._show();
    }

    _begin(source) {
        this.end({animate: false});
        this._source = source;
        this._dock.previews.close();
        this._dock.zoom.reset();
        this._hidden = this._dock.zoomItems.find(item => this._isOwn(item));
        if (this._hidden)
            this._hidden.child.opacity = 0;
    }

    _setOnto(icon) {
        if (icon === this._onto)
            return;
        if (this._onto)
            markTarget(this._onto, false);
        this._onto = icon;
        if (icon)
            markTarget(icon, true);
    }

    _show() {
        const dock = this._dock;
        const {boxes, shifts, gap, grown, step, spacing} = this._arrange();
        const along = dock.vertical ? 'translation_y' : 'translation_x';
        boxes.forEach(({item}, i) => item.ease({[along]: shifts[i], duration: MOVE_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD}));
        dock.setSpread(grown, grown);
        this._shown = true;

        // The frame in the gap; not while it goes onto an icon.
        if (gap === null || this._onto) {
            this._frame?.ease({opacity: 0, duration: MOVE_MS});
        } else {
            const like = boxes.find(b => b.item.setZoom).item.get_allocation_box();
            const place = dock.vertical ? {x: like.x1, y: gap} : {x: gap, y: like.y1};
            if (!this._frame) {
                this._frame = new St.Bin({style_class: 'dockster-drop-frame', opacity: 0});
                const picture = this._source.makePicture?.(dock.iconSize) ?? this._source.getDragActor();
                picture.opacity = 110;
                this._frame.set_child(picture);
                dock.backdrop.boxActor.add_child(this._frame);
                this._frame.set_position(place.x, place.y);
            }
            this._frame.set_size(...dock.vertical ? [like.x2 - like.x1, step - spacing] : [step - spacing, like.y2 - like.y1]);
            this._frame.ease({...place, opacity: 255, duration: MOVE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        }
        const text = this._onto ? dock.iconDrops.describeCombining(this._source, this._onto)
            : this._index === null ? null : dock.iconDrops.describePlacing(this._source);
        this._say(text, this._onto, gap);
    }

    /** A label next to the dock, by the icon or the gap. */
    _say(text, icon, gap) {
        this._label?.destroy();
        this._label = null;
        this.text = text;
        if (!text)
            return;
        const {boxes, shifts, step} = this._arrange();
        const i = boxes.findIndex(b => b.item === icon);
        this._label = labelBeside(this._dock, text, icon ? (boxes[i].start + boxes[i].end) / 2 + shifts[i] : gap + step / 2);
    }

    /** The drag is over. Dropped, the dock is as it was shown already: straight there. Else everything goes back. */
    end({animate = true} = {}) {
        if (!this.active)
            return;
        this._setOnto(null);
        this._source = this._index = null;
        this._shown = false;
        this._frame?.destroy();
        this._label?.destroy();
        this._frame = this._label = this.text = null;
        const dock = this._dock;
        for (const item of dock.zoomItems) {
            item.remove_transition('translation-x');
            item.remove_transition('translation-y');
            if (animate) {
                item.ease({translation_x: 0, translation_y: 0, duration: MOVE_MS, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
            } else {
                item.set({translation_x: 0, translation_y: 0});
                item.remove_transition('scale-x');
                item.remove_transition('scale-y');
                item.set_scale(1, 1);
            }
        }
        if (this._hidden && dock.contains(this._hidden))
            this._hidden.child.opacity = 255;
        this._hidden = null;
        dock.setSpread(0, 0);
    }
}
