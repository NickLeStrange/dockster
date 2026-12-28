// SPDX-License-Identifier: GPL-2.0-or-later
//
// The drawings on a picture or on the screen, each a layer above the one before: making them, choosing one to move,
// resize, bend or give another look, and undoing that. It knows places in px of the picture, and nothing of windows.

import Cairo from 'cairo';

import {bendTo, canBend, courseOf, draw, extent, frameOf, isByHand, isIn, isLine, isShape, moved, resized,
    touches} from './drawings.js';

const HANDLE = 5; // px on the screen, half of one
const SMALLEST = 8; // px, of text and emoji
const COPY_BESIDE = 16; // px on the screen
const ACCENT = [0.21, 0.52, 0.89];
const LOOKS = {style: ({kind}) => kind === 'arrow', dash: d => !['text', 'emoji'].includes(d.kind), fill: isShape,
    width: ({kind}) => kind !== 'emoji', colour: ({kind}) => kind !== 'emoji'};
const keepsShape = ({kind}) => ['text', 'emoji'].includes(kind);

/** Whether this kind has that to choose: 'style', 'dash', 'fill', 'width' or 'colour'. */
export const has = (look, kind) => LOOKS[look]({kind}) && !['select', 'eraser'].includes(kind);

export class Layers {
    /** changed(): something looks another way, or another is chosen */
    constructor(changed) {
        this._changed = changed;
        this._cr = new Cairo.Context(new Cairo.ImageSurface(Cairo.Format.A8, 1, 1)); // to measure with
        this.items = []; // from the back to the front
        this.kind = 'pen';
        this.look = {colour: [0, 0, 0], width: 5, style: 'open', dash: 'solid', fill: 'none'}; // of what is drawn next
        this.unit = 1; // px of the picture that one on the screen is
        this.state = 0; // each change is another
        this._newest = this._ids = 0;
        this._past = []; // what undo goes back to: {items, state}
        this._future = [];
    }

    // ---- What there is ----

    get selected() {
        return this.items.find(({id}) => id === this._selectedId) ?? null;
    }

    select(id) {
        this._selectedId = id;
        this._tag = null;
        const {selected} = this;
        if (selected) {
            for (const look of Object.keys(this.look)) {
                if (LOOKS[look](selected) && selected[look] !== undefined)
                    this.look[look] = look === 'width' ? selected.width / this.unit : selected[look];
            }
        }
        this._changed();
    }

    setKind(kind) {
        this.kind = kind;
        if (kind !== 'select')
            this._selectedId = null;
        this._changed();
    }

    /** The kind whose looks there are to choose. */
    get kindToLook() {
        return this.selected?.kind ?? this.kind;
    }

    /** All to be seen now, also what is being drawn or changed. */
    get showing() {
        const {_held: held, _now: now} = this;
        const items = held ? this.items.map(item => item === held.from ? held.to : item) : this.items;
        return [...items, ...now ? [now] : []].filter(({isHidden}) => !isHidden);
    }

    /** It is still being drawn or changed. */
    isMoving(drawing) {
        return drawing === this._now || drawing === this._held?.to;
    }

    get isBusy() {
        return Boolean(this._held || this._now);
    }

    /** What it takes up: [left, top, right, bottom]. */
    extentOf(drawing) {
        return extent(this._cr, drawing);
    }

    // ---- Changes ----

    /** tag: changes in a row with the same one are undone together */
    _change(items, tag = null) {
        if (!tag || tag !== this._tag)
            this._past.push({items: this.items, state: this.state});
        this._tag = tag;
        this._future = [];
        this.items = items;
        this.state = ++this._newest;
        this._changed();
    }

    _replace(from, to, tag) {
        this._change(this.items.map(item => item === from ? to : item), tag);
    }

    /** Something else than the drawings is another. */
    touch() {
        this.state = ++this._newest;
    }

    get canUndo() {
        return this._past.length > 0;
    }

    get canRedo() {
        return this._future.length > 0;
    }

    undo() {
        this._step(this._past, this._future);
    }

    redo() {
        this._step(this._future, this._past);
    }

    _step(from, to) {
        if (!from.length || this._held || this._now)
            return;
        to.push({items: this.items, state: this.state});
        ({items: this.items, state: this.state} = from.pop());
        this._tag = null;
        this._changed();
    }

    /** look: {colour} and so on: of the one that is chosen, and of what is drawn next. */
    setLook(look) {
        Object.assign(this.look, look);
        const {selected} = this, [key] = Object.keys(look);
        if (selected && LOOKS[key](selected)) {
            const value = key === 'width' ? look.width * this.unit : look[key];
            // (a curved arrow is as bent as it was made; another one keeps what the user bent)
            const bend = key === 'style' && !selected.bend ? {bend: undefined} : {};
            this._replace(selected, {...selected, [key]: value, ...bend}, `${key} ${selected.id}`);
        } else {
            this._changed();
        }
    }

