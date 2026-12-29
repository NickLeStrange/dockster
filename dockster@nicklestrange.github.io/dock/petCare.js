// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pet's bowls, litter box, cat tree and cardboard box on the screen: a click fills or cleans one, or sends the pet
// there, and they can be dragged along the ground. They stand behind the windows, or before them while a maximised one
// would cover them all; one that the pet uses comes to the front meanwhile. How full they are is part of what the pet
// has in mind (petMind.js).

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_, N_} from '../shared/language.js';
import {groundAt, landing} from '../shared/petGround.js';
import {
    drawFront, drawFumes, drawThing, FUME_FRAMES, LITTER_UP, PERCH_HALF, PERCHES, SPOTS,
} from '../shared/petThings.js';
import {PetBall} from './petBall.js';
import {makePicture, setPicture} from './petPicture.js';
import {onDrag} from './pointerDrag.js';
import {setPlaced} from './reading.js';

const PLACES = 'pet-places';
const FUME_MS = 140;
const EDGE = 16; // px of the drawing between the end of the ground, for the pet's middle, and what is beside it
/** Where each is until it is dragged: px of the drawing, from the left end of the display or, below 0, the right. */
const HOMES = {food: 46, water: 76, box: 124, litter: -50, tree: -114};
const NAMES = {food: N_('Food bowl'), water: N_('Water bowl'), litter: N_('Litter box'), tree: N_('Cat tree'),
    box: N_('Cardboard box')};
const LAIRS = new Set(['tree', 'box']); // a click sends it there
export const NEEDS = ['food', 'water', 'litter'];
const [ASIDE, OVER] = [34, 60]; // px of the drawing from the tree, sideways and over it: there the pet is still at it
const [IN, SHAKE_MS] = [11, 55]; // px of the drawing from the box's middle: there it is in it; once to the side
const {EVENT_PROPAGATE} = Clutter;

export class PetCare {
    /** pets: pets.js; front: the pet's layer; kinds: which of them (HOMES) */
    constructor(pets, front, kinds) {
        this._pets = pets;
        this._front = front;
        this._raised = new Set();
        this._fumeId = this._fume = 0;
        this._back = new St.Widget({layout_manager: new Clutter.FixedLayout()});
        this._isAbove = false; // the windows
        global.window_group.add_child(this._back);
        setPlaced(this._back);
        this._back.connect('destroy', () => (this._back = null)); // (also at logout)
        this._things = Object.fromEntries(kinds.map(kind => [kind, this._make(kind)]));
        global.display.connectObject('restacked', () => this._restack(), this);
        this._restack();
    }

    _make(kind) {
        const actor = new St.Widget({reactive: true, accessible_name: _(NAMES[kind])}), picture = makePicture();
        const thing = {kind, actor, picture, x: 0, y: 0, isDragged: false};
        actor.add_child(picture);
        if (kind === 'litter') {
            thing.fumes = makePicture();
            thing.poops = []; // [{x, covered}]: petThings.js
            actor.add_child(thing.fumes);
            actor.connect('notify::mapped', () => this._syncFumes());
        }
        if (drawFront(kind)) {
            thing.front = makePicture(); // over the pet, while that is in it; a click goes through it
            thing.front.hide();
            this._front.add_child(thing.front);
            thing.front.connect('destroy', () => (thing.front = null));
        }
        if (kind === 'tree')
            this.ball = new PetBall(this._pets, actor);
        this._back.add_child(actor);
        let isPressed = false;
        actor.connect('button-press-event', (_a, event) => {
            isPressed = event.get_button() === Clutter.BUTTON_PRIMARY;
            return EVENT_PROPAGATE;
        });
        actor.connect('button-release-event', () => {
            if (isPressed && !thing.isDragged)
                this.tend(kind);
            isPressed = false;
            return EVENT_PROPAGATE;
        });
        actor.connect('destroy', () => (thing.actor = null));
        onDrag(actor, {
            begun: () => {
                thing.isDragged = true;
                thing.isRidden = kind === 'box' && this.isInBox();
                if (this._raised.has(kind) && !thing.isRidden)
                    this._pets.pet.follow('drop'); // it is no longer where the pet thought
            },
            moved: (_dx, _dy, x) => {
                this._save(kind, x);
                this.place();
                if (thing.isRidden)
                    this._pets.pet.ride(thing.x, thing.y);
            },
            ended: () => {
                thing.isDragged = thing.isRidden = false;
                this.lower();
            },
        });
        return thing;
    }

    /** Fills a bowl, or cleans the litter box. */
    tend(kind) {
        if (LAIRS.has(kind)) {
            this._pets.pet?.see(kind);
            return;
        }
        this._pets.mind.tend(kind);
        this.sync();
        this._pets.tell();
        this._pets.pet?.see(kind);
    }

