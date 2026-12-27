// SPDX-License-Identifier: GPL-2.0-or-later
//
// Tells where the video on a browser's page is, as long as it is shown: it moves as the page is scrolled.

import GLib from 'gi://GLib';

const EVERY_MS = 250;
const TRIES = 12; // a browser that is asked for the first time takes a moment
const LEAST = 0.002; // of the window: less is no move

export class VideoFollower {
    /**
     * video: a BrowserVideo; moved(box): in parts of the window's frame. Nothing is told of a browser that doesn't say.
     */
    constructor(video, window, moved) {
        this._moved = moved;
        this._box = null;
        this._follow(video, window).catch(e => {
            if (!this._stopped)
                console.debug(`dockster: the browser doesn't say where its video is: ${e.message}`);
        });
    }

    async _follow(video, window) {
        let found = null;
        for (let i = 0; i < TRIES && !found && !this._stopped; i++) {
            found = await video.find(window);
            if (!found && !this._stopped)
                await this._wait();
        }
        while (found && !this._stopped) {
            const box = await found.place();
            if (box && !this._stopped && this._isElsewhere(box)) {
                this._box = box;
                this._moved(box);
            }
            if (!this._stopped)
                await this._wait();
        }
    }

    _isElsewhere(box) {
        return !this._box || ['x', 'y', 'width', 'height'].some(key => Math.abs(box[key] - this._box[key]) > LEAST);
    }

    _wait() {
        return new Promise(resolve => {
            this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, EVERY_MS, () => {
                this._id = 0;
                resolve();
                return GLib.SOURCE_REMOVE;
            });
        });
    }

    stop() {
        this._stopped = true;
        if (this._id)
            GLib.Source.remove(this._id);
        this._id = 0;
    }
}
