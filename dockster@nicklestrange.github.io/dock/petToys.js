// SPDX-License-Identifier: GPL-2.0-or-later
//
// The pet's toys on the screen: a ball of yarn and a mouse. They can be thrown, and the pet plays with them; how they
// move is in petToy.js. Only while one moves it follows the frames of the screen.

import GLib from 'gi://GLib';
import St from 'gi://St';

import {_, N_} from '../shared/language.js';
import {drawToy, TOYS} from '../shared/petThings.js';
import {isStill, move} from '../shared/petToy.js';
import {makePicture, setPicture} from './petPicture.js';
import {onDrag} from './pointerDrag.js';

const NAMES = {yarn: N_('Ball of yarn'), mouse: N_('Toy mouse')};
const TURNS = 12; // pictures for once round
const LONGEST_S = 0.05;
const THROW_MS = 90; // how fast it goes is how far it came in this time

export class PetToys {
    /** pets: pets.js; layer: the pet's */
    constructor(pets, layer) {
        this._pets = pets;
        const {x, y, width, height} = pets.displayAt(pets.pet.x, pets.pet.y) ?? {x: 0, y: 0, width: 0, height: 0};
        this.all = Object.keys(TOYS).map((kind, i) => this._make(kind, layer, {
            x: x + width * (i ? 0.72 : 0.24), y: y + height * 0.6,
        }));
        this.look();
    }

    _make(kind, layer, at) {
        const actor = new St.Widget({reactive: true, accessible_name: _(NAMES[kind])}), picture = makePicture();
        const toy = {kind, actor, picture, ...at, vx: 0, vy: 0, angle: 0, faces: 1, half: TOYS[kind].half,
            isHeld: false, isMoving: false, last: 0, drawn: ''};
        actor.add_child(picture);
        layer.insert_child_at_index(actor, 0);
        let trail = [];
        actor.connect('destroy', () => (toy.actor = null)); // (also at logout)
        actor.connect('notify::mapped', () => this._wake(toy));
        onDrag(actor, {
            begun: () => {
                toy.isHeld = true;
                Object.assign(toy, {vx: 0, vy: 0});
                trail = [];
            },
            moved: (_dx, _dy, x, y) => {
                const now = GLib.get_monotonic_time() / 1000;
                trail = [...trail.filter(({ms}) => now - ms < THROW_MS), {x, y, ms: now}];
                Object.assign(toy, {x, y: y + toy.half * this._pets.px - this._pets.paws});
                this._place(toy);
            },
            ended: (x, y) => {
                const now = GLib.get_monotonic_time() / 1000, [from] = trail.filter(({ms}) => now - ms < THROW_MS);
                const s = from ? Math.max(0.016, (now - from.ms) / 1000) : 1;
                toy.isHeld = false;
                this.push(toy, from ? (x - from.x) / s : 0, from ? (y - from.y) / s : 0);
                this._pets.pet?.seeToy(toy);
            },
        });
        return toy;
    }

    /** px of the screen a second */
    push(toy, vx, vy) {
        Object.assign(toy, {vx, vy, faces: vx < 0 ? -1 : vx > 0 ? 1 : toy.faces});
        this._wake(toy);
    }

    _surfaces(toy) {
        return this._pets.surfacesAt(toy.x, toy.y);
    }

    /** It moves, if it has a reason to and may. */
    _wake(toy) {
        const {clock, px} = this._pets, {actor} = toy;
        if (!actor || toy.isMoving)
            return;
        this._place(toy);
        if (!actor.mapped || toy.isHeld || isStill(toy, this._surfaces(toy), px))
            return;
        if (!clock.time || this._pets.isPaused) {
            this._settle(toy);
            return;
        }
        toy.isMoving = true;
        toy.last = GLib.get_monotonic_time();
        clock.follow(actor, () => this._beat(toy), {always: true, isShort: true, isSteady: true});
    }

    /** Nothing moves on this PC now: at once where it ends. */
    _settle(toy) {
        for (let i = 0; i < 1000 && !isStill(toy, this._surfaces(toy), this._pets.px); i++)
            this._move(toy, 0.02);
        this._place(toy);
    }

    _beat(toy) {
        const now = GLib.get_monotonic_time(), seconds = Math.min(LONGEST_S, (now - toy.last) / 1e6);
        toy.last = now;
        if (!toy.isMoving)
            return;
        if (!toy.isHeld && (!this._pets.clock.time || this._pets.isPaused))
            this._settle(toy);
        else if (seconds > 0 && !toy.isHeld)
            this._move(toy, seconds);
        this._place(toy);
        if (toy.isHeld || !toy.actor?.mapped || isStill(toy, this._surfaces(toy), this._pets.px))
            this._rest(toy);
    }

    _rest(toy) {
        toy.isMoving = false;
        if (toy.actor)
            this._pets.clock.leave(toy.actor);
    }

    _move(toy, seconds) {
        move(toy, seconds, this._surfaces(toy), this._pets.displayAt(toy.x, toy.y), this._pets.px);
    }

    _place(toy) {
        const {kind, actor, picture, angle, faces} = toy, {px, paws} = this._pets;
        if (!actor)
            return;
        const turn = TOYS[kind].isRound ? ((Math.round(angle / 2 / Math.PI * TURNS) % TURNS) + TURNS) % TURNS : 0;
        const look = `${turn} ${faces} ${px}`;
        if (toy.drawn !== look) {
            const drawn = drawToy(kind, turn / TURNS * 2 * Math.PI, faces);
            setPicture(picture, drawn, px);
            actor.set_size(drawn.width * px, drawn.height * px);
            toy.drawn = look;
        }
        actor.set_position(Math.round(toy.x - actor.width / 2), Math.round(toy.y + paws - actor.height));
    }

    /** The pet has it now, and is drawn with it. */
    take(toy) {
        Object.assign(toy, {isHeld: true, vx: 0, vy: 0});
        toy.actor?.hide();
    }

    /** It lets go of it there. */
    release(toy, x, y, vx = 0) {
        Object.assign(toy, {isHeld: false, x, y, angle: 0});
        toy.actor?.show();
        this.push(toy, vx, 0);
    }

    /** isInFront: of the pet, and of the box that it is in; or behind the pet */
    stack(isInFront) {
        for (const {actor} of this.all) {
            if (isInFront)
                actor?.get_parent().set_child_above_sibling(actor, null);
            else
                actor?.get_parent().set_child_below_sibling(actor, null);
        }
    }

    /** What they lie on may have changed. */
    look() {
        this.all.forEach(toy => toy.isMoving && this._pets.isPaused ? this._beat(toy) : this._wake(toy));
    }

    /** Those on the pet's display. */
    get near() {
        const {pet} = this._pets, here = this._pets.displayAt(pet.x, pet.y);
        return this.all.filter(toy => !toy.isHeld && this._pets.displayAt(toy.x, toy.y) === here);
    }

    destroy() {
        this.all.forEach(toy => {
            this._rest(toy);
            toy.actor?.destroy();
        });
    }
}
