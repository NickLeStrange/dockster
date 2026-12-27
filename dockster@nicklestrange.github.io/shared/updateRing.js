// SPDX-License-Identifier: GPL-2.0-or-later
//
// How far an update is, drawn as a ring that lives: it glows while a new version waits, fills as that comes in, goes
// round while it is put in place, and ends in a green tick. The same in GNOME Shell and in the settings window.

import Cairo from 'cairo';

import {DOWNLOADING, FAILED, FOUND, INSTALLED, INSTALLING, NONE, READY} from './updates.js';

const {PI, cos, max, min, sin} = Math;
const TOP = -PI / 2, ROUND = 2 * PI;
const GREEN = [0.2, 0.82, 0.48], AMBER = [1, 0.64, 0.2];
const APPEARS_S = 0.6; // the tick, and what else is new
const CATCHES_UP = 7; // how fast the ring follows what has come in, for each second
const LONGEST_S = 0.1; // between two frames

const smooth = t => 1 - (1 - min(1, max(0, t))) ** 3;
const mix = (a, b, part) => a.map((v, i) => v + (b[i] - v) * part);
const WHITE = [1, 1, 1];

/** A line through these places, as much of it as `part`. */
function line(cr, points, part = 1) {
    const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
    let left = lengths.reduce((a, b) => a + b, 0) * part;
    cr.moveTo(...points[0]);
    for (let i = 0; i < lengths.length && left > 0; i++) {
        const some = min(1, left / lengths[i]), [[ax, ay], [bx, by]] = [points[i], points[i + 1]];
        cr.lineTo(ax + (bx - ax) * some, ay + (by - ay) * some);
        left -= lengths[i];
    }
    cr.stroke();
}

export class UpdateRing {
    constructor() {
        this._state = null;
        this._since = 0; // s, since the state is this one
        this._time = 0;
        this._last = 0;
        this._shown = 0; // 0 to 1, of the ring
    }

    /** state: as in updates.js, or null: it is looking; progress: %; now: s, or null: it stands still */
    set(state, progress, now) {
        if (now === null) {
            [this._since, this._time, this._last] = [APPEARS_S * 3, 1.2, 0];
            [this._state, this._shown] = [state, this._goal(state, progress)];
            return;
        }
        const passed = this._last ? min(LONGEST_S, now - this._last) : 0;
        this._last = now;
        this._time += passed;
        this._since = state === this._state ? this._since + passed : 0;
        this._state = state;
        this._shown += (this._goal(state, progress) - this._shown) * min(1, passed * CATCHES_UP);
    }

    _goal(state, progress) {
        return {[DOWNLOADING]: progress / 100, [FOUND]: 0, [FAILED]: 1}[state] ?? 1;
    }

    /** accent, ink: [r, g, b], 0 to 1 each */
    draw(cr, width, height, accent, ink) {
        const size = min(width, height), state = this._state, time = this._time;
        const colour = {[INSTALLED]: GREEN, [NONE]: GREEN, [FAILED]: AMBER}[state] ?? accent;
        cr.save();
        cr.translate(width / 2, height / 2);
        cr.scale(size / 100, size / 100); // from here on it is 100 wide
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setLineJoin(Cairo.LineJoin.ROUND);
        this._glow(cr, colour, state === INSTALLED ? 0.5 : 0.28 + 0.14 * sin(time * 2.4));
        cr.setLineWidth(6);
        cr.setSourceRGBA(...ink, 0.13);
        cr.arc(0, 0, 36, 0, ROUND);
        cr.stroke();
        if (state === FOUND || state === null || state === INSTALLING)
            this._comets(cr, colour, state === INSTALLING ? 3 : 2, time * (state === FOUND ? 1.3 : 3.4));
        else
            this._arc(cr, colour, state === DOWNLOADING);
        if (state === INSTALLED && this._since < 1.4)
            this._sparks(cr, this._since / 1.4);
        this._sign(cr, state, colour, ink);
        cr.restore();
    }

    _glow(cr, colour, strong) {
        const light = new Cairo.RadialGradient(0, 0, 26, 0, 0, 50);
        light.addColorStopRGBA(0, ...colour, strong * 0.9);
        light.addColorStopRGBA(0.42, ...colour, strong * 0.5);
        light.addColorStopRGBA(1, ...colour, 0);
        cr.setSource(light);
        cr.arc(0, 0, 50, 0, ROUND);
        cr.fill();
    }