    /** Whether there is one. */
    has(kind) {
        return kind in this._things;
    }

    // ---- Where they are ----

    get _places() {
        return this._pets.settings.get_value(PLACES).recursiveUnpack();
    }

    _save(kind, x) {
        const {x: left, width} = this._display, places = {...this._places, [kind]: (x - left) / width};
        this._pets.settings.set_value(PLACES, new GLib.Variant('a{sd}', places));
    }

    get _display() {
        const {x, y} = this._pets.pet ?? {x: 0, y: 0};
        return this._pets.displayAt(x, y);
    }

    /** On the ground of the display that the pet is on. */
    place(surfaces = this._pets.surfacesOn(this._display)) {
        const display = this._display, {px, paws} = this._pets, places = this._places;
        if (!display || !this._back)
            return;
        this._syncAbove(display);
        for (const thing of Object.values(this._things)) {
            const {kind, actor} = thing, home = HOMES[kind] * px;
            const x = display.x + (places[kind] === undefined ? home < 0 ? display.width + home : home
                : places[kind] * display.width);
            const ground = groundAt(surfaces, x);
            if (!ground || !actor)
                continue;
            // Not half behind the dock; and on it, not half beside it.
            const isOnDock = surfaces.some(({rect, part, y}) => !rect && !part && y > ground.y);
            const room = Math.max(0, actor.width / 2 - (isOnDock ? 0 : EDGE * px));
            const [left, right] = [ground.left + room, ground.right - room];
            thing.x = left > right ? (left + right) / 2 : Math.min(right, Math.max(left, x));
            thing.y = ground.y;
            actor.set_position(Math.round(thing.x - actor.width / 2), Math.round(thing.y + paws - actor.height));
            thing.front?.set_position(actor.x, actor.y);
        }
    }

    /** {x, y} of that one, on the ground */
    spot(kind) {
        const {x, y} = this._things[kind];
        return {x, y};
    }

    /** As full as they are. */
    sync() {
        const {px, mind} = this._pets;
        if (!this._back)
            return;
        for (const {kind, actor, picture, front, poops} of Object.values(this._things)) {
            if (!actor)
                continue;
            const level = mind.supplies[kind] ?? 0;
            if (poops) { // those of the last time are covered
                poops.length = Math.min(poops.length, level);
                while (poops.length < level)
                    poops.push({x: this._freeSpot(SPOTS), covered: 1});
            }
            if (front)
                setPicture(front, drawFront(kind), px);
            const drawn = drawThing(kind, level, poops);
            setPicture(picture, drawn, px);
            actor.set_size(drawn.width * px, drawn.height * px);
            if (kind === 'tree')
                this.ball.hang();
        }
        this.place();
        this._syncFumes();
    }

    // ---- In front of the windows, or behind ----

    /** The pet goes there: that one in front of all windows, and of the pet unless that gets onto it. */
    raise(kind) {
        this.lower();
        if (this._raised.has(kind))
            return;
        this._raised.add(kind);
        this._move(kind, this._front);
        this._pets.forget();
    }

    /** Behind the windows again, but for what the pet is on, or the user has hold of. */
    lower() {
        for (const kind of this._raised) {
            if (this._things[kind].isDragged || kind === 'tree' && this._isAtTree(this._pets.pet) ||
                kind === 'box' && this._isOverBox(this._pets.pet, IN))
                continue;
            this._raised.delete(kind);
            this._move(kind, this._back);
            this._pets.forget();
        }
    }

    _isAtTree({x, y}) {
        const {tree} = this._things, {px} = this._pets, up = tree ? (tree.y - y) / px : 0;
        return up > 10 && up < PERCHES.top.high + OVER && Math.abs(x - tree.x) < ASIDE * px;
    }

    /** With nothing in between. far: px of the drawing to either side */
    _isOverBox({x, y, surfaces}, far) {
        const {box} = this._things, {px} = this._pets;
        return Boolean(box) && Math.abs(x - box.x) < far * px && Math.abs(landing(surfaces, x, y).y - box.y) < px;
    }

    /** The pet sits in its cardboard box. */
    isInBox() {
        const {pet, px} = this._pets, {box} = this._things;
        return this._raised.has('box') && this._isOverBox(pet, IN) && box.y - pet.y < 3 * px;
    }

    /** It moves about in there. */
    shake() {
        for (const actor of [this._things.box.actor, this._things.box.front]) {
            actor?.ease({
                translation_x: this._pets.px, duration: SHAKE_MS, repeatCount: 5, autoReverse: true,
                onStopped: () => (actor.translation_x = 0),
            });
        }
    }

