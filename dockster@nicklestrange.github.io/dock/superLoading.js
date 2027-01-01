// SPDX-License-Identifier: GPL-2.0-or-later
//
// While the pictures of a super theme are being made or read, the dock stays out of sight, and a small sign says so.
// Once all are there, the dock fades in. The sign takes no clicks: whatever is under it can be used meanwhile.
//
// What will open from the dock is prepared then too, so that nothing has to wait for it later: the radial dock, the
// frame of fly-outs and menus, the start menu, and the shaders.

import GLib from 'gi://GLib';

import {_} from '../shared/language.js';
import {ProgressSign} from './progressSign.js';
import {newShadersOn, warmUp} from './shaderWarmUp.js';

const TICK_MS = 60;
const SETTLED_TICKS = 2; // what is asked for can lead to more
const SIGN_AFTER_MS = 200; // when all pictures are there already, nobody needs to be told
const LONGEST_MS = 60000; // whatever happens, the dock comes back

export class SuperLoading {
    constructor(docks) {
        this._docks = docks;
        this._docksAt = new Set(); // those that wait
        this._last = null; // a sign that is fading
    }

    /** Whether this dock waits for its theme. */
    has(dock) {
        return this._docksAt.has(dock);
    }

    /** A dock has another theme: it is away until that is whole. */
    begin(dock) {
        this._docksAt.add(dock);
        dock.autohide.vanish();
        this._settled = 0;
        this._toPrepare = [
            () => this._docks.radial?.prepare(), // (what is on the dock may be known only now)
            () => this._docks.superPanels.prepare(),
            () => this._docksAt.forEach(one => one.widgetFor('show-start-menu')?.foresee()),
            () => this._warmUp(),
        ];
        this._hasAsked = false;
        if (this._tickId)
            return;
        this._since = GLib.get_monotonic_time();
        this._part = 0;
        this._tickId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, TICK_MS, () => this._tick());
    }

    /** Never mind: it has no theme now, or is going. */
    drop(dock) {
        if (this._docksAt.delete(dock) && !this._docksAt.size)
            this._end();
    }

    _tick() {
        if (!this._hasAsked) {
            this._hasAsked = true;
            this._try(() => this._docks.radial?.prepare()); // early: the bar counts its pictures too
        }
        const waiting = [...this._docksAt], ms = (GLib.get_monotonic_time() - this._since) / 1000;
        const pictures = new Set([...waiting.map(dock => dock.skin.pictures), ...this._docks.superWidgets.pictures]);
        const all = [...pictures].filter(Boolean);
        const isBusy = all.some(one => one.isBusy) || waiting.some(dock => dock.mapped && !dock.width);
        this._settled = isBusy ? 0 : this._settled + 1;
        if (this._settled >= SETTLED_TICKS && this._toPrepare.length && ms < LONGEST_MS) {
            this._try(this._toPrepare.shift()); // one at a time: the sign goes on moving
            return GLib.SOURCE_CONTINUE;
        }
        if (this._settled >= SETTLED_TICKS || ms > LONGEST_MS) {
            this._tickId = 0;
            this._docksAt.clear();
            this._end();
            waiting.forEach(dock => dock.autohide.appear());
            return GLib.SOURCE_REMOVE;
        }
        const [asked, made] = ['asked', 'made'].map(name => all.reduce((sum, one) => sum + one[name], 0));
        this._part = Math.max(this._part, asked ? made / asked : 0); // (more may be asked for on the way)
        if (ms > SIGN_AFTER_MS && isBusy && !this._sign) {
            this._last?.destroy();
            this._sign = new ProgressSign(waiting[0].monitorIndex, _('Loading Dockster theme…'));
        }
        this._sign?.show(this._part);
        return GLib.SOURCE_CONTINUE;
    }

    /** The next of its shaders, and so on until all were drawn once. */
    _warmUp() {
        this._dot?.destroy();
        this._dot = null;
        const [shader] = newShadersOn([...this._docksAt].flatMap(dock => dock.skin.shown)
            .concat(this._docks.superTopBar.shown));
        if (!shader)
            return;
        this._dot = warmUp(shader);
        this._toPrepare.push(() => this._warmUp());
    }

    /** Whatever happens, the dock has to come back. */
    _try(prepare) {
        try {
            prepare();
        } catch (e) {
            console.warn(`dockster: not prepared: ${e.message}`);
        }
    }

    _end() {
        if (this._tickId)
            GLib.Source.remove(this._tickId);
        this._tickId = 0;
        this._dot?.destroy();
        this._dot = null;
        this._sign?.finish();
        this._last = this._sign ?? this._last;
        this._sign = null;
    }

    stop() {
        this._docksAt.clear();
        this._end();
        this._last?.destroy();
        this._last = null;
    }
}