    _add(drawing) {
        const made = {...drawing, id: ++this._ids};
        this._selectedId = isByHand(made) ? null : made.id;
        this._change([...this.items, made]);
    }

    get _newLook() {
        const {width, ...look} = this.look;
        return {...look, width: width * this.unit};
    }

    addText(at, text) {
        this._add({...this._newLook, kind: 'text', points: [at], text});
    }

    setText(drawing, text) {
        this._replace(drawing, {...drawing, text});
    }

    /** size: px on the screen */
    addEmoji([x, y], text, size) {
        const half = size * this.unit / 2;
        this._add({...this._newLook, kind: 'emoji', points: [[x - half, y - half], [x + half, y + half]], text});
        this.kind = 'select';
        this._changed();
    }

    remove(drawing = this.selected) {
        if (drawing)
            this._change(this.items.filter(item => item !== drawing));
    }

    clear() {
        if (this.items.length)
            this._change([]);
    }

    duplicate(drawing = this.selected) {
        if (drawing)
            this._add(moved(drawing, COPY_BESIDE * this.unit, COPY_BESIDE * this.unit));
    }

    /** by: layers further to the front, or to the back if less than 0 */
    raise(drawing, by) {
        const from = this.items.indexOf(drawing), to = Math.max(0, Math.min(this.items.length - 1, from + by));
        if (from !== to)
            this._change(this.items.filter(item => item !== drawing).toSpliced(to, 0, drawing));
    }

    setHidden(drawing, isHidden) {
        this._replace(drawing, {...drawing, isHidden});
    }

    /** By this many px on the screen, with the arrow keys. */
    nudge(dx, dy) {
        const {selected} = this;
        if (selected)
            this._replace(selected, moved(selected, dx * this.unit, dy * this.unit), `nudge ${selected.id}`);
        return Boolean(selected);
    }

    // ---- With the pointer ----

    /** What the chosen one is held by: [{at, x, y: which side of its frame} or {at, end: 'a', 'b' or 'middle'}] */
    get handles() {
        const drawing = this._held?.to ?? this.selected;
        if (!drawing || drawing.isHidden)
            return [];
        if (isLine(drawing)) {
            const course = courseOf(drawing);
            return ['a', 'b', ...canBend(drawing) ? ['middle'] : []].map(end => ({end, at: course[end]}));
        }
        const [left, top, right, bottom] = frameOf(this._cr, drawing);
        const sides = keepsShape(drawing) ? [0, 1] : [0, 0.5, 1];
        return sides.flatMap(x => sides.map(y => ({x, y, at: [left + (right - left) * x, top + (bottom - top) * y]})))
            .filter(({x, y}) => x !== 0.5 || y !== 0.5);
    }

    /** On a small one there must be room left to take it by, to move it. */
    _handleAt([x, y], near) {
        const [left, top, right, bottom] = frameOf(this._cr, this.selected);
        near = Math.min(near, Math.max(right - left, bottom - top) / 3);
        return this.handles.map(handle => [Math.hypot(handle.at[0] - x, handle.at[1] - y), handle])
            .filter(([far]) => far <= near).sort(([a], [b]) => a - b)[0]?.[1];
    }

    /** The drawing in front at this place. For one that is only an outline, within it counts too if nothing else is. */
    drawingAt(at, near) {
        const seen = this.items.filter(({isHidden}) => !isHidden).reverse();
        return seen.find(item => touches(this._cr, item, at, near)) ??
            seen.find(item => isShape(item) && isIn(this.extentOf(item), at)) ?? null;
    }

    /** near: how far off is close enough, in px of the picture. What a press here would do: */
    holdAt(at, near) {
        const {selected} = this;
        if (this.kind === 'eraser')
            return 'erase';
        if (selected && !selected.isHidden) {
            if (this._handleAt(at, near * 2))
                return 'handle';
            if (touches(this._cr, selected, at, near))
                return 'move';
        }
        if (this.kind === 'select' || this.kind === 'emoji')
            return this.drawingAt(at, near) ? 'move' : 'none';
        return this.kind === 'text' ? 'text' : 'draw';
    }

    /** Returns what it is, as holdAt(). For 'text' the caller asks for the words. */
    begin(at, near) {
        const hold = this.holdAt(at, near);
        this._near = near;
        if (hold === 'erase') {
            this._erase(at);
        } else if (hold === 'handle') {
            this._hold(this.selected, at, this._handleAt(at, near * 2));
        } else if (hold === 'move') {
            const drawing = this.selected && touches(this._cr, this.selected, at, near)
                ? this.selected : this.drawingAt(at, near);
            if (drawing !== this.selected)
                this.select(drawing.id);
            this._hold(drawing, at, null);
        } else {
            this._selectedId = null;
            if (hold === 'draw')
                this._now = {...this._newLook, kind: this.kind, points: [at]};
        }
        this._changed();
        return hold;
    }