    /** The user drops the pet: onto the tree or into the box, if that is there. */
    catch(pet) {
        if (this._isOverBox(pet, ASIDE / 2)) {
            this.raise('box');
            pet.x = this._things.box.x;
            return;
        }
        if (this._isAtTree(pet))
            this.raise('tree');
    }

    /** What the tree has to be on, as in petGround.js; only while it is in front. */
    get perches() {
        const {tree} = this._things, {px} = this._pets;
        return !this._raised.has('tree') || tree.isDragged ? [] : Object.entries(PERCHES).map(([part, {high, x}]) => {
            const middle = tree.x + x * px;
            const [left, right] = [middle - PERCH_HALF * px, middle + PERCH_HALF * px];
            return {y: tree.y - high * px, left, right, rect: null, part};
        });
    }

    _move(kind, layer) {
        const {actor, front} = this._things[kind];
        if (!actor || !layer)
            return;
        actor.get_parent().remove_child(actor);
        if (kind === 'tree' || front)
            layer.insert_child_at_index(actor, 0);
        else
            layer.add_child(actor);
        if (front) {
            front.visible = layer === this._front;
            this._front.set_child_above_sibling(front, null);
            this._pets.toys?.stack(front.visible);
        }
    }

    /** Before the windows, if one is maximised there. */
    _syncAbove(display) {
        const isAbove = this._pets.isCoveredOn(display);
        if (isAbove === this._isAbove)
            return;
        this._isAbove = isAbove;
        this._back.get_parent().remove_child(this._back);
        if (isAbove)
            Main.layoutManager.uiGroup.insert_child_above(this._back, global.window_group);
        else
            global.window_group.insert_child_above(this._back, Main.layoutManager._backgroundGroup);
        this._restack();
        this.syncShown();
    }

    /** Before the windows, it is only there while the pet is. */
    syncShown() {
        if (this._back)
            this._back.visible = !this._isAbove || this._pets.isShown;
    }

    /** Just over what else is on the desktop. */
    _restack() {
        const layer = this._pets.desktopLayer;
        if (!this._isAbove && layer && this._back && this._back.get_previous_sibling() !== layer)
            global.window_group.set_child_above_sibling(this._back, layer);
    }

    // ---- In the box ----

    /** Where it can go next, of those: px of the drawing from the box's middle. */
    _freeSpot(spots) {
        const {poops} = this._things.litter, far = x => Math.min(...poops.map(one => Math.abs(one.x - x)), 99);
        return spots.find(x => far(x) > 6) ?? spots[0];
    }

    /** side: 1 or -1, where the pet stands afterwards: it can reach that from there */
    spotFor(side) {
        return this._freeSpot([11 * side, 18 * side, 4 * side]);
    }

    /** It went there. */
    soil(x) {
        this._things.litter.poops.push({x, covered: 0});
        this._pets.mind.use('litter');
        this.sync();
    }

    /** Once more litter over the last one; 0 to 1 */
    cover(more) {
        const last = this._things.litter.poops.at(-1);
        if (!last)
            return;
        last.covered = Math.min(1, last.covered + more);
        this.sync();
    }

    // ---- The box smells ----

    _syncFumes() {
        const {actor, fumes} = this._things?.litter ?? {}, level = this._pets.mind.supplies.litter;
        const isMoving = Boolean(actor?.mapped && level && this._pets.pet?.canMove);
        if (actor) {
            fumes.visible = level > 0;
            this._drawFumes();
        }
        if (isMoving) {
            this._fumeId ||= GLib.timeout_add(GLib.PRIORITY_LOW, FUME_MS, () => {
                this._fume = (this._fume + 1) % FUME_FRAMES;
                this._drawFumes();
                return GLib.SOURCE_CONTINUE;
            });
        } else {
            this._stopFumes();
        }
    }

    _drawFumes() {
        const {actor, fumes, poops} = this._things.litter, {px} = this._pets;
        if (!poops.length || !actor)
            return;
        const drawn = drawFumes(poops.map(({x}) => x), this._fume);
        setPicture(fumes, drawn, px);
        fumes.set_position((actor.width - drawn.width * px) / 2, actor.height - (LITTER_UP + 2 + drawn.height) * px);
    }

    _stopFumes() {
        if (this._fumeId)
            GLib.Source.remove(this._fumeId);
        this._fumeId = 0;
    }

    destroy() {
        this._stopFumes();
        global.display.disconnectObject(this);
        Object.values(this._things).forEach(({actor, front}) => {
            front?.destroy();
            actor?.destroy();
        });
        this._stopFumes(); // (they are looked at as the box goes)
        this._back?.destroy();
    }
}
