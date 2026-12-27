// SPDX-License-Identifier: GPL-2.0-or-later
//
// Which app something comes from: a notification, or a sound.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';

Gio._promisify(Gio.File.prototype, 'load_contents_async');

const DEEPEST = 10; // processes above one
// Not an app's own name, but that of what runs it, or of a sound system's part.
const GENERIC = new Set(['', 'flatpak', 'snap', 'env', 'sh', 'bash', 'python3', 'python', 'gjs',
    'java', 'electron', 'bwrap',
    'node', 'wine', 'pwcat', 'pipewire']);

export const plainName = text => (text ?? '').toLowerCase().replace(/\.desktop$/, '').replace(/[^\p{L}\p{N}]/gu, '');

/** The names an app goes under, as plainName() has them. */
export function namesOf(app) {
    const id = app.get_id().replace(/\.desktop$/, ''), info = app.get_app_info();
    return [app.get_name(), id, id.split('.').at(-1), info?.get_startup_wm_class(),
        GLib.path_get_basename(info?.get_executable() ?? '')].map(plainName);
}

/** An app by the ids it may have. */
export function appById(ids) {
    return ids.filter(Boolean)
        .map(id => Shell.AppSystem.get_default().lookup_app(`${id.replace(/\.desktop$/, '')}.desktop`))
        .find(Boolean) ?? null;
}

/** An app that is open, or else a pinned one, by names it goes under. */
export function appByName(names) {
    const wanted = names.map(plainName).filter(name => !GENERIC.has(name));
    const apps = [...Shell.AppSystem.get_default().get_running(), ...AppFavorites.getAppFavorites().getFavorites()];
    return wanted.map(name => apps.find(app => namesOf(app).includes(name))).find(Boolean) ?? null;
}

/** The app with this process, or the nearest above it: browsers play sound from one of their own. */
export async function appByProcess(pid, cancellable) {
    const tracker = Shell.WindowTracker.get_default();
    for (let i = 0; i < DEEPEST && pid > 1; i++) {
        const app = tracker.get_app_from_pid(pid);
        if (app)
            return app;
        try {
            const [bytes] = await Gio.File.new_for_path(`/proc/${pid}/stat`).load_contents_async(cancellable);
            // "pid (name) state parent …", and the name can have anything in it
            pid = Number.parseInt(new TextDecoder().decode(bytes).split(')').at(-1).trim().split(' ')[1]);
        } catch {
            return null; // it has ended
        }
    }
    return null;
}