    _hold(from, at, handle) {
        this._held = {from, to: from, at, handle};
    }

    /** isEven: as wide as it is high, or straight (with Shift held) */
    go(at, isEven = false) {
        const {_held: held, _now: now} = this;
        if (this.kind === 'eraser') {
            this._erase(at);
        } else if (held) {
            held.to = held.handle ? this._pulled(held, at, isEven)
                : moved(held.from, at[0] - held.at[0], at[1] - held.at[1]);
        } else if (now) {
            // Of a drawing by hand all points count.
            now.points = isByHand(now) ? [...now.points, at] : [now.points[0], isEven ? even(now, at) : at];
        }
        this._changed();
    }

    end() {
        const {_held: held, _now: now} = this;
        this._held = this._now = null;
        if (held && held.to !== held.from)
            this._replace(held.from, held.to);
        else if (now && (now.points.length > 1 || isByHand(now)))
            this._add(now);
        else
            this._changed();
    }

    /** What is held by a handle, with that at another place. */
    _pulled({from, handle}, at, isEven) {
        if (handle.end === 'middle')
            return {...from, bend: bendTo(from, at)};
        if (handle.end) {
            const a = from.points[0], b = from.points.at(-1), place = isEven
                ? even({kind: from.kind, points: [handle.end === 'a' ? b : a]}, at) : at;
            return {...from, points: handle.end === 'a' ? [place, b] : [a, place]};
        }
        const was = frameOf(this._cr, from), box = [...was], {x, y} = handle;
        const [width, height] = [was[2] - was[0], was[3] - was[1]];
        if (keepsShape(from) || isEven && x !== 0.5 && y !== 0.5) {
            // As far as the pointer is from the corner across, in its direction.
            const [ox, oy] = [x ? was[0] : was[2], y ? was[1] : was[3]];
            const [sx, sy] = [x ? width : -width, y ? height : -height];
            const least = Math.min(1, SMALLEST / Math.max(1, Math.min(width, height)));
            const by = Math.max(least, ((at[0] - ox) * sx + (at[1] - oy) * sy) / (sx * sx + sy * sy || 1));
            box[x ? 2 : 0] = ox + sx * by;
            box[y ? 3 : 1] = oy + sy * by;
        } else {
            if (x !== 0.5)
                box[x ? 2 : 0] = at[0];
            if (y !== 0.5)
                box[y ? 3 : 1] = at[1];
        }
        const to = resized(from, was, box);
        if (from.kind !== 'text')
            return to;
        // Words are held by the corner across, however large their font has them now.
        const now = frameOf(this._cr, to);
        return moved(to, x ? was[0] - now[0] : was[2] - now[2], y ? was[1] - now[1] : was[3] - now[3]);
    }

    _erase(at) {
        const left = this.items.filter(item => item.isHidden || !touches(this._cr, item, at, this._near));
        if (left.length < this.items.length)
            this._change(left, 'erase');
    }

    // ---- For the screen ----

    /** The frame and handles of the chosen one. cr: in px of the picture */
    drawHandles(cr) {
        const drawing = this._held?.to ?? this.selected, {unit} = this;
        if (!drawing || drawing.isHidden)
            return;
        cr.save();
        cr.setLineWidth(1.5 * unit);
        cr.setSourceRGB(...ACCENT);
        if (!isLine(drawing)) {
            const [left, top, right, bottom] = frameOf(this._cr, drawing);
            cr.rectangle(left, top, right - left, bottom - top);
            cr.setDash([4 * unit, 3 * unit], 0);
            cr.stroke();
            cr.setDash([], 0);
        }
        for (const {at} of this.handles) {
            cr.newSubPath();
            cr.arc(...at, HANDLE * unit, 0, 2 * Math.PI);
            cr.setSourceRGB(1, 1, 1);
            cr.fillPreserve();
            cr.setSourceRGB(...ACCENT);
            cr.stroke();
        }
        cr.restore();
    }

    draw(cr) {
        this.showing.forEach(drawing => draw(cr, drawing));
    }

    destroy() {
        this._cr.$dispose();
    }
}

/** The place nearest to `at` that makes a shape as wide as high, or a line straight or at 45 degrees. */
function even({kind, points: [[ax, ay]]}, [x, y]) {
    const [dx, dy] = [x - ax, y - ay];
    if (isLine({kind})) {
        const step = Math.PI / 4, angle = Math.round(Math.atan2(dy, dx) / step) * step, far = Math.hypot(dx, dy);
        return [ax + Math.cos(angle) * far, ay + Math.sin(angle) * far];
    }
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    return [ax + (dx < 0 ? -size : size), ay + (dy < 0 ? -size : size)];
}
