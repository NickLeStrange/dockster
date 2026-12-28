// SPDX-License-Identifier: GPL-2.0-or-later
//
// Things that take a while, one after the other.

export class Turns {
    constructor() {
        this._last = Promise.resolve();
    }

    /** Once all before it is over, whether that worked or not. Returns what the job does (async); it isn't to wait for
     * another turn itself. */
    next(job) {
        const done = this._last.then(job);
        this._last = done.catch(() => {});
        return done;
    }

    /** When all is over, also what is added until then. */
    async over() {
        for (let last = null; last !== this._last;) {
            last = this._last;
            await last;
        }
    }
}