    /** From the top, light at first and in full colour where it ends. */
    _arc(cr, colour, hasHead) {
        const to = this._shown * ROUND, light = mix(colour, WHITE, 0.45);
        if (to < 0.01)
            return;
        const steps = max(2, Math.ceil(to / 0.09));
        for (let i = 0; i < steps; i++) {
            cr.setSourceRGB(...mix(light, colour, i / steps));
            cr.arc(0, 0, 36, TOP + to * i / steps, TOP + to * (i + 1) / steps);
            cr.stroke();
        }
        if (!hasHead)
            return;
        const [x, y] = [36 * cos(TOP + to), 36 * sin(TOP + to)];
        cr.setSourceRGBA(...colour, 0.35);
        cr.arc(x, y, 6.5 + sin(this._time * 6), 0, ROUND);
        cr.fill();
        cr.setSourceRGB(1, 1, 1);
        cr.arc(x, y, 2.4, 0, ROUND);
        cr.fill();
    }

    /** So many lights that go round, each with a tail. */
    _comets(cr, colour, count, turn) {
        const long = ROUND / count * 0.62, steps = 16;
        for (let one = 0; one < count; one++) {
            const from = turn + one * ROUND / count;
            for (let i = 0; i < steps; i++) {
                cr.setLineCap(i === steps - 1 ? Cairo.LineCap.ROUND : Cairo.LineCap.BUTT);
                cr.setSourceRGBA(...mix(colour, WHITE, i / steps * 0.35), ((i + 1) / steps) ** 1.6);
                cr.arc(0, 0, 36, from + long * i / steps, from + long * (i + 1) / steps);
                cr.stroke();
            }
        }
    }

    _sparks(cr, part) {
        for (let i = 0; i < 12; i++) {
            const at = i / 12 * ROUND, far = 40 + smooth(part) * 9;
            cr.setSourceRGBA(...mix(GREEN, WHITE, i % 2 * 0.6), 1 - part);
            cr.arc(far * cos(at), far * sin(at), 1.7 - part, 0, ROUND);
            cr.fill();
        }
    }

    _sign(cr, state, colour, ink) {
        const come = smooth(this._since / APPEARS_S);
        cr.setLineWidth(5.5);
        if (state === INSTALLED || state === NONE) {
            cr.setSourceRGB(...colour);
            line(cr, [[-13, 1], [-4, 10], [14, -9]], come);
        } else if (state === FAILED) {
            cr.setSourceRGB(...colour);
            line(cr, [[0, -14], [0, 4]], come);
            cr.arc(0, 13, 3.2 * come, 0, ROUND);
            cr.fill();
        } else if (state === INSTALLING) {
            this._blocks(cr, colour);
        } else if (state !== null) {
            // An arrow into a tray, as downloads have; it stands out once all is there.
            const moves = state === DOWNLOADING ? (this._time * 1.1 % 1 - 0.5) * 9 : 1.6 * sin(this._time * 2.4);
            const alpha = state === DOWNLOADING ? sin((this._time * 1.1 % 1) * PI) : 1;
            cr.setSourceRGBA(...mix(colour, ink, 0.88), alpha);
            cr.moveTo(0, -15 + moves);
            cr.lineTo(0, 6 + moves);
            line(cr, [[-8, -2 + moves], [0, 6 + moves], [8, -2 + moves]]);
            cr.setSourceRGBA(...state === READY ? colour : ink, 0.9);
            line(cr, [[-13, 9], [-13, 15], [13, 15], [13, 9]]);
        }
    }

    /** Four, that find their places over and over. */
    _blocks(cr, colour) {
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], i) => {
            const part = smooth(((this._time * 0.8 + 1 - i * 0.12) % 1) * 2), far = 7 + (1 - part) * 7;
            cr.setSourceRGBA(...mix(colour, WHITE, i * 0.13), 0.25 + 0.75 * part);
            cr.rectangle(x * far - 5, y * far - 5, 10, 10);
            cr.fill();
        });
    }
}
