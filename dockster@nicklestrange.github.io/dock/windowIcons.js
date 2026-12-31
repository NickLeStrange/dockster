// SPDX-License-Identifier: GPL-2.0-or-later
//
// Icons for the single windows of an app. With stacks turned off in the settings they are on the dock, beside the app's
// own icon, which is the first window's then, in the order the windows were opened. A stack that is spread out has them
// too (stackRow.js).

import GObject from 'gi://GObject';

import {DockAppIcon} from './appIcon.js';

export const DockWindowIcon = GObject.registerClass(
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
    }

    get all() {
        return [...this._icons.values()];
    }

    get _stacking() {
        return this._dock.settings.get_boolean('stack-windows');
    }

    /** Not one there is no room for (moreApps.js). */
    iconFor(window) {
        const icon = this._icons.get(window);
        return icon?.visible ? icon : null;
    }

    /** An app's windows if each has an icon of its own, in order; else null. */
    apart(app) {
        const windows = this._dock.windowsFor(app);
        return this._stacking || windows.length < 2
            ? null
            : windows.sort((a, b) => a.get_stable_sequence() - b.get_stable_sequence());
    }

    /** How many windows this app's icon is a stack of; 1: it isn't. */
    stackOf(app) {
        return this._stacking ? Math.max(1, this._dock.windowsFor(app).length) : 1;
    }

    /** The icons that go after this app's own. */
    _wanted(app) {
        return this.apart(app)?.slice(1) ?? [];
    }

    /** apps: those with an icon of their own. Returns app -> the icons that go after it. */
    sync(apps, remove) {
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
        const there = this.all.filter(icon => icon.app === app).map(icon => icon.window);
        const wanted = this._wanted(app);
        return there.length !== wanted.length || there.some(window => !wanted.includes(window));
    }
}
