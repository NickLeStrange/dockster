// SPDX-License-Identifier: GPL-2.0-or-later
//
// Apps read their colours once, as they start, and some go on running without a window. So after those have changed
// (superApps.js) a message offers to start the open ones again. Windows are closed as with their own button, so an app
// can ask about what isn't saved; one that is busy with something is left alone.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';

import {_} from '../shared/language.js';
import {ProgressSign} from './progressSign.js';

const SOON = 1500; // ms: who tries one theme after the other gets one message
const TO_CLOSE = 60000; // ms: for the user's answers
const TO_QUIT = 20000, TO_OPEN = 20000; // ms: for the app itself
const STEP = 250; // ms between looks
const SIGTERM = 15; // a request to end
const STAGES = 3; // of each app: closed, ended, there again
const GAP = 8; // px between the dock and the sign
const BUS = ['org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus'];
const DESKTOP_ICONS = 'ding@rastersoft.com'; // Ubuntu's extension for them
const SESSION = ['org.gnome.SessionManager', '/org/gnome/SessionManager', 'org.gnome.SessionManager'];
const BUSY = 1 | 4; // it asked GNOME not to log out, or to stay awake
const OURS = 'io.github.nicklestrange.dockster.Settings'; // that window follows by itself (window/style.js)

Gio._promisify(Gio.DBusConnection.prototype, 'call');

const isCancelled = e => Boolean(e.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED));

export class SuperReopen {
    constructor(docks) {
        this._docks = docks;
    }

    /** look: what apps that start now get; isFirst: GNOME has only just started, and they with it */
    offer(look, isFirst) {
        this._forget();
        this.destroy();
        if (isFirst)
            this._look = look;
        if (look === this._look) // one theme and back
            return;
        this._soonId = GLib.timeout_add(GLib.PRIORITY_LOW, SOON, () => {
            this._soonId = 0;
            this._look = look;
            this._offer().catch(e => this._failed(e));
            return GLib.SOURCE_REMOVE;
        });
    }

    /**
     * The icons on the desktop, and its menu, are drawn by a program that is always there and no app to its user. Its
     * extension starts it again whenever it ends, in the new colours. Soon, as for apps.
     */
    renewDesktop() {
        if (this._desktopId)
            GLib.Source.remove(this._desktopId);
        this._desktopId = GLib.timeout_add(GLib.PRIORITY_LOW, SOON, () => {
            this._desktopId = 0;
            const {stateObj} = Main.extensionManager.lookup(DESKTOP_ICONS) ?? {};
            stateObj?.data?.currentProcess?.subprocess?.send_signal?.(SIGTERM);
            return GLib.SOURCE_REMOVE;
        });
    }

    _failed(e) {
        if (!isCancelled(e))
            console.warn(`dockster: apps can't be started again: ${e.message}`);
    }

    async _offer() {
        const apps = await this._openApps();
        if (!apps.length)
            return;
        const source = this._source = new MessageTray.Source({title: 'Dockster', iconName: 'applications-graphics-symbolic'});
        source.connect('destroy', () => {
            if (this._source === source)
                this._source = this.notification = null;
        });
        Main.messageTray.add(source);
        this.notification = new MessageTray.Notification({source, title: _('New colours for your apps'),
            body: _('These have to start again to change: {apps}. Save your work first.',
                {apps: apps.map(({app}) => app.get_name()).join(', ')})});
        this.notification.addAction(_('Reopen Them'), () => this.reopen().catch(e => this._failed(e)));
        source.addNotification(this.notification);
    }

    // ---- Which apps ----

    async _call([name, path, face], method, args = null) {
        this._cancellable ??= new Gio.Cancellable();
        const reply = await Gio.DBus.session.call(name, path, face, method, args, null, Gio.DBusCallFlags.NO_AUTO_START,
            3000, this._cancellable);
        return reply.recursiveUnpack();
    }

    /** What the app can be told to do, or null if it isn't made with GTK. */
    async _actionsOf(name) {
        const actions = [name, `/${name.replaceAll('.', '/').replaceAll('-', '_')}`, 'org.gtk.Actions'];
        try {
            const [can] = await this._call(actions, 'List');
            return {actions, canQuit: can.includes('quit')};
        } catch (e) {
            if (isCancelled(e))
                throw e;
            return null;
        }
    }

