// SPDX-License-Identifier: GPL-2.0-or-later
//
// What browsers tell assistive tools about their windows (AT-SPI, over D-Bus). They have no other common way to be
// asked anything. It is only looked at when the user asks for something that needs it: tabs (browserTabs.js), a video
// (browserVideo.js).
//
// A thing in a window is known by [the app's name on the bus, its path].

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.DBusConnection.prototype, 'call');
Gio._promisify(Gio.DBusConnection, 'new_for_address');

const PREFIX = 'org.a11y.atspi';
const DESKTOP = [`${PREFIX}.Registry`, '/org/a11y/atspi/accessible/root'];
const TIMEOUT_MS = 1000;
const DOCUMENTS = [82, 95]; // roles
const DEEPEST = 20; // levels
const IN_WINDOW = 1; // what a place is counted from

export class Assistive {
    constructor() {
        this._cancellable = new Gio.Cancellable();
    }

    async _connect() {
        const reply = await Gio.DBus.session.call('org.a11y.Bus', '/org/a11y/bus', 'org.a11y.Bus',
            'GetAddress', null, null,
            Gio.DBusCallFlags.NONE, TIMEOUT_MS, this._cancellable);
        return Gio.DBusConnection.new_for_address(reply.deepUnpack()[0],
            Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION, null,
            this._cancellable);
    }

    /** Once more the next time, if it can't be reached or goes away. */
    async _connected() {
        try {
            const bus = await this._connect();
            bus.connectObject('closed', () => (this._bus = null), this);
            return bus;
        } catch (e) {
            this._bus = null;
            throw e;
        }
    }

    async _send([name, path], iface, method, args) {
        const bus = await (this._bus ??= this._connected());
        const reply = await bus.call(name, path, iface, method, args, null, Gio.DBusCallFlags.NONE, TIMEOUT_MS,
            this._cancellable);
        return reply.recursiveUnpack();
    }

    call(object, iface, method, args = null) {
        return this._send(object, `${PREFIX}.${iface}`, method, args);
    }

    async childrenOf(object) {
        // gone, or doesn't say
        const [children] = await this.call(object, 'Accessible', 'GetChildren').catch(() => [[]]);
        return children;
    }

    async property(object, iface, name) {
        const [value] = await this._send(object, 'org.freedesktop.DBus.Properties', 'Get',
            new GLib.Variant('(ss)', [`${PREFIX}.${iface}`, name])).catch(() => [null]);
        return value;
    }

    async nameOf(object) {
        return await this.property(object, 'Accessible', 'Name') ?? '';
    }

    async roleOf(object) {
        const [role] = await this.call(object, 'Accessible', 'GetRole').catch(() => [0]);
        return role;
    }

    async attributesOf(object) {
        const [attributes] = await this.call(object, 'Accessible', 'GetAttributes').catch(() => [{}]);
        return attributes ?? {};
    }

    async hasState(object, bit) {
        const [state] = await this.call(object, 'Accessible', 'GetState').catch(() => [[0]]);
        return Boolean(state[0] & 1 << bit);
    }

    /** Where it is in its window, in the app's own px: {x, y, width, height}. */
    async placeOf(object) {
        const [[x, y, width, height]] = await this.call(object, 'Component', 'GetExtents',
            new GLib.Variant('(u)', [IN_WINDOW]));
        return {x, y, width, height};
    }

    /** As a click on it. */
    press(object) {
        return this.call(object, 'Action', 'DoAction', new GLib.Variant('(i)', [0]));
    }

    /** Those of the windows that are told about: [{window, frame}]. */
    async framesOf(windows) {
        const [apps] = await this.call(DESKTOP, 'Accessible', 'GetChildren');
        const frames = (await Promise.all(apps.map(app => this.childrenOf(app)))).flat();
        const names = await Promise.all(frames.map(frame => this.nameOf(frame)));
        const take = at => {
            names[at] = null; // another window may have the same title
            return frames[at];
        };
        const found = windows.map(window => {
            const title = window.get_title(), page = title?.replace(/ [-—] [^-—]+$/, '');
            const at = names.indexOf(title);
            // Chromium says more there, such as that sound plays: “Page - Audio playing - Chromium”.
            const near = at < 0 && page ? names.findIndex(name => name?.startsWith(`${page} - `)) : at;
            return near < 0 ? null : {window, frame: take(near)};
        }).filter(Boolean);
        // Chromium only looks at what is in its window once it has been asked about it.
        await Promise.all(found.map(({frame}) => this.attributesOf(frame)));
        return found;
    }

    /**
     * What is wanted(thing, its role) in the object, as near to it as there is any, and all of those. Web pages are
     * left out: they can be huge, and are none of our business.
     */
    async find(object, wanted) {
        let level = [object];
        for (let depth = 0; depth < DEEPEST && level.length; depth++) {
            const inside = (await Promise.all(level.map(parent => this.childrenOf(parent)))).flat();
            const roles = await Promise.all(inside.map(child => this.roleOf(child)));
            const fits = await Promise.all(inside.map((child, i) => wanted(child, roles[i])));
            const found = inside.filter((_child, i) => fits[i]);
            if (found.length)
                return found;
            level = inside.filter((_child, i) => !DOCUMENTS.includes(roles[i]));
        }
        return [];
    }

    /** The web pages in it, also those of tabs that are not in front. */
    pagesIn(object) {
        return this.find(object, (_child, role) => DOCUMENTS.includes(role));
    }

    /** Asks until there is something, a few times: [] if there never is. */
    async retry(ask, tries, ms) {
        for (let i = 0; i < tries; i++) {
            const found = await ask();
            if (found.length)
                return found;
            await this.wait(ms);
        }
        return [];
    }

    wait(ms) {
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
        this._bus?.then(bus => {
            bus.disconnectObject(this);
            bus.close(null, null);
        }, () => {});
        this._bus = null;
    }
}
