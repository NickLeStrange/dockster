// SPDX-License-Identifier: GPL-2.0-or-later
//
// The ball that hangs from the cat tree: it swings when the pet taps it, less and less, and then nothing runs.

import GLib from 'gi://GLib';

import {BALL, drawBall} from '../shared/petThings.js';
import {makePicture, setPicture} from './petPicture.js';

const FRAME_MS = 40;
const [PULL, SLOWS] = [46, 1.1]; // how fast it swings back, and comes to rest
const FURTHEST = 1.25; // radians
const STEP = 0.07; // radians between two pictures

export class PetBall {
    /** tree: the actor it hangs from */
    constructor(pets, tree) {
        this._pets = pets;
        this._angle = this._speed = this._timerId = 0;
        this._drawn = '';
        this._tree = tree;
        this.actor = makePicture(); // a click goes through it
        tree.add_child(this.actor);
        this.actor.connect('destroy', () => {
            this._stop();
            this.actor = null;
        });
    }

    /** The tree is as large as it will be. */
    hang() {
        const {px, paws} = this._pets, {width, height} = this._tree;
        this._draw();
        this.actor.set_position(width / 2 + BALL.x * px - this.actor.width / 2,
            height - paws - (BALL.high + BALL.string) * px);
    }

    /** speed: radians a second, to the right */
    knock(speed) {
        this._speed += speed;
        if (this._pets.pet?.canMove)
            this._timerId ||= GLib.timeout_add(GLib.PRIORITY_DEFAULT, FRAME_MS, () => this._swing(FRAME_MS / 1000));
    }

    _swing(seconds) {
        this._speed -= (PULL * Math.sin(this._angle) + SLOWS * this._speed) * seconds;
        this._angle += this._speed * seconds;
        if (Math.abs(this._angle) > FURTHEST)
            [this._angle, this._speed] = [Math.sign(this._angle) * FURTHEST, 0];
        const isOver = Math.abs(this._angle) < STEP / 2 && Math.abs(this._speed) < 0.2 || !this._pets.pet?.canMove;
        if (isOver)
            this._angle = this._speed = this._timerId = 0;
        this._draw();
        return isOver ? GLib.SOURCE_REMOVE : GLib.SOURCE_CONTINUE;
    }

    _draw() {
        const {px} = this._pets, step = Math.round(this._angle / STEP), look = `${step} ${px}`;
        if (this._drawn === look)
            return;
        this._drawn = look;
        setPicture(this.actor, drawBall(step * STEP), px);
    }

    _stop() {
        if (this._timerId)
            GLib.Source.remove(this._timerId);
        this._timerId = 0;
    }
}