    /** The ids of the apps that are at something that shouldn't be stopped, such as copying files. */
    async _busyApps() {
        const [hasSession] = await this._call(BUS, 'NameHasOwner', new GLib.Variant('(s)', [SESSION[0]]));
        const [paths] = hasSession ? await this._call(SESSION, 'GetInhibitors') : [[]];
        const busy = await Promise.all(paths.map(async path => {
            const one = [SESSION[0], path, `${SESSION[2]}.Inhibitor`];
            try {
                const [[flags], [id]] = [await this._call(one, 'GetFlags'), await this._call(one, 'GetAppId')];
                return flags & BUSY ? id.replace(/\.desktop$/, '') : null;
            } catch (e) {
                if (isCancelled(e))
                    throw e;
                return null; // it has just ended
            }
        }));
        return busy.filter(Boolean);
    }

    /** Those made with GTK that run, with a window or without: [{name, app, actions, canQuit}] */
    async _openApps() {
        const system = Shell.AppSystem.get_default(), [names] = await this._call(BUS, 'ListNames');
        const known = names.filter(name => !name.startsWith(':') && name !== OURS)
            .map(name => ({name, app: system.lookup_app(`${name}.desktop`)}))
            .filter(({app}) => app?.get_app_info()?.should_show());
        const apps = await Promise.all(known.map(async one => ({...one, ...await this._actionsOf(one.name)})));
        const busy = await this._busyApps();
        return apps.filter(({name, actions}) => actions && !busy.includes(name));
    }

    // ---- Starting them again ----

    async reopen() {
        await this._until(() => !this._sign, TO_CLOSE); // one round after the other
        const apps = (await this._openApps()).map(one => ({...one, stage: 0}));
        if (!apps.length)
            return;
        this._last?.destroy();
        const index = Main.layoutManager.primaryIndex, dock = this._docks.on(index);
        this._sign = new ProgressSign(index, _('Reopening your apps…'),
            dock?.position === 'bottom' ? dock.height + GAP : 0);
        const reached = (one, stage) => {
            one.stage = stage;
            const names = apps.filter(other => other.stage < STAGES).map(({app}) => app.get_name());
            this._sign?.show(apps.reduce((sum, other) => sum + other.stage, 0) / STAGES / apps.length,
                names.length ? _('Still to come: {apps}', {apps: names.join(', ')}) : '');
        };
        try {
            reached(apps[0], 0);
            // (one that fails doesn't keep the others)
            await Promise.all(apps.map(one => this._reopen(one, stage => reached(one, stage))
                .catch(e => this._failed(e))
                .then(() => reached(one, STAGES))));
        } finally {
            this._sign?.finish(_('Your apps are ready'));
            this._last = this._sign;
            this._sign = null;
        }
    }

    async _reopen({name, app, actions, canQuit}, reached) {
        const windows = app.get_windows();
        windows.forEach(window => window.delete(global.display.get_current_time_roundtrip()));
        if (!await this._until(() => !app.get_windows().length, TO_CLOSE))
            return; // the user would rather keep it open
        reached(1);
        const isGone = async () => !(await this._call(BUS, 'NameHasOwner', new GLib.Variant('(s)', [name])))[0];
        if (canQuit && !await isGone()) {
            await this._call(actions, 'Activate', new GLib.Variant('(sava{sv})', ['quit', [], {}]))
                .catch(e => {
                    if (isCancelled(e))
                        throw e;
                }); // (it may go before it answers)
        }
        await this._until(isGone, TO_QUIT);
        reached(2);
        if (!windows.length)
            return;
        if (!app.get_windows().length)
            app.activate();
        await this._until(() => app.get_windows().length, TO_OPEN);
    }

    /** Whether that came true in time. */
    async _until(isSo, most) {
        for (let waited = 0; waited < most; waited += STEP) {
            if (await isSo())
                return true;
            await new Promise((resolve, reject) => {
                const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, STEP, () => {
                    this._waits.delete(id);
                    resolve();
                    return GLib.SOURCE_REMOVE;
                });
                this._waits.set(id, reject);
            });
        }
        return false;
    }

    _waits = new Map(); // timeout -> ends what waits for it

    _forget() {
        if (this._soonId)
            GLib.Source.remove(this._soonId);
        this._soonId = 0;
    }

    stop() {
        this._forget();
        if (this._desktopId)
            GLib.Source.remove(this._desktopId);
        this._desktopId = 0;
        this._cancellable?.cancel();
        this._cancellable = null;
        for (const [id, end] of this._waits) {
            GLib.Source.remove(id);
            end(new Gio.IOErrorEnum({code: Gio.IOErrorEnum.CANCELLED, message: 'Dockster is off'}));
        }
        this._waits.clear();
        [this._sign, this._last].forEach(sign => sign?.destroy());
        this._sign = this._last = null;
    }

    /** What it said goes too, unless GNOME itself is ending. */
    destroy() {
        this._source?.destroy();
    }
}
