// SPDX-License-Identifier: GPL-2.0-or-later
//
// Starting apps: with the user's options, in a terminal, or as administrator. Nothing here sees a password: the system
// asks for it in its own window (pkexec).
//
// An administrator's program doesn't get the user's runtime folder, where it would leave files the user can't change;
// only the way to the screen.

import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../shared/language.js';
import {chosenFor, OPTIONS, splitOptions} from '../shared/perApp.js';
import {terminalFor} from '../shared/terminals.js';
import {realPath} from './uninstall.js';

const NOT_ALLOWED = 127; // pkexec's answer
// Leaves the terminal open, to read what the app said. Its $0 is what it says then.
const AND_WAIT = '"$@"; printf "\\n(%s) " "$0"; read -r _';

function optionsFor(settings, app) {
    try {
        return splitOptions(chosenFor(settings, OPTIONS)[app.get_id()] ?? '');
    } catch {
        return [];
    }
}

/** What starts the app, as a list of words, without the places for files; or null. */
export function commandOf(app) {
    const line = app.get_app_info()?.get_commandline();
    if (!line)
        return null;
    try {
        return GLib.shell_parse_argv(line)[1].filter(word => !/^(%[a-zA-Z]|@@u?)$/.test(word))
            .map(word => word.replaceAll('%%', '%'));
    } catch {
        return null;
    }
}

const context = () => global.create_app_launch_context(global.get_current_time(), -1);

/** What was started last, and when. */
export const launches = {id: null, time: 0};

/** Starts the app, with the user's options if there are any. newWindow: it is open already */
export function launch(settings, app, {newWindow = false} = {}) {
    const options = optionsFor(settings, app), command = options.length ? commandOf(app) : null;
    const path = app.get_app_info()?.get_filename();
    Object.assign(launches, {id: app.get_id(), time: GLib.get_monotonic_time()});
    if (command && path) {
        try {
            const file = new GLib.KeyFile();
            file.load_from_file(path, GLib.KeyFileFlags.NONE);
            const words = [...command, ...options].map(word => GLib.shell_quote(word).replaceAll('%', '%%'));
            file.set_string('Desktop Entry', 'Exec', words.join(' '));
            file.set_boolean('Desktop Entry', 'DBusActivatable', false); // that way options are lost
            GioUnix.DesktopAppInfo.new_from_keyfile(file).launch([], context());
        } catch (e) {
            Main.notifyError(_('Couldn’t start {name}', {name: app.get_name()}), e.message);
        }
    } else if (newWindow && app.can_open_new_window()) {
        app.open_new_window(-1);
    } else {
        app.activate();
    }
}

/** The way to the user's screen, for a program that isn't the user's. */
function screen() {
    const runtime = GLib.get_user_runtime_dir(), env = [];
    const wayland = GLib.getenv('WAYLAND_DISPLAY');
    if (wayland)
        env.push(`WAYLAND_DISPLAY=${GLib.path_is_absolute(wayland) ? wayland : `${runtime}/${wayland}`}`);
    for (const name of ['DISPLAY', 'XAUTHORITY']) {
        if (GLib.getenv(name))
            env.push(`${name}=${GLib.getenv(name)}`);
    }
    return env;
}

function run(words) {
    const starter = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.NONE});
    starter.set_environ(context().get_environment());
    starter.set_cwd(GLib.get_home_dir());
    return starter.spawnv(words);
}

/** The words that open the app in a terminal, or null: that can't be done. */
export function terminalCommand(settings, app, {admin = false} = {}) {
    const terminal = terminalFor(settings), command = commandOf(app);
    if (!terminal || !command || admin && whyNotAsAdmin(app))
        return null;
    const words = admin ? adminCommand(settings, app) : [...command, ...optionsFor(settings, app)];
    return [terminal.program, ...terminal.before, 'sh', '-c', AND_WAIT,
        _('It has ended. Press Enter to close this window.'), ...words];
}

export function openInTerminal(settings, app, options) {
    const words = terminalCommand(settings, app, options);
    if (!words) {
        Main.notifyError(_('Couldn’t open {name} in a terminal', {name: app.get_name()}),
            _('There’s no terminal Dockster knows, or the app has no command of its own.'));
        return;
    }
    try {
        run(words);
    } catch (e) {
        Main.notifyError(_('Couldn’t open {name} in a terminal', {name: app.get_name()}), e.message);
    }
    Main.overview.hide();
}

const canWrite = file => file.query_exists(null) &&
    file.query_info('access::can-write', Gio.FileQueryInfoFlags.NONE, null).get_attribute_boolean('access::can-write');

/**
 * Whether the user, or a program of theirs, could change this file, or put another in its place by way of a folder
 * above it.
 */
function changeable(path) {
    for (let file = Gio.File.new_for_path(realPath(path)); file; file = file.get_parent()) {
        if (canWrite(file))
            return true;
    }
    return false;
}

/** Why the app can't be opened as administrator, or null: it can. */
export function whyNotAsAdmin(app) {
    const command = commandOf(app), program = command && GLib.find_program_in_path(command[0]);
    if (!GLib.find_program_in_path('pkexec'))
        return _('Your PC has no way to ask for the password (pkexec).');
    if (!program)
        return _('It has no command of its own.');
    if (['flatpak', 'snap'].includes(GLib.path_get_basename(realPath(program))))
        return _('It runs in a sandbox of its own, which doesn’t work as administrator.');
    // What anyone could have changed isn't to be trusted with the whole PC.
    if ([program, ...command.slice(1).filter(word => GLib.path_is_absolute(word))].some(changeable))
        return _('It’s in a place where other programs could have changed it, so it isn’t safe.');
    return null;
}

/** The words that open it as administrator, once the system has asked for the password. */
function adminCommand(settings, app) {
    const [name, ...rest] = commandOf(app);
    return ['pkexec', 'env', ...screen(), GLib.find_program_in_path(name), ...rest, ...optionsFor(settings, app)];
}

export function openAsAdmin(settings, app) {
    const problem = whyNotAsAdmin(app);
    const title = _('Couldn’t open {name} as administrator', {name: app.get_name()});
    if (problem) {
        Main.notifyError(title, problem);
        return;
    }
    try {
        const process = run(adminCommand(settings, app));
        process.wait_async(null, (_p, result) => {
            process.wait_finish(result);
            if (process.get_if_exited() && process.get_exit_status() === NOT_ALLOWED)
                Main.notifyError(title, _('The password wasn’t right, or you aren’t an administrator of this PC.'));
        });
    } catch (e) {
        Main.notifyError(title, e.message);
    }
    Main.overview.hide();
}
