// SPDX-License-Identifier: GPL-2.0-or-later
//
// The open tabs of a browser's windows, and going to one. Browsers have no common way to ask them, but all tell
// assistive tools what is in their windows (AT-SPI, over D-Bus): a list of tabs is among it, and each tab can be
// activated. Web pages themselves are left out: they can be huge, and are none of our business.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.DBusConnection.prototype, 'call');
Gio._promisify(Gio.DBusConnection, 'new_for_address');

const PREFIX = 'org.a11y.atspi';
const DESKTOP = [`${PREFIX}.Registry`, `/org/a11y/atspi/accessible/root`];
const TIMEOUT_MS = 1000;
const TAB = 37, TAB_LIST = 38; // roles
const DOCUMENTS = [82, 95];
const SELECTED = 1 << 23; // of a state
const DEEPEST = 20; // levels from a window to its tabs
const TRIES = 4;
const RETRY_MS = 150;

export function isBrowser(app) {
    return (app.get_app_info()?.get_categories() ?? '').split(';').includes('WebBrowser');
}

/** Chromium adds how much memory a tab takes to its name, in the user's language. */
function tabTitle(name) {
    return name.replace(/ - [^-]{3,40} - [\d.,]+\s?\p{L}{1,3}$/u, '');
}

export class BrowserTabs {
    constructor() {
        this._cancellable = new Gio.Cancellable();
    }

    /** For each of the windows whose tabs can be read: {window, tabs: [{title, selected, activate()}]};
     * activate is null in a browser that doesn't let others do that (GNOME Web). */
    async of(windows) {
        this._bus ??= this._connect();
        await this._bus;
        const [apps] = await this._call(DESKTOP, 'Accessible', 'GetChildren');
        const frames = (await Promise.all(apps.map(app => this._childrenOf(app)))).flat();
        const names = await Promise.all(frames.map(frame => this._nameOf(frame)));
        const known = windows.map(window => {
            const at = names.indexOf(window.get_title());
            if (at < 0)
                return null;
            names[at] = null; // another window may have the same title
            return {window, frame: frames[at]};
        }).filter(Boolean);
        return Promise.all(known.map(async ({window, frame}) => ({window, tabs: await this._tabsIn(frame)})));
    }

    async _connect() {
        const reply = await Gio.DBus.session.call('org.a11y.Bus', '/org/a11y/bus', 'org.a11y.Bus', 'GetAddress', null, null,
            Gio.DBusCallFlags.NONE, TIMEOUT_MS, this._cancellable);
        return Gio.DBusConnection.new_for_address(reply.deepUnpack()[0],
            Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION, null, this._cancellable);
    }

    async _send([name, path], iface, method, args) {
        const bus = await this._bus;
        const reply = await bus.call(name, path, iface, method, args, null, Gio.DBusCallFlags.NONE, TIMEOUT_MS, this._cancellable);
        return reply.recursiveUnpack();
    }

    _call(object, iface, method, args = null) {
        return this._send(object, `${PREFIX}.${iface}`, method, args);
    }

    async _childrenOf(object) {
        const [children] = await this._call(object, 'Accessible', 'GetChildren').catch(() => [[]]); // gone, or doesn't say
        return children;
    }

    async _property(object, iface, name) {
        const [value] = await this._send(object, 'org.freedesktop.DBus.Properties', 'Get',
            new GLib.Variant('(ss)', [`${PREFIX}.${iface}`, name])).catch(() => [null]);
        return value;
    }

    async _nameOf(object) {
        return await this._property(object, 'Accessible', 'Name') ?? '';
    }

    async _roleOf(object) {
        const [role] = await this._call(object, 'Accessible', 'GetRole').catch(() => [0]);
        return role;
    }

    async _tabsIn(frame) {
        // Chromium only looks at what is in its window once it has been asked about it.
        await this._call(frame, 'Accessible', 'GetAttributes').catch(() => {});
        for (let i = 0; i < TRIES; i++) {
            const lists = await this._find(frame, TAB_LIST); // more than one where pinned tabs have their own
            const tabs = await Promise.all(lists.map(async list =>
                Promise.all((await this._find(list, TAB)).map((tab, i) => this._describe(tab, list, i)))));
            if (lists.length)
                return tabs.flat();
            await this._wait(RETRY_MS);
        }
        return [];
    }

    /** What has this role in the object, as near to it as there are any, and all of those. */
    async _find(object, wanted) {
        let level = [object];
        for (let depth = 0; depth < DEEPEST && level.length; depth++) {
            const inside = (await Promise.all(level.map(parent => this._childrenOf(parent)))).flat();
            const roles = await Promise.all(inside.map(child => this._roleOf(child)));
            const found = inside.filter((_child, i) => roles[i] === wanted);
            if (found.length)
                return found;
            level = inside.filter((_child, i) => !DOCUMENTS.includes(roles[i]));
        }
        return [];
    }

    async _describe(tab, list, index) {
        const [name, [state], actions, [listDoes]] = await Promise.all([
            this._nameOf(tab),
            this._call(tab, 'Accessible', 'GetState'),
            this._property(tab, 'Action', 'NActions'),
            this._call(list, 'Accessible', 'GetInterfaces'),
        ]);
        // Most take a click on the tab; GTK's own tabs are chosen in their list.
        const how = actions > 0 ? [tab, 'Action', 'DoAction', new GLib.Variant('(i)', [0])]
            : listDoes.includes(`${PREFIX}.Selection`) ? [list, 'Selection', 'SelectChild', new GLib.Variant('(i)', [index])] : null;
        return {
            title: tabTitle(name),
            selected: Boolean(state[0] & SELECTED),
            activate: how && (() => this._call(...how).catch(e => console.warn(`dockster: can't go to the tab: ${e.message}`))),
        };
    }

    _wait(ms) {
        return new Promise((resolve, reject) => {
            const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
                this._cancellable.disconnect(cancelled);
                resolve();
                return GLib.SOURCE_REMOVE;
            });
            const cancelled = this._cancellable.connect(() => {
                GLib.Source.remove(id);
                reject(new Error('cancelled'));
            });
        });
    }

    stop() {
        this._cancellable.cancel();
        this._bus?.then(bus => bus.close(null, null), () => {});
        this._bus = null;
    }
}
