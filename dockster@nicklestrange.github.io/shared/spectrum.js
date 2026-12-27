// SPDX-License-Identifier: GPL-2.0-or-later
//
// How strong a sound is from the bass to the treble, as it goes on: a Fourier transform of its last moment, put
// together into a few bands, as ears hear them.

const SIZE = 1024; // samples it looks at
const HALF = SIZE / 2;
const BANDS = 24;
const LOWEST = 45, HIGHEST = 9000; // Hz
const RANGE = 36; // dB between nothing to see and all of it
const QUIETEST = -58; // dB: what is softer than this doesn't count as loud, however soft all is
const FORGETS = 0.03; // dB each time: how fast it gets used to softer music
const RISES = 0.45, FALLS = 0.1; // how much of the way each time, about 43 times a second
const TREBLE = 0.5; // dB for each band: high sounds are softer, but not to ears

export const silence = () => new Array(BANDS).fill(0);

export class Spectrum {
    constructor(rate) {
        this._last = new Float32Array(SIZE); // the samples, the oldest at `_at`
        this._at = 0;
        this._re = new Float64Array(SIZE);
        this._im = new Float64Array(SIZE);
        this._window = Float64Array.from({length: SIZE}, (_v, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / SIZE));
        this._cos = Float64Array.from({length: HALF}, (_v, i) => Math.cos(2 * Math.PI * i / SIZE));
        this._sin = Float64Array.from({length: HALF}, (_v, i) => -Math.sin(2 * Math.PI * i / SIZE));
        const bits = Math.log2(SIZE);
        this._order = Uint16Array.from({length: SIZE}, (_v, i) =>
            parseInt(i.toString(2).padStart(bits, '0').split('').reverse().join(''), 2));
        const edge = i => LOWEST * (HIGHEST / LOWEST) ** (i / BANDS) * SIZE / rate;
        this._bands = Array.from({length: BANDS}, (_v, i) => {
            const from = Math.max(1, Math.round(edge(i)));
            return [from, Math.max(from + 1, Math.round(edge(i + 1)))];
        });
        this._loudest = QUIETEST;
        this.levels = silence();
    }

    /** Samples, -1 to 1. */
    hear(samples) {
        for (const sample of samples) {
            this._last[this._at] = sample;
            this._at = (this._at + 1) % SIZE;
        }
    }

    /** Works out the levels of now: 0 to 1 each. */
    update() {
        this._transform();
        const {_re: re, _im: im} = this;
        const loud = this._bands.map(([from, to], i) => {
            let most = 0;
            for (let bin = from; bin < to; bin++)
                most = Math.max(most, re[bin] * re[bin] + im[bin] * im[bin]);
            return 10 * Math.log10(most / (HALF * HALF / 4) + 1e-12) + i * TREBLE;
        });
        this._loudest = Math.max(QUIETEST, this._loudest - FORGETS, ...loud);
        this.levels = this.levels.map((level, i) => {
            const now = Math.max(0, 1 - (this._loudest - loud[i]) / RANGE);
            return level + (now - level) * (now > level ? RISES : FALLS);
        });
    }

    _transform() {
        const {_re: re, _im: im, _cos: cos, _sin: sin} = this;
        for (let i = 0; i < SIZE; i++) {
            const from = this._order[i];
            re[i] = this._last[(this._at + from) % SIZE] * this._window[from];
            im[i] = 0;
        }
        for (let half = 1; half < SIZE; half *= 2) {
            const step = HALF / half;
            for (let start = 0; start < SIZE; start += 2 * half) {
                for (let i = 0; i < half; i++) {
                    const a = start + i, b = a + half, c = cos[i * step], s = sin[i * step];
                    const r = re[b] * c - im[b] * s, m = re[b] * s + im[b] * c;
                    re[b] = re[a] - r;
                    im[b] = im[a] - m;
                    re[a] += r;
                    im[a] += m;
                }
            }
        }
    }
}
