// SPDX-License-Identifier: GPL-2.0-or-later
//
// Icons for the single windows of an app, beside the app's own icon, which is the first window's then. They are there
//   while a stack is spread out: the pointer has rested on it for a while (previews.js), and they are in the order of the
//     previews above them. They come out of the stack and go back into it.
//   always, with stacks turned off in the settings, in the order the windows were opened.

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';

import {DockAppIcon} from './appIcon.js';

const SPREAD_MS = 280;

const DockWindowIcon = GObject.registerClass(
class DockWindowIcon extends DockAppIcon {
    constructor(dock, app, window) {
        super(dock, app, window);
        this.syncTitle();
        window.connectObject('notify::title', () => this.syncTitle(), this);
    }

    /** It has no place of its own: it is where its app's icon is. */
    get placeKey() {
        return null;
    }

    get labelText() {
        return this.window.get_title() || this.app.get_name();
    }

    syncTitle() {
        this.accessible_name = this.labelText;
        this.dock.previews.syncLabel(this);
    }

    destroy() {
        this.window.disconnectObject(this);
        super.destroy();
    }
});

export class WindowIcons {
    constructor(dock) {
        this._dock = dock;
        this._icons = new Map(); // window -> DockWindowIcon
        this._spread = null; // {app, windows, going: whether it is on its way back}
    }

    get all() {
        return [...this._icons.values()];
    }

    get _stacking() {
        return this._dock.settings.get_boolean('stack-windows');
    }

    iconFor(window) {
        return this._icons.get(window) ?? null;
    }

    /** An app's windows if each has an icon of its own, in order; else null. */
    apart(app) {
        const windows = this._dock.windowsFor(app);
        if (windows.length < 2)
            return null;
        if (this.isSpread(app)) {
            const known = this._spread.windows.filter(window => windows.includes(window));
            return [...known, ...windows.filter(window => !known.includes(window))];
        }
        return this._stacking ? null : windows.sort((a, b) => a.get_stable_sequence() - b.get_stable_sequence());
    }

    /** How many windows this app's icon is a stack of; 1: it isn't. */
    stackOf(app) {
        return this._stacking && !this.isSpread(app) ? Math.max(1, this._dock.windowsFor(app).length) : 1;
    }

    isSpread(app) {
        return this._spread?.app === app && !this._spread.going;
    }

    /** The app's icon and those beside it. */
    familyOf(icon) {
        return [this._dock.iconFor(icon.app.get_id()), ...this.all.filter(({app}) => app === icon.app)];
    }

    // ---- Spreading a stack out ----

    /** windows: as the previews have them. Not if there is no room on the dock. */
    spread(app, windows) {
        const dock = this._dock;
        if (this._spread || !this._stacking || windows.length < 2 || !dock.hasRoomFor(windows.length - 1))
            return false;
        this._spread = {app, windows, going: false};
        dock.redisplay();
        for (const icon of this.all.filter(i => i.app === app))
            this._ease(icon, true);
        return true;
    }

    /** Back into a stack, once what is going on has gone on: a click on one of them still has to do its work. */
    gather() {
        if (!this._spread || this._spread.going || this._gatherId)
            return;
        this._gatherId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._gatherId = 0;
            this._gatherNow();
            return GLib.SOURCE_REMOVE;
        });
    }

    _gatherNow() {
        const {app} = this._spread, icons = this.all.filter(icon => icon.app === app);
        const inUse = icons.find(icon => icon.menu?.isOpen);
        if (inUse) { // the menu hangs from it
            inUse.menu.connectObject('open-state-changed', (menu, open) => {
                if (!open) {
                    menu.disconnectObject(this);
                    this.gather();
                }
            }, this);
            return;
        }
        this._spread.going = true;
        this._dock.iconFor(app.get_id())?.sync();
        let left = icons.length;
        const gone = () => {
            if (--left > 0)
                return;
            this._spread = null;
            this._dock.queueRedisplay();
        };
        if (!left)
            gone();
        icons.forEach(icon => this._ease(icon, false, gone));
    }

    /** Out of the stack beside it, or into it. */
    _ease(icon, out, done = () => {}) {
        const length = this._dock.vertical ? 'height' : 'width';
        icon.remove_all_transitions();
        icon[length] = -1;
        const own = icon[length];
        if (out) {
            icon[length] = 0;
            icon.opacity = 0;
        } else {
            icon[length] = own;
        }
        icon.ease({
            [length]: out ? own : 0,
            opacity: out ? 255 : 0,
            duration: SPREAD_MS,
            mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
            onStopped: () => {
                if (out)
                    icon[length] = -1;
                done();
            },
        });
    }

    // ---- For the dock, when it puts itself together ----

    /** The icons that go after this app's own. */
    _wanted(app) {
        if (this._spread?.going && this._spread.app === app)
            return this.all.filter(icon => icon.app === app).map(icon => icon.window);
        return this.apart(app)?.slice(1) ?? [];
    }

    /** apps: those with an icon of their own. Returns app -> the icons that go after it. */
    sync(apps, remove) {
        if (this._spread && !apps.includes(this._spread.app))
            this._spread = null;
        const wanted = new Map(apps.map(app => [app, this._wanted(app)]));
        const all = new Set([...wanted.values()].flat());
        for (const [window, icon] of this._icons) {
            if (!all.has(window)) {
                this._icons.delete(window);
                remove(icon);
            }
        }
        const icons = new Map();
        for (const [app, windows] of wanted) {
            icons.set(app, windows.map(window => {
                if (this._icons.get(window)?.app !== app) {
                    const old = this._icons.get(window);
                    if (old)
                        remove(old);
                    this._icons.set(window, new DockWindowIcon(this._dock, app, window));
                }
                return this._icons.get(window);
            }));
        }
        return icons;
    }

    /** An app's windows are others now: does it have other icons too? */
    isOutdated(app) {
        const there = this.all.filter(icon => icon.app === app).map(icon => icon.window), wanted = this._wanted(app);
        return there.length !== wanted.length || there.some(window => !wanted.includes(window));
    }

    stop() {
        if (this._gatherId) {
            GLib.Source.remove(this._gatherId);
            this._gatherId = 0;
        }
        this._spread = null;
    }
}
